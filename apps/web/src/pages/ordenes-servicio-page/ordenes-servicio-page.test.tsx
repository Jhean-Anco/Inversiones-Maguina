import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { ClienteRegistrado, OrdenServicio, ProductoParaIngreso } from "../../services/ingresos.service";
import { OrdenesServicioPage } from "./ordenes-servicio-page";
import type { LineaOrden } from "./types";

const fixtures = vi.hoisted(() => ({
  navegar: vi.fn(), numeraciones: vi.fn(), listarPersonal: vi.fn(), crearOrden: vi.fn(), actualizarOrden: vi.fn(), prepararImpresion: vi.fn(), buscarProductos: vi.fn(),
  cargarOrdenes: vi.fn(), setErrorListado: vi.fn(), documento: vi.fn(), cliente: null as unknown, clienteBusqueda: "", orden: null as unknown,
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router-dom")>();
  return { ...original, useNavigate: () => fixtures.navegar };
});
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: {
  numeraciones: fixtures.numeraciones,
  buscarProductos: fixtures.buscarProductos,
  crearOrdenServicio: fixtures.crearOrden,
  actualizarOrdenServicio: fixtures.actualizarOrden,
} }));
vi.mock("../../services/personal.service", () => ({ servicioPersonal: { listar: fixtures.listarPersonal } }));
vi.mock("./documento-orden", () => ({ documentoDeOrden: fixtures.documento }));
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: fixtures.prepararImpresion, imprimir: vi.fn().mockResolvedValue(undefined) }) }));
vi.mock("../../components/productos/use-alta-rapida-repuesto", () => ({ useAltaRapidaRepuesto: () => ({ abrir: vi.fn(), dialogo: null }) }));
vi.mock("../clientes-page/clientes-page", () => ({ FormularioCliente: ({ numeroDocumentoInicial }: { numeroDocumentoInicial: string }) => <div>Alta rÃƒÂ¡pida de cliente <span>{numeroDocumentoInicial}</span></div> }));
vi.mock("./use-ordenes-servicio-listado", async () => {
  const React = await import("react");
  return { useOrdenesServicioListado: () => {
    const [busqueda, setBusqueda] = React.useState("");
    const [error, setError] = React.useState("");
    return { ordenes: [], busqueda, setBusqueda, cargando: false, error, setError, cargarOrdenes: fixtures.cargarOrdenes };
  } };
});
vi.mock("./use-orden-servicio-clientes", async () => {
  const React = await import("react");
  return { useOrdenServicioClientes: () => {
    const [cliente, setCliente] = React.useState(fixtures.cliente as ClienteRegistrado | null);
    const [mostrarFormularioCliente, setMostrarFormularioCliente] = React.useState(false);
    return {
      cliente, clienteBusqueda: fixtures.clienteBusqueda as string, clienteConsultado: false, buscandoClientes: false, tipoDocumentoBusqueda: "DNI" as const, clientes: [], mostrarFormularioCliente,
      limpiarBusqueda: () => setCliente(null), prepararEdicion: vi.fn(), cambiarBusqueda: vi.fn(), cambiarTipoDocumento: vi.fn(), buscarCliente: vi.fn(), manejarEnterCliente: vi.fn(),
      seleccionarCliente: setCliente, registrarCliente: vi.fn(), setMostrarFormularioCliente,
    };
  } };
});
vi.mock("./use-orden-servicio-lineas", async () => {
  const React = await import("react");
  return {
    lineaServicioIncompleta: (linea: { descripcion?: string; cantidad?: string; precioUnitario?: string }) => !linea.descripcion || Number(linea.cantidad) <= 0 || Number(linea.precioUnitario) < 0,
    useOrdenServicioLineas: () => {
      const [lineas, setLineas] = React.useState<LineaOrden[]>([]);
      const [errorServicio, setErrorServicio] = React.useState("");
      return {
        lineas, setLineas, errorServicio, setErrorServicio, agregarProducto: vi.fn(), agregarProductoReciente: vi.fn(), productosRecientes: [],
        agregarServicio: () => setLineas((actuales) => [...actuales, { descripcion: "", cantidad: "0", precioUnitario: "0" } as LineaOrden]),
        actualizarLinea: (indice: number, campo: string, valor: string) => { setLineas((actuales) => actuales.map((linea, i) => i === indice ? { ...linea, [campo]: valor } : linea)); setErrorServicio(""); },
      };
    },
  };
});
vi.mock("./ordenes-servicio-listado", () => ({ OrdenesServicioListado: ({ onCrear, puedeCrear, onEditar, onEmitir, error, documentoImprimible, formatearFecha, formatearTotal, etiquetaEstado }: { onCrear: () => void; puedeCrear: boolean; onEditar: (orden: OrdenServicio) => void; onEmitir: (orden: OrdenServicio, tipo: "BOLETA" | "FACTURA" | "NOTA_VENTA") => void; error: string; documentoImprimible: (orden: OrdenServicio) => () => unknown; formatearFecha: (fecha: string) => string; formatearTotal: (lineas: LineaOrden[]) => string; etiquetaEstado: (orden: OrdenServicio) => string }) => <div>{puedeCrear && <button onClick={onCrear}>Nueva orden</button>}<span role="alert">{error}</span><button onClick={() => onEditar((fixtures.orden as OrdenServicio | null) ?? ordenGuardada)}>Abrir orden</button><button onClick={() => onEmitir(ordenGuardada, "FACTURA")}>Emitir factura</button><button onClick={() => documentoImprimible(ordenGuardada)()}>Preparar impresiÃ³n</button><button onClick={() => formatearFecha(ordenGuardada.fechaRecepcion)}>Formatear fecha</button><button onClick={() => formatearTotal([])}>Formatear total</button><button onClick={() => etiquetaEstado(ordenGuardada)}>Leer estado</button></div> }));
vi.mock("./orden-servicio-editor", () => ({ OrdenServicioEditor: ({ orden, catalogo, cliente, vehiculo, recepcion, detalle, pago, alert, formatearSoles, onSubmit }: {
  orden: { codigo: string; onFechaRecepcion: (fecha: string) => void; onFechaAcabado: (fecha: string) => void };
  catalogo: { productos: ProductoParaIngreso[]; onBusqueda: (busqueda: string) => void; onAgregar: (producto: ProductoParaIngreso) => void; onAgregarReciente: (producto: ProductoParaIngreso) => void };
  cliente: { seleccionado: ClienteRegistrado | null; onSeleccionar: (cliente: ClienteRegistrado) => void; onBuscar: () => void; onAgregar: () => void; onBusqueda: (valor: string) => void; onTipoDocumento: (tipo: "DNI" | "RUC" | "NOMBRE") => void; onEnter: (evento: React.KeyboardEvent<HTMLInputElement>) => void };
  vehiculo: { onChange: (vehiculo: { placa: string; diagnostico: string }) => void };
  recepcion: { onTrabajador: (id: string) => void; onCondicion: (condicion: string) => void };
  detalle: { error: string; onAgregarServicio: () => void; onAgregarProducto: (producto: ProductoParaIngreso) => void; onAgregarReciente: (producto: ProductoParaIngreso) => void; onActualizarLinea: (indice: number, campo: string, valor: string) => void; onQuitarLinea: (indice: number) => void; onCrearRepuesto: () => void };
  pago: { onCancelar: () => void; onCuenta: (id: string, medio: string) => void; onMotivo: (motivo: string) => void; onAdelanto: (adelanto: string) => void; maximoAdelanto: number; etiquetaGuardar: string };
  alert: { message: string; onClose: () => void };
  formatearSoles: (monto: number) => string;
  onSubmit: (evento: React.FormEvent<HTMLFormElement>) => void;
}) => <section aria-label="Editor de orden">
  <div role="alert">{alert.message}</div>
  <div>{detalle.error}</div>
  <p>{orden.codigo}</p>
  <button onClick={() => orden.onFechaRecepcion("2026-11-28")}>Cambiar recepciÃ³n</button>
  <button onClick={() => orden.onFechaAcabado("2026-11-29")}>Cambiar acabado</button>
  <button onClick={() => orden.onFechaRecepcion("2026-11-30")}>Mover recepción después del acabado</button>
  <button onClick={() => catalogo.onBusqueda("FILTRO")}>Buscar catÃ¡logo</button>
  <button onClick={() => catalogo.onAgregar({ id: "producto" } as unknown as ProductoParaIngreso)}>Añadir producto del catálogo</button>
  <button onClick={() => catalogo.onAgregarReciente({ id: "reciente" } as unknown as ProductoParaIngreso)}>Añadir producto reciente</button>
  <span>{catalogo.productos.length} productos</span>
  <button onClick={cliente.onBuscar}>Buscar cliente</button>
  <button onClick={() => cliente.onBusqueda("12345678")}>Editar búsqueda</button>
  <button onClick={() => cliente.onTipoDocumento("RUC")}>Cambiar tipo de documento</button>
  <button onClick={() => cliente.onEnter({ key: "Enter" } as React.KeyboardEvent<HTMLInputElement>)}>Enter en búsqueda</button>
  <button onClick={cliente.onAgregar}>Agregar cliente</button>
  <button onClick={detalle.onAgregarServicio}>Agregar servicio</button>
  <button onClick={() => detalle.onAgregarProducto({} as ProductoParaIngreso)}>Agregar producto</button>
  <button onClick={() => detalle.onQuitarLinea(0)}>Quitar lÃ­nea</button>
  <button onClick={detalle.onCrearRepuesto}>Crear repuesto</button>
  <button onClick={() => detalle.onAgregarReciente({ id: "reciente" } as unknown as ProductoParaIngreso)}>Agregar reciente</button>
  <button onClick={() => detalle.onActualizarLinea(0, "cantidad", "2")}>Actualizar línea</button>
  <button onClick={() => detalle.onActualizarLinea(0, "descripcion", "Servicio de prueba")}>Completar descripción</button>
  <button onClick={() => detalle.onActualizarLinea(0, "precioUnitario", "25")}>Completar precio</button>
  <button onClick={() => pago.onCuenta("cuenta-1", "YAPE")}>Asignar cuenta</button>
  <button onClick={() => pago.onMotivo("mantenimiento")}>Editar motivo</button>
  <button onClick={() => pago.onAdelanto("10")}>Editar adelanto</button>
  <output>{formatearSoles(pago.maximoAdelanto)}</output>
  <output>{pago.maximoAdelanto}</output><output>{pago.etiquetaGuardar}</output><button onClick={() => formatearSoles(Number.NaN)}>Formatear total inválido</button>
  <button onClick={alert.onClose}>Cerrar alerta</button>
  <button onClick={() => cliente.onSeleccionar(clientePrueba)}>Seleccionar cliente</button>
  <button onClick={() => vehiculo.onChange({ placa: "abc123", diagnostico: "No enciende" })}>Completar vehÃƒÂ­culo</button>
  <button onClick={() => recepcion.onCondicion("Con observación")}>Cambiar condición</button>
  <button onClick={() => recepcion.onTrabajador("trabajador-1")}>Asignar responsable</button>
  <form onSubmit={onSubmit}><button type="submit">Guardar e imprimir</button></form>
  <button onClick={pago.onCancelar}>Cancelar orden</button>
</section> }));
vi.mock("./confirmar-descartar-orden", () => ({ ConfirmarDescartarOrden: ({ onSeguirEditando, onDescartar }: { onSeguirEditando: () => void; onDescartar: () => void }) => <div role="dialog" aria-label="Descartar cambios"><button onClick={onSeguirEditando}>Seguir editando</button><button onClick={onDescartar}>Descartar cambios</button></div> }));

const clientePrueba: ClienteRegistrado = {
  id: "cliente-1", tipoDocumento: "01", numeroDocumento: "12345678", tipoPersona: "NATURAL", nombres: "Ana", apellidoPaterno: "Prueba", apellidoMaterno: null,
  fechaNacimiento: null, razonSocial: null, nombreComercial: null, contactoNombre: null, telefono: null, correo: null, direccion: null, direccionEntrega: null, observacion: null,
};

const ordenGuardada = {
  id: "orden-1", codigo: "OS01-000001", clienteId: "cliente-1", clienteNombre: "Ana Prueba", vehiculoPlaca: "ABC123", diagnostico: null,
  fechaRecepcion: "2026-11-27", fechaAcabado: null, trabajadorResponsableId: "trabajador-1", condicionRecepcion: "Completa", motivo: null,
  adelanto: "0.00", adelantoMedioPago: "EFECTIVO", adelantoCuentaFinancieraId: null, estado: "ABIERTA", detalles: [], responsableNombre: null,
} as unknown as OrdenServicio;

function numeraciones() {
  return {
    BOLETA: { serie: "B001", codigo: "B001-000001" }, FACTURA: { serie: "F001", codigo: "F001-000001" }, NOTA_VENTA: { serie: "NV01", codigo: "NV01-000001" },
    ORDEN_SERVICIO: { serie: "OS01", codigo: "OS01-000001" },
  };
}

const renderPagina = (puedeCrear = true) => render(<AlertasProvider><OrdenesServicioPage puedeCrear={puedeCrear} /></AlertasProvider>);

describe("ÃƒÂ³rdenes de servicio", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fixtures.cliente = clientePrueba;
    fixtures.clienteBusqueda = "";
    fixtures.orden = null;
    fixtures.numeraciones.mockResolvedValue(numeraciones());
    fixtures.listarPersonal.mockResolvedValue([]);
    fixtures.buscarProductos.mockResolvedValue([]);
    fixtures.crearOrden.mockResolvedValue(ordenGuardada);
    fixtures.actualizarOrden.mockResolvedValue(ordenGuardada);
    fixtures.prepararImpresion.mockResolvedValue({ ticket: true });
    fixtures.cargarOrdenes.mockResolvedValue(undefined);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
  });

  it("en celular solo emite la orden, sin preparar la impresión", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const user = userEvent.setup();
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: /Completar veh/ }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    await waitFor(() => expect(fixtures.crearOrden).toHaveBeenCalled());
    expect(fixtures.prepararImpresion).not.toHaveBeenCalled();
  });

  it("consulta correlativos y personal, y guarda una orden validada antes de imprimirla", async () => {
    const user = userEvent.setup();
    fixtures.crearOrden.mockResolvedValueOnce({ ...ordenGuardada, clienteNombre: "", responsableNombre: null });
    fixtures.listarPersonal.mockResolvedValue([{ id: "trabajador-1", nombres: "Luis", apellidoPaterno: "Taller", apellidoMaterno: null }]);
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    expect(await screen.findByText("OS01-000001")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: "Completar vehÃƒÂ­culo" }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));

    await waitFor(() => expect(fixtures.crearOrden).toHaveBeenCalledWith(expect.objectContaining({
      clienteId: "cliente-1", trabajadorResponsableId: "trabajador-1", vehiculoPlaca: "ABC123", diagnostico: "No enciende", fechaRecepcion: expect.any(String), detalles: [],
    })));
    expect(fixtures.cargarOrdenes).toHaveBeenCalledTimes(1);
    expect(fixtures.navegar).not.toHaveBeenCalled();
  });

  it("detiene el guardado ante cada dato requerido de una orden nueva", async () => {
    const user = userEvent.setup();
    fixtures.cliente = null;
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(screen.getByRole("alert").textContent).toContain("Selecciona un cliente");

    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(screen.getByRole("alert").textContent).toContain("Ingresa la placa");

    await user.click(screen.getByRole("button", { name: /Completar veh/ }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(screen.getByRole("alert").textContent).toContain("persona responsable");

    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(screen.getByText(/Completa la descripci/).textContent).toContain("cantidad y precio");

    await user.click(screen.getByRole("button", { name: /Completar descripci/ }));
    await user.click(screen.getByRole("button", { name: /Completar precio/ }));
    expect(fixtures.prepararImpresion).not.toHaveBeenCalled();
  });

  it("valida cliente, placa y responsable antes de emitir la solicitud de guardado", async () => {
    const user = userEvent.setup();
    fixtures.cliente = null;
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText("Selecciona un cliente para registrar la orden.")).toBeTruthy();
    expect(fixtures.crearOrden).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText(/Ingresa la placa/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Completar vehÃƒÂ­culo" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText(/Selecciona a la persona responsable de revisar el m.*vil/)).toBeTruthy();
    expect(fixtures.crearOrden).not.toHaveBeenCalled();
  });

  it("no permite abrir el formulario de alta si el usuario no puede crear", async () => {
    renderPagina(false);
    expect(screen.queryByRole("button", { name: "Nueva orden" })).toBeNull();
    expect(fixtures.numeraciones).not.toHaveBeenCalled();
  });

  it("presenta el error si no se cargan las numeraciones configuradas", async () => {
    fixtures.numeraciones.mockRejectedValue(new Error("Base de datos no disponible"));
    renderPagina();
    expect(await screen.findByText("No se pudieron cargar los tipos de documento configurados en la base de datos.")).toBeTruthy();
  });

  it("muestra el estado alternativo si no se puede consultar el correlativo de la orden", async () => {
    const user = userEvent.setup();
    fixtures.numeraciones.mockResolvedValueOnce(numeraciones()).mockRejectedValueOnce(new Error("No hay serie"));
    renderPagina();
    await user.click(await screen.findByRole("button", { name: "Nueva orden" }));
    expect(await screen.findByText("No se pudo consultar la serie")).toBeTruthy();
  });

  it("muestra el error de la preparaciÃƒÂ³n de impresiÃƒÂ³n y no guarda la orden", async () => {
    const user = userEvent.setup();
    fixtures.prepararImpresion.mockRejectedValue(new Error("Impresora desconectada"));
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: /Completar vehÃƒÂ­culo/ }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText("Impresora desconectada")).toBeTruthy();
    expect(fixtures.crearOrden).not.toHaveBeenCalled();
  });

  it("presenta errores devueltos al guardar y permite reintentar", async () => {
    const user = userEvent.setup();
    fixtures.crearOrden.mockRejectedValueOnce(new Error("No se pudo guardar la orden.")).mockResolvedValueOnce(ordenGuardada);
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: /Completar vehÃƒÂ­culo/ }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText("No se pudo guardar la orden.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    await waitFor(() => expect(fixtures.crearOrden).toHaveBeenCalledTimes(2));
  });

  it("valida líneas incompletas y la cuenta requerida para registrar un adelanto", async () => {
    const user = userEvent.setup();
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: /Completar veh/ }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText(/Completa la descripci/)).toBeTruthy();
    expect(fixtures.crearOrden).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Completar descripción" }));
    await user.click(screen.getByRole("button", { name: "Completar precio" }));
    await user.click(screen.getByRole("button", { name: "Actualizar línea" }));
    await user.click(screen.getByRole("button", { name: "Editar adelanto" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText("Selecciona la cuenta donde se recibió el adelanto.")).toBeTruthy();
    expect(fixtures.crearOrden).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Asignar cuenta" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    await waitFor(() => expect(fixtures.crearOrden).toHaveBeenCalledWith(expect.objectContaining({
      adelanto: 10, adelantoCuentaFinancieraId: "cuenta-1", detalles: [expect.objectContaining({ descripcion: "Servicio de prueba", cantidad: "2", precioUnitario: "25" })],
    })));
  });

  it("usa el mensaje genérico cuando el guardado rechaza con un valor que no es Error", async () => {
    const user = userEvent.setup();
    fixtures.crearOrden.mockRejectedValue("fallo inesperado");
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: /Completar veh/ }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    expect(await screen.findByText("No se pudo guardar la orden.")).toBeTruthy();
  });

  it("confirma la pÃ©rdida de cambios nuevos y permite volver a editar o descartar", async () => {
    const user = userEvent.setup();
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Completar vehÃƒÂ­culo" }));
    await user.click(screen.getByRole("button", { name: "Cancelar orden" }));
    expect(screen.getByRole("dialog", { name: "Descartar cambios" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Seguir editando" }));
    expect(screen.queryByRole("dialog", { name: "Descartar cambios" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancelar orden" }));
    await user.click(screen.getByRole("button", { name: "Descartar cambios" }));
    expect(screen.queryByRole("region", { name: "Editor de orden" })).toBeNull();
  });

  it("descarta un formulario nuevo sin confirmaciÃ³n si sigue igual", async () => {
    const user = userEvent.setup();
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Cancelar orden" }));
    expect(screen.queryByRole("dialog", { name: "Descartar cambios" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Editor de orden" })).toBeNull();
  });

  it("ejecuta callbacks de fechas, catÃ¡logo, cliente, detalle y pago", async () => {
    const user = userEvent.setup();
    fixtures.buscarProductos.mockResolvedValue(Array.from({ length: 12 }, (_, index) => ({ id: `producto-${index}` })));
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Cambiar acabado" }));
    await user.click(screen.getByRole("button", { name: "Cambiar recepciÃ³n" }));
    await user.click(screen.getByRole("button", { name: "Mover recepción después del acabado" }));
    await user.click(screen.getByRole("button", { name: "Buscar catÃ¡logo" }));
    await user.click(screen.getByRole("button", { name: "Añadir producto del catálogo" }));
    await user.click(screen.getByRole("button", { name: "Añadir producto reciente" }));
    await user.click(screen.getByRole("button", { name: "Editar búsqueda" }));
    await user.click(screen.getByRole("button", { name: "Cambiar tipo de documento" }));
    await user.click(screen.getByRole("button", { name: "Enter en búsqueda" }));
    await user.click(screen.getByRole("button", { name: "Cambiar condición" }));
    await user.click(screen.getByRole("button", { name: "Agregar reciente" }));
    await user.click(screen.getByRole("button", { name: "Actualizar línea" }));
    await user.click(screen.getByRole("button", { name: "Editar motivo" }));
    await user.click(screen.getByRole("button", { name: "Editar adelanto" }));
    await waitFor(() => expect(fixtures.buscarProductos).toHaveBeenCalledWith("FILTRO"));
    expect(await screen.findByText("10 productos")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Buscar cliente" }));
    await user.click(screen.getByRole("button", { name: "Agregar cliente" }));
    expect(await screen.findByText(/Alta r/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(screen.getByRole("button", { name: "Agregar producto" }));
    await user.click(screen.getByRole("button", { name: "Quitar lÃ­nea" }));
    await user.click(screen.getByRole("button", { name: "Crear repuesto" }));
    await user.click(screen.getByRole("button", { name: "Asignar cuenta" }));
  });

  it("conserva el editor y vacía resultados cuando falla la búsqueda del catálogo", async () => {
    const user = userEvent.setup();
    fixtures.buscarProductos.mockRejectedValueOnce(new Error("Sin conexión"));
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Buscar catÃ¡logo" }));
    await waitFor(() => expect(fixtures.buscarProductos).toHaveBeenCalledWith("FILTRO"));
    expect(screen.getByRole("region", { name: "Editor de orden" })).toBeTruthy();
    expect(screen.getByText("0 productos")).toBeTruthy();
  });

  it("actualiza una orden existente e inicia una factura desde el listado", async () => {
    const user = userEvent.setup();
    fixtures.actualizarOrden.mockResolvedValueOnce({ ...ordenGuardada, clienteNombre: "" });
    fixtures.listarPersonal.mockResolvedValue([{ id: "trabajador-1", nombres: "Luis", apellidoPaterno: "Taller", apellidoMaterno: null }]);
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Abrir orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: "Completar vehÃƒÂ­culo" }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    await waitFor(() => expect(fixtures.actualizarOrden).toHaveBeenCalledWith("orden-1", expect.objectContaining({
      trabajadorResponsableId: "trabajador-1", diagnostico: "No enciende", estado: "ABIERTA",
    })));
    await user.click(screen.getByRole("button", { name: "Emitir factura" }));
    expect(fixtures.navegar).toHaveBeenCalledWith("/ingresos/nuevo/repuestos", { state: { ordenServicio: { ...ordenGuardada, tipoComprobante: "FACTURA" } } });
  });

  it("normaliza líneas antiguas al editar una orden y descarta numeraciones tardías al desmontar", async () => {
    const user = userEvent.setup();
    fixtures.orden = {
      ...ordenGuardada,
      trabajadorResponsableId: null,
      condicionRecepcion: null,
      motivo: null,
      adelanto: null,
      adelantoMedioPago: null,
      adelantoCuentaFinancieraId: null,
      fechaAcabado: null,
      detalles: [
        { descripcion: "Cambio de aceite", cantidad: "0", precioUnitario: "20" },
        { descripcion: "Revisión", cantidad: "2.9", precioUnitario: "10" },
      ],
    } as unknown as OrdenServicio;
    const primeraVista = renderPagina();
    await user.click(screen.getByRole("button", { name: "Abrir orden" }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    await waitFor(() => expect(fixtures.actualizarOrden).toHaveBeenCalledWith("orden-1", expect.objectContaining({
      detalles: [
        expect.objectContaining({ descripcion: "Cambio de aceite", cantidad: "1" }),
        expect.objectContaining({ descripcion: "Revisión", cantidad: "2" }),
      ],
      adelanto: 0,
      adelantoMedioPago: "EFECTIVO",
    })));
    primeraVista.unmount();

    let resolver!: (value: ReturnType<typeof numeraciones>) => void;
    const pendiente = new Promise<ReturnType<typeof numeraciones>>((resolve) => { resolver = resolve; });
    fixtures.numeraciones.mockReturnValue(pendiente);
    const segundaVista = renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    segundaVista.unmount();
    await act(async () => { resolver(numeraciones()); });

    let rechazar!: (error: Error) => void;
    fixtures.numeraciones.mockReturnValue(new Promise((_, reject) => { rechazar = reject; }));
    const terceraVista = renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    terceraVista.unmount();
    await act(async () => { rechazar(new Error("La consulta terminó tarde")); });

    let resolverBusqueda!: (productos: ProductoParaIngreso[]) => void;
    fixtures.numeraciones.mockResolvedValue(numeraciones());
    fixtures.buscarProductos.mockReturnValue(new Promise((resolve) => { resolverBusqueda = resolve; }));
    const cuartaVista = renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: /Buscar cat/ }));
    await waitFor(() => expect(fixtures.buscarProductos).toHaveBeenCalledWith("FILTRO"));
    cuartaVista.unmount();
    await act(async () => { resolverBusqueda([]); });
  });
  it("ignora la cancelación mientras persiste la orden y muestra el estado de guardado", async () => {
    const user = userEvent.setup();
    let resolver!: (orden: OrdenServicio) => void;
    fixtures.crearOrden.mockReturnValue(new Promise<OrdenServicio>((resolve) => { resolver = resolve; }));
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Seleccionar cliente" }));
    await user.click(screen.getByRole("button", { name: /Completar veh/ }));
    await user.click(screen.getByRole("button", { name: "Asignar responsable" }));
    await user.click(screen.getByRole("button", { name: "Guardar e imprimir" }));
    await waitFor(() => expect(fixtures.crearOrden).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Imprimiendo/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar orden" }));
    expect(fixtures.crearOrden).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("region", { name: "Editor de orden" })).toBeTruthy();
    await act(async () => { resolver(ordenGuardada); });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Editor de orden" })).toBeNull());
  });
  it("ejecuta los formateadores y prepara el callback de impresión del listado", async () => {
    const user = userEvent.setup();
    renderPagina();
    await user.click(screen.getByRole("button", { name: /Preparar impresi/ }));
    await user.click(screen.getByRole("button", { name: "Formatear fecha" }));
    await user.click(screen.getByRole("button", { name: "Formatear total" }));
    await user.click(screen.getByRole("button", { name: "Leer estado" }));
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: /Formatear total inv/ }));
    expect(fixtures.documento).toHaveBeenCalledWith(ordenGuardada);
  });

  it("pasa personal cargado y precarga el DNI al abrir el alta rápida del cliente", async () => {
    const user = userEvent.setup();
    fixtures.clienteBusqueda = "12345678";
    fixtures.listarPersonal.mockResolvedValue([{ id: "trabajador-1", nombres: "Luis", apellidoPaterno: "Taller", apellidoMaterno: null }]);
    renderPagina();
    await user.click(screen.getByRole("button", { name: "Nueva orden" }));
    await user.click(screen.getByRole("button", { name: "Agregar cliente" }));
    expect(await screen.findByText("12345678")).toBeTruthy();
  });
});





import type { ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClienteRegistrado, ProductoParaIngreso } from "../../services/ingresos.service";
import type { CatalogoReciente } from "../../components/catalogo/use-catalogo-recientes";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { CotizacionEditor } from "./cotizacion-editor";
vi.mock("../../components/servicios/use-selector-servicio", () => ({ BotonAgregarServicio: ({ className, alAgregar, children }: { className: string; alAgregar: () => void; children: React.ReactNode }) => <button type="button" className={className} onClick={() => alAgregar()}>{children}</button> }));

vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../components/ui/notificacion-flotante/notificacion-flotante")>(),
  NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p>,
}));

const producto = { id: "p1", productoId: "p1", presentacionId: "pres-1", codigo: "REP-1", nombre: "Filtro aceite", marca: "Honda", precio: "15", presentacion: "Unidad" } as unknown as ProductoParaIngreso;
const cliente = { id: "cl-1", tipoPersona: "NATURAL", tipoDocumento: "DNI", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Ríos", apellidoMaterno: null, direccion: "Av. Lima" } as unknown as ClienteRegistrado;
const reciente = { id: "p1", nombre: "Filtro aceite", codigo: "REP-1", detalle: "Unidad" } as CatalogoReciente;
const servicio = { tipo: "SERVICIO", nombreVisible: "Diagnóstico", descripcion: "Diagnóstico", precioUnitario: "30", cantidad: "2", descuento: "0", afectacionIgv: "GRAVADO" };
const repuesto = { tipo: "PRODUCTO", nombreVisible: "Filtro aceite", precioUnitario: "15", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO" };
const dinero = (valor: number) => `S/ ${valor.toFixed(2)}`;
const props = (extra: Partial<ComponentProps<typeof CotizacionEditor>> = {}): ComponentProps<typeof CotizacionEditor> => ({
  productos: [], buscandoProductos: false, productosRecientes: [reciente], onAgregarProductoReciente: vi.fn(), busquedaProducto: "", onBusquedaProductoChange: vi.fn(), onAgregarProducto: vi.fn(), onCrearRepuesto: vi.fn(), dinero,
  fechaEmision: "2026-11-20", consultandoSerie: false, errorConsultaSerie: false, codigoPrevisualizado: "COT-0001", cliente: null, nombreCliente: (item) => `${item.nombres} ${item.apellidoPaterno}`,
  tipoDocumentoBusqueda: "DNI", onTipoDocumentoBusquedaChange: vi.fn(), clienteBusqueda: "", onClienteBusquedaChange: vi.fn(), clienteBusquedaConsultada: "", onBuscarCliente: vi.fn(), onKeyDownBusquedaCliente: vi.fn(), buscandoClientes: false, clientes: [], onSeleccionarCliente: vi.fn(), onLimpiarCliente: vi.fn(), onAgregarCliente: vi.fn(),
  vigenteHasta: "2026-12-10", onVigenteHastaChange: vi.fn(), lineas: [], onAgregarServicio: vi.fn(), onActualizarLinea: vi.fn(), onEliminarLinea: vi.fn(), observacion: "", onObservacionChange: vi.fn(), totales: { subtotal: 30, igv: 5.4, total: 35.4 } as never, onCerrar: vi.fn(), onGuardar: vi.fn(), guardando: false, editando: false, ...extra,
});
const renderEditor = (value: ComponentProps<typeof CotizacionEditor>) => render(<AlertasProvider><CotizacionEditor {...value} /></AlertasProvider>);

describe("CotizacionEditor", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra serie, vigencia y estado de búsqueda, y enruta acciones de cliente/producto", async () => {
    const user = userEvent.setup();
    const p = props({ busquedaProducto: "fi", clienteBusqueda: "12", clienteBusquedaConsultada: "12", clientes: [] });
    const { rerender } = renderEditor(p);
    expect(screen.getByText("COT-0001")).toBeTruthy();
    expect(screen.getByText("20 días")).toBeTruthy();
    expect(screen.getByText(/al menos cuatro caracteres/)).toBeTruthy();
    expect(screen.getByText(/No encontramos coincidencias/)).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /Buscar repuestos/ }), { target: { value: "filtro" } });
    expect(p.onBusquedaProductoChange).toHaveBeenCalledWith("filtro");
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect(p.onAgregarServicio).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Agregar cliente/ }));
    expect(p.onAgregarCliente).toHaveBeenCalled();

    const resultados = props({ busquedaProducto: "filtro", productos: [producto], clienteBusqueda: "Ana", clienteBusquedaConsultada: "Ana", clientes: [cliente] });
    rerender(<AlertasProvider><CotizacionEditor {...resultados} /></AlertasProvider>);
    await user.click(screen.getByRole("button", { name: /Filtro aceite/ }));
    expect(resultados.onAgregarProducto).toHaveBeenCalledWith(producto);
    await user.click(screen.getByRole("button", { name: /Ana Ríos/ }));
    expect(resultados.onSeleccionarCliente).toHaveBeenCalledWith(cliente);
    await user.clear(screen.getByLabelText(/Nota para el cliente/));
  });

  it("muestra artículos recientes y gestiona líneas de producto y servicio", async () => {
    const user = userEvent.setup();
    const p = props({ lineas: [servicio, repuesto] as never });
    render(<CotizacionEditor {...p} />);
    expect(screen.getByRole("group", { name: /Repuestos/ })).toBeTruthy();
    expect(screen.getByRole("group", { name: /Servicios/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Volver a agregar Filtro aceite/ }));
    expect(p.onAgregarProductoReciente).toHaveBeenCalledWith(reciente);
    fireEvent.change(screen.getByLabelText(/Descripción del servicio/), { target: { value: "afinación" } });
    expect(p.onActualizarLinea).toHaveBeenCalledWith(0, expect.objectContaining({ descripcion: "AFINACIÓN", nombreVisible: "AFINACIÓN" }));
    fireEvent.change(screen.getByLabelText("Cantidad de Diagnóstico"), { target: { value: "0" } });
    expect(p.onActualizarLinea).toHaveBeenCalledWith(0, { cantidad: "1" });
    fireEvent.change(screen.getByLabelText("Precio unitario del servicio"), { target: { value: "45" } });
    expect(p.onActualizarLinea).toHaveBeenCalledWith(0, { precioUnitario: "45" });
    fireEvent.change(screen.getByLabelText(/Descuento de Diagn/), { target: { value: "5" } });
    expect(p.onActualizarLinea).toHaveBeenCalledWith(0, { descuento: "5" });
    await user.click(screen.getByRole("button", { name: "Quitar Filtro aceite" }));
    expect(p.onEliminarLinea).toHaveBeenCalledWith(1);
  });

  it("presenta el cliente fijado, soporta vigencia y deshabilita guardar sin serie", async () => {
    const user = userEvent.setup();
    const p = props({ cliente, clienteInicialId: "cl-1", clienteInicialNombre: "Ana Ríos", vigenteHasta: "2026-11-19", consultandoSerie: true, lineas: [servicio] as never, guardando: false, editando: true });
    renderEditor(p);
    expect(screen.getByText("AR")).toBeTruthy();
    expect(screen.getByText("DNI 12345678")).toBeTruthy();
    expect(screen.getByText("Editando cotización")).toBeTruthy();
    expect(screen.queryByText(/Vigencia/)).toBeNull();
    expect((screen.getByRole("button", { name: /Imprimir cotización/ }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Cambiar cliente" }));
    expect(p.onLimpiarCliente).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(p.onCerrar).toHaveBeenCalled();
  });

  it("permite cambiar la vigencia, el tipo de documento y escribir observaciones", async () => {
    const p = props({ vigenteHasta: "", tipoDocumentoBusqueda: "RUC", observacion: "" });
    const { rerender } = renderEditor(p);

    fireEvent.change(screen.getByLabelText(/Válida hasta/), { target: { value: "2026-12-31" } });
    fireEvent.change(screen.getByLabelText("Tipo de documento para buscar"), { target: { value: "DNI" } });
    rerender(<AlertasProvider><CotizacionEditor {...p} tipoDocumentoBusqueda="DNI" /></AlertasProvider>);
    expect(screen.queryByRole("option", { name: "Nombre" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Número de DNI"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByLabelText(/Nota para el cliente/), { target: { value: "Revisar frenos" } });

    expect(p.onVigenteHastaChange).toHaveBeenCalledWith("2026-12-31");
    expect(p.onTipoDocumentoBusquedaChange).toHaveBeenCalledWith("DNI");
    expect(p.onClienteBusquedaChange).toHaveBeenCalledWith("12345678");
    expect(p.onObservacionChange).toHaveBeenCalledWith("Revisar frenos");
    expect(screen.queryByText(/Vigencia/)).toBeNull();
  });

  it("muestra el estado de carga del cliente y crea un repuesto desde una búsqueda vacía", async () => {
    const user = userEvent.setup();
    const p = props({ buscandoClientes: true, clienteBusqueda: "12345678", clienteBusquedaConsultada: "12345678", busquedaProducto: "pastilla", productos: [], buscandoProductos: false, onCrearRepuesto: vi.fn() });
    renderEditor(p);

    expect(screen.getByRole("button", { name: /Buscando/ })).toBeTruthy();
    expect(screen.getByText(/No encontramos coincidencias/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Crear repuesto/ }));
    expect(p.onCrearRepuesto).toHaveBeenCalledOnce();
    expect(screen.getByText(/No encontramos «pastilla» en inventario/)).toBeTruthy();
  });

  it("presenta los estados vacíos del catálogo y de las líneas", () => {
    const p = props({ productosRecientes: [], busquedaProducto: "filtro", buscandoProductos: true, clientes: [], clienteBusqueda: "abc", clienteBusquedaConsultada: "abc" });
    const { rerender } = renderEditor(p);

    expect(screen.getByText(/Buscando en inventario/)).toBeTruthy();
    expect(screen.queryByText(/seleccionado/)).toBeNull();

    const sinBusqueda = props({ productosRecientes: [], lineas: [], busquedaProducto: "" });
    rerender(<AlertasProvider><CotizacionEditor {...sinBusqueda} /></AlertasProvider>);
    expect(screen.getByText(/Aún no has seleccionado artículos/)).toBeTruthy();
    expect(screen.getByText(/Agrega el primer repuesto o servicio/)).toBeTruthy();
  });

  it("muestra datos documentales alternativos y protege los campos de línea", () => {
    const clienteConDocumentos = { ...cliente, documentos: [{ tipoDocumento: "RUC", numeroDocumento: "20123456789" }, { tipoDocumento: "DNI", numeroDocumento: "12345678" }], direccion: "   " } as unknown as ClienteRegistrado;
    const p = props({ cliente: clienteConDocumentos, lineas: [{ ...servicio, descripcion: "Diagnóstico", cantidad: "1", descuento: "0" }, { ...repuesto, nombreVisible: "" }] as never });
    renderEditor(p);

    expect(screen.getByText("RUC 20123456789")).toBeTruthy();
    expect(screen.queryByText("   ")).toBeNull();
    expect(screen.getByLabelText("Descuento de Diagnóstico")).toBeTruthy();
    expect(screen.getByLabelText("Descuento de repuesto")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /descripci.n del repuesto/i })).toBeTruthy();
  });

  it("representa serie errÃ³nea/ausente, vigencia vencida y acciones durante guardado", async () => {
    const user = userEvent.setup();
    const p = props({ codigoPrevisualizado: null, errorConsultaSerie: true, vigenteHasta: "2026-11-19", guardando: true });
    const { rerender } = renderEditor(p);
    expect(screen.getByText("Error de serie")).toBeTruthy();
    expect(screen.queryByText(/Vigencia/)).toBeNull();
    expect((screen.getByRole("button", { name: /Guardando/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(true);

    rerender(<AlertasProvider><CotizacionEditor {...p} errorConsultaSerie={false} guardando={false} /></AlertasProvider>);
    expect(screen.getByText("FALTA CONFIGURAR SERIE")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Imprimir cotizaci/ }));
    expect(p.onGuardar).not.toHaveBeenCalled();
  });

  it("muestra una lÃ­nea Ãºnica y el estado sin resultados sin alta rÃ¡pida", () => {
    const p = props({ busquedaProducto: "pastilla", productosRecientes: [], lineas: [servicio] as never, onCrearRepuesto: undefined });
    renderEditor(p);
    expect(screen.getByText(/1 l/)).toBeTruthy();
    expect(screen.getByText(/No encontramos.*pastilla/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Crear repuesto/ })).toBeNull();
  });
  it("covers fallback labels, zero-value lines, unknown identity types, and one-day validity", () => {
    const clienteExtranjero = { ...cliente, tipoDocumento: "CE", numeroDocumento: "CE123" } as unknown as ClienteRegistrado;
    const lineas = [
      { tipo: "SERVICIO", nombreVisible: "Revision", descripcion: null, precioUnitario: "0", cantidad: "0", descuento: "0", afectacionIgv: "GRAVADO" },
      { tipo: "PRODUCTO", nombreVisible: "", descripcion: null, precioUnitario: "no-number", cantidad: "0", descuento: "0", afectacionIgv: "GRAVADO" },
    ];
    const p = props({ cliente: clienteExtranjero, fechaEmision: "2026-11-20", vigenteHasta: "2026-11-21", lineas: lineas as never });
    renderEditor(p);

    expect(screen.getByText(/CE123/)).toBeTruthy();
    expect((screen.getByLabelText(/Descripci.n del servicio/) as HTMLInputElement).value).toBe("REVISION");
    expect(screen.getByLabelText("Cantidad de repuesto")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cantidad de Revision"), { target: { value: "" } });
    expect(p.onActualizarLinea).toHaveBeenCalledWith(0, { cantidad: "" });
  });

  it("usa la descripción heredada cuando una línea no tiene nombre visible", () => {
    const p = props({ lineas: [{ tipo: "PRODUCTO", nombreVisible: null, descripcion: "Nombre heredado", precioUnitario: "12", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO" }] as never });
    renderEditor(p);
    expect((screen.getByRole("textbox", { name: "Descripción del repuesto" }) as HTMLInputElement).value).toBe("Nombre heredado");
  });

  it("usa nombres de respaldo para servicios y conserva vacía la línea sin descripción", () => {
    const p = props({ lineas: [
      { tipo: "PRODUCTO", nombreVisible: null, descripcion: null, precioUnitario: "0", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO" },
      { tipo: "SERVICIO", nombreVisible: "Servicio heredado", descripcion: null, precioUnitario: "0", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO" },
      { tipo: "SERVICIO", nombreVisible: null, descripcion: null, precioUnitario: "0", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO" },
    ] as never });
    renderEditor(p);
    const repuestoSinDescripcion = screen.getByRole("textbox", { name: "Descripción del repuesto" }) as HTMLInputElement;
    expect(repuestoSinDescripcion.value).toBe("");
    const servicios = screen.getAllByRole("textbox", { name: "Descripción del servicio" }) as HTMLInputElement[];
    expect(servicios.map((campo) => campo.value)).toEqual(["SERVICIO HEREDADO", ""]);
    expect(screen.getByRole("spinbutton", { name: "Cantidad de repuesto" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "Cantidad de Servicio heredado" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "Cantidad de servicio" })).toBeTruthy();
  });

  it("en celular separa datos y resumen y solo emite la cotización", () => {
    const p = props({ soloEmitir: true, cliente: null, clienteInicialId: "cl-1", clienteInicialNombre: "Ana Ríos" });
    renderEditor(p);
    expect(screen.queryByRole("complementary", { name: "Resumen de la cotización" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Continuar al resumen/ }));
    expect(screen.getByRole("complementary", { name: "Resumen de la cotización" })).toBeTruthy();
    expect(screen.queryByText("Datos de la cotización")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Emitir cotización/ }));
    expect(p.onGuardar).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Volver a los datos/ }));
    expect(screen.getByText("Datos de la cotización")).toBeTruthy();
  });
});

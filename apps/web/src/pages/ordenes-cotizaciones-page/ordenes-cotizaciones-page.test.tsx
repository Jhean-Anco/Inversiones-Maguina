import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClienteRegistrado,
  Cotizacion,
} from "../../services/ingresos.service";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import { OrdenesCotizacionesPage } from "./ordenes-cotizaciones-page";

const mocks = vi.hoisted(() => ({
  exito: vi.fn(),
  navegar: vi.fn(),
  listar: vi.fn(),
  numeraciones: vi.fn(),
  buscarProductos: vi.fn(),
  buscarClientes: vi.fn(),
  crear: vi.fn(),
  actualizar: vi.fn(),
  preparar: vi.fn(),
  imprimir: vi.fn(),
  error: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => mocks.navegar,
}));
vi.mock("../../services/ingresos.service", () => ({
  servicioIngresos: {
    listarCotizaciones: mocks.listar,
    numeraciones: mocks.numeraciones,
    buscarProductos: mocks.buscarProductos,
    buscarClientes: mocks.buscarClientes,
    crearCotizacion: mocks.crear,
    actualizarCotizacion: mocks.actualizar,
  },
}));
vi.mock(
  "../../components/ui/notificacion-flotante/notificacion-flotante",
  () => ({
    useAlertas: () => ({ error: mocks.error, exito: mocks.exito }),
    NotificacionFlotante: ({ mensaje }: { mensaje?: string }) => (
      <p role="alert">{mensaje}</p>
    ),
  }),
);
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({
  useImprimirAlEmitir: () => ({
    preparar: mocks.preparar,
    imprimir: mocks.imprimir,
  }),
}));
vi.mock("../../impresion/use-impresion", () => ({
  mensajeErrorImpresion: (problema: unknown) =>
    problema instanceof Error ? problema.message : "Error de impresión",
}));
vi.mock("../../impresion/servicio-impresion", () => ({
  documentoDeCotizacion: (cotizacion: Cotizacion) => ({
    cotizacionId: cotizacion.id,
  }),
}));
vi.mock("../../components/productos/use-alta-rapida-repuesto", () => ({
  useAltaRapidaRepuesto: () => ({ abrir: vi.fn(), dialogo: null }),
}));
vi.mock("../clientes-page/clientes-page", () => ({
  FormularioCliente: () => <div>Alta de cliente</div>,
}));
vi.mock("../../components/ui/confirmar-descarte-formulario", () => ({
  ConfirmarDescarteFormulario: ({
    accion,
    onSeguirEditando,
    onDescartar,
  }: {
    accion: string;
    onSeguirEditando: () => void;
    onDescartar: () => void;
  }) => (
    <div role="dialog" aria-label="Confirmar descarte">
      <span>{accion}</span>
      <button onClick={onSeguirEditando}>Seguir editando</button>
      <button onClick={onDescartar}>Descartar borrador</button>
    </div>
  ),
}));
vi.mock("./gestion-listado-vista", () => ({
  GestionListadoVista: ({
    cotizaciones,
    estadoVisible,
    editar,
    prepararDocumento,
  }: {
    cotizaciones: Cotizacion[];
    estadoVisible: (cotizacion: Cotizacion) => string;
    editar: (cotizacion: Cotizacion) => void;
    prepararDocumento: (
      cotizacion: Cotizacion,
      tipo: "BOLETA" | "FACTURA" | "NOTA_VENTA",
    ) => void;
  }) => (
    <div>
      {cotizaciones.map((cotizacion) => (
        <article key={cotizacion.id}>
          <span>
            {cotizacion.codigo} · {estadoVisible(cotizacion)}
          </span>
          <button onClick={() => editar(cotizacion)}>
            Editar {cotizacion.codigo}
          </button>
          <button onClick={() => prepararDocumento(cotizacion, "FACTURA")}>
            Convertir {cotizacion.codigo}
          </button>
        </article>
      ))}
    </div>
  ),
}));
vi.mock("./cotizacion-editor", () => ({
  CotizacionEditor: ({
    codigoPrevisualizado,
    clienteInicialNombre,
    editando,
    lineas,
    onAgregarServicio,
    onActualizarLinea,
    onObservacionChange,
    onCerrar,
    onGuardar,
    onAgregarCliente,
    onAgregarProductoReciente,
    onBusquedaProductoChange,
    onAgregarProducto,
    onCrearRepuesto,
    onTipoDocumentoBusquedaChange,
    onClienteBusquedaChange,
    onBuscarCliente,
    onKeyDownBusquedaCliente,
    onSeleccionarCliente,
    onLimpiarCliente,
    onVigenteHastaChange,
    onEliminarLinea,
  }: {
    codigoPrevisualizado: string | null;
    clienteInicialNombre: string | null;
    editando: boolean;
    lineas: unknown[];
    onAgregarServicio: () => void;
    onActualizarLinea: (
      indice: number,
      cambios: Record<string, unknown>,
    ) => void;
    onObservacionChange: (valor: string) => void;
    onCerrar: () => void;
    onGuardar: () => void;
    onAgregarCliente: () => void;
    onAgregarProductoReciente: (item: unknown) => void;
    onBusquedaProductoChange: (valor: string) => void;
    onAgregarProducto: (item: any) => void;
    onCrearRepuesto: () => void;
    onTipoDocumentoBusquedaChange: (tipo: "DNI" | "RUC" | "NOMBRE") => void;
    onClienteBusquedaChange: (valor: string) => void;
    onBuscarCliente: () => void;
    onKeyDownBusquedaCliente: (
      evento: React.KeyboardEvent<HTMLInputElement>,
    ) => void;
    onSeleccionarCliente: (item: ClienteRegistrado) => void;
    onLimpiarCliente: () => void;
    onVigenteHastaChange: (fecha: string) => void;
    onEliminarLinea: (indice: number) => void;
  }) => (
    <section aria-label="Editor de cotización">
      <span>{codigoPrevisualizado}</span>
      <span>{clienteInicialNombre}</span>
      <span>{editando ? "Edición" : "Nueva"}</span>
      <span>{lineas.length} líneas</span>
      <output data-testid="lineas-cotizacion">{JSON.stringify(lineas)}</output>
      <button onClick={onAgregarServicio}>Agregar servicio</button>
      <button
        onClick={() =>
          onActualizarLinea(0, {
            descripcion: "Diagnóstico",
            precioUnitario: "40",
            cantidad: "1",
          })
        }
      >
        Completar servicio
      </button>
      <button onClick={() => onActualizarLinea(0, { cantidad: "0" })}>
        Cantidad inválida
      </button>
      <button onClick={() => onEliminarLinea(0)}>Eliminar línea</button>
      <button onClick={() => onObservacionChange("Revisar frenos")}>
        Cambiar observación
      </button>
      <button onClick={() => onVigenteHastaChange("2000-01-01")}>
        Fecha de vigencia pasada
      </button>
      <button onClick={() => onVigenteHastaChange("2026-12-31")}>
        Fecha de vigencia futura
      </button>
      <button onClick={() => onTipoDocumentoBusquedaChange("RUC")}>
        Buscar por RUC
      </button>
      <button onClick={() => onTipoDocumentoBusquedaChange("NOMBRE")}>
        Buscar por nombre
      </button>
      <button onClick={() => onClienteBusquedaChange("123abc")}>
        Escribir documento
      </button>
      <button onClick={() => onClienteBusquedaChange("Ana")}>
        Escribir nombre
      </button>
      <button onClick={onBuscarCliente}>Buscar cliente</button>
      <button
        onClick={() =>
          onKeyDownBusquedaCliente({
            key: "Enter",
            preventDefault: vi.fn(),
          } as unknown as React.KeyboardEvent<HTMLInputElement>)
        }
      >
        Enter búsqueda cliente
      </button>
      <button onClick={() => onSeleccionarCliente({} as ClienteRegistrado)}>
        Seleccionar cliente
      </button>
      <button onClick={onLimpiarCliente}>Limpiar cliente</button>
      <button onClick={onAgregarCliente}>Agregar cliente</button>
      <button onClick={() => onBusquedaProductoChange("FILTRO")}>
        Buscar repuesto
      </button>
      <button
        onClick={() =>
          onAgregarProducto({
            presentacionId: "presentacion-1",
            nombre: "Filtro",
            codigo: "FILTRO",
            presentacion: "Unidad",
            afectacionIgv: "GRAVADO",
            precio: "10",
          })
        }
      >
        Agregar repuesto
      </button>
      <button
        onClick={() =>
          onAgregarProductoReciente({
            id: "presentacion-1",
            nombre: "Filtro",
            codigo: "FILTRO",
            detalle: "Unidad",
          })
        }
      >
        Agregar reciente
      </button>
      <button onClick={onCrearRepuesto}>Crear repuesto</button>
      <button onClick={onGuardar}>Guardar cotización</button>
      <button onClick={onCerrar}>Cerrar editor</button>
    </section>
  ),
}));

const cliente: ClienteRegistrado = {
  id: "cliente-1",
  tipoPersona: "NATURAL",
  tipoDocumento: "01",
  numeroDocumento: "12345678",
  nombres: "Ana",
  apellidoPaterno: "Pérez",
  apellidoMaterno: null,
  fechaNacimiento: null,
  razonSocial: null,
  nombreComercial: null,
  contactoNombre: null,
  correo: null,
  telefono: null,
  direccion: null,
  direccionEntrega: null,
  observacion: null,
};
const cotizacion: Cotizacion = {
  id: "cot-1",
  codigo: "COT-0001",
  fecha: "2026-11-20",
  vigenteHasta: "2026-12-05",
  estado: "BORRADOR",
  clienteId: cliente.id,
  clienteNombre: "Ana Pérez",
  observacion: "Revisión",
  aplicaIgv: true,
  ingresoId: null,
  detalles: [
    {
      tipo: "SERVICIO",
      descripcion: "Diagnóstico",
      cantidad: "1",
      precioUnitario: "40",
      descuento: "0",
      afectacionIgv: "GRAVADO",
    },
  ],
};

const renderPage = (puedeCrear = true) =>
  render(
    <AccionPrincipalProvider>
      <OrdenesCotizacionesPage modo="COTIZACIONES" puedeCrear={puedeCrear} />
    </AccionPrincipalProvider>,
  );

describe("OrdenesCotizacionesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1366,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 768,
    });
    mocks.listar.mockResolvedValue([cotizacion]);
    mocks.numeraciones.mockResolvedValue({
      COTIZACION: { codigo: "COT-0002", aplicaIgv: true },
    });
    mocks.buscarProductos.mockResolvedValue([]);
    mocks.buscarClientes.mockResolvedValue([cliente]);
    mocks.crear.mockResolvedValue(cotizacion);
    mocks.actualizar.mockResolvedValue({
      ...cotizacion,
      observacion: "Revisar frenos",
    });
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
  });

  it("carga el listado, refleja su estado y transfiere una cotización a una factura", async () => {
    const user = userEvent.setup();
    renderPage(false);
    expect(await screen.findByText("COT-0001 · INACTIVA")).toBeTruthy();
    expect(mocks.listar).toHaveBeenCalledWith("");
    expect(
      screen.queryByRole("button", { name: "Crear cotización" }),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Convertir COT-0001" }),
    );
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/nuevo/repuestos", {
      state: {
        cotizacion: expect.objectContaining({
          id: "cot-1",
          tipoComprobante: "FACTURA",
        }),
      },
    });
  });

  it("crea una cotización válida, la recarga e imprime su documento", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    expect(await screen.findByText("COT-0002")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(
      screen.getByRole("button", { name: "Completar servicio" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    await waitFor(() =>
      expect(mocks.crear).toHaveBeenCalledWith(
        expect.objectContaining({
          detalles: [
            expect.objectContaining({
              tipo: "SERVICIO",
              descripcion: "Diagnóstico",
              precioUnitario: "40",
            }),
          ],
        }),
      ),
    );
    expect(mocks.preparar).toHaveBeenCalledWith("TICKET");
    expect(mocks.imprimir).toHaveBeenCalledWith(expect.any(Function), {
      ticket: true,
    });
    expect(mocks.listar).toHaveBeenCalledTimes(2);
  });

  it("en celular emite la cotización sin imprimir y avisa que se imprime desde el listado", async () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 390,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 800,
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    expect(await screen.findByText("COT-0002")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(
      screen.getByRole("button", { name: "Completar servicio" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    await waitFor(() =>
      expect(mocks.exito).toHaveBeenCalledWith(
        "Cotización COT-0001 emitida. Puedes imprimirla desde el listado.",
      ),
    );
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(mocks.imprimir).not.toHaveBeenCalled();
  });

  it("pide confirmar al cerrar un borrador modificado y permite continuar o descartarlo", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await screen.findByText("COT-0002");
    await user.click(
      screen.getByRole("button", { name: "Cambiar observación" }),
    );
    await user.click(screen.getByRole("button", { name: "Cerrar editor" }));
    const dialog = screen.getByRole("dialog", { name: "Confirmar descarte" });
    expect(within(dialog).getByText("Descartar cotización")).toBeTruthy();
    await user.click(
      within(dialog).getByRole("button", { name: "Seguir editando" }),
    );
    expect(
      screen.getByRole("region", { name: "Editor de cotización" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar editor" }));
    await user.click(
      within(
        screen.getByRole("dialog", { name: "Confirmar descarte" }),
      ).getByRole("button", { name: "Descartar borrador" }),
    );
    expect(
      screen.queryByRole("region", { name: "Editor de cotización" }),
    ).toBeNull();
  });

  it("abre la edición con datos originales y persiste los cambios existentes", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Editar COT-0001" }),
    );
    expect(await screen.findByText("Edición")).toBeTruthy();
    expect(screen.getByText("Ana Pérez")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Cambiar observación" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    await waitFor(() =>
      expect(mocks.actualizar).toHaveBeenCalledWith(
        "cot-1",
        expect.objectContaining({
          observacion: "Revisar frenos",
          clienteId: "cliente-1",
        }),
      ),
    );
    expect(mocks.preparar).toHaveBeenCalledWith("TICKET");
  });

  it("normaliza detalles incompletos, tipos, afectación IGV y valores por defecto al editar", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValueOnce([
      {
        ...cotizacion,
        vigenteHasta: null,
        observacion: null,
        detalles: [
          {
            tipo: "SERVICIO",
            descripcion: "Diagnóstico",
            cantidad: null,
            precioUnitario: null,
            descuento: null,
            afectacionIgv: "EXONERADO",
          },
          {
            tipo: "PRODUCTO",
            descripcion: null,
            nombreVisible: null,
            cantidad: null,
            precioUnitario: null,
            descuento: null,
            afectacionIgv: "INAFECTO",
          },
          {
            tipo: "PRODUCTO",
            descripcion: "Filtro",
            nombreVisible: "Filtro premium",
            cantidad: "2",
            precioUnitario: "10",
            descuento: "1",
            afectacionIgv: "OTRO",
          },
        ],
      },
    ]);
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Editar COT-0001" }),
    );
    const lineas = JSON.parse(
      screen.getByTestId("lineas-cotizacion").textContent || "[]",
    );
    expect(lineas).toEqual([
      expect.objectContaining({
        tipo: "SERVICIO",
        nombreVisible: "Diagnóstico",
        cantidad: "1",
        precioUnitario: "0",
        descuento: "0",
        afectacionIgv: "EXONERADO",
      }),
      expect.objectContaining({
        tipo: "PRODUCTO",
        nombreVisible: "Repuesto",
        cantidad: "1",
        precioUnitario: "0",
        descuento: "0",
        afectacionIgv: "INAFECTO",
      }),
      expect.objectContaining({
        tipo: "PRODUCTO",
        nombreVisible: "Filtro premium",
        cantidad: "2",
        precioUnitario: "10",
        descuento: "1",
        afectacionIgv: "GRAVADO",
      }),
    ]);
  });

  it("muestra errores de serie e impresión sin persistir datos inválidos", async () => {
    const user = userEvent.setup();
    mocks.numeraciones.mockRejectedValueOnce(new Error("No hay serie"));
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "No se pudo consultar la serie de cotización.",
      ),
    );
    expect(mocks.crear).not.toHaveBeenCalled();
  });

  it("valida la vigencia y las líneas antes de guardar una cotización", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    expect(
      await screen.findByText(
        "Completa la descripción, cantidad y precio de cada servicio antes de guardar la cotización.",
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Completar servicio" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Fecha de vigencia pasada" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    expect(
      await screen.findByText(
        "La fecha de vigencia no puede ser anterior a la fecha de emisión.",
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Fecha de vigencia futura" }),
    );
    await user.click(screen.getByRole("button", { name: "Cantidad inválida" }));
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    expect(
      await screen.findByText(
        "Cada línea debe tener una cantidad mayor que 0.000 y hasta 3 decimales.",
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Completar servicio" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledTimes(1));
  });

  it("no guarda si falla la preparación de impresión y comunica fallos de persistencia", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(
      screen.getByRole("button", { name: "Completar servicio" }),
    );
    mocks.preparar.mockRejectedValueOnce(new Error("Impresora desconectada"));
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    expect(await screen.findByText("Impresora desconectada")).toBeTruthy();
    expect(mocks.crear).not.toHaveBeenCalled();
    mocks.crear.mockRejectedValueOnce("error remoto");
    await user.click(
      screen.getByRole("button", { name: "Guardar cotización" }),
    );
    expect(await screen.findByText("No se pudo guardar.")).toBeTruthy();
    expect(mocks.imprimir).not.toHaveBeenCalled();
  });

  it("ejecuta los controles de búsqueda de cliente y muestra el error de servicio", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await user.click(screen.getByRole("button", { name: "Buscar cliente" }));
    expect(
      await screen.findByText(
        "Ingresa al menos dos caracteres para buscar al cliente.",
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Buscar por nombre" }));
    await user.click(screen.getByRole("button", { name: "Escribir nombre" }));
    await user.click(screen.getByRole("button", { name: "Buscar cliente" }));
    await waitFor(() =>
      expect(mocks.buscarClientes).toHaveBeenCalledWith("Ana"),
    );
    await user.click(
      screen.getByRole("button", { name: "Enter búsqueda cliente" }),
    );
    await waitFor(() => expect(mocks.buscarClientes).toHaveBeenCalledTimes(2));
    mocks.buscarClientes.mockRejectedValueOnce("fallo sin detalle");
    await user.click(screen.getByRole("button", { name: "Buscar cliente" }));
    expect(
      await screen.findByText("No se pudo buscar el cliente."),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar cliente" }));
    expect(screen.getByText("Alta de cliente")).toBeTruthy();
  });

  it("limpia y cambia el cliente y prueba los accesos rápidos del catálogo", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Seleccionar cliente" }),
    );
    await user.click(screen.getByRole("button", { name: "Limpiar cliente" }));
    await user.click(
      screen.getByRole("button", { name: "Escribir documento" }),
    );
    await user.click(screen.getByRole("button", { name: "Buscar por RUC" }));
    await user.click(screen.getByRole("button", { name: "Buscar repuesto" }));
    await user.click(screen.getByRole("button", { name: "Agregar repuesto" }));
    await user.click(screen.getByRole("button", { name: "Agregar reciente" }));
    await user.click(screen.getByRole("button", { name: "Crear repuesto" }));
    await waitFor(() =>
      expect(mocks.buscarProductos).toHaveBeenCalledWith("FILTRO"),
    );
  });

  it("ignora el error de numeración que llega después de cerrar el borrador", async () => {
    const user = userEvent.setup();
    let rechazar!: (error: Error) => void;
    mocks.numeraciones.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rechazar = reject;
      }),
    );
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: "Crear cotización" }),
    );
    await user.click(screen.getByRole("button", { name: "Cerrar editor" }));
    rechazar(new Error("Respuesta tardía"));
    await waitFor(() => expect(mocks.numeraciones).toHaveBeenCalledOnce());
    expect(
      screen.queryByRole("region", { name: "Editor de cotización" }),
    ).toBeNull();
  });
});

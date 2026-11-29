import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { InicioPage } from "./inicio-page";

const { useSesionMock, useAlertasInicioMock, salirMock, viewportMock } = vi.hoisted(() => ({
  useSesionMock: vi.fn(),
  useAlertasInicioMock: vi.fn(),
  salirMock: vi.fn(),
  viewportMock: vi.fn(),
}));

vi.mock("../../hooks/use-sesion", () => ({ useSesion: useSesionMock }));
vi.mock("../../hooks/use-borradores-dialogos", () => ({ useBorradoresDialogos: vi.fn() }));
vi.mock("../../utilidades/use-viewport-profile", () => ({ useViewportProfile: viewportMock }));
vi.mock("./use-alertas-inicio", () => ({ useAlertasInicio: useAlertasInicioMock }));

vi.mock("../categorias-page/categorias-page", () => ({ CategoriasPage: () => <div>stub: CategoriasPage</div> }));
vi.mock("../marcas-page/marcas-page", () => ({ MarcasPage: () => <div>stub: MarcasPage</div> }));
vi.mock("../productos-page/productos-page", () => ({ ProductosPage: () => <div>stub: ProductosPage</div> }));
vi.mock("../compras-page/compras-page", () => ({ ComprasPage: () => <div>stub: ComprasPage</div> }));
vi.mock("../movimientos-stock-page/movimientos-stock-page", () => ({ MovimientosStockPage: () => <div>stub: MovimientosStockPage</div> }));
vi.mock("../nuevo-ingreso-page/nuevo-ingreso-page", () => ({ NuevoIngresoPage: () => <div>stub: NuevoIngresoPage</div> }));
vi.mock("../clientes-page/clientes-page", () => ({ ClientesPage: () => <div>stub: ClientesPage</div> }));
vi.mock("../proveedores-page/proveedores-page", () => ({ ProveedoresPage: () => <div>stub: ProveedoresPage</div> }));
vi.mock("../reportes-page/reportes-page", () => ({ ReportesPage: () => <div>stub: ReportesPage</div> }));
vi.mock("../reportes-page/reporte-ingresos-page", () => ({ ReporteIngresosPage: () => <div>stub: ReporteIngresosPage</div> }));
vi.mock("../dashboard-page/dashboard-page", () => ({ DashboardPage: () => <div>stub: DashboardPage</div> }));
vi.mock("../mototaxis-page/mototaxis-page", () => ({ MototaxisPage: () => <div>stub: MototaxisPage</div> }));
vi.mock("../inventario-mototaxis-page/inventario-mototaxis-page", () => ({ InventarioMototaxisPage: () => <div>stub: InventarioMototaxisPage</div> }));
vi.mock("../ventas-page/ventas-page", () => ({ VentasPage: (props: {
  tipoVenta: string; puedeCrear: boolean; puedeEmitirNotas: boolean; puedeAnular: boolean; puedeAplicarGarantia: boolean;
}) => <div>stub: VentasPage<span data-testid="ventas-permisos">{JSON.stringify(props)}</span></div> }));
vi.mock("../guias-remision-page/guias-remision-page", () => ({ GuiasRemisionPage: () => <div>stub: GuiasRemisionPage</div> }));
vi.mock("../ordenes-cotizaciones-page/ordenes-cotizaciones-page", () => ({ OrdenesCotizacionesPage: () => <div>stub: OrdenesCotizacionesPage</div> }));
vi.mock("../ordenes-servicio-page/ordenes-servicio-page", () => ({ OrdenesServicioPage: () => <div>stub: OrdenesServicioPage</div> }));
vi.mock("../conductores-page/conductores-page", () => ({ ConductoresPage: () => <div>stub: ConductoresPage</div> }));
vi.mock("../personal-page/personal-page", () => ({ PersonalPage: () => <div>stub: PersonalPage</div> }));
vi.mock("../finanzas-page/finanzas-page", () => ({ FinanzasPage: () => <div>stub: FinanzasPage</div> }));
vi.mock("../configuracion-series-page/configuracion-series-page", () => ({ ConfiguracionSeriesPage: () => <div>stub: ConfiguracionSeriesPage</div> }));

const permisosCompletos = [
  "INGRESOS.CREAR", "INGRESOS.LEER", "INVENTARIO.CREAR", "EGRESOS.LEER", "MOTOTAXIS.CREAR",
  "INVENTARIO.LEER", "MOTOTAXIS.LEER", "PERSONAS.LEER", "FINANZAS.LEER", "FINANZAS.ADMINISTRAR",
  "INVENTARIO.EDITAR", "INVENTARIO.ANULAR", "PERSONAS.CREAR", "PERSONAS.EDITAR", "FACTURACION.NOTAS_EMITIR",
  "FACTURACION.ANULAR", "MOTOTAXIS.EDITAR", "MOTOTAXIS.ANULAR",
];

function alertasVacias() {
  return {
    alertasStockBajo: [], hayMasAlertasStock: false, cargandoMasAlertasStock: false,
    cargarMasAlertasStock: vi.fn().mockResolvedValue(undefined), seriesFaltantes: [],
    cargandoAlertasStock: false, errorAlertasStock: "", cargarAlertasStock: vi.fn().mockResolvedValue(undefined),
    puedeLeerInventario: true, puedeVerAlertasIngresos: true, puedeAdministrarSeries: true,
    cantidadNotificaciones: 0,
  };
}

function renderInicio(ruta: string, perfil: { id: string; nombreCompleto: string; roles: string[]; permisos: string[] } | null = {
  id: "usuario-prueba", nombreCompleto: "Usuario Prueba", roles: ["Administrador"], permisos: permisosCompletos,
}, estadoInicial?: unknown) {
  useSesionMock.mockReturnValue({ perfil, salir: salirMock });
  function EstadoDeRuta() {
    const ubicacion = useLocation();
    return <span data-testid="estado-inicial">{JSON.stringify(ubicacion.state)}</span>;
  }
  return render(
    <AlertasProvider>
      <MemoryRouter initialEntries={[{ pathname: ruta, state: estadoInicial }]}><InicioPage /><EstadoDeRuta /></MemoryRouter>
    </AlertasProvider>,
  );
}

describe("InicioPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    viewportMock.mockReturnValue("laptop");
    useAlertasInicioMock.mockReturnValue(alertasVacias());
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    HTMLElement.prototype.scrollTo = vi.fn();
  });

  it.each([
    ["/inicio", "DashboardPage"],
    ["/configuracion/series", "ConfiguracionSeriesPage"],
    ["/mototaxis", "MototaxisPage"],
    ["/mototaxis/compras/nueva", "MototaxisPage"],
    ["/mototaxis/compras", "MototaxisPage"],
    ["/mototaxis/garantias", "MototaxisPage"],
    ["/mototaxis/movimientos", "MototaxisPage"],
    ["/inventario/mototaxis", "InventarioMototaxisPage"],
    ["/finanzas/cuentas", "FinanzasPage"],
    ["/clientes", "ClientesPage"],
    ["/personas/conductores", "ConductoresPage"],
    ["/personas/personal", "PersonalPage"],
    ["/personas/proveedores", "ProveedoresPage"],
    ["/ingresos/guias", "GuiasRemisionPage"],
    ["/ingresos/ordenes-servicio", "OrdenesServicioPage"],
    ["/ingresos/cotizaciones", "OrdenesCotizacionesPage"],
    ["/ingresos/ventas/repuestos", "VentasPage"],
    ["/ingresos/ventas/mototaxis", "VentasPage"],
    ["/ingresos/nuevo/repuestos", "NuevoIngresoPage"],
    ["/ingresos/nuevo/mototaxis", "NuevoIngresoPage"],
    ["/reportes/ingresos", "ReporteIngresosPage"],
    ["/reportes/inventario", "ReportesPage"],
    ["/egresos/compras/nueva", "ComprasPage"],
    ["/egresos/compras", "ComprasPage"],
    ["/inventario/movimientos-ajustes", "MovimientosStockPage"],
    ["/inventario/productos", "ProductosPage"],
    ["/inventario/marcas", "MarcasPage"],
    ["/inventario/categorias", "CategoriasPage"],
  ])("selecciona el módulo de %s", async (ruta, pagina) => {
    renderInicio(ruta);
    expect(await screen.findByText(`stub: ${pagina}`)).toBeTruthy();
  });

  it("usa el dashboard como ruta raíz y redirige una subruta de mototaxis desconocida", async () => {
    const raiz = renderInicio("/");
    expect(await screen.findByText("stub: DashboardPage")).toBeTruthy();
    raiz.unmount();

    renderInicio("/mototaxis/no-existe");
    expect(await screen.findByText("stub: InventarioMototaxisPage")).toBeTruthy();
  });

  it("vuelve al resumen desde la navegación lateral", async () => {
    const user = userEvent.setup();
    renderInicio("/inventario/productos");
    expect(await screen.findByText("stub: ProductosPage")).toBeTruthy();
    await user.click(screen.getByRole("link", { name: "Resumen" }));
    expect(await screen.findByText("stub: DashboardPage")).toBeTruthy();
    expect(screen.getByRole("main").classList.contains("is-dashboard")).toBe(true);
  });

  it("pasa solo permisos de lectura a ventas para no mostrar acciones de escritura", async () => {
    renderInicio("/ingresos/ventas/repuestos", {
      id: "consulta", nombreCompleto: "Consulta", roles: ["Vendedor"], permisos: ["INGRESOS.LEER"],
    });
    expect(await screen.findByText("stub: VentasPage")).toBeTruthy();
    expect(JSON.parse(screen.getByTestId("ventas-permisos").textContent ?? "{}")).toEqual({
      tipoVenta: "REPUESTOS", puedeCrear: false, puedeEmitirNotas: false, puedeAnular: false, puedeAplicarGarantia: false,
    });
  });

  it.each([
    ["/finanzas/cuentas", "FinanzasPage", ["FINANZAS.LEER"]],
    ["/mototaxis/garantias", "MototaxisPage", ["MOTOTAXIS.LEER"]],
    ["/mototaxis/compras", "MototaxisPage", ["MOTOTAXIS.LEER"]],
    ["/personas/conductores", "ConductoresPage", ["PERSONAS.LEER"]],
    ["/personas/personal", "PersonalPage", ["PERSONAS.LEER"]],
    ["/personas/proveedores", "ProveedoresPage", ["PERSONAS.LEER"]],
    ["/clientes", "ClientesPage", ["PERSONAS.LEER"]],
    ["/inventario/productos", "ProductosPage", ["INVENTARIO.LEER"]],
    ["/egresos/compras", "ComprasPage", ["INVENTARIO.LEER"]],
    ["/ingresos/guias", "GuiasRemisionPage", ["INGRESOS.LEER"]],
    ["/ingresos/ordenes-servicio", "OrdenesServicioPage", ["INGRESOS.LEER"]],
    ["/ingresos/cotizaciones", "OrdenesCotizacionesPage", ["INGRESOS.LEER"]],
    ["/ingresos/ventas/repuestos", "VentasPage", ["INGRESOS.LEER"]],
  ] as const)("mantiene accesible %s con permiso de lectura y sin permisos de escritura", async (ruta, pagina, permisos) => {
    renderInicio(ruta, { id: "lectura", nombreCompleto: "Consulta", roles: ["Consulta"], permisos: [...permisos] });
    expect(await screen.findByText(`stub: ${pagina}`)).toBeTruthy();
  });

  it("consume los datos de navegación al abrir la pantalla de inicio", async () => {
    renderInicio("/inicio", undefined, { datosInicio: { ventaId: "venta-1" } });
    expect(await screen.findByText("stub: DashboardPage")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("estado-inicial").textContent).toBe("null"));
  });

  it.each([
    ["tablet-landscape", true],
    ["tablet-portrait", false],
  ] as const)("mantiene el aside contraído según el perfil %s", async (perfilViewport, contraido) => {
    viewportMock.mockReturnValue(perfilViewport);
    renderInicio("/inventario/productos");
    expect(await screen.findByText("stub: ProductosPage")).toBeTruthy();
    expect(screen.getByRole("main").classList.contains("is-collapsed")).toBe(contraido);
  });

  it("abre el menú móvil y lo cierra desde la capa de navegación", async () => {
    const user = userEvent.setup();
    viewportMock.mockReturnValue("mobile");
    renderInicio("/inicio");
    expect(await screen.findByText("stub: DashboardPage")).toBeTruthy();
    const principal = screen.getByRole("main");
    expect(principal.classList.contains("menu-open")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Abrir menú" }));
    expect(principal.classList.contains("menu-open")).toBe(true);
    const cerrarMenu = screen.getAllByRole("button", { name: "Cerrar menú" })[0];
    await user.click(cerrarMenu);
    expect(principal.classList.contains("menu-open")).toBe(false);
  });

  it("explica una sesión pendiente y bloquea una sección sin permisos", async () => {
    const user = userEvent.setup();
    const pendiente = renderInicio("/inventario/productos", null);
    expect(screen.getByRole("status").textContent).toContain("Validando tu sesión");
    pendiente.unmount();

    renderInicio("/inventario/productos", { id: "sin-inventario", nombreCompleto: "Operador", roles: ["Operador"], permisos: [] });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Acceso no disponible" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver al resumen" }));
    expect(await screen.findByText("stub: DashboardPage")).toBeTruthy();
  });

  it("limpia el estado de navegación inicial y cierra el diálogo de sesión o sale", async () => {
    const user = userEvent.setup();
    const salir = vi.fn().mockResolvedValue(undefined);
    salirMock.mockImplementation(salir);
    renderInicio("/inicio");

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(screen.getByRole("heading", { name: "¿Cerrar sesión?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("heading", { name: "¿Cerrar sesión?" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    await user.click(screen.getByRole("button", { name: "Seguir aquí" }));
    expect(screen.queryByRole("heading", { name: "¿Cerrar sesión?" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    const cerrarSesionButtons = screen.getAllByRole("button", { name: "Cerrar sesión" });
    await user.click(cerrarSesionButtons[cerrarSesionButtons.length - 1]);
    await waitFor(() => expect(salir).toHaveBeenCalledOnce());
  });
});

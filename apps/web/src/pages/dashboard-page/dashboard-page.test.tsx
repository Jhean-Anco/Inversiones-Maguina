import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "./dashboard-page";

const mocks = vi.hoisted(() => ({ datos: null as any, argumentos: [] as unknown[] }));

vi.mock("./use-dashboard-datos", () => ({ useDashboardDatos: (...args: unknown[]) => { mocks.argumentos = args; return mocks.datos; } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ titulo, mensaje, accion }: { titulo?: string; mensaje: string; accion?: { etiqueta: string; ejecutar: () => void } }) => <div role="alert"><strong>{titulo}</strong>{mensaje}{accion && <button onClick={accion.ejecutar}>{accion.etiqueta}</button>}</div> }));
vi.mock("./dashboard-indicadores", () => ({ IndicadoresClave: ({ mostrarIngresos, mostrarFinanzas, mostrarMargen }: { mostrarIngresos: boolean; mostrarFinanzas: boolean; mostrarMargen: boolean }) => <div data-testid="indicadores">{String(mostrarIngresos)}:{String(mostrarFinanzas)}:{String(mostrarMargen)}</div> }));
vi.mock("./dashboard-comparativas", () => ({ ParetoArticulosChart: () => <div data-testid="pareto" />, RitmoChart: () => <div data-testid="ritmo" />, VariacionPorTipoChart: () => <div data-testid="variacion" /> }));
vi.mock("./dashboard-composicion", () => ({ CascadaCajaChart: ({ nota }: { nota?: string }) => <div data-testid="cascada">{nota}</div>, IngresosEgresosChart: () => <div data-testid="ingresos-egresos" />, MapaVentasChart: () => <div data-testid="mapa-ventas" />, MediosPagoChart: () => <div data-testid="medios-pago" />, MezclaVentasChart: () => <div data-testid="mezcla" /> }));
vi.mock("./dashboard-horarios", () => ({ MapaCalorHorarios: () => <div data-testid="horarios" /> }));

function datosBase(overrides: Record<string, unknown> = {}) {
  return {
    resumen: { periodo: "MES" }, cargando: false, error: "", reporte: { listo: true, error: "", cargando: false, mediosListos: true },
    indicadores: { ingresos: 500, ticket: 50, saldo: 400, margen: 20, mostrarMargen: true, mostrarSaldo: true },
    ritmo: { puntos: [] }, cascada: { datos: {}, variasMonedas: true, moneda: "PEN" }, ingresosEgresos: { meses: [], moneda: "PEN" },
    horarios: [], periodo: "MES", comparar: "ANTERIOR", variacionConceptos: [], mezclaVentas: [], mediosPago: [],
    pareto: [{ nombre: "Filtro", importe: 100 }], mapaVentas: [{ nombre: "Repuestos", valor: 100 }], hayFallos: false, reintentar: vi.fn(),
    ...overrides,
  };
}

describe("DashboardPage", () => {
  beforeEach(() => { mocks.datos = datosBase(); mocks.argumentos = []; });

  it("renderiza todos los bloques disponibles, comparativas y avisos de error", () => {
    mocks.datos = datosBase({ error: "No se pudo leer el resumen", reporte: { listo: true, error: "Falló la actividad", cargando: true, mediosListos: true } });
    render(<DashboardPage nombre="Ana" rol="ADMIN" permisos={["dashboard"]} />);

    const avisos = screen.getAllByRole("alert");
    expect(avisos[0].textContent).toContain("No se pudo leer el resumen");
    expect(avisos[1].textContent).toContain("No se pudo cargar la actividad");
    for (const id of ["indicadores", "ritmo", "cascada", "variacion", "mezcla", "pareto", "mapa-ventas", "ingresos-egresos", "horarios"]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    expect(screen.getByTestId("medios-pago")).toBeTruthy();
    expect(screen.getByText(/Se muestra la moneda PEN/)).toBeTruthy();
  });

  it("respeta permisos de ingresos, muestra actividad en carga y resumen parcial", () => {
    mocks.datos = datosBase({ reporte: { listo: false, error: "", cargando: true, mediosListos: false }, hayFallos: true });
    render(<DashboardPage nombre="Ana" rol="CAJA" puedeVerIngresos={false} permisos={["finanzas"]} />);

    expect(mocks.argumentos).toEqual([false, ["finanzas"]]);
    expect(screen.getByText("Tu usuario no tiene permiso para consultar los reportes de ventas.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Resumen incompleto");
    expect(screen.queryByTestId("variacion")).toBeNull();
    expect(screen.queryByTestId("mezcla")).toBeNull();
    expect(screen.queryByTestId("medios-pago")).toBeNull();
    expect(screen.getByTestId("indicadores").textContent).toBe("false:true:true");
  });

  it("muestra estado de carga global y omite el gráfico cuando faltan datos", () => {
    mocks.datos = datosBase({ resumen: null, cargando: true, ritmo: null, cascada: null, ingresosEgresos: null, horarios: null, pareto: [], mapaVentas: [] });
    render(<DashboardPage nombre="Ana" rol="ADMIN" />);

    expect(screen.getByRole("status").textContent).toContain("Preparando el panel del negocio");
    expect(screen.queryByTestId("indicadores")).toBeNull();
    expect(screen.queryByTestId("pareto")).toBeNull();
  });

  it("muestra la carga de ventas sin inventar gráficos cuando la consulta sigue pendiente", () => {
    mocks.datos = datosBase({ reporte: { listo: false, error: "", cargando: true, mediosListos: false }, hayFallos: false });
    render(<DashboardPage nombre="Ana" rol="ADMIN" />);

    expect(screen.getByText("Cargando actividad de ventas...")).toBeTruthy();
    expect(screen.queryByTestId("variacion")).toBeNull();
  });
});

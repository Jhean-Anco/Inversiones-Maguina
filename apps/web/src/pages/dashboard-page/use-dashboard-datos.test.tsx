import { act, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import { servicioDashboard } from "../../services/dashboard.service";
import { servicioFinanzas } from "../../services/finanzas.service";
import { servicioReportes } from "../../services/reportes.service";
import { useDashboardDatos } from "./use-dashboard-datos";

vi.mock("../../services/dashboard.service", () => ({ servicioDashboard: { resumen: vi.fn() } }));
vi.mock("../../services/finanzas.service", () => ({
  servicioFinanzas: { flujo: vi.fn(), composicion: vi.fn() },
}));
vi.mock("../../services/reportes.service", () => ({
  servicioReportes: {
    ingresosDashboard: vi.fn(), rentabilidad: vi.fn(), articulos: vi.fn(), horarios: vi.fn(),
  },
}));

const resumen = { generadoPara: "2026-11-27", ventasHoy: { operaciones: 2, total: "100.00" } };
const porDia = {
  rango: { desde: "2025-01-01", hasta: "2026-11-27" },
  flujoPorComprobante: [{ fecha: "2026-11-27", tipoComprobante: "BOLETA" as const, ventas: 1, total: "100.00" }],
  flujoPorConcepto: [{ fecha: "2026-11-27", tipo: "PRODUCTO" as const, total: "100.00" }],
  flujoPorNotaDebito: [],
  flujoPorAdelanto: [],
};
const rentabilidad = {
  rango: { desde: "2026-11-01", hasta: "2026-11-27" },
  filas: [{ tipo: "PRODUCTO" as const, categoria: "Filtros", venta: "100", ventaConCosto: "100", costo: "60" }],
};
const composicion = {
  desde: "2026-11-01", hasta: "2026-11-27", monedas: ["PEN" as const],
  items: [
    { moneda: "PEN" as const, sentido: "INGRESO" as const, concepto: "COBRANZA", importe: "100" },
    { moneda: "PEN" as const, sentido: "EGRESO" as const, concepto: "COMPRA_REPUESTOS", importe: "20" },
  ],
};

function wrapper({ children }: { children: React.ReactNode }) {
  return <MemoryRouter initialEntries={["/inicio"]}>{children}</MemoryRouter>;
}

function diferida<T>() {
  let resolver!: (valor: T) => void;
  const promesa = new Promise<T>((resolve) => { resolver = resolve; });
  return { promesa, resolver };
}

describe("useDashboardDatos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
    vi.mocked(servicioDashboard.resumen).mockResolvedValue(resumen);
    vi.mocked(servicioReportes.ingresosDashboard).mockResolvedValue({
      mes: { porMedioPago: [{ medioPago: "TARJETA_CREDITO", ventas: 1, total: "100" }, { medioPago: "EFECTIVO", ventas: 1, total: "0" }] },
      anual: porDia,
    });
    vi.mocked(servicioReportes.rentabilidad).mockResolvedValue(rentabilidad);
    vi.mocked(servicioReportes.articulos).mockResolvedValue({
      rango: rentabilidad.rango, totalVentas: "100",
      articulos: [{ descripcion: "Filtro de aceite", tipo: "PRODUCTO", cantidad: "1", total: "100" }],
    });
    vi.mocked(servicioReportes.horarios).mockResolvedValue({
      rango: rentabilidad.rango, ventasVigentes: 1, ventasConsideradas: 1,
      celdas: [{ dia: 5, hora: 10, operaciones: 1, total: "100" }],
    });
    vi.mocked(servicioFinanzas.flujo).mockResolvedValue({
      periodo: "MES", desde: "2026-01-01", hasta: "2026-11-27", monedas: ["PEN"],
      items: [{ moneda: "PEN", fecha: "2026-11-27", ingresos: "100", egresos: "20", neto: "80" }],
    });
    vi.mocked(servicioFinanzas.composicion).mockResolvedValue(composicion);
  });

  it("carga y deriva el resumen, ventas, costos, caja, medios y horarios", async () => {
    const { result } = renderHook(() => useDashboardDatos(true, ["FINANZAS.LEER", "INVENTARIO.LEER"]), { wrapper });

    await waitFor(() => expect(result.current.reporte.listo).toBe(true));
    await waitFor(() => expect(result.current.resumen).toEqual(resumen));
    expect(result.current.cargando).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.puedeVerFinanzas).toBe(true);
    expect(result.current.puedeVerCostos).toBe(true);
    expect(result.current.indicadores.mostrarMargen).toBe(true);
    expect(result.current.indicadores.mostrarSaldo).toBe(true);
    expect(result.current.mediosPago).toEqual([{ nombre: "Tarjeta Credito", importe: 100 }]);
    expect(result.current.pareto[0]?.nombre).toBe("Filtro de aceite");
    expect(result.current.mapaVentas[0]?.nombre).toBe("Filtros");
    expect(result.current.cascada?.datos.saldoNeto).toBe(80);
    expect(result.current.ingresosEgresos?.moneda).toBe("PEN");
    expect(result.current.horarios?.ventasConsideradas).toBe(1);
    expect(servicioReportes.rentabilidad).toHaveBeenCalledTimes(2);
    expect(servicioFinanzas.composicion).toHaveBeenCalledTimes(2);
  });

  it("omite reportes y finanzas cuando el usuario no tiene esos permisos", async () => {
    const { result } = renderHook(() => useDashboardDatos(false, []), { wrapper });

    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.resumen).toEqual(resumen);
    expect(result.current.reporte).toEqual({ cargando: false, error: "", listo: false, mediosListos: false });
    expect(result.current.puedeVerFinanzas).toBe(false);
    expect(result.current.puedeVerCostos).toBe(false);
    expect(result.current.mediosPago).toEqual([]);
    expect(servicioReportes.ingresosDashboard).not.toHaveBeenCalled();
    expect(servicioFinanzas.flujo).not.toHaveBeenCalled();
    expect(servicioFinanzas.composicion).not.toHaveBeenCalled();
  });

  it("usa los datos iniciales de navegación sin volver a pedir el resumen", async () => {
    const statefulWrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={[{ pathname: "/inicio", state: { datosInicio: { resumen, errorResumen: "Aviso inicial" } } }]}>{children}</MemoryRouter>
    );
    const { result } = renderHook(() => useDashboardDatos(false, []), { wrapper: statefulWrapper });

    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.resumen).toEqual(resumen);
    expect(result.current.error).toBe("Aviso inicial");
    expect(servicioDashboard.resumen).not.toHaveBeenCalled();
  });

  it("conserva cada error de forma independiente y reintenta los bloques", async () => {
    vi.mocked(servicioDashboard.resumen).mockRejectedValue(new ErrorApi("Expirada", 401));
    vi.mocked(servicioReportes.ingresosDashboard).mockRejectedValue(new Error("Red no disponible"));
    vi.mocked(servicioReportes.rentabilidad).mockRejectedValue(new Error("Rentabilidad"));
    vi.mocked(servicioReportes.articulos).mockRejectedValue("falla sin Error");
    vi.mocked(servicioReportes.horarios).mockRejectedValue(new Error("Horarios"));
    vi.mocked(servicioFinanzas.flujo).mockRejectedValue(new Error("Flujo"));
    vi.mocked(servicioFinanzas.composicion).mockRejectedValue(new Error("Caja"));
    const { result } = renderHook(() => useDashboardDatos(true, ["FINANZAS.LEER"]), { wrapper });

    await waitFor(() => expect(result.current.reporte.error).toBe("Red no disponible"));
    await waitFor(() => expect(result.current.error).toContain("sesión venció"));
    await waitFor(() => expect(result.current.hayFallos).toBe(true));
    expect(result.current.reporte.listo).toBe(false);
    expect(result.current.reporte.mediosListos).toBe(false);
    expect(result.current.indicadores.mostrarMargen).toBe(false);
    expect(result.current.indicadores.mostrarSaldo).toBe(false);
    expect(result.current.pareto).toEqual([]);
    expect(result.current.mapaVentas).toEqual([]);
    expect(result.current.cascada).toBeNull();
    expect(result.current.ingresosEgresos).toBeNull();
    expect(result.current.horarios).toBeNull();

    result.current.reintentar();
    await waitFor(() => expect(servicioReportes.ingresosDashboard).toHaveBeenCalledTimes(2));
    expect(servicioFinanzas.flujo).toHaveBeenCalledTimes(2);
    expect(servicioDashboard.resumen).toHaveBeenCalledOnce();
  });

  it("descarta resultados de todos los bloques si se desmonta antes de completar las consultas", async () => {
    const resumenPendiente = diferida<Awaited<ReturnType<typeof servicioDashboard.resumen>>>();
    const ingresosPendientes = diferida<Awaited<ReturnType<typeof servicioReportes.ingresosDashboard>>>();
    const rentabilidadActual = diferida<Awaited<ReturnType<typeof servicioReportes.rentabilidad>>>();
    const rentabilidadAnterior = diferida<Awaited<ReturnType<typeof servicioReportes.rentabilidad>>>();
    const articulosPendientes = diferida<Awaited<ReturnType<typeof servicioReportes.articulos>>>();
    const horariosPendientes = diferida<Awaited<ReturnType<typeof servicioReportes.horarios>>>();
    const flujoPendiente = diferida<Awaited<ReturnType<typeof servicioFinanzas.flujo>>>();
    const composicionActual = diferida<Awaited<ReturnType<typeof servicioFinanzas.composicion>>>();
    const composicionAnterior = diferida<Awaited<ReturnType<typeof servicioFinanzas.composicion>>>();
    vi.mocked(servicioDashboard.resumen).mockReturnValue(resumenPendiente.promesa);
    vi.mocked(servicioReportes.ingresosDashboard).mockReturnValue(ingresosPendientes.promesa);
    vi.mocked(servicioReportes.rentabilidad).mockReturnValueOnce(rentabilidadActual.promesa).mockReturnValueOnce(rentabilidadAnterior.promesa);
    vi.mocked(servicioReportes.articulos).mockReturnValue(articulosPendientes.promesa);
    vi.mocked(servicioReportes.horarios).mockReturnValue(horariosPendientes.promesa);
    vi.mocked(servicioFinanzas.flujo).mockReturnValue(flujoPendiente.promesa);
    vi.mocked(servicioFinanzas.composicion).mockReturnValueOnce(composicionActual.promesa).mockReturnValueOnce(composicionAnterior.promesa);

    const vista = renderHook(() => useDashboardDatos(true, ["FINANZAS.LEER", "INVENTARIO.LEER"]), { wrapper });
    await waitFor(() => {
      expect(servicioDashboard.resumen).toHaveBeenCalledOnce();
      expect(servicioReportes.rentabilidad).toHaveBeenCalledTimes(2);
      expect(servicioFinanzas.composicion).toHaveBeenCalledTimes(2);
    });
    vista.unmount();

    await act(async () => {
      resumenPendiente.resolver(resumen);
      ingresosPendientes.resolver({ mes: { porMedioPago: [] }, anual: porDia });
      rentabilidadActual.resolver(rentabilidad);
      rentabilidadAnterior.resolver(rentabilidad);
      articulosPendientes.resolver({ rango: rentabilidad.rango, totalVentas: "0", articulos: [] });
      horariosPendientes.resolver({ rango: rentabilidad.rango, ventasVigentes: 0, ventasConsideradas: 0, celdas: [] });
      flujoPendiente.resolver({ periodo: "MES", desde: "2026-01-01", hasta: "2026-11-27", monedas: [], items: [] });
      composicionActual.resolver(composicion);
      composicionAnterior.resolver(composicion);
      await Promise.all([resumenPendiente.promesa, ingresosPendientes.promesa, rentabilidadActual.promesa, rentabilidadAnterior.promesa, articulosPendientes.promesa, horariosPendientes.promesa, flujoPendiente.promesa, composicionActual.promesa, composicionAnterior.promesa]);
    });
  });
});

  it("falls back to the first currency and PEN when dashboard currency lists omit PEN or are empty", async () => {
    const usd = { ...composicion, monedas: ["USD"], items: [{ moneda: "USD", sentido: "INGRESO", concepto: "COBRANZA", importe: "15" }] } as unknown as typeof composicion;
    vi.mocked(servicioFinanzas.composicion).mockResolvedValue(usd);
    vi.mocked(servicioFinanzas.flujo).mockResolvedValue({ periodo: "MES", desde: "2026-01-01", hasta: "2026-11-27", monedas: [], items: [] });
    const { result } = renderHook(() => useDashboardDatos(true, ["FINANZAS.LEER"]), { wrapper });

    await waitFor(() => expect(result.current.cascada).not.toBeNull());
    await waitFor(() => expect(result.current.ingresosEgresos).not.toBeNull());
    expect(result.current.cascada?.moneda).toBe("USD");
    expect(result.current.cascada?.variasMonedas).toBe(false);
    expect(result.current.ingresosEgresos?.moneda).toBe("PEN");
  });

describe("permisos y errores tardíos de useDashboardDatos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  });

  it("reconoce el permiso de lectura de mototaxis como acceso a costos", async () => {
    vi.mocked(servicioDashboard.resumen).mockResolvedValue(resumen);
    const { result } = renderHook(() => useDashboardDatos(false, ["MOTOTAXIS.LEER"]), { wrapper });
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.puedeVerCostos).toBe(true);
    expect(result.current.indicadores.mostrarMargen).toBe(false);
  });

  it("ignora los rechazos de todos los bloques después del desmontaje", async () => {
    vi.mocked(servicioDashboard.resumen).mockRejectedValue("offline");
    vi.mocked(servicioReportes.ingresosDashboard).mockRejectedValue("offline");
    vi.mocked(servicioReportes.rentabilidad).mockRejectedValue("offline");
    vi.mocked(servicioReportes.articulos).mockRejectedValue("offline");
    vi.mocked(servicioReportes.horarios).mockRejectedValue("offline");
    vi.mocked(servicioFinanzas.flujo).mockRejectedValue("offline");
    vi.mocked(servicioFinanzas.composicion).mockRejectedValue("offline");
    const vista = renderHook(() => useDashboardDatos(true, ["FINANZAS.LEER"]), { wrapper });
    vista.unmount();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  });
});

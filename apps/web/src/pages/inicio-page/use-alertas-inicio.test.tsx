import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAlertasInicio } from "./use-alertas-inicio";

const mocks = vi.hoisted(() => ({ alertasStockBajo: vi.fn(), numeraciones: vi.fn() }));
vi.mock("../../services/inventario/productos.service", () => ({ servicioProductos: { alertasStockBajo: mocks.alertasStockBajo } }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { numeraciones: mocks.numeraciones } }));

const alertas = (items: Array<{ id: string }>, pagina: number, hayMas: boolean, total = items.length) => ({ items, pagina, hayMas, total });
const permisos = ["INVENTARIO.LEER", "INGRESOS.LEER", "FINANZAS.ADMINISTRAR"];

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("alertas de inicio", () => {
  beforeEach(() => vi.resetAllMocks());

  it("omite consultas cuando el perfil no tiene permisos de inventario ni ingresos", async () => {
    const { result } = renderHook(() => useAlertasInicio([]));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    expect(result.current.puedeLeerInventario).toBe(false);
    expect(result.current.puedeVerAlertasIngresos).toBe(false);
    expect(result.current.puedeAdministrarSeries).toBe(false);
    expect(mocks.alertasStockBajo).not.toHaveBeenCalled();
    expect(mocks.numeraciones).not.toHaveBeenCalled();
  });

  it("consulta solo las series cuando el permiso de ingresos permite crear ventas", async () => {
    mocks.numeraciones.mockResolvedValue({ BOLETA: { codigo: "B001" }, FACTURA: { codigo: "F001" }, NOTA_VENTA: { codigo: "NV01" }, ORDEN_SERVICIO: { codigo: "OS01" }, COTIZACION: { codigo: "COT01" }, GUIA_REMITENTE: { codigo: "GR01" } });
    const { result } = renderHook(() => useAlertasInicio(["INGRESOS.CREAR"]));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    expect(result.current.puedeVerAlertasIngresos).toBe(true);
    expect(result.current.puedeLeerInventario).toBe(false);
    expect(result.current.seriesFaltantes).toEqual([]);
    expect(mocks.alertasStockBajo).not.toHaveBeenCalled();
    await act(async () => { await result.current.cargarMasAlertasStock(); });
    expect(mocks.alertasStockBajo).not.toHaveBeenCalled();
  });

  it("combina alertas de stock y series faltantes, y pagina sin duplicar productos", async () => {
    mocks.alertasStockBajo.mockResolvedValueOnce(alertas([{ id: "a" }], 1, true, 3))
      .mockResolvedValueOnce(alertas([{ id: "a" }, { id: "b" }], 2, false, 2));
    mocks.numeraciones.mockResolvedValue({ BOLETA: { codigo: "B001" }, FACTURA: null, NOTA_VENTA: null, ORDEN_SERVICIO: null, COTIZACION: { codigo: "COT1" }, GUIA_REMITENTE: null });
    const { result } = renderHook(() => useAlertasInicio(permisos));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    expect(result.current.alertasStockBajo).toHaveLength(1);
    expect(result.current.totalAlertasStock).toBe(3);
    expect(result.current.hayMasAlertasStock).toBe(true);
    expect(result.current.seriesFaltantes.map((serie) => serie.tipo)).toEqual(["FACTURA", "NOTA_VENTA", "ORDEN_SERVICIO", "GUIA_REMITENTE"]);
    expect(result.current.cantidadNotificaciones).toBe(7);

    await act(async () => { await result.current.cargarMasAlertasStock(); });
    expect(mocks.alertasStockBajo).toHaveBeenLastCalledWith(2, 20);
    expect(result.current.alertasStockBajo.map((item) => item.id)).toEqual(["a", "b"]);
    expect(result.current.totalAlertasStock).toBe(2);
    expect(result.current.hayMasAlertasStock).toBe(false);
    await act(async () => { await result.current.cargarMasAlertasStock(); });
    expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(2);
  });

  it("expone errores independientes de inventario y numeración", async () => {
    mocks.alertasStockBajo.mockRejectedValueOnce(new Error("stock"));
    mocks.numeraciones.mockRejectedValueOnce(new Error("series"));
    const { result } = renderHook(() => useAlertasInicio(permisos));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    expect(result.current.errorAlertasStock).toContain("No se pudieron actualizar las alertas de inventario.");
    expect(result.current.errorAlertasStock).toContain("No se pudieron actualizar las series de documentos.");
    expect(result.current.seriesFaltantes).toEqual([]);
  });

  it("conserva la respuesta más reciente si una consulta anterior termina después", async () => {
    let resolverPrimera!: (valor: ReturnType<typeof alertas>) => void;
    mocks.alertasStockBajo.mockImplementationOnce(() => new Promise((resolve) => { resolverPrimera = resolve; }))
      .mockResolvedValueOnce(alertas([{ id: "actual" }], 1, false));
    mocks.numeraciones.mockResolvedValue({});
    const { result } = renderHook(() => useAlertasInicio(["INVENTARIO.LEER"]));
    act(() => { void result.current.cargarAlertasStock(); });
    await waitFor(() => expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.alertasStockBajo[0]?.id).toBe("actual"));
    await act(async () => { resolverPrimera(alertas([{ id: "obsoleta" }], 1, false)); });
    expect(result.current.alertasStockBajo[0]?.id).toBe("actual");
  });

  it("reinicia el indicador al fallar una carga de página adicional", async () => {
    mocks.alertasStockBajo.mockResolvedValueOnce(alertas([{ id: "a" }], 1, true))
      .mockRejectedValueOnce(new Error("sin red"));
    mocks.numeraciones.mockResolvedValue({});
    const { result } = renderHook(() => useAlertasInicio(["INVENTARIO.LEER"]));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    await act(async () => { await result.current.cargarMasAlertasStock(); });
    expect(result.current.cargandoMasAlertasStock).toBe(false);
    expect(result.current.errorAlertasStock).toBe("No se pudieron cargar más alertas de inventario.");
  });

  it("ignora la paginacion repetida y conserva el total si la pagina lo omite", async () => {
    let resolver!: (valor: ReturnType<typeof alertas>) => void;
    mocks.alertasStockBajo.mockResolvedValueOnce(alertas([{ id: "a" }], 1, true, 5))
      .mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
    mocks.numeraciones.mockResolvedValue(null);
    const { result } = renderHook(() => useAlertasInicio(["INVENTARIO.LEER", "INGRESOS.LEER"]));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    expect(result.current.errorAlertasStock).toContain("No se pudieron actualizar las series");
    let carga!: Promise<void>;
    act(() => { carga = result.current.cargarMasAlertasStock(); });
    await waitFor(() => expect(result.current.cargandoMasAlertasStock).toBe(true));
    await act(async () => { await result.current.cargarMasAlertasStock(); });
    expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(2);
    await act(async () => { resolver({ items: [{ id: "b" }], pagina: 2, hayMas: false } as ReturnType<typeof alertas>); await carga; });
    expect(result.current.alertasStockBajo.map((item) => item.id)).toEqual(["a", "b"]);
    expect(result.current.totalAlertasStock).toBe(5);
    expect(result.current.hayMasAlertasStock).toBe(false);
  });

  it("descarta una página adicional que termina después de una recarga nueva", async () => {
    let resolver!: (valor: ReturnType<typeof alertas>) => void;
    mocks.alertasStockBajo.mockResolvedValueOnce(alertas([{ id: "inicial" }], 1, true))
      .mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }))
      .mockResolvedValueOnce(alertas([{ id: "actualizada" }], 1, true));
    mocks.numeraciones.mockResolvedValue({});
    const { result } = renderHook(() => useAlertasInicio(["INVENTARIO.LEER"]));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    let carga!: Promise<void>;
    act(() => { carga = result.current.cargarMasAlertasStock(); });
    await waitFor(() => expect(result.current.cargandoMasAlertasStock).toBe(true));
    await act(async () => { await result.current.cargarAlertasStock(); });
    await act(async () => { resolver(alertas([{ id: "obsoleta" }], 2, false)); await carga; });
    expect(result.current.alertasStockBajo.map((item) => item.id)).toEqual(["actualizada"]);
    expect(result.current.cargandoMasAlertasStock).toBe(false);
  });

  it("no presenta el error de una página adicional obsoleta", async () => {
    let rechazar!: (problema: Error) => void;
    mocks.alertasStockBajo.mockResolvedValueOnce(alertas([{ id: "inicial" }], 1, true))
      .mockReturnValueOnce(new Promise((_, reject) => { rechazar = reject; }))
      .mockResolvedValueOnce(alertas([{ id: "actualizada" }], 1, false));
    mocks.numeraciones.mockResolvedValue({});
    const { result } = renderHook(() => useAlertasInicio(["INVENTARIO.LEER"]));
    await waitFor(() => expect(result.current.cargandoAlertasStock).toBe(false));
    let carga!: Promise<void>;
    act(() => { carga = result.current.cargarMasAlertasStock(); });
    await waitFor(() => expect(result.current.cargandoMasAlertasStock).toBe(true));
    await act(async () => { await result.current.cargarAlertasStock(); });
    await act(async () => { rechazar(new Error("fallo obsoleto")); await carga; });
    expect(result.current.errorAlertasStock).toBe("");
    expect(result.current.alertasStockBajo.map((item) => item.id)).toEqual(["actualizada"]);
  });

  it("recarga por intervalo y solo al volver a una pestaña visible", async () => {
    vi.useFakeTimers();
    mocks.alertasStockBajo.mockResolvedValue(alertas([], 1, false));
    mocks.numeraciones.mockResolvedValue({});
    const anterior = Object.getOwnPropertyDescriptor(document, "visibilityState");
    const { unmount } = renderHook(() => useAlertasInicio(["INVENTARIO.LEER"]));
    try {
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(1);
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
      expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(1);
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(2);
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
      expect(mocks.alertasStockBajo).toHaveBeenCalledTimes(3);
    } finally {
      unmount();
      if (anterior) Object.defineProperty(document, "visibilityState", anterior);
      else Reflect.deleteProperty(document, "visibilityState");
    }
  });

});

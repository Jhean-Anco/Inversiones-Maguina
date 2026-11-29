import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import type { Cotizacion } from "../../services/ingresos.service";
import { useGestionListado } from "./use-gestion-listado";

const mocks = vi.hoisted(() => ({ listarCotizaciones: vi.fn(), navegar: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { listarCotizaciones: mocks.listarCotizaciones } }));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navegar }));

const cotizacion = (id: string, overrides: Partial<Cotizacion> = {}): Cotizacion => ({
  id, codigo: id, aplicaIgv: false, clienteId: null, clienteNombre: null, detalles: [], observacion: null,
  estado: "ENVIADA", fecha: "2026-11-28", vigenteHasta: "2026-12-20", ingresoId: null, ...overrides,
});

describe("useGestionListado", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.listarCotizaciones.mockReset();
    mocks.navegar.mockReset();
  });

  it("espera en búsquedas, ordena cotizaciones y calcula emisión e inactividad", async () => {
    const registros = [
      cotizacion("C-2", { fecha: "2026-11-25", vigenteHasta: "2026-12-01" }),
      cotizacion("C-10", { fecha: "2026-11-25", vigenteHasta: "2026-12-01" }),
      cotizacion("sin-vigencia", { fecha: "2026-11-25", vigenteHasta: null }),
      cotizacion("vigencia-con-fecha", { codigo: "IGUAL", fecha: "2026-11-25", vigenteHasta: "2026-12-20" }),
      cotizacion("vigencia-sin-fecha", { codigo: "IGUAL", fecha: "2026-11-25", vigenteHasta: null }),
      cotizacion("vigencia-reversa-sin", { codigo: "IGUAL-REV", fecha: "2026-11-25", vigenteHasta: null }),
      cotizacion("vigencia-reversa-con", { codigo: "IGUAL-REV", fecha: "2026-11-25", vigenteHasta: "2026-12-20" }),
      cotizacion("vigencia-orden-1", { codigo: "IGUAL-TIE", fecha: "2026-11-25", vigenteHasta: "2026-12-18" }),
      cotizacion("vigencia-orden-2", { codigo: "IGUAL-TIE", fecha: "2026-11-25", vigenteHasta: "2026-12-22" }),
      cotizacion("sin-fecha-1", { codigo: "IGUAL-EMPTY", fecha: "2026-11-25", vigenteHasta: null }),
      cotizacion("sin-fecha-2", { codigo: "IGUAL-EMPTY", fecha: "2026-11-25", vigenteHasta: null }),
      cotizacion("vencimiento-igual", { codigo: "IGUAL-2", fecha: "2026-11-25", vigenteHasta: "2026-12-20" }),
      cotizacion("nota-emitida", { ingresoId: "ing-1", ingresoTipoComprobante: "NOTA_VENTA", ingresoEstado: "REGISTRADO" }),
      cotizacion("factura-emitida", { ingresoId: "ing-2", ingresoTipoComprobante: "FACTURA", ingresoEstado: "EMITIDO" }),
      cotizacion("nota-no-emitida", { ingresoId: "ing-3", ingresoTipoComprobante: "NOTA_VENTA", ingresoEstado: "EMITIDO" }),
      cotizacion("rechazada", { fecha: "2026-11-25", estado: "RECHAZADA" }),
      cotizacion("anulada", { fecha: "2026-11-25", estado: "ANULADA" }),
      cotizacion("vencida", { fecha: "2026-11-25", vigenteHasta: "2000-01-01" }),
      cotizacion("fecha-invalida", { fecha: "x", vigenteHasta: "2026-12-20" }),
      cotizacion("fecha-invalida-2", { fecha: "y", vigenteHasta: "2026-12-21" }),
    ];
    mocks.listarCotizaciones.mockResolvedValue(registros);
    const { result } = renderHook(() => useGestionListado());

    await act(async () => { await vi.advanceTimersByTimeAsync(0); await Promise.resolve(); });
    expect(result.current.cotizacionesFiltradas).toHaveLength(registros.length);
    expect(mocks.listarCotizaciones).toHaveBeenCalledWith("");
    expect(result.current.cotizacionesFiltradas.slice(0, 3).map((item) => item.id)).toEqual(["nota-no-emitida", "nota-emitida", "factura-emitida"]);
    const byId = (id: string) => registros.find((item) => item.id === id)!;
    expect(result.current.documentoCotizacionCompletado(byId("nota-emitida"))).toBe(true);
    expect(result.current.documentoCotizacionCompletado(byId("factura-emitida"))).toBe(true);
    expect(result.current.documentoCotizacionCompletado(byId("nota-no-emitida"))).toBe(false);
    expect(result.current.estadoVisibleCotizacion(byId("nota-emitida"))).toBe("EMITIDA");
    expect(result.current.estadoVisibleCotizacion(byId("rechazada"))).toBe("INACTIVA");
    expect(result.current.estadoVisibleCotizacion(byId("anulada"))).toBe("INACTIVA");
    expect(result.current.estadoVisibleCotizacion(byId("vencida"))).toBe("INACTIVA");
    expect(result.current.estadoVisibleCotizacion(byId("C-2"))).toBe("ACTIVA");

    act(() => { result.current.setFiltroVigenciaDesde("2026-12-01"); result.current.setFiltroVigenciaHasta("2026-12-20"); });
    expect(result.current.cotizacionesFiltradas.every((item) => item.vigenteHasta && item.vigenteHasta >= "2026-12-01" && item.vigenteHasta <= "2026-12-20")).toBe(true);
    act(() => result.current.setBusqueda("dos palabras"));
    await act(async () => { await vi.advanceTimersByTimeAsync(220); await Promise.resolve(); });
    expect(mocks.listarCotizaciones).toHaveBeenLastCalledWith("dos palabras");
  });

  it("redirige en 401 y conserva los mensajes de otros errores", async () => {
    const { result } = renderHook(() => useGestionListado());
    mocks.listarCotizaciones.mockRejectedValueOnce(new ErrorApi("Sesión vencida", 401));
    await act(async () => { await result.current.cargar(); });
    expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true });
    expect(result.current.error).toBe("");

    mocks.listarCotizaciones.mockRejectedValueOnce(new Error("Sin conexión"));
    await act(async () => { await result.current.cargar(); });
    expect(result.current.error).toBe("Sin conexión");
    mocks.listarCotizaciones.mockRejectedValueOnce("error desconocido");
    await act(async () => { await result.current.cargar(); });
    expect(result.current.error).toBe("No se pudo cargar la información.");
    expect(result.current.cargando).toBe(false);
  });
});

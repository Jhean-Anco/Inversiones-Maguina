import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CompraMototaxi, UnidadMototaxi } from "../../services/mototaxis.service";
import { useAjusteEstadoMototaxi } from "./use-ajuste-estado-mototaxi";
import { usePagosCompraMototaxi } from "./use-pagos-compra-mototaxi";

const mocks = vi.hoisted(() => ({ cambiarEstado: vi.fn(), pagosCompra: vi.fn(), aplicarPagoCompra: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: {
  cambiarEstado: mocks.cambiarEstado, pagosCompra: mocks.pagosCompra, aplicarPagoCompra: mocks.aplicarPagoCompra,
} }));

const unidad: UnidadMototaxi = {
  id: "unidad-1", codigo: "MTX-001", modeloId: "modelo-1", marca: "Honda", modelo: "Cargo", version: "200", precioVenta: null,
  vin: "VIN123", numeroMotor: "MOT123", numeroChasis: null, anioModelo: 2026, color: "Rojo", placa: null,
  estado: "DISPONIBLE", costoAdquisicion: "9000", compraDetalleId: "detalle-1",
};
const compra: CompraMototaxi = {
  id: "compra-1", codigo: "CM-001", fecha: "2026-11-20", documentoTipo: "FACTURA", documentoNumero: "F001-10",
  moneda: "PEN", total: "5000", proveedor: "Proveedor Uno", unidades: 1, pagado: "1000", saldo: "4000", observacion: null,
};
const evento = () => ({ preventDefault: vi.fn() }) as unknown as React.FormEvent;

describe("hooks de ajustes y pagos de mototaxis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cambiarEstado.mockResolvedValue(undefined);
    mocks.pagosCompra.mockResolvedValue([]);
    mocks.aplicarPagoCompra.mockResolvedValue(undefined);
  });

  it("cierra el selector de estado solo cuando no se está guardando", () => {
    const setGuardando = vi.fn();
    const { result, rerender } = renderHook(({ guardando }) => useAjusteEstadoMototaxi({
      guardando, setGuardando, setError: vi.fn(), manejarError: vi.fn(), setExito: vi.fn(), cargar: vi.fn().mockResolvedValue(undefined),
    }), { initialProps: { guardando: true } });
    act(() => result.current.setUnidadAjuste(unidad));
    act(() => result.current.cerrarCambioEstado());
    expect(result.current.unidadAjuste).toBe(unidad);
    rerender({ guardando: false });
    act(() => result.current.cerrarCambioEstado());
    expect(result.current.unidadAjuste).toBeNull();
  });

  it("actualiza el estado de la unidad y limpia observación y motivo al completar", async () => {
    const setError = vi.fn(); const setGuardando = vi.fn(); const setExito = vi.fn(); const cargar = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAjusteEstadoMototaxi({ guardando: false, setGuardando, setError, manejarError: vi.fn(), setExito, cargar }));
    act(() => { result.current.setUnidadAjuste(unidad); result.current.setEstadoAjuste("GARANTIA"); result.current.setMotivoAjuste("Reclamo activo"); result.current.setObservacionAjuste("Revisar motor"); });
    const submit = evento();
    await act(async () => { await result.current.guardarAjuste(submit); });
    expect(submit.preventDefault).toHaveBeenCalledOnce();
    expect(mocks.cambiarEstado).toHaveBeenCalledWith("unidad-1", { estado: "GARANTIA", motivo: "Reclamo activo", observacion: "Revisar motor" });
    expect(result.current.unidadAjuste).toBeNull();
    expect(result.current.motivoAjuste).toBe("");
    expect(result.current.observacionAjuste).toBe("");
    expect(setExito).toHaveBeenCalledWith("Estado de la unidad actualizado.");
    expect(cargar).toHaveBeenCalledOnce();
    expect(setGuardando).toHaveBeenLastCalledWith(false);
  });

  it("omite el guardado de estado sin unidad y comunica fallos de API", async () => {
    const manejarError = vi.fn(); const setGuardando = vi.fn();
    const { result } = renderHook(() => useAjusteEstadoMototaxi({ guardando: false, setGuardando, setError: vi.fn(), manejarError, setExito: vi.fn(), cargar: vi.fn() }));
    const sinUnidad = evento();
    await act(async () => { await result.current.guardarAjuste(sinUnidad); });
    expect(sinUnidad.preventDefault).toHaveBeenCalledOnce();
    expect(mocks.cambiarEstado).not.toHaveBeenCalled();
    const error = new Error("API no disponible");
    mocks.cambiarEstado.mockRejectedValueOnce(error);
    act(() => result.current.setUnidadAjuste(unidad));
    await act(async () => { await result.current.guardarAjuste(evento()); });
    expect(manejarError).toHaveBeenCalledWith(error);
    expect(setGuardando).toHaveBeenLastCalledWith(false);
  });

  it("carga pagos de la compra y presenta el formulario con el saldo", async () => {
    const pagos = [{ id: "pago-1", fechaPago: "2026-11-20", importePagado: "1000", medioPago: "EFECTIVO", cuentaFinancieraId: null, creadoEn: "2026-11-20" }];
    mocks.pagosCompra.mockResolvedValue(pagos);
    const setError = vi.fn();
    const { result } = renderHook(() => usePagosCompraMototaxi({ fechaHoy: () => "2026-11-28", setError, manejarError: vi.fn(), cargar: vi.fn(), setExito: vi.fn(), setGuardando: vi.fn() }));
    await act(async () => { await result.current.abrirPago(compra); });
    expect(result.current.compraPago).toBe(compra);
    expect(result.current.pagosCompra).toEqual(pagos);
    expect(result.current.formPago).toEqual({ fechaPago: "2026-11-28", importePagado: "4000", medioPago: "TRANSFERENCIA", cuentaFinancieraId: "" });
    expect(setError).toHaveBeenCalledWith("");
    expect(mocks.pagosCompra).toHaveBeenCalledWith("compra-1");
  });

  it("conserva el diálogo si no carga historial y registra el pago con idempotencia", async () => {
    const error = new Error("Historial inaccesible"); const manejarError = vi.fn(); const setError = vi.fn();
    mocks.pagosCompra.mockRejectedValueOnce(error);
    mocks.aplicarPagoCompra.mockResolvedValueOnce(undefined);
    const cargar = vi.fn().mockResolvedValue(undefined); const setExito = vi.fn(); const setGuardando = vi.fn();
    const { result } = renderHook(() => usePagosCompraMototaxi({ fechaHoy: () => "2026-11-28", setError, manejarError, cargar, setExito, setGuardando }));
    await act(async () => { await result.current.abrirPago(compra); });
    expect(manejarError).toHaveBeenCalledWith(error);
    act(() => result.current.setFormPago({ fechaPago: "2026-11-28", importePagado: "2500", medioPago: "EFECTIVO", cuentaFinancieraId: "cuenta-1" }));
    vi.stubGlobal("crypto", { randomUUID: () => "idempotencia-1" });
    const submit = evento();
    await act(async () => { await result.current.guardarPago(submit); });
    expect(mocks.aplicarPagoCompra).toHaveBeenCalledWith("compra-1", { fechaPago: "2026-11-28", importePagado: "2500", medioPago: "EFECTIVO", cuentaFinancieraId: "cuenta-1", claveIdempotencia: "idempotencia-1" });
    expect(result.current.compraPago).toBeNull();
    expect(setExito).toHaveBeenCalledWith("Pago aplicado a la compra CM-001.");
    expect(cargar).toHaveBeenCalledOnce();
    expect(setGuardando).toHaveBeenLastCalledWith(false);
    vi.unstubAllGlobals();
  });

  it("omite un pago sin compra y envía errores del registro al manejador", async () => {
    const error = new Error("Cuenta cerrada"); const manejarError = vi.fn(); const setGuardando = vi.fn();
    const { result } = renderHook(() => usePagosCompraMototaxi({ fechaHoy: () => "2026-11-28", setError: vi.fn(), manejarError, cargar: vi.fn(), setExito: vi.fn(), setGuardando }));
    await act(async () => { await result.current.guardarPago(evento()); });
    expect(mocks.aplicarPagoCompra).not.toHaveBeenCalled();
    act(() => result.current.setCompraPago(compra));
    mocks.aplicarPagoCompra.mockRejectedValueOnce(error);
    await act(async () => { await result.current.guardarPago(evento()); });
    expect(manejarError).toHaveBeenCalledWith(error);
    expect(setGuardando).toHaveBeenLastCalledWith(false);
  });
});

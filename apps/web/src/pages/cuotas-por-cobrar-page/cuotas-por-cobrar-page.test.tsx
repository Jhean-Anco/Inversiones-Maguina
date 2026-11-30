import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CuotaPorCobrar, CuotasPorCobrar } from "../../services/ingresos.service";
import { CuotasPorCobrarPage, numeroWhatsApp } from "./cuotas-por-cobrar-page";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";

const mocks = vi.hoisted(() => ({ listar: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { listarCuotasPorCobrar: mocks.listar } }));
vi.mock("../../components/ingresos/pago-ingreso-dialog/pago-ingreso-dialog", () => ({
  PagoIngresoDialog: ({ ingresoId, onPaymentRecorded }: { ingresoId: string; onPaymentRecorded: () => void }) => <div role="dialog" aria-label="Pagos"><span>{ingresoId}</span><button onClick={onPaymentRecorded}>Confirmar pago</button></div>,
}));

const cuota = (cambios: Partial<CuotaPorCobrar> = {}): CuotaPorCobrar => ({
  ingresoId: "venta-1", codigoComprobante: "F001-000010", tipoComprobante: "FACTURA", fechaEmision: "2026-09-01", clienteNombre: "Repuestos SAC",
  clienteNumeroDocumento: "20123456789", clienteTelefono: "987654321", totalVenta: "300.00", saldoVenta: "200.00", cuota: 1, totalCuotas: 2,
  fechaVencimiento: "2026-10-01", importeCuota: "100.00", pendiente: "100.00", diasVencida: 60, ...cambios,
});
const respuesta = (items: CuotaPorCobrar[]): CuotasPorCobrar => ({ items, conteos: { VENCIDAS: 1, POR_VENCER: 1, TODAS: 2 }, totales: { VENCIDAS: "100.00", POR_VENCER: "100.00", TODAS: "200.00" } });

describe("CuotasPorCobrarPage", () => {
  beforeEach(() => { mocks.listar.mockReset(); });

  it("muestra por defecto las cuotas vencidas con sus días de atraso", async () => {
    mocks.listar.mockResolvedValue(respuesta([cuota()]));
    render(<AlertasProvider><CuotasPorCobrarPage /></AlertasProvider>);
    expect(await screen.findByText("F001-000010")).toBeTruthy();
    expect(mocks.listar).toHaveBeenCalledWith("VENCIDAS", "");
    expect(screen.getByText("Vencida")).toBeTruthy();
    expect(screen.getByText("Hace 60 días")).toBeTruthy();
    expect(screen.getByRole("option", { name: /Vencidas \(1 · S\/ 100\.00\)/ })).toBeTruthy();
  });

  it("filtra por estado y recarga tras registrar un pago", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValue(respuesta([cuota({ diasVencida: 0, fechaVencimiento: "2027-01-01" })]));
    render(<AlertasProvider><CuotasPorCobrarPage /></AlertasProvider>);
    await screen.findByText("Por vencer");
    await user.selectOptions(screen.getByRole("combobox", { name: "Filtrar por estado" }), "TODAS");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith("TODAS", ""));
    await user.click(screen.getByRole("button", { name: "Registrar pago de F001-000010" }));
    await user.click(screen.getByRole("button", { name: "Confirmar pago" }));
    await waitFor(() => expect(mocks.listar).toHaveBeenCalledTimes(3));
  });

  it("solo ofrece WhatsApp con un celular peruano", () => {
    expect(numeroWhatsApp("987 654 321")).toBe("51987654321");
    expect(numeroWhatsApp("51987654321")).toBe("51987654321");
    expect(numeroWhatsApp("014567890")).toBeNull();
    expect(numeroWhatsApp(null)).toBeNull();
  });
});

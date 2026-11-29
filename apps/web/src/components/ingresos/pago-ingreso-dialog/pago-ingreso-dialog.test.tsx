import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servicioIngresos } from "../../../services/ingresos.service";
import { PagoIngresoDialog } from "./pago-ingreso-dialog";

vi.mock("../../../services/ingresos.service", () => ({ servicioIngresos: { listarPagos: vi.fn(), registrarPago: vi.fn() } }));
vi.mock("../../ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, subtitulo, children, pie }: { titulo: string; subtitulo: string; children: React.ReactNode; pie: React.ReactNode }) => <section role="dialog" aria-label={titulo}><p>{subtitulo}</p>{children}<footer>{pie}</footer></section> }));
vi.mock("../../ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));
vi.mock("../../finanzas/selector-cuenta-financiera/selector-cuenta-financiera", () => ({ SelectorCuentaFinanciera: ({ value, medioActual, onChange }: { value: string; medioActual: string; onChange: (id: string, medio: string) => void }) => <div><span>Cuenta: {value || "sin cuenta"}</span><button type="button" onClick={() => onChange("cuenta-1", "TRANSFERENCIA")}>Elegir transferencia ({medioActual})</button></div> }));

const mocks = vi.mocked(servicioIngresos);
const pagos = [{ id: "pay-1", fechaPago: "2026-11-20", importeAplicado: "25.00", medioPago: "EFECTIVO", cuentaFinancieraNombre: "Caja", observacion: "Abono inicial" }];

describe("PagoIngresoDialog", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listarPagos.mockResolvedValue({ items: pagos, importeAplicadoTotal: "25", saldoPendiente: "75" }); mocks.registrarPago.mockResolvedValue({} as never); });

  it("presenta historial, valida el saldo y registra el pago con los campos opcionales", async () => {
    const user = userEvent.setup();
    const registrado = vi.fn();
    render(<PagoIngresoDialog ingresoId="ing-1" total="100" fechaPagoInicial="2026-11-27" onPaymentRecorded={registrado} onClose={vi.fn()} />);
    expect(await screen.findByText(/Abono inicial/)).toBeTruthy();
    expect(screen.getByText(/Caja/)).toBeTruthy();
    await user.type(screen.getByLabelText("Importe aplicado (S/)"), "30");
    await user.click(screen.getByRole("button", { name: /Elegir transferencia/ }));
    await user.type(screen.getByLabelText("Referencia (opcional)"), " OP-42 ");
    await user.type(screen.getByLabelText(/Observaci/), "Segundo abono");
    await user.click(screen.getByRole("button", { name: "Registrar pago" }));

    await waitFor(() => expect(mocks.registrarPago).toHaveBeenCalledWith("ing-1", expect.objectContaining({ fechaPago: "2026-11-27", importeAplicado: "30.00", medioPago: "TRANSFERENCIA", cuentaFinancieraId: "cuenta-1", referenciaPago: "OP-42", observacion: "Segundo abono" })));
    expect(registrado).toHaveBeenCalledOnce();
    expect(mocks.listarPagos).toHaveBeenCalledTimes(2);
  });

  it("completa exactamente el saldo de una venta al contado", async () => {
    const user = userEvent.setup();
    render(<PagoIngresoDialog ingresoId="ing-2" total="100" contadoPendiente onClose={vi.fn()} />);
    expect((await screen.findByLabelText("Saldo a cancelar (S/)")) as HTMLInputElement).toHaveProperty("readOnly", true);
    await screen.findByText("Pagos registrados");
    expect((screen.getByLabelText("Saldo a cancelar (S/)" as string) as HTMLInputElement).value).toBe("75");
    await user.click(screen.getByRole("button", { name: "Registrar pago" }));
    await waitFor(() => expect(mocks.registrarPago).toHaveBeenCalledWith("ing-2", expect.objectContaining({ importeAplicado: "75.00" })));
  });

  it("rechaza un pago superior al saldo pendiente", async () => {
    const user = userEvent.setup();
    render(<PagoIngresoDialog ingresoId="ing-5" total="100" importeInicialObligatorio importeInicial="101" onClose={vi.fn()} />);
    await screen.findByText("Pagos registrados");
    await user.click(screen.getByRole("button", { name: "Registrar pago" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/saldo pendiente/);
    expect(mocks.registrarPago).not.toHaveBeenCalled();
  });

  it("muestra un fallo al cargar y los pagos totales dejan solo la acción de cerrar", async () => {
    mocks.listarPagos.mockRejectedValueOnce(new Error("Historial indisponible"));
    const { rerender } = render(<PagoIngresoDialog ingresoId="ing-3" total="25" onClose={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Historial indisponible");
    mocks.listarPagos.mockResolvedValueOnce({ items: pagos, importeAplicadoTotal: "25", saldoPendiente: "0" });
    rerender(<PagoIngresoDialog ingresoId="ing-4" total="25" onClose={vi.fn()} />);
    expect(await screen.findByText("Pagos registrados")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Registrar pago" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeTruthy();
  });
});

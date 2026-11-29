import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { VentaListado } from "../../services/ingresos.service";
import { DialogoAnulacion } from "./dialogo-anulacion";
import { DialogoRechazo } from "./dialogo-rechazo";
import type { DocumentoAnulacion } from "./ventas-types";

vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje?: string }) => <div>{mensaje}</div> }));

const documento: DocumentoAnulacion = { ingresoId: "i1", documentoId: "n1", codigo: "B001-1", tipo: "Boleta", esNota: false, pendiente: false };
const venta: VentaListado = { id: "i1", codigoVenta: "v1", codigoComprobante: "B001-1", fecha: "2026-11-27", tipoComprobante: "BOLETA", clienteNombre: "Ana", clienteNumeroDocumento: "12345678", medioPago: "EFECTIVO", condicionPago: "CONTADO", subtotal: "10", igv: "1.8", total: "11.8", estado: "EMITIDO", estadoProveedor: "RECHAZADO_SUNAT", estadoAnulacion: null, motivoAnulacion: null, detalleProveedor: "Error de datos", enlacePdf: null, enlaceXml: null, enlaceCdr: null };

describe("diálogos de ventas", () => {
  it("valida la baja SUNAT, actualiza motivo y confirmación antes de enviar", async () => {
    const user = userEvent.setup(); const onMotivo = vi.fn(); const onConfirmar = vi.fn(); const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { rerender } = render(<DialogoAnulacion documento={documento} motivo="" confirmado={false} error="" guardando={false} onClose={vi.fn()} onMotivo={onMotivo} onConfirmar={onConfirmar} onSubmit={onSubmit} />);
    const submit = screen.getByRole("button", { name: /Confirmar comunicación de baja/i });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText("Motivo de baja"), "Devolución");
    expect(onMotivo).toHaveBeenCalled();
    await user.click(screen.getByRole("checkbox"));
    expect(onConfirmar).toHaveBeenCalledWith(true);
    rerender(<DialogoAnulacion documento={documento} motivo="Devolución" confirmado onClose={vi.fn()} error="La baja sigue pendiente" guardando={false} onMotivo={onMotivo} onConfirmar={onConfirmar} onSubmit={onSubmit} />);
    expect((screen.getByRole("button", { name: /Confirmar comunicación de baja/i }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("La baja sigue pendiente")).toBeTruthy();
    fireEvent.submit(document.getElementById("ventas-anulacion-form")!);
    expect(onSubmit).toHaveBeenCalled();
  });

  it("presenta el modo pendiente y la anulación interna sin exigir confirmación SUNAT", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault()); const onMotivo = vi.fn();
    const pendiente = { ...documento, pendiente: true };
    const { rerender } = render(<DialogoAnulacion documento={pendiente} motivo="" confirmado={false} error="La consulta sigue pendiente" guardando={false} onClose={vi.fn()} onMotivo={onMotivo} onConfirmar={vi.fn()} onSubmit={onSubmit} />);
    expect((screen.getByRole("button", { name: "Consultar estado con NubeFact" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByLabelText("Motivo de baja")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Consultar estado con NubeFact" }));
    expect(onSubmit).toHaveBeenCalled();
    const interna = { ...documento, interna: true };
    rerender(<DialogoAnulacion documento={interna} motivo="Ajuste" confirmado={false} error="La nota de venta fue anulada" guardando={false} onClose={vi.fn()} onMotivo={onMotivo} onConfirmar={vi.fn()} onSubmit={onSubmit} />);
    expect((screen.getByRole("button", { name: "Anular nota de venta" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(/anula al instante/)).toBeTruthy();
    expect(screen.getByText("La nota de venta fue anulada")).toBeTruthy();
  });

  it("muestra detalles y acciones según el estado fiscal", async () => {
    const user = userEvent.setup(); const onConsultar = vi.fn(); const onReintentar = vi.fn(); const onClose = vi.fn();
    const { rerender } = render(<DialogoRechazo venta={venta} error="Error del proveedor" guardando={false} consultando={false} puedeCrear onClose={onClose} onConsultar={onConsultar} onReintentar={onReintentar} />);
    expect(screen.getByText("Error de datos")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Actualizar motivo" }));
    await user.click(screen.getByRole("button", { name: "Reintentar emisión" }));
    expect(onConsultar).toHaveBeenCalled(); expect(onReintentar).toHaveBeenCalled();
    rerender(<DialogoRechazo venta={{ ...venta, estadoProveedor: "PENDIENTE_CONFIRMACION", detalleProveedor: null }} error="" guardando consultando puedeCrear={false} onClose={onClose} onConsultar={onConsultar} onReintentar={onReintentar} />);
    expect((screen.getByRole("button", { name: "Consultando NubeFact…" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/NubeFact no devolvió un detalle/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Reintentar/ })).toBeNull();
  });
});

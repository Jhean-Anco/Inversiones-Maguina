import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OrdenServicio } from "../../services/ingresos.service";
import { AccionesWhatsAppOrden, SelectorDocumentoOrden } from "./orden-servicio-menu-acciones";

const orden = (extra: Partial<OrdenServicio> = {}) => ({
  id: "orden-1", codigo: "OS-001", estado: "EN_PROCESO", clienteNombre: "Ana", clienteTelefono: "987 654 321",
  clienteCorreo: null, motivo: "Mantenimiento", vehiculoPlaca: "ABC-123", fechaAcabado: null, ...extra,
} as OrdenServicio);

describe("acciones de la orden de servicio", () => {
  it("filtra tipos de documento disponibles y selecciona uno del menú", () => {
    const onSeleccionar = vi.fn();
    const { rerender } = render(<SelectorDocumentoOrden onSeleccionar={onSeleccionar} tiposDisponibles={[]} />);
    expect((screen.getByRole("button", { name: /No hay tipos/ }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<SelectorDocumentoOrden onSeleccionar={onSeleccionar} tiposDisponibles={["FACTURA", "NOTA_VENTA"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Emitir documento" }));
    expect(screen.getByRole("menuitem", { name: "Factura" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Nota de venta" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Boleta de venta" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Factura" }));
    expect(onSeleccionar).toHaveBeenCalledWith("FACTURA");
  });

  it("genera el aviso WhatsApp para teléfonos peruanos y bloquea órdenes anuladas", () => {
    const abrir = vi.spyOn(window, "open").mockImplementation(() => null);
    const { rerender } = render(<AccionesWhatsAppOrden orden={orden()} formatearFecha={(fecha) => fecha} />);
    fireEvent.click(screen.getByRole("button", { name: /Avisar por WhatsApp/ }));
    expect(abrir).toHaveBeenCalledWith(expect.stringMatching(/wa\.me\/51987654321/), "_blank", "noopener,noreferrer");
    rerender(<AccionesWhatsAppOrden orden={orden({ estado: "ANULADA" })} formatearFecha={(fecha) => fecha} />);
    expect((screen.getByRole("button", { name: /orden anulada/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /pr[oó]rroga por WhatsApp/ })).toBeTruthy();
    rerender(<AccionesWhatsAppOrden orden={orden({ estado: "COMPLETADA" })} formatearFecha={(fecha) => fecha} />);
    expect((screen.getByRole("button", { name: /orden ya está completada/ }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<AccionesWhatsAppOrden orden={orden({ clienteTelefono: "555-1234" })} formatearFecha={(fecha) => fecha} />);
    expect(screen.queryByRole("button", { name: /WhatsApp/ })).toBeNull();
    abrir.mockRestore();
  });

  it("solicita una prórroga solo con motivo y restablece el menú después de abrir WhatsApp", async () => {
    const abrir = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<AccionesWhatsAppOrden orden={orden({ fechaAcabado: "2026-11-30" })} formatearFecha={() => "30/11/2026"} />);
    fireEvent.click(screen.getByRole("button", { name: /pr[oó]rroga por WhatsApp/ }));
    const enviar = await screen.findByRole("button", { name: /Abrir WhatsApp con solicitud/ });
    expect((enviar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText(/Explica por qu/), { target: { value: "Falta una pieza" } });
    expect((enviar as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(enviar);
    await waitFor(() => expect(abrir).toHaveBeenCalledOnce());
    expect(decodeURIComponent(String(abrir.mock.calls[0][0]))).toContain("Falta una pieza");
    expect(screen.getByRole("button", { name: /pr[oó]rroga por WhatsApp/ }).getAttribute("aria-expanded")).toBe("false");
    abrir.mockRestore();
  });
});

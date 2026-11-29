import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LineaEdicion } from "../../domain/ingresos/edicion-nota-venta";
import { LineaEdicionNota } from "./linea-edicion-nota";

const crearLinea = (cambios: Partial<LineaEdicion> = {}): LineaEdicion => ({
  clave: "linea-1", tipo: "SERVICIO", descripcion: "Ajuste de freno", detalle: null,
  cantidad: "1", precio: "25.00", descuento: "0.00", afectacionIgv: "GRAVADO", bloqueo: null, ...cambios,
});

describe("LineaEdicionNota", () => {
  it("permite editar y quitar una línea de servicio", () => {
    const onCambiar = vi.fn();
    const onQuitar = vi.fn();
    render(<table><tbody><tr><td><LineaEdicionNota linea={crearLinea()} numero={1} onCambiar={onCambiar} onQuitar={onQuitar} /></td></tr></tbody></table>);

    fireEvent.change(screen.getByRole("textbox", { name: "Servicio" }), { target: { value: "Servicio actualizado" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Cantidad" }), { target: { value: "2" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Precio unitario" }), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Quitar línea 1" }));

    expect(onCambiar).toHaveBeenNthCalledWith(1, { descripcion: "Servicio actualizado" });
    expect(onCambiar).toHaveBeenNthCalledWith(2, { cantidad: "2" });
    expect(onCambiar).toHaveBeenNthCalledWith(3, { precio: "30" });
    expect(onQuitar).toHaveBeenCalledOnce();
  });

  it("bloquea una mototaxi registrada y presenta su detalle", () => {
    render(<table><tbody><tr><td><LineaEdicionNota linea={crearLinea({ tipo: "MOTOTAXI", descripcion: "Modelo Uno", detalle: "Rojo", bloqueo: "Vinculada a una garantía." })} numero={2} onCambiar={vi.fn()} onQuitar={vi.fn()} /></td></tr></tbody></table>);

    expect(screen.getByText("Rojo")).toBeTruthy();
    expect(screen.getByText(/Vinculada a una garantía/)).toBeTruthy();
    expect((screen.getByRole("spinbutton", { name: "Cantidad" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("spinbutton", { name: "Precio unitario" }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Quitar línea 2" })).toBeNull();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SelectorColoresModelo } from "./selector-colores-modelo";

describe("SelectorColoresModelo", () => {
  it("muestra tonos rápidos y elegidos, y alterna la paleta completa", () => {
    const alAlternar = vi.fn();
    render(<SelectorColoresModelo seleccionados={["negro", "Turquesa"]} alAlternar={alAlternar} />);
    expect(screen.getByRole("button", { name: /negro/i }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Ver más/ }));
    expect(screen.getByRole("button", { name: /turquesa/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Azul marino" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rojo" }));
    expect(alAlternar).toHaveBeenCalledWith("Rojo");
    fireEvent.click(screen.getByRole("button", { name: /Ver menos/ }));
    expect(screen.queryByRole("button", { name: "Azul marino" })).toBeNull();
  });

  it("impide superar 24 tonos y permite desactivar uno ya seleccionado", () => {
    const alAlternar = vi.fn();
    const seleccionados = ["Negro", "Blanco", "Rojo", "Azul", "Verde", "Gris", "Plata", "Celeste", "Naranja", "Negro", "Guinda", "Marrón", "Azul marino", "Azul noche", "Celeste claro", "Turquesa", "Verde oscuro", "Verde olivo", "Rojo vino", "Granate", "Naranja claro", "Amarillo dorado", "Beige", "Crema"];
    render(<SelectorColoresModelo seleccionados={seleccionados} alAlternar={alAlternar} />);
    expect(screen.getByText(/Límite alcanzado/)).toBeTruthy();
    const seleccionado = screen.getByRole("button", { name: "Negro" }) as HTMLButtonElement;
    const noSeleccionado = screen.getByRole("button", { name: "Amarillo" }) as HTMLButtonElement;
    expect(seleccionado.disabled).toBe(false);
    expect(noSeleccionado.disabled).toBe(true);
    fireEvent.click(seleccionado);
    expect(alAlternar).toHaveBeenCalledWith("Negro");
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CatalogoRecientes } from "./catalogo-recientes";
import type { CatalogoReciente } from "./use-catalogo-recientes";

describe("CatalogoRecientes", () => {
  it("muestra estado vacío y admite título personalizado", () => {
    render(<CatalogoRecientes items={[]} alSeleccionar={vi.fn()} titulo="Artículos recientes" />);
    expect(screen.getByRole("region", { name: "Artículos recientes" })).toBeTruthy();
    expect(screen.getByText("Aún no has seleccionado artículos.")).toBeTruthy();
  });

  it("permite reusar recientes con detalles y valores opcionales", () => {
    const alSeleccionar = vi.fn();
    const items: CatalogoReciente[] = [
      { id: "p1", nombre: "Filtro", codigo: "FIL-1", detalle: "Unidad" },
      { id: "p2", nombre: "Aceite", codigo: "ACE-2" },
    ];
    render(<CatalogoRecientes items={items} alSeleccionar={alSeleccionar} etiquetaAccion="Agregar otra vez" />);
    expect(screen.getByText("FIL-1 · Unidad")).toBeTruthy();
    expect(screen.getByText("ACE-2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Filtro/ }));
    expect(alSeleccionar).toHaveBeenCalledWith(items[0]);
    expect(screen.getAllByText("Agregar otra vez")).toHaveLength(2);
  });
});

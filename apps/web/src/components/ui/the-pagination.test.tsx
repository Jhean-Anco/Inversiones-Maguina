import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PaginationBasic } from "./the-pagination";

describe("PaginationBasic", () => {
  it("muestra todas las páginas cuando son cinco o menos y mueve página anterior y siguiente", async () => {
    const user = userEvent.setup();
    const alCambiar = vi.fn();
    render(<PaginationBasic page={2} totalPages={5} onPageChange={alCambiar} />);

    for (let pagina = 1; pagina <= 5; pagina++) expect(screen.getByRole("button", { name: `Página ${pagina}` })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página 2" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Página anterior" }).hasAttribute("disabled")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Página anterior" }));
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(alCambiar.mock.calls).toEqual([[1], [3]]);
  });

  it("usa puntos suspensivos al inicio, centro y final de paginaciones largas", () => {
    const { rerender } = render(<PaginationBasic page={2} totalPages={10} onPageChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Página 4" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página 10" })).toBeTruthy();
    expect(screen.getByText("…")).toBeTruthy();

    rerender(<PaginationBasic page={5} totalPages={10} onPageChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Página 4" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página 5" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página 6" })).toBeTruthy();

    rerender(<PaginationBasic page={10} totalPages={10} onPageChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Página 7" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página anterior" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "Página siguiente" }).hasAttribute("disabled")).toBe(true);
  });

  it("normaliza límites, bloquea navegación y admite etiquetas accesibles personalizadas", () => {
    const alCambiar = vi.fn();
    render(<PaginationBasic page={0} totalPages={0} onPageChange={alCambiar} isDisabled ariaLabel="Cambiar páginas" />);
    expect(screen.getByRole("navigation", { name: "Cambiar páginas" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página 1" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Página anterior" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Página siguiente" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Página 1" }));
    expect(alCambiar).not.toHaveBeenCalled();
  });
});

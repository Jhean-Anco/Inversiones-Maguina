import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CategoriasPage } from "./categorias-page";

vi.mock("../../components/catalogo/catalogo-admin-page/catalogo-admin-page", () => ({
  CatalogoAdminPage: ({ tipo, ejemplo, mensajeCarga }: { tipo: string; ejemplo: string; mensajeCarga: string }) => <div>
    <span>{tipo}</span><span>{ejemplo}</span><span>{mensajeCarga}</span>
  </div>,
}));

describe("CategoriasPage", () => {
  it("configura el catálogo administrativo de categorías", () => {
    render(<CategoriasPage />);
    expect(screen.getByText("categoria")).toBeTruthy();
    expect(screen.getByText("Ej. Sistema de frenos")).toBeTruthy();
    expect(screen.getByText(/No se pudo cargar el cat/)).toBeTruthy();
  });
});

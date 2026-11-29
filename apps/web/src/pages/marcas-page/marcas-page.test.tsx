import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarcasPage } from "./marcas-page";

vi.mock("../../components/catalogo/catalogo-admin-page/catalogo-admin-page", () => ({
  CatalogoAdminPage: ({ tipo, ejemplo, mensajeCarga }: { tipo: string; ejemplo: string; mensajeCarga: string }) => <div>
    <span>{tipo}</span><span>{ejemplo}</span><span>{mensajeCarga}</span>
  </div>,
}));

describe("MarcasPage", () => {
  it("configura el catálogo administrativo de marcas", () => {
    render(<MarcasPage />);
    expect(screen.getByText("marca")).toBeTruthy();
    expect(screen.getByText("Ej. Honda")).toBeTruthy();
    expect(screen.getByText(/No se pudo cargar el cat/)).toBeTruthy();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../ui/notificacion-flotante/notificacion-flotante";
import { MenuImpresion } from "./menu-impresion";

const mocks = vi.hoisted(() => ({
  imprimir: vi.fn(),
  documentoDeIngreso: vi.fn(),
  imprimiendo: false,
}));

vi.mock("../../impresion/use-impresion", () => ({
  useImpresion: () => ({ imprimir: mocks.imprimir, imprimiendo: mocks.imprimiendo }),
}));
vi.mock("../../impresion/servicio-impresion", () => ({
  documentoDeIngreso: mocks.documentoDeIngreso,
}));

function renderMenu(props: Partial<React.ComponentProps<typeof MenuImpresion>> = {}) {
  return render(<AlertasProvider><MenuImpresion codigo="B001-000123" {...props} /></AlertasProvider>);
}

describe("MenuImpresion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.imprimiendo = false;
    mocks.imprimir.mockResolvedValue(undefined);
    mocks.documentoDeIngreso.mockReturnValue({ html: "<main />" });
  });

  it("imprime el documento cargado en formato A4", async () => {
    const user = userEvent.setup();
    const obtener = vi.fn().mockResolvedValue({ html: "<main>orden</main>" });
    renderMenu({ obtener, etiqueta: "Imprimir orden" });

    await user.click(screen.getByRole("button", { name: "Imprimir orden" }));
    await user.click(screen.getByRole("menuitem", { name: "A4" }));

    expect(obtener).not.toHaveBeenCalled();
    expect(mocks.documentoDeIngreso).not.toHaveBeenCalled();
    expect(mocks.imprimir).toHaveBeenCalledWith(obtener, "A4");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("construye el documento desde el origen y lo imprime como ticket", async () => {
    const user = userEvent.setup();
    const origen = { ingresoId: "venta-1", notaId: "nota-1" };
    renderMenu({ origen });

    await user.click(screen.getByRole("button", { name: "Imprimir B001-000123" }));
    await user.click(screen.getByRole("menuitem", { name: "Ticket" }));

    expect(mocks.documentoDeIngreso).toHaveBeenCalledWith(origen);
    expect(mocks.imprimir).toHaveBeenCalledWith({ html: "<main />" }, "TICKET");
  });

  it("no imprime si no hay documento configurado", async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Imprimir B001-000123" }));
    await user.click(screen.getByRole("menuitem", { name: "A4" }));

    expect(mocks.imprimir).not.toHaveBeenCalled();
  });

  it("bloquea la acción mientras la impresión está en curso", () => {
    mocks.imprimiendo = true;
    renderMenu({ etiqueta: "Imprimir compra" });
    expect(screen.getByRole("button", { name: /Imprimiendo B001-000123/ })).toHaveProperty("disabled", true);
  });
});

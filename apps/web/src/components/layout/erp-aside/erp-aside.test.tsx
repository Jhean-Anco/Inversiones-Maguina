import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErpAside, obtenerNavegacionAside } from "./erp-aside";
import { elementosAside } from "./navegacion-aside";

function cambiarViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  window.dispatchEvent(new Event("resize"));
}

function AsideHarness({
  ruta = "/inventario/productos",
  permisos = ["INVENTARIO.LEER", "INGRESOS.LEER", "INGRESOS.CREAR", "PERSONAS.LEER", "FINANZAS.LEER", "FINANZAS.ADMINISTRAR", "MOTOTAXIS.LEER", "EGRESOS.LEER"],
  mobileMenuOpen = false,
  navEmpty = false,
}: {
  ruta?: string;
  permisos?: string[];
  mobileMenuOpen?: boolean;
  navEmpty?: boolean;
}) {
  const [contraido, setContraido] = useState(true);
  const [menuAbierto, setMenuAbierto] = useState(mobileMenuOpen);
  const botonMenuRef = useRef<HTMLButtonElement>(null);
  const navegacion = obtenerNavegacionAside(ruta, permisos);
  return (
    <MemoryRouter initialEntries={[ruta]}>
      <button ref={botonMenuRef} type="button" onClick={() => setMenuAbierto(true)}>Abrir navegación</button>
      <output data-testid="estado-menu">{String(menuAbierto)}</output>
      <output data-testid="estado-aside">{String(contraido)}</output>
      <ErpAside
        {...navegacion}
        navegacionVisible={navEmpty ? [] : navegacion.navegacionVisible}
        dashboardActivo={ruta === "/inicio"}
        contraido={contraido}
        menuMovilAbierto={menuAbierto}
        botonMenuRef={botonMenuRef}
        onContraidoChange={setContraido}
        onCerrarMenuMovil={() => setMenuAbierto(false)}
        onNavegarResumen={() => setMenuAbierto(false)}
      />
    </MemoryRouter>
  );
}

describe("ErpAside", () => {
  afterEach(() => { vi.restoreAllMocks(); cambiarViewport(1024, 768); });

  it("expande el menú de escritorio, abre secciones y contrae con clic exterior o Escape", async () => {
    cambiarViewport(1440, 900);
    const user = userEvent.setup();
    render(<AsideHarness />);

    expect(screen.getByRole("navigation", { name: "Secciones" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Expandir menú" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Inventario" }));
    expect(screen.getByTestId("estado-aside").textContent).toBe("false");
    expect(screen.getByRole("link", { name: "Repuestos" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Contraer menú" }));
    expect(screen.getByTestId("estado-aside").textContent).toBe("true");
    await user.click(screen.getByRole("button", { name: "Inventario" }));
    expect(screen.getByTestId("estado-aside").textContent).toBe("false");
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.getByTestId("estado-aside").textContent).toBe("true"));

    await user.click(screen.getByRole("button", { name: "Expandir menú" }));
    fireEvent.keyDown(screen.getByRole("complementary", { name: "Navegación principal" }), { key: "Escape" });
    expect(screen.getByTestId("estado-aside").textContent).toBe("true");
  });

  it("mantiene el menú móvil inerte cuando está cerrado y permite cerrarlo con velo y Escape", async () => {
    cambiarViewport(390, 844);
    const user = userEvent.setup();
    render(<AsideHarness mobileMenuOpen />);
    const aside = screen.getByRole("complementary", { name: "Navegación principal" });

    expect(aside.getAttribute("aria-hidden")).not.toBe("true");
    expect(screen.getByRole("button", { name: "Cerrar menú" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar menú" }));
    expect(screen.getByTestId("estado-menu").textContent).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Abrir navegación" }));
    await user.click(screen.getByRole("button", { name: "Ingresos" }));
    expect(screen.getByRole("link", { name: "Venta de repuestos" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Ingresos" }));
    expect(screen.queryByRole("link", { name: "Venta de repuestos" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ingresos" }));
    expect(screen.getByRole("link", { name: "Venta de repuestos" })).toBeTruthy();
    fireEvent.keyDown(aside, { key: "Escape" });
    expect(screen.getByTestId("estado-menu").textContent).toBe("false");
  });

  it("filtra la navegación por permisos y marca el acceso denegado", () => {
    const sinPermisos = obtenerNavegacionAside("/inventario/productos", []);
    expect(sinPermisos.accesoDenegado).toBe(true);
    expect(sinPermisos.moduloActivo).toBeUndefined();
    expect(sinPermisos.navegacionVisible).toEqual([elementosAside[0]]);

    const crearSinLeer = obtenerNavegacionAside("/ingresos/nuevo/repuestos", ["INGRESOS.CREAR"]);
    expect(crearSinLeer.accesoDenegado).toBe(false);
    expect(crearSinLeer.moduloActivo?.nombre).toBe("Ingresos");
  });

  it("mantiene el foco dentro del menú móvil al tabular desde sus extremos", () => {
    cambiarViewport(390, 844);
    const rect = { width: 1, height: 1 } as DOMRect;
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue({ 0: rect, length: 1, item: (index: number) => index === 0 ? rect : null } as unknown as DOMRectList);
    const { container } = render(<AsideHarness mobileMenuOpen />);
    const aside = container.querySelector("aside")!;
    const controles = Array.from(aside.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)"))
      .filter((control) => !control.closest("[inert], [aria-hidden='true']"));
    expect(controles.length).toBeGreaterThan(1);
    controles[controles.length - 1].focus();
    fireEvent.keyDown(controles[controles.length - 1], { key: "Tab" });
    expect(document.activeElement).toBe(controles[0]);
    fireEvent.keyDown(controles[0], { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(controles[controles.length - 1]);
  });
  it("moves focus back after closing the mobile menu", async () => {
    cambiarViewport(390, 844);
    const user = userEvent.setup();
    render(<AsideHarness mobileMenuOpen />);
    await user.click(screen.getByRole("button", { name: "Ingresos" }));
    await user.click(screen.getByRole("link", { name: "Venta de repuestos" }));
    expect(screen.getByTestId("estado-menu").textContent).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /Abrir naveg/ }));
    await user.click(screen.getByRole("button", { name: /Cerrar men/ }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Abrir naveg/ }));
  });

  it("navigates to the summary on desktop", async () => {
    cambiarViewport(1440, 900);
    const user = userEvent.setup();
    render(<AsideHarness ruta="/inicio" />);
    await user.click(screen.getByRole("link", { name: "Resumen" }));
    expect(screen.getByTestId("estado-aside").textContent).toBe("true");
  });

  it("accepts Tab without trapping focus when the mobile menu has no controls", () => {
    cambiarViewport(390, 844);
    render(<AsideHarness mobileMenuOpen navEmpty />);
    const aside = screen.getByRole("complementary", { name: /Navegaci/ });
    fireEvent.keyDown(aside, { key: "Tab" });
    expect(aside.querySelectorAll("a[href], button:not(:disabled)")).toHaveLength(0);
  });
});

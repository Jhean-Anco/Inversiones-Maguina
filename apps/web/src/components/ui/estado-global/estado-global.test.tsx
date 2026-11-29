import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EstadoGlobal } from "./estado-global";

describe("EstadoGlobal", () => {
  it("presenta el esqueleto accesible mientras espera datos", () => {
    render(<EstadoGlobal tipo="cargando" />);
    const estado = screen.getByRole("status", { name: "Cargando" });
    expect(estado.getAttribute("aria-busy")).toBe("true");
    expect(estado.textContent).toContain("Cargando");
    expect(estado.querySelectorAll("div").length).toBeGreaterThan(2);
  });

  it("mantiene compatibilidad con estado vacío sencillo y admite título, texto e icono explícitos", () => {
    const { rerender } = render(<EstadoGlobal tipo="vacio"><span>Sin movimientos</span></EstadoGlobal>);
    expect(screen.getByText("Sin movimientos")).toBeTruthy();
    expect(screen.getByText("Sin movimientos").parentElement?.getAttribute("data-state")).toBe("vacio");

    rerender(<EstadoGlobal tipo="vacio" titulo="Sin cuentas" texto="Agrega una cuenta para empezar." icono="aviso" />);
    expect(screen.getByRole("status").textContent).toContain("Sin cuentas");
    expect(screen.getByText("Agrega una cuenta para empezar.")).toBeTruthy();
  });

  it.each([
    ["error" as const, "No se pudieron cargar los datos", "alert"],
    ["sin-resultados" as const, "Sin resultados", "status"],
    ["sin-permiso" as const, "No tienes permiso para ver esto", "status"],
  ])("muestra el estado %s con el rol y el título predeterminados", (tipo, titulo, rol) => {
    render(<EstadoGlobal tipo={tipo} texto="Intenta de nuevo." />);
    expect(screen.getByRole(rol).textContent).toContain(titulo);
    expect(screen.getByText("Intenta de nuevo.")).toBeTruthy();
  });

  it("admite textos y acción propios en un error", () => {
    const accion = vi.fn();
    render(<EstadoGlobal tipo="error" titulo="Falló la conexión" texto="Revisa la red." accion={<button type="button" onClick={accion}>Reintentar</button>} />);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(accion).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert").textContent).toContain("Falló la conexión");
  });
});

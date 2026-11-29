import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AccionPrincipalProvider, BotonAccionPrincipal, useAccionPrincipal } from "./accion-principal";

function Accion({ etiqueta, ejecutar, deshabilitada = false }: { etiqueta: string; ejecutar: () => void; deshabilitada?: boolean }) {
  useAccionPrincipal({ etiqueta, onClick: ejecutar, disabled: deshabilitada });
  return null;
}

function AccionesMutables({ primero, segundo }: { primero: () => void; segundo: () => void }) {
  const [mostrarSegundo, setMostrarSegundo] = useState(true);
  return <>
    <Accion etiqueta="Crear repuesto" ejecutar={primero} />
    {mostrarSegundo && <Accion etiqueta="Crear cotización" ejecutar={segundo} />}
    <button onClick={() => setMostrarSegundo((actual) => !actual)}>Alternar segunda acción</button>
  </>;
}

describe("acciones principales flotantes", () => {
  it("renderiza un botón independiente con etiqueta, icono y tipo personalizados", async () => {
    const user = userEvent.setup();
    const ejecutar = vi.fn();
    render(<BotonAccionPrincipal etiqueta="Acción propia" icono={<span>+</span>} type="submit" onClick={ejecutar} />);
    const boton = screen.getByRole("button", { name: "Acción propia" });
    expect(boton.getAttribute("type")).toBe("submit");
    expect(boton.getAttribute("title")).toBe("Acción propia");
    expect(screen.getByText("+")).toBeTruthy();
    await user.click(boton);
    expect(ejecutar).toHaveBeenCalledTimes(1);
  });

  it("ejecuta una sola acción, actualiza el callback y respeta el estado deshabilitado", async () => {
    const user = userEvent.setup();
    const ejecutar = vi.fn();
    const { rerender } = render(<AccionPrincipalProvider><Accion etiqueta="Crear venta" ejecutar={ejecutar} /></AccionPrincipalProvider>);
    const boton = screen.getByRole("button", { name: "Crear venta" });
    await user.click(boton);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    rerender(<AccionPrincipalProvider><Accion etiqueta="Crear venta" ejecutar={ejecutar} deshabilitada /></AccionPrincipalProvider>);
    expect(screen.getByRole("button", { name: "Crear venta" }).hasAttribute("disabled")).toBe(true);
  });

  it("abre y cierra el menú, ejecuta la acción elegida y omite etiquetas duplicadas", async () => {
    const user = userEvent.setup();
    const primero = vi.fn();
    const duplicada = vi.fn();
    const segundo = vi.fn();
    render(<AccionPrincipalProvider>
      <Accion etiqueta="Crear repuesto" ejecutar={primero} />
      <Accion etiqueta="Crear repuesto" ejecutar={duplicada} />
      <Accion etiqueta="Crear cotización" ejecutar={segundo} />
    </AccionPrincipalProvider>);
    const boton = screen.getByRole("button", { name: "Crear: repuesto o cotización" });
    expect(boton.getAttribute("aria-haspopup")).toBe("true");
    await user.click(boton);
    const menu = screen.getByRole("group", { name: "Acciones para crear" });
    expect(within(menu).getAllByRole("button", { name: "Crear repuesto" })).toHaveLength(1);
    await user.click(within(menu).getByRole("button", { name: "Crear cotización" }));
    expect(segundo).toHaveBeenCalledTimes(1);
    expect(primero).not.toHaveBeenCalled();
    expect(duplicada).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "Acciones para crear" })).toBeNull();
  });

  it("cierra el menú con Escape o al hacer clic fuera y limpia acciones desmontadas", async () => {
    const user = userEvent.setup();
    const primero = vi.fn();
    const segundo = vi.fn();
    render(<AccionPrincipalProvider><AccionesMutables primero={primero} segundo={segundo} /></AccionPrincipalProvider>);
    await user.click(screen.getByRole("button", { name: "Crear: repuesto o cotización" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Acciones para crear" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Crear: repuesto o cotización" }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("group", { name: "Acciones para crear" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Crear: repuesto o cotización" }));
    await user.click(screen.getByRole("button", { name: "Alternar segunda acción" }));
    await user.click(screen.getByRole("button", { name: "Crear repuesto" }));
    expect(primero).toHaveBeenCalledTimes(1);
    expect(segundo).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Crear repuesto" })).toBeTruthy();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Dialogo } from "./dialogo";

describe("Dialogo", () => {
  it("focaliza el primer control, atrapa Tab y devuelve el foco al cerrarse", () => {
    const previo = document.createElement("button");
    document.body.append(previo);
    previo.focus();
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{ } as DOMRect] as unknown as DOMRectList);
    const { unmount } = render(<Dialogo titulo="Editar" onCerrar={vi.fn()}>
      <button>Primero</button><button>Último</button>
    </Dialogo>);
    const primero = screen.getByRole("button", { name: "Cerrar" });
    const ultimo = screen.getByRole("button", { name: "Último" });
    expect(document.activeElement).toBe(primero);
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(ultimo);
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(primero);
    unmount();
    expect(document.activeElement).toBe(previo);
    rects.mockRestore();
    previo.remove();
  });

  it("cierra con Escape y con clic directo en el fondo", () => {
    const onCerrar = vi.fn();
    const { rerender } = render(<Dialogo titulo="Editar" onCerrar={onCerrar}><button>Guardar</button></Dialogo>);
    const modal = screen.getByRole("dialog");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCerrar).toHaveBeenCalledOnce();
    fireEvent.mouseDown(modal.parentElement!);
    expect(onCerrar).toHaveBeenCalledTimes(2);
    rerender(<Dialogo titulo="Editar" onCerrar={onCerrar}><button>Guardar</button></Dialogo>);
    fireEvent.mouseDown(screen.getByRole("dialog").firstElementChild!);
    expect(onCerrar).toHaveBeenCalledTimes(2);
  });

  it("respeta cerrable=false para Escape, fondo y botón X", () => {
    const onCerrar = vi.fn();
    render(<Dialogo titulo="Guardando" onCerrar={onCerrar} cerrable={false}><button>Guardar</button></Dialogo>);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
    expect((screen.getByRole("button", { name: "Cerrar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it("expone variantes accesibles y presentación opcional", () => {
    render(<Dialogo titulo="Confirmar" onCerrar={vi.fn()} tipo="alerta" ancho="lg" kicker="Atención" subtitulo="Revisa los datos" icono={<span>Icono</span>} pie={<button>Aceptar</button>} pantallaCompletaMovil className="extra"><p>Contenido</p></Dialogo>);
    expect(screen.getByRole("alertdialog", { name: "Confirmar" })).toBeTruthy();
    expect(screen.getByText("Atención")).toBeTruthy();
    expect(screen.getByText("Revisa los datos")).toBeTruthy();
    expect(screen.getByText("Icono")).toBeTruthy();
    expect(screen.getByText("Contenido")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aceptar" })).toBeTruthy();
    expect(screen.getByRole("alertdialog").className).toContain("dialogo-pantalla-completa-movil");
  });

  it("solo deja responder al diálogo superior y devuelve Escape al diálogo anterior", () => {
    const cerrarPrimero = vi.fn();
    const cerrarSegundo = vi.fn();
    const { rerender } = render(<><Dialogo titulo="Primero" onCerrar={cerrarPrimero}><button>Acción A</button></Dialogo><Dialogo titulo="Segundo" onCerrar={cerrarSegundo}><button>Acción B</button></Dialogo></>);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(cerrarSegundo).toHaveBeenCalledOnce();
    expect(cerrarPrimero).not.toHaveBeenCalled();
    rerender(<Dialogo titulo="Primero" onCerrar={cerrarPrimero}><button>Acción A</button></Dialogo>);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(cerrarPrimero).toHaveBeenCalledOnce();
  });

  it("admite foco inicial indicado y conserva Tab cuando no hay controles activos", () => {
    const onCerrar = vi.fn();
    const foco = document.createElement("button");
    document.body.append(foco);
    const ref = { current: foco };
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
    const { rerender } = render(<Dialogo titulo="Foco indicado" onCerrar={onCerrar} enfocarAlAbrir={ref}><button>Guardado</button></Dialogo>);
    expect(document.activeElement).toBe(foco);
    rerender(<Dialogo titulo="Sin controles" onCerrar={onCerrar} cerrable={false}><p>Solo lectura</p></Dialogo>);
    const evento = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    window.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
    rects.mockRestore();
    foco.remove();
  });

  it("deja que el navegador mueva el foco entre controles interiores", () => {
    const { getByRole } = render(<Dialogo titulo="Navegación" onCerrar={vi.fn()}><button>Uno</button><button>Dos</button><button>Tres</button></Dialogo>);
    const segundo = getByRole("button", { name: "Dos" });
    segundo.focus();
    const evento = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(evento);
    expect(document.activeElement).toBe(segundo);
    expect(evento.defaultPrevented).toBe(false);
  });
});

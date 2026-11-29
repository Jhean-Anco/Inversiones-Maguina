import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMenuAccionExclusivo } from "./menu-accion-exclusivo";

function MenuPrueba({ id }: { id: string }) {
  const menu = useMenuAccionExclusivo(id);
  return <div><span ref={menu.raizRef}><button type="button" aria-label={`Alternar ${id}`} onClick={menu.alternar}>alternar</button><button type="button" aria-label={`Cerrar ${id}`} onClick={menu.cerrar}>cerrar</button><button type="button" aria-label={`Dentro ${id}`}>dentro</button></span><output data-testid={`estado-${id}`}>{menu.fase}|{String(menu.abierto)}|{String(menu.presente)}</output></div>;
}

function avanzar(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

describe("useMenuAccionExclusivo", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("abre y cierra con transición, y reabre si se alterna mientras está cerrando", () => {
    vi.useFakeTimers();
    render(<MenuPrueba id="uno" />);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("abriendo|true|true");
    avanzar(160);
    expect(screen.getByTestId("estado-uno").textContent).toBe("abierto|true|true");

    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrando|false|true");
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("abierto|true|true");
    avanzar(200);
    expect(screen.getByTestId("estado-uno").textContent).toBe("abierto|true|true");
  });

  it("mantiene un solo menú abierto y transfiere la apertura al segundo", () => {
    vi.useFakeTimers();
    render(<><MenuPrueba id="uno" /><MenuPrueba id="dos" /></>);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.click(screen.getByRole("button", { name: "Alternar dos" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrando|false|true");
    expect(screen.getByTestId("estado-dos").textContent).toBe("cerrado|false|false");
    avanzar(140);
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrado|false|false");
    expect(screen.getByTestId("estado-dos").textContent).toBe("abriendo|true|true");
    avanzar(160);
    expect(screen.getByTestId("estado-dos").textContent).toBe("abierto|true|true");
  });

  it("redirige la transferencia al último menú solicitado mientras otro se cierra", () => {
    vi.useFakeTimers();
    render(<><MenuPrueba id="uno" /><MenuPrueba id="dos" /><MenuPrueba id="tres" /></>);
    fireEvent.pointerDown(document.body);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.click(screen.getByRole("button", { name: "Alternar dos" }));
    fireEvent.click(screen.getByRole("button", { name: "Alternar tres" }));
    avanzar(140);
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrado|false|false");
    expect(screen.getByTestId("estado-tres").textContent).toBe("abriendo|true|true");
    avanzar(160);
    expect(screen.getByTestId("estado-tres").textContent).toBe("abierto|true|true");
  });

  it("cierra por Escape o por un clic fuera, pero ignora el clic dentro del menú", () => {
    vi.useFakeTimers();
    render(<><MenuPrueba id="uno" /><button type="button">Exterior</button></>);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Dentro uno" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("abierto|true|true");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Exterior" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrando|false|true");
    avanzar(140);
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrado|false|false");

    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrando|false|true");
    avanzar(140);
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrado|false|false");
  });

  it("cancela una transferencia pendiente cuando se cierra el menú saliente", () => {
    vi.useFakeTimers();
    render(<><MenuPrueba id="uno" /><MenuPrueba id="dos" /></>);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.click(screen.getByRole("button", { name: "Alternar dos" }));
    fireEvent.click(screen.getByRole("button", { name: "Cerrar uno" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrando|false|true");
    avanzar(140);
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrado|false|false");
    expect(screen.getByTestId("estado-dos").textContent).toBe("cerrado|false|false");
  });

  it("ignora teclado ajeno, objetivos que no son nodos y cierres de otro menú", () => {
    vi.useFakeTimers();
    render(<><MenuPrueba id="uno" /><MenuPrueba id="dos" /></>);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.pointerDown(window);
    fireEvent.keyDown(window, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Cerrar dos" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("abierto|true|true");

    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    fireEvent.click(screen.getByRole("button", { name: "Cerrar uno" }));
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrando|false|true");
    avanzar(140);
    expect(screen.getByTestId("estado-uno").textContent).toBe("cerrado|false|false");
  });

  it("ignores the close request from another menu during a transfer", () => {
    vi.useFakeTimers();
    render(<><MenuPrueba id="uno" /><MenuPrueba id="dos" /></>);
    fireEvent.click(screen.getByRole("button", { name: "Alternar uno" }));
    avanzar(160);
    fireEvent.click(screen.getByRole("button", { name: "Alternar dos" }));
    fireEvent.click(screen.getByRole("button", { name: "Cerrar dos" }));
    avanzar(140);
    expect(screen.getByTestId("estado-dos").textContent).toBe("abriendo|true|true");
    avanzar(160);
    expect(screen.getByTestId("estado-dos").textContent).toBe("abierto|true|true");
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BuscadorEdicionNota } from "./buscador-edicion-nota";

type Item = { id: string; titulo: string; detalle: string; precio?: string };
const props = (buscar: (texto: string) => Promise<Item[]>, onElegir = vi.fn()) => ({
  etiqueta: "Buscar repuesto", buscar, onElegir,
  describir: (resultado: Item) => resultado,
});

afterEach(() => vi.useRealTimers());

describe("BuscadorEdicionNota", () => {
  it("valida texto corto, evita Enter y muestra los resultados y el precio opcional", async () => {
    vi.useFakeTimers();
    const buscar = vi.fn().mockResolvedValue([
      { id: "p1", titulo: "Filtro", detalle: "Unidad", precio: "S/ 20.00" },
      { id: "p2", titulo: "Aceite", detalle: "Litro" },
    ]);
    const onElegir = vi.fn();
    render(<BuscadorEdicionNota {...props(buscar, onElegir)} />);
    const input = screen.getByRole("searchbox", { name: "Buscar repuesto" });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByText(/cuatro caracteres/)).toBeNull();
    fireEvent.change(input, { target: { value: "abc" } });
    expect(screen.getByText("Escribe al menos cuatro caracteres para buscar.")).toBeTruthy();
    expect(buscar).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "  filt  " } });
    expect(screen.getByText("Buscando…")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(220); });
    expect(buscar).toHaveBeenCalledWith("filt");
    expect(screen.getByText("S/ 20.00")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Aceite/ }));
    expect(onElegir).toHaveBeenCalledWith({ id: "p2", titulo: "Aceite", detalle: "Litro" });
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("informa resultados vacíos y trata errores del buscador", async () => {
    vi.useFakeTimers();
    const buscar = vi.fn()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("Catálogo no disponible"))
      .mockRejectedValueOnce("fallo sin detalle");
    render(<BuscadorEdicionNota {...props(buscar)} placeholder="Consulta" />);
    const input = screen.getByRole("searchbox", { name: "Buscar repuesto" });
    for (const [texto, mensaje] of [
      ["nuevo repuesto", "No encontramos «nuevo repuesto»."],
      ["falla red", "Catálogo no disponible"],
      ["error raro", "No se pudo buscar."],
    ]) {
      fireEvent.change(input, { target: { value: texto } });
      await act(async () => { await vi.advanceTimersByTimeAsync(220); });
      expect(screen.getByText(mensaje)).toBeTruthy();
    }
  });

  it("cancela una consulta pendiente al cambiar el texto", async () => {
    vi.useFakeTimers();
    const buscar = vi.fn().mockResolvedValue([]);
    render(<BuscadorEdicionNota {...props(buscar)} />);
    const input = screen.getByRole("searchbox", { name: "Buscar repuesto" });
    fireEvent.change(input, { target: { value: "filtro" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    fireEvent.change(input, { target: { value: "aceite" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(220); });
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(buscar).toHaveBeenCalledWith("aceite");
  });

  it("ignora respuestas y errores de una búsqueda que ya quedó obsoleta", async () => {
    vi.useFakeTimers();
    const resoluciones: Array<(datos: Item[]) => void> = [];
    let rechazar: (error: Error) => void = () => undefined;
    const buscar = vi.fn()
      .mockImplementationOnce(() => new Promise<Item[]>((_, reject) => { rechazar = reject; }))
      .mockImplementationOnce(() => new Promise<Item[]>((resolve) => resoluciones.push(resolve)));
    render(<BuscadorEdicionNota {...props(buscar)} />);
    const input = screen.getByRole("searchbox", { name: "Buscar repuesto" });
    fireEvent.change(input, { target: { value: "filtro" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(220); });
    fireEvent.change(input, { target: { value: "aceite" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(220); });
    rechazar(new Error("error tardío"));
    resoluciones[0]([]);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText("No encontramos «aceite».")).toBeTruthy();
    expect(screen.queryByText("error tardío")).toBeNull();
  });
});

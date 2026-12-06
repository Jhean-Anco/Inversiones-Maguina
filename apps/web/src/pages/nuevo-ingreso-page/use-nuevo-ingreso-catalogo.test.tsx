import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useNuevoIngresoCatalogo } from "./use-nuevo-ingreso-catalogo";
import type { ProductoParaIngreso } from "../../services/ingresos.service";

const mocks = vi.hoisted(() => ({ buscarProductos: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarProductos: mocks.buscarProductos } }));

const producto = { presentacionId: "p1", codigo: "ABC123", nombre: "Filtro" } as ProductoParaIngreso;
function venta(overrides: Record<string, unknown> = {}) {
  return { busqueda: "", resultados: [], agregarProducto: vi.fn(), setBusqueda: vi.fn(), setError: vi.fn(), ...overrides } as unknown as Parameters<typeof useNuevoIngresoCatalogo>[0];
}

describe("useNuevoIngresoCatalogo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("agrega la coincidencia exacta o el único resultado al confirmar con Enter", () => {
    const exacta = venta({ busqueda: " abc123 ", resultados: [producto] });
    const { result, rerender } = renderHook(({ ingreso }) => useNuevoIngresoCatalogo(ingreso), { initialProps: { ingreso: exacta } });
    const event = { key: "Enter", preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLInputElement>;
    act(() => result.current.buscarProductoConEnter(event));
    expect(exacta.agregarProducto).toHaveBeenCalledWith(producto);
    expect(event.preventDefault).toHaveBeenCalled();

    const unico = venta({ busqueda: "algo", resultados: [producto] });
    rerender({ ingreso: unico });
    act(() => result.current.buscarProductoConEnter(event));
    expect(unico.agregarProducto).toHaveBeenCalledWith(producto);
    const varios = venta({ busqueda: "algo", resultados: [producto, producto] });
    rerender({ ingreso: varios });
    act(() => result.current.buscarProductoConEnter(event));
    expect(varios.agregarProducto).not.toHaveBeenCalled();
  });

  it("lee códigos rápidos, elimina el valor insertado y avisa sin tocar el buscador si no hay una coincidencia única", async () => {
    const ingreso = venta();
    mocks.buscarProductos.mockResolvedValueOnce([producto]).mockResolvedValueOnce([]);
    renderHook(() => useNuevoIngresoCatalogo(ingreso));
    const input = document.createElement("input");
    document.body.append(input);
    input.value = "ABC123";
    await act(async () => {
      for (const key of "ABC123") input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    expect(mocks.buscarProductos).toHaveBeenNthCalledWith(1, "ABC123", false, true, true);
    expect(ingreso.agregarProducto).toHaveBeenCalledWith(producto);
    expect(input.value).toBe("");

    await act(async () => {
      for (const key of "XYZ987") input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    expect(ingreso.setBusqueda).not.toHaveBeenCalled();
    expect(ingreso.setError).toHaveBeenCalledWith("No se encontró ningún artículo con el código XYZ987.");
    input.remove();
  });

  it("ignora teclas comunes y presenta errores de consulta del lector", async () => {
    const ingreso = venta();
    mocks.buscarProductos.mockRejectedValueOnce(new Error("Catálogo no disponible"));
    renderHook(() => useNuevoIngresoCatalogo(ingreso));
    const input = document.createElement("input");
    document.body.append(input);
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Control", ctrlKey: true, bubbles: true }));
      for (const key of "ERR123") input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
      await Promise.resolve();
    });
    expect(ingreso.setError).toHaveBeenCalledWith("Catálogo no disponible");
  });
});

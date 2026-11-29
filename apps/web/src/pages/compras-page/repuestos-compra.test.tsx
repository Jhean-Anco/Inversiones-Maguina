import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { useEntradasStock } from "../../hooks/use-entradas-stock";
import { RepuestosCompra } from "./repuestos-compra";

const reciente = { id: "prod-1", codigo: "FIL-1", nombre: "Filtro", detalle: "Marca Uno" };
const producto = { presentacionId: "pres-1", productoId: "prod-1", nombre: "Pastilla de freno", marca: "Marca Dos", presentacion: "Par", precio: "18.50" };
const detalle = { clave: "linea-1", productoId: "prod-1", presentacionId: "pres-1", codigo: "FIL-1", nombre: "Filtro", presentacion: "Unidad", unidad: "unidad", cantidad: "2", costoUnitario: "10.0000", importeTotal: "20.00", factor: 1 };
const makeModulo = (extra: Record<string, unknown> = {}) => ({
  productoBusqueda: "", cambiarBusquedaProducto: vi.fn(), productosEncontrados: [], buscandoProductos: false, productoElegido: "",
  productosRecientes: [], seleccionarProductoReciente: vi.fn().mockResolvedValue(undefined), seleccionarProductoCompra: vi.fn(), limpiarProductoElegido: vi.fn(),
  detalles: [], setDetalles: vi.fn(), quitarDetalle: vi.fn(), ...extra,
} as unknown as ReturnType<typeof useEntradasStock>);

describe("repuestos de una compra", () => {
  it("muestra búsqueda vacía y previene que Enter envíe el formulario", () => {
    const modulo = makeModulo();
    render(<RepuestosCompra modulo={modulo} onCrearRepuesto={vi.fn()} />);
    expect(screen.getByText("Aún no has seleccionado repuestos.")).toBeTruthy();
    expect(screen.getByText("Agrega el primer repuesto")).toBeTruthy();
    const input = screen.getByRole("searchbox", { name: "Buscar repuestos para comprar" });
    fireEvent.change(input, { target: { value: "filtro" } });
    expect(modulo.cambiarBusquedaProducto).toHaveBeenCalledWith("filtro");
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
  });

  it("presenta mínimo de búsqueda, indicador de espera y permite crear si no hay resultados", () => {
    const onCrearRepuesto = vi.fn();
    const { rerender } = render(<RepuestosCompra modulo={makeModulo({ productoBusqueda: "fil" })} onCrearRepuesto={onCrearRepuesto} />);
    expect(screen.getByText(/al menos cuatro caracteres/)).toBeTruthy();
    rerender(<RepuestosCompra modulo={makeModulo({ productoBusqueda: "filtro", buscandoProductos: true })} onCrearRepuesto={onCrearRepuesto} />);
    expect(screen.getByText(/Buscando en inventario/)).toBeTruthy();
    rerender(<RepuestosCompra modulo={makeModulo({ productoBusqueda: "inexistente", productosEncontrados: [] })} onCrearRepuesto={onCrearRepuesto} />);
    expect(screen.getByText(/No encontramos/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Crear repuesto/ }));
    expect(onCrearRepuesto).toHaveBeenCalledOnce();
  });

  it("selecciona resultados y recupera artículos recientes", async () => {
    const modulo = makeModulo({ productoBusqueda: "pastilla", productosEncontrados: [producto], productosRecientes: [reciente] });
    const { rerender } = render(<RepuestosCompra modulo={modulo} onCrearRepuesto={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Pastilla de freno/ }));
    expect(modulo.seleccionarProductoCompra).toHaveBeenCalledWith(producto);
    expect(modulo.limpiarProductoElegido).toHaveBeenCalledOnce();
    const recientes = makeModulo({ productosRecientes: [reciente] });
    rerender(<RepuestosCompra modulo={recientes} onCrearRepuesto={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Volver a agregar Filtro" }));
    await waitFor(() => expect(recientes.seleccionarProductoReciente).toHaveBeenCalledWith(reciente));
    expect(recientes.limpiarProductoElegido).toHaveBeenCalledOnce();
  });

  it("calcula el costo unitario al cambiar cantidad o total y permite retirar la línea", () => {
    const modulo = makeModulo({ detalles: [detalle] });
    render(<RepuestosCompra modulo={modulo} onCrearRepuesto={vi.fn()} />);
    expect(screen.getByRole("table", { name: "Repuestos de la compra" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cantidad de Filtro"), { target: { value: "4" } });
    const recalcular = (modulo.setDetalles as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(recalcular([detalle])[0]).toMatchObject({ cantidad: "4", importeTotal: "20.00", costoUnitario: "5.0000" });
    fireEvent.change(screen.getByLabelText("Total pagado por Filtro"), { target: { value: "0" } });
    const recalcularTotal = (modulo.setDetalles as unknown as ReturnType<typeof vi.fn>).mock.calls[1][0];
    expect(recalcularTotal([detalle])[0]).toMatchObject({ importeTotal: "0", costoUnitario: "0.0000" });
    fireEvent.click(screen.getByRole("button", { name: "Quitar Filtro" }));
    expect(modulo.quitarDetalle).toHaveBeenCalledWith("linea-1");
  });
});

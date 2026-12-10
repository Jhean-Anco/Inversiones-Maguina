import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CatalogoVenta } from "./catalogo-venta";
import type { useNuevoIngreso } from "../../hooks/use-nuevo-ingreso";
import type { ProductoParaIngreso, MototaxiParaIngreso } from "../../services/ingresos.service";

function venta(overrides: Record<string, unknown> = {}) {
  return {
    lineas: [], busqueda: "", setBusqueda: vi.fn(), buscando: false, resultados: [], productosRecientes: [], agregarProducto: vi.fn(), agregarProductoReciente: vi.fn(),
    busquedaMototaxi: "", setBusquedaMototaxi: vi.fn(), buscandoMototaxis: false, resultadosMototaxi: [], mototaxisRecientes: [], agregarMototaxi: vi.fn(), agregarMototaxiReciente: vi.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof useNuevoIngreso>;
}
const producto: ProductoParaIngreso = {
  productoId: "p1", presentacionId: "pr1", codigo: "F-1", nombre: "Filtro", marca: "Marca", afectoIgv: true, afectacionIgv: "GRAVADO",
  presentacion: "Unidad", unidadCodigo: "NIU", unidad: "Unidad", factorAUnidadBase: "1", precio: "25.00", stockBase: "4", listaPrecioCodigo: "GENERAL", listaPrecioNombre: "General",
};
const reciente = { id: "pr1", codigo: "F-1", nombre: "Filtro", detalle: "Unidad" };
const moto = (overrides: Partial<MototaxiParaIngreso> = {}) => ({ mototaxiModeloId: "m1", codigo: "MT-1", marca: "Bajaj", modelo: "RE", version: null, precioVenta: "5000", stockDisponible: 2, ...overrides });

describe("CatalogoVenta", () => {
  it("presenta recientes y búsquedas cortas, y permite volver a agregar un repuesto reciente", async () => {
    const user = userEvent.setup();
    const datos = venta({ productosRecientes: [reciente] });
    const props = { venta: datos, tipoVenta: "REPUESTOS" as const, onKeyDownBusquedaRepuesto: vi.fn() };
    const { rerender } = render(<CatalogoVenta {...props} />);
    expect(screen.getByRole("button", { name: "Volver a agregar Filtro" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver a agregar Filtro" }));
    expect(datos.agregarProductoReciente).toHaveBeenCalledWith(reciente);
    const busquedaCorta = venta({ busqueda: "abc" });
    rerender(<CatalogoVenta {...props} venta={busquedaCorta} />);
    expect(screen.getByText(/al menos cuatro caracteres/)).toBeTruthy();
    rerender(<CatalogoVenta {...props} venta={venta({ busqueda: "filtr", buscando: true })} />);
    expect(screen.getByText("Buscando en inventario…")).toBeTruthy();
  });

  it("muestra resultados de repuestos, bloquea los que no tienen precio y permite crear cuando no hay coincidencias", async () => {
    const user = userEvent.setup();
    const conPrecio = producto;
    const sinPrecio = { ...producto, presentacionId: "pr2", codigo: "S/P", nombre: "Sin precio", precio: null, tramos: [] } as unknown as ProductoParaIngreso;
    const datos = venta({ busqueda: "filtros", resultados: [conPrecio, sinPrecio] });
    const crear = vi.fn();
    const props = { venta: datos, tipoVenta: "REPUESTOS" as const, onCrearRepuesto: crear, onKeyDownBusquedaRepuesto: vi.fn() };
    const { rerender } = render(<CatalogoVenta {...props} />);
    await user.click(screen.getByRole("button", { name: "Agregar Filtro" }));
    expect(datos.agregarProducto).toHaveBeenCalledWith(conPrecio);
    expect((screen.getByRole("button", { name: "Agregar Sin precio" }) as HTMLButtonElement).disabled).toBe(true);
    const sinResultados = venta({ busqueda: "artículo nuevo" });
    rerender(<CatalogoVenta {...props} venta={sinResultados} />);
    await user.click(screen.getByRole("button", { name: /Crear repuesto/ }));
    expect(crear).toHaveBeenCalledTimes(1);
  });

  it("filtra modelos sin existencias o precio, agrega uno disponible y consulta el reciente", async () => {
    const user = userEvent.setup();
    const modeloPrecio = moto();
    const modeloSinStock = moto({ mototaxiModeloId: "m2", codigo: "MT-2", modelo: "RE 2", stockDisponible: 0 });
    const modeloSinPrecio = moto({ mototaxiModeloId: "m3", codigo: "MT-3", modelo: "RE 3", precioVenta: null });
    const recienteMoto = { id: "m1", codigo: "MT-1", nombre: "Bajaj RE" };
    const datos = venta({ busquedaMototaxi: "Bajaj", resultadosMototaxi: [modeloPrecio, modeloSinStock, modeloSinPrecio], mototaxisRecientes: [recienteMoto] });
    const props = { venta: datos, tipoVenta: "MOTOTAXIS" as const, onKeyDownBusquedaRepuesto: vi.fn() };
    const { rerender } = render(<CatalogoVenta {...props} />);
    await user.click(screen.getByRole("button", { name: "Agregar Bajaj RE" }));
    expect(datos.agregarMototaxi).toHaveBeenCalledWith(modeloPrecio);
    expect((screen.getByRole("button", { name: "Agregar Bajaj RE 2" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Agregar Bajaj RE 3" }) as HTMLButtonElement).disabled).toBe(true);
    const datosRecientes = venta({ mototaxisRecientes: [recienteMoto] });
    rerender(<CatalogoVenta {...props} venta={datosRecientes} />);
    await user.click(screen.getByRole("button", { name: "Volver a agregar Bajaj RE" }));
    expect(datosRecientes.agregarMototaxiReciente).toHaveBeenCalledWith(recienteMoto);
  });

  it("muestra precios por tramo, delega Enter en repuestos y bloquea el submit para mototaxis", () => {
    const teclaRepuesto = vi.fn();
    const porTramos = { ...producto, precio: null, tramos: [{ desde: 1, hasta: null, precio: "20.00" }] } as unknown as ProductoParaIngreso;
    const props = { venta: venta({ busqueda: "filtro", resultados: [porTramos] }), tipoVenta: "REPUESTOS" as const, onKeyDownBusquedaRepuesto: teclaRepuesto };
    const { rerender } = render(<CatalogoVenta {...props} />);
    expect(screen.getByText("Según lista y cantidad")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Agregar Filtro" }) as HTMLButtonElement).disabled).toBe(false);
    const inputRepuesto = screen.getByRole("textbox", { name: "Buscar repuestos para la venta" });
    fireEvent.keyDown(inputRepuesto, { key: "Enter" });
    expect(teclaRepuesto).toHaveBeenCalledOnce();

    const teclaMoto = vi.fn();
    rerender(<CatalogoVenta venta={venta({ busquedaMototaxi: "Bajaj" })} tipoVenta="MOTOTAXIS" onKeyDownBusquedaRepuesto={teclaMoto} />);
    const inputMoto = screen.getByRole("textbox", { name: "Buscar mototaxis disponibles" });
    const evento = fireEvent.keyDown(inputMoto, { key: "Enter" });
    expect(evento).toBe(false);
    expect(teclaMoto).not.toHaveBeenCalled();
    expect(screen.getByText("No hay mototaxis para mostrar")).toBeTruthy();
  });

  it("no ofrece crear un repuesto si no hay coincidencias ni se pasó permiso de alta", () => {
    render(<CatalogoVenta venta={venta({ busqueda: "artículo nuevo" })} tipoVenta="REPUESTOS" onKeyDownBusquedaRepuesto={vi.fn()} />);
    expect(screen.getByText("No hay repuestos para mostrar")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Crear repuesto/ })).toBeNull();
  });
});

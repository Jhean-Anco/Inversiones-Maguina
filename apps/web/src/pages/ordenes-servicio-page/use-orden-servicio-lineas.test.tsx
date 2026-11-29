import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductoParaIngreso } from "../../services/ingresos.service";
import { lineaServicioIncompleta, useOrdenServicioLineas } from "./use-orden-servicio-lineas";

const mocks = vi.hoisted(() => ({ buscar: vi.fn(), registrarReciente: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarProductos: mocks.buscar } }));
vi.mock("../../components/catalogo/use-catalogo-recientes", () => ({ useCatalogoRecientes: () => ({ recientes: [], registrar: mocks.registrarReciente }) }));

const producto: ProductoParaIngreso = {
  productoId: "p1", codigo: "REP-1", nombre: "Filtro", marca: "Marca", afectoIgv: true, afectacionIgv: "GRAVADO", presentacionId: "pres-1",
  presentacion: "Unidad", unidadCodigo: "NIU", unidad: "unidad", factorAUnidadBase: "1", precio: "25.00", stockBase: "5",
  listaPrecioCodigo: "BASE", listaPrecioNombre: "Base",
};

describe("líneas de órdenes de servicio", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => { callback(0); return 1; });
  });

  it("valida servicios incompletos, permite completarlos y agrega repuestos con limpieza del buscador", () => {
    expect(lineaServicioIncompleta({ tipo: "SERVICIO", descripcion: " ", nombreVisible: "", cantidad: "1", precioUnitario: "10", descuento: "0", afectacionIgv: "GRAVADO" })).toBe(true);
    expect(lineaServicioIncompleta({ tipo: "SERVICIO", descripcion: "Revisión", nombreVisible: "", cantidad: "0", precioUnitario: "10", descuento: "0", afectacionIgv: "GRAVADO" })).toBe(true);
    expect(lineaServicioIncompleta({ tipo: "SERVICIO", descripcion: "Revisión", nombreVisible: "", cantidad: "1", precioUnitario: "-1", descuento: "0", afectacionIgv: "GRAVADO" })).toBe(true);
    expect(lineaServicioIncompleta({ tipo: "PRODUCTO", presentacionId: "x", nombreVisible: "Filtro", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO", precioUnitario: "10" })).toBe(false);

    const setBusquedaProducto = vi.fn();
    const setProductos = vi.fn();
    const { result } = renderHook(() => useOrdenServicioLineas({ setBusquedaProducto, setProductos }));
    act(() => { result.current.agregarServicio(); });
    expect(result.current.lineas).toHaveLength(1);
    act(() => { result.current.agregarProducto(producto); });
    expect(result.current.errorServicio).toContain("Completa el servicio actual");
    expect(result.current.lineas).toHaveLength(1);

    act(() => { result.current.actualizarLinea(0, { descripcion: "Diagnóstico", precioUnitario: "0", cantidad: "1" }); });
    expect(result.current.errorServicio).toBe("");
    act(() => { result.current.agregarProducto(producto); });
    expect(result.current.lineas).toHaveLength(2);
    expect(result.current.lineas[1]).toMatchObject({ tipo: "PRODUCTO", presentacionId: "pres-1", cantidad: "1", precioUnitario: "25.00" });
    expect(mocks.registrarReciente).toHaveBeenCalledWith({ id: "pres-1", nombre: "Filtro", codigo: "REP-1", detalle: "Unidad" });
    expect(setBusquedaProducto).toHaveBeenCalledWith("");
    expect(setProductos).toHaveBeenCalledWith([]);
  });

  it("recupera repuestos recientes, informa si ya no existen y maneja errores de consulta", async () => {
    mocks.buscar.mockResolvedValueOnce([producto]).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useOrdenServicioLineas({ setBusquedaProducto: vi.fn(), setProductos: vi.fn() }));
    await act(async () => { await result.current.agregarProductoReciente({ id: "pres-1", nombre: "Filtro", codigo: "REP-1", detalle: "Unidad" }); });
    expect(result.current.lineas).toHaveLength(1);
    expect(mocks.buscar).toHaveBeenCalledWith("REP-1");

    await act(async () => { await result.current.agregarProductoReciente({ id: "desaparecido", nombre: "Otro", codigo: "REP-X", detalle: "Unidad" }); });
    expect(result.current.errorServicio).toContain("ya no aparece en el catálogo");
    await act(async () => { await result.current.agregarProductoReciente({ id: "pres-1", nombre: "Filtro", codigo: "REP-1", detalle: "Unidad" }); });
    await waitFor(() => expect(result.current.errorServicio).toBe("No se pudo actualizar el repuesto reciente."));
  });
});

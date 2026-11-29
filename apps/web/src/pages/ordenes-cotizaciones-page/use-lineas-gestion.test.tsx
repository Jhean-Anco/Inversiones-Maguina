import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductoParaIngreso } from "../../services/ingresos.service";
import { useLineasGestion } from "./use-lineas-gestion";

const mocks = vi.hoisted(() => ({ buscarProductos: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarProductos: mocks.buscarProductos } }));

const producto = (id = "presentacion-1"): ProductoParaIngreso => ({
  productoId: "producto-1", codigo: "FIL-1", nombre: "Filtro", marca: "Honda", afectoIgv: true, afectacionIgv: "GRAVADO",
  presentacionId: id, presentacion: "Unidad", unidadCodigo: "NIU", unidad: "Unidad", factorAUnidadBase: "1", precio: "12.50",
  stockBase: "8", listaPrecioCodigo: "GENERAL", listaPrecioNombre: "General",
});

async function avanzarBusqueda() {
  await act(async () => { await vi.advanceTimersByTimeAsync(220); await Promise.resolve(); await Promise.resolve(); });
}

describe("useLineasGestion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    mocks.buscarProductos.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("espera cuatro caracteres, recorta resultados y resetea la búsqueda tras agregar", async () => {
    const setError = vi.fn();
    const resultados = Array.from({ length: 12 }, (_, indice) => producto(`p-${indice}`));
    mocks.buscarProductos.mockResolvedValue(resultados);
    const { result } = renderHook(() => useLineasGestion({ setError }));

    act(() => result.current.setBusquedaProducto(" fil"));
    await avanzarBusqueda();
    expect(mocks.buscarProductos).not.toHaveBeenCalled();
    expect(result.current.buscandoProductos).toBe(false);

    act(() => result.current.setBusquedaProducto(" filtro "));
    expect(result.current.buscandoProductos).toBe(true);
    await avanzarBusqueda();
    expect(result.current.productos).toHaveLength(10);
    expect(mocks.buscarProductos).toHaveBeenCalledWith("filtro");

    act(() => result.current.agregarProducto(resultados[0]));
    expect(result.current.lineas).toEqual([expect.objectContaining({ tipo: "PRODUCTO", presentacionId: "p-0", precioUnitario: "12.50", cantidad: "1" })]);
    expect(result.current.busquedaProducto).toBe("");
    expect(result.current.productos).toEqual([]);
    expect(result.current.productosRecientes[0]).toEqual({ id: "p-0", nombre: "Filtro", codigo: "FIL-1", detalle: "Unidad" });
  });

  it("ignora una respuesta obsoleta cuando la consulta cambia mientras la anterior sigue pendiente", async () => {
    let resolverPrimera!: (valores: ProductoParaIngreso[]) => void;
    mocks.buscarProductos.mockImplementationOnce(() => new Promise((resolve) => { resolverPrimera = resolve; }))
      .mockResolvedValueOnce([producto("actual")]);
    const { result } = renderHook(() => useLineasGestion({ setError: vi.fn() }));

    act(() => result.current.setBusquedaProducto("primera"));
    await avanzarBusqueda();
    expect(mocks.buscarProductos).toHaveBeenCalledTimes(1);
    act(() => result.current.setBusquedaProducto("segunda"));
    await avanzarBusqueda();
    expect(result.current.productos[0]?.presentacionId).toBe("actual");

    await act(async () => { resolverPrimera([producto("obsoleta")]); });
    expect(result.current.productos.map((item) => item.presentacionId)).toEqual(["actual"]);
  });

  it("ignora errores de consultas antiguas y siempre concluye la búsqueda vigente", async () => {
    let rechazarPrimera!: (error: Error) => void;
    mocks.buscarProductos.mockImplementationOnce(() => new Promise((_, reject) => { rechazarPrimera = reject; }))
      .mockResolvedValueOnce([producto("vigente")]);
    const { result } = renderHook(() => useLineasGestion({ setError: vi.fn() }));
    act(() => result.current.setBusquedaProducto("anterior"));
    await avanzarBusqueda();
    act(() => result.current.setBusquedaProducto("vigente"));
    await avanzarBusqueda();
    expect(result.current.productos[0]?.presentacionId).toBe("vigente");
    await act(async () => { rechazarPrimera(new Error("respuesta tardía")); await Promise.resolve(); await Promise.resolve(); });
    expect(result.current.productos[0]?.presentacionId).toBe("vigente");
    expect(result.current.buscandoProductos).toBe(false);
  });

  it("limpia el estado y el indicador de carga cuando falla la búsqueda actual", async () => {
    mocks.buscarProductos.mockRejectedValueOnce(new Error("sin red"));
    const { result } = renderHook(() => useLineasGestion({ setError: vi.fn() }));
    act(() => result.current.setBusquedaProducto("filtro"));
    await avanzarBusqueda();
    expect(result.current.buscandoProductos).toBe(false);
    expect(result.current.productos).toEqual([]);
  });

  it("recupera recientes, informa si desaparecieron o si falla el catálogo y valida líneas de servicio", async () => {
    const setError = vi.fn();
    const { result } = renderHook(() => useLineasGestion({ setError }));
    const reciente = { id: "presentacion-1", nombre: "Filtro", codigo: "FIL-1", detalle: "Unidad" };
    mocks.buscarProductos.mockResolvedValueOnce([producto()]);
    await act(async () => { await result.current.agregarProductoReciente(reciente); });
    expect(result.current.lineas).toHaveLength(1);

    mocks.buscarProductos.mockResolvedValueOnce([producto("otra")]);
    await act(async () => { await result.current.agregarProductoReciente(reciente); });
    expect(setError).toHaveBeenLastCalledWith("Ese repuesto ya no aparece en el catálogo. Búscalo nuevamente para actualizar sus datos.");
    mocks.buscarProductos.mockRejectedValueOnce(new Error("offline"));
    await act(async () => { await result.current.agregarProductoReciente(reciente); });
    expect(setError).toHaveBeenLastCalledWith("No se pudo actualizar el repuesto reciente.");

    const servicioIncompleto = { tipo: "SERVICIO" as const, nombreVisible: "", descuento: "0", afectacionIgv: "GRAVADO" as const };
    for (const cambios of [
      { descripcion: "", cantidad: "1", precioUnitario: "10" },
      { descripcion: undefined, cantidad: "1", precioUnitario: "10" },
      { descripcion: "Servicio", cantidad: "abc", precioUnitario: "10" },
      { descripcion: "Servicio", cantidad: "0", precioUnitario: "10" },
      { descripcion: "Servicio", cantidad: "1", precioUnitario: "" },
      { descripcion: "Servicio", cantidad: "1", precioUnitario: "abc" },
      { descripcion: "Servicio", cantidad: "1", precioUnitario: "-1" },
    ]) {
      act(() => result.current.setLineas([{ ...servicioIncompleto, ...cambios }]));
      act(() => result.current.agregarServicioCotizacion());
      expect(setError).toHaveBeenLastCalledWith("Completa la descripción, cantidad y precio del servicio antes de agregar otro.");
      expect(result.current.lineas).toHaveLength(1);
    }

    act(() => result.current.setLineas([{ tipo: "SERVICIO", descripcion: "Cambio de aceite", nombreVisible: "Cambio de aceite", cantidad: "1", precioUnitario: "15", descuento: "0", afectacionIgv: "GRAVADO" }]));
    act(() => result.current.agregarServicioCotizacion());
    expect(result.current.lineas).toHaveLength(2);
    expect(result.current.lineas[1]).toMatchObject({ tipo: "SERVICIO", descripcion: "", cantidad: "1", precioUnitario: "" });
    expect(setError).toHaveBeenLastCalledWith("");
    act(() => result.current.actualizarLineaCotizacion(1, { descripcion: "Diagnóstico", precioUnitario: "25" }));
    expect(result.current.lineas[1]).toMatchObject({ descripcion: "Diagnóstico", precioUnitario: "25" });
    act(() => result.current.eliminarLineaCotizacion(0));
    expect(result.current.lineas).toHaveLength(1);
  });

  it("enfoca y desplaza hasta la descripción del nuevo servicio cuando el campo existe", () => {
    const campo = { scrollIntoView: vi.fn(), focus: vi.fn() } as unknown as HTMLInputElement;
    vi.spyOn(document, "getElementById").mockReturnValue(campo);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => { callback(0); return 1; });
    const { result } = renderHook(() => useLineasGestion({ setError: vi.fn() }));
    act(() => result.current.agregarProducto(producto()));
    act(() => result.current.agregarServicioCotizacion());
    expect(document.getElementById).toHaveBeenCalledWith("cotizacion-servicio-descripcion-1");
    expect(result.current.lineas).toHaveLength(2);
    expect(campo.scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
    expect(campo.focus).toHaveBeenCalledWith({ preventScroll: true });
    vi.restoreAllMocks();
  });
});

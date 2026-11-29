import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import { useDatosMototaxis } from "./use-datos-mototaxis";

const mocks = vi.hoisted(() => ({ navegar: vi.fn(), marcas: vi.fn(), modelos: vi.fn(), proveedores: vi.fn(), compras: vi.fn(), garantias: vi.fn(), reclamos: vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navegar }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { marcas: mocks.marcas, modelos: mocks.modelos, proveedores: mocks.proveedores, compras: mocks.compras, garantias: mocks.garantias, reclamos: mocks.reclamos } }));

describe("useDatosMototaxis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.marcas.mockResolvedValue([{ id: "marca-1", nombre: "Honda" }]);
    mocks.modelos.mockResolvedValue([{ id: "modelo-1", nombre: "Cargo 200" }]);
    mocks.proveedores.mockResolvedValue([{ id: "prov-1", nombre: "Proveedor Uno" }]);
    mocks.compras.mockResolvedValue([{ id: "compra-1" }]);
    mocks.garantias.mockResolvedValue([{ id: "garantia-1" }]);
    mocks.reclamos.mockResolvedValue([{ id: "reclamo-1" }]);
  });

  it("carga en paralelo marcas, modelos, proveedores y compras de la sección compras", async () => {
    const { result } = renderHook(() => useDatosMototaxis({ seccion: "compras", busquedaCompras: "" }));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current).toMatchObject({ marcas: [{ id: "marca-1" }], modelos: [{ id: "modelo-1" }], proveedores: [{ id: "prov-1" }], compras: [{ id: "compra-1" }], error: "" });
    expect(mocks.compras).toHaveBeenCalledWith("");
    expect(mocks.marcas).toHaveBeenCalledOnce();
    expect(mocks.modelos).toHaveBeenCalledOnce();
    expect(mocks.proveedores).toHaveBeenCalledOnce();
    expect(mocks.garantias).not.toHaveBeenCalled();
  });

  it("carga garantías y reclamos al entrar a la sección garantías", async () => {
    const { result } = renderHook(() => useDatosMototaxis({ seccion: "garantias", busquedaCompras: "" }));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current).toMatchObject({ garantias: [{ id: "garantia-1" }], reclamos: [{ id: "reclamo-1" }] });
    expect(mocks.garantias).toHaveBeenCalledOnce();
    expect(mocks.reclamos).toHaveBeenCalledOnce();
    expect(mocks.compras).not.toHaveBeenCalled();
  });

  it("aplica la búsqueda actualizada tras el debounce y limpia errores al recargar", async () => {
    const { result, rerender } = renderHook((props: { seccion: "compras"; busquedaCompras: string }) => useDatosMototaxis(props), { initialProps: { seccion: "compras", busquedaCompras: "" } });
    await waitFor(() => expect(result.current.cargando).toBe(false));
    rerender({ seccion: "compras", busquedaCompras: "ana" });
    await waitFor(() => expect(mocks.compras).toHaveBeenLastCalledWith("ana"), { timeout: 1000 });
    mocks.compras.mockRejectedValueOnce(new Error("No se pudo cargar"));
    await act(async () => { await result.current.cargar(); });
    expect(result.current.error).toBe("No se pudo cargar");
  });

  it("redirige en 401, comunica otros errores y no consulta catálogos en movimientos", async () => {
    const { result, rerender } = renderHook((props: { seccion: "compras" | "movimientos"; busquedaCompras: string }) => useDatosMototaxis(props), { initialProps: { seccion: "compras", busquedaCompras: "" } });
    await waitFor(() => expect(result.current.cargando).toBe(false));
    act(() => result.current.manejarError(new ErrorApi("Sesión vencida", 401)));
    expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true });
    act(() => result.current.manejarError("fallo"));
    expect(result.current.error).toBe("No se pudo completar la operación.");
    const requests = mocks.compras.mock.calls.length;
    rerender({ seccion: "movimientos", busquedaCompras: "" });
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(mocks.compras).toHaveBeenCalledTimes(requests);
    expect(mocks.garantias).not.toHaveBeenCalled();
  });
});

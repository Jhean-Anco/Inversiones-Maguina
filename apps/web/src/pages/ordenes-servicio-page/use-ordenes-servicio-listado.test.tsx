import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import { servicioIngresos } from "../../services/ingresos.service";
import { useOrdenesServicioListado } from "./use-ordenes-servicio-listado";

const mocks = vi.hoisted(() => ({ navegar: vi.fn(), listar: vi.fn() }));
vi.mock("react-router-dom", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router-dom")>();
  return { ...original, useNavigate: () => mocks.navegar };
});
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { listarOrdenesServicio: mocks.listar } }));

describe("listado de órdenes de servicio", () => {
  beforeEach(() => vi.resetAllMocks());

  it("carga el directorio y repite la consulta al cambiar el texto", async () => {
    mocks.listar.mockResolvedValue([]);
    const { result } = renderHook(() => useOrdenesServicioListado());
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(mocks.listar).toHaveBeenCalledWith("");
    act(() => { result.current.setBusqueda("OS01"); });
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith("OS01"), { timeout: 1000 });
    expect(result.current.error).toBe("");
  });

  it("redirige si la sesión caducó y conserva errores normales en el listado", async () => {
    mocks.listar.mockRejectedValueOnce(new ErrorApi("Sesión vencida", 401));
    const sesion = renderHook(() => useOrdenesServicioListado());
    await waitFor(() => expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true }));
    expect(sesion.result.current.cargando).toBe(false);
    sesion.unmount();

    mocks.listar.mockRejectedValueOnce(new Error("API fuera de servicio"));
    const fallo = renderHook(() => useOrdenesServicioListado());
    await waitFor(() => expect(fallo.result.current.error).toBe("API fuera de servicio"));
    expect(fallo.result.current.cargando).toBe(false);
    expect(servicioIngresos.listarOrdenesServicio).toBe(mocks.listar);
  });
});

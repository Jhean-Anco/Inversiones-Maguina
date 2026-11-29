import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DatosCuentaFinanciera } from "./finanzas.service";
import { servicioFinanzas } from "./finanzas.service";

const mocks = vi.hoisted(() => ({ solicitarApi: vi.fn() }));

vi.mock("./api-cliente", () => ({ solicitarApi: mocks.solicitarApi }));

describe("servicioFinanzas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.solicitarApi.mockResolvedValue({});
  });

  it("construye las rutas de consulta y codifica el rango de composición", async () => {
    await servicioFinanzas.resumen();
    await servicioFinanzas.flujo("SEMANA");
    await servicioFinanzas.composicion("2026-11-01", "2026-11-30");
    await servicioFinanzas.listar();
    await servicioFinanzas.opciones();

    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(1, "/finanzas/cuentas/resumen");
    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(2, "/finanzas/cuentas/flujo?periodo=SEMANA");
    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(3, "/finanzas/cuentas/composicion?desde=2026-11-01&hasta=2026-11-30");
    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(4, "/finanzas/cuentas");
    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(5, "/finanzas/cuentas/opciones");
  });

  it("envía cuerpos JSON en alta, edición y cambio de estado", async () => {
    const cuenta = { tipo: "BANCO", nombre: "Cuenta operativa", entidad: "Banco" } as DatosCuentaFinanciera;
    await servicioFinanzas.crear(cuenta);
    await servicioFinanzas.actualizar("cuenta/1", cuenta);
    await servicioFinanzas.cambiarEstado("cuenta/1", false);

    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(1, "/finanzas/cuentas", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuenta),
    });
    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(2, "/finanzas/cuentas/cuenta%2F1", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuenta),
    });
    expect(mocks.solicitarApi).toHaveBeenNthCalledWith(3, "/finanzas/cuentas/cuenta%2F1/estado", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activa: false }),
    });
  });
});

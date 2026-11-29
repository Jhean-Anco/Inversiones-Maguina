import { describe, expect, it, vi } from "vitest";
import { solicitarApiCacheada } from "./api-cliente";
import { servicioPersonal, type PersonaPersonal } from "./personal.service";

vi.mock("./api-cliente", () => ({ solicitarApiCacheada: vi.fn() }));

describe("servicioPersonal", () => {
  it("lista el personal por el endpoint autenticado de personas", async () => {
    const personal: PersonaPersonal[] = [{
      id: "persona-1", codigo: "EMP-01", fechaIngreso: "2026-01-12", cargo: "Administración",
      numeroDocumento: "12345678", tipoDocumento: "DNI", nombres: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null,
    }];
    vi.mocked(solicitarApiCacheada).mockResolvedValueOnce(personal);

    await expect(servicioPersonal.listar()).resolves.toEqual(personal);
    expect(solicitarApiCacheada).toHaveBeenCalledOnce();
    expect(solicitarApiCacheada).toHaveBeenCalledWith("/personas/personal");
  });
});

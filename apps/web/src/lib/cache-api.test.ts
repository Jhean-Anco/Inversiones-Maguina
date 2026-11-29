import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cacheApi, guardarCache, leerCache, vaciarCache } from "./cache-api";
import { solicitarApi, solicitarApiCacheada } from "../services/api-cliente";

function respuesta(datos: unknown) {
  return new Response(JSON.stringify(datos), { status: 200, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => vaciarCache());
afterEach(() => vi.unstubAllGlobals());

describe("cache-api", () => {
  it("devuelve la entrada vigente y descarta la vencida", () => {
    guardarCache("a", [1], 1_000, 0);
    expect(leerCache("a", 500)).toEqual([1]);
    expect(leerCache("a", 1_000)).toBeUndefined();
    expect(cacheApi.getState().entradas.a).toBeUndefined();
  });

  it("vaciarCache elimina todas las entradas", () => {
    guardarCache("a", 1, 60_000);
    guardarCache("b", 2, 60_000);
    vaciarCache();
    expect(cacheApi.getState().entradas).toEqual({});
  });
});

describe("solicitarApiCacheada", () => {
  it("reutiliza la respuesta mientras está vigente", async () => {
    const fetchFalso = vi.fn(async () => respuesta([{ codigo: "EFECTIVO" }]));
    vi.stubGlobal("fetch", fetchFalso);
    await solicitarApiCacheada("/ingresos/medios-pago");
    const segunda = await solicitarApiCacheada("/ingresos/medios-pago");
    expect(segunda).toEqual([{ codigo: "EFECTIVO" }]);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("vuelve a consultar tras cualquier escritura exitosa", async () => {
    const fetchFalso = vi.fn(async () => respuesta({ ok: true }));
    vi.stubGlobal("fetch", fetchFalso);
    await solicitarApiCacheada("/mototaxis/marcas");
    await solicitarApi("/ingresos", { method: "POST", body: "{}" });
    await solicitarApiCacheada("/mototaxis/marcas");
    expect(fetchFalso).toHaveBeenCalledTimes(3);
  });

  it("no guarda una lectura que empezó antes de una escritura", async () => {
    let liberarLectura!: (r: Response) => void;
    const fetchFalso = vi.fn((_url: string, opciones?: RequestInit) => {
      if (opciones?.method === "POST") return Promise.resolve(respuesta({ ok: true }));
      if (fetchFalso.mock.calls.length === 1) return new Promise<Response>((r) => { liberarLectura = r; });
      return Promise.resolve(respuesta(["nuevo"]));
    });
    vi.stubGlobal("fetch", fetchFalso);
    const lectura = solicitarApiCacheada("/empresa");
    await solicitarApi("/empresa", { method: "PUT", body: "{}" });
    liberarLectura(respuesta(["viejo"]));
    await lectura;
    expect(await solicitarApiCacheada("/empresa")).toEqual(["nuevo"]);
  });

  it("no invalida cuando la escritura falla", async () => {
    const fetchFalso = vi.fn(async (_url: string, opciones?: RequestInit) =>
      opciones?.method === "POST" ? new Response("{}", { status: 400 }) : respuesta([1]));
    vi.stubGlobal("fetch", fetchFalso);
    await solicitarApiCacheada("/personas/personal");
    await expect(solicitarApi("/ingresos", { method: "POST", body: "{}" })).rejects.toThrow();
    await solicitarApiCacheada("/personas/personal");
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

async function cargarConVersion(version: string) {
  vi.resetModules();
  vi.stubGlobal("__VERSION_APP__", version);
  return import("./version-app");
}

afterEach(() => vi.unstubAllGlobals());

describe("hayVersionNueva", () => {
  it("no consulta nada en desarrollo", async () => {
    const { hayVersionNueva } = await cargarConVersion("dev");
    const consultar = vi.fn();
    expect(await hayVersionNueva(consultar)).toBe(false);
    expect(consultar).not.toHaveBeenCalled();
  });

  it("detecta un build distinto publicado en /version.json sin caché HTTP", async () => {
    const { hayVersionNueva } = await cargarConVersion("abc");
    const consultar = vi.fn(async () => new Response(JSON.stringify({ version: "xyz" })));
    expect(await hayVersionNueva(consultar as unknown as typeof fetch)).toBe(true);
    expect(consultar).toHaveBeenCalledWith(expect.stringMatching(/^\/version\.json\?t=/), { cache: "no-store" });
  });

  it("no reporta cambio con la misma versión, error HTTP o sin red", async () => {
    const { hayVersionNueva } = await cargarConVersion("abc");
    expect(await hayVersionNueva((async () => new Response(JSON.stringify({ version: "abc" }))) as unknown as typeof fetch)).toBe(false);
    expect(await hayVersionNueva((async () => new Response("", { status: 404 })) as unknown as typeof fetch)).toBe(false);
    expect(await hayVersionNueva((async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBe(false);
  });
});

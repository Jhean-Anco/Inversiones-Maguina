import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";

const mocks = vi.hoisted(() => ({ vaciarCache: vi.fn() }));
vi.mock("./cache-api", () => ({ vaciarCache: mocks.vaciarCache }));

async function cargarConVersion(version: string) {
  vi.resetModules();
  vi.stubGlobal("__VERSION_APP__", version);
  return import("./version-app");
}

async function cargarSinVersion() {
  vi.resetModules();
  vi.unstubAllGlobals();
  return import("./version-app");
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function interceptarRecarga(ventanaAislada = false) {
  const recargar = vi.fn();
  if (ventanaAislada) {
    const ventana = new EventTarget();
    Object.defineProperty(ventana, "location", { value: { reload: recargar } });
    vi.stubGlobal("window", ventana);
    return { ventanaReal: ventana, recargar };
  }
  const ventanaReal = window;
  vi.stubGlobal("window", new Proxy(ventanaReal, {
    get(target, propiedad) {
      if (propiedad === "location") return { reload: recargar };
      const valor = Reflect.get(target, propiedad, target);
      return typeof valor === "function" ? valor.bind(target) : valor;
    },
  }));
  return { ventanaReal, recargar };
}

describe("hayVersionNueva", () => {
  it("usa dev cuando el build no define una versión", async () => {
    const { VERSION_APP, hayVersionNueva } = await cargarSinVersion();
    const consultar = vi.fn();
    expect(VERSION_APP).toBe("dev");
    expect(await hayVersionNueva(consultar)).toBe(false);
    expect(consultar).not.toHaveBeenCalled();
  });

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

describe("useVersionApp", () => {
  it("no recarga la ruta cuando el servidor aún publica el mismo build", async () => {
    const { useVersionApp } = await cargarConVersion("build-1");
    mocks.vaciarCache.mockClear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ version: "build-1" }))));
    function Probe() {
      useVersionApp();
      const navegar = useNavigate();
      return createElement("button", { onClick: () => navegar("/ventas") }, "Ir a ventas");
    }
    render(createElement(MemoryRouter, null, createElement(Probe)));
    const { recargar } = interceptarRecarga();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await Promise.resolve(); });
    expect(mocks.vaciarCache).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ir a ventas" }));
    expect(recargar).not.toHaveBeenCalled();
  });

  it("no instala comprobaciones periódicas cuando corre en desarrollo", async () => {
    const { useVersionApp } = await cargarConVersion("dev");
    const consultar = vi.fn();
    vi.stubGlobal("fetch", consultar);
    function Probe() {
      useVersionApp();
      const navegar = useNavigate();
      return createElement("button", { onClick: () => navegar("/ventas") }, "Ir a ventas");
    }
    render(createElement(MemoryRouter, null, createElement(Probe)));
    const { recargar } = interceptarRecarga();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    fireEvent.click(screen.getByRole("button", { name: "Ir a ventas" }));
    expect(consultar).not.toHaveBeenCalled();
    expect(recargar).not.toHaveBeenCalled();
  });

  it("revisa al volver a una pestaña visible, limpia caché una sola vez y recarga en la siguiente ruta", async () => {
    const { useVersionApp } = await cargarConVersion("build-1");
    mocks.vaciarCache.mockClear();
    const consultar = vi.fn(async () => new Response(JSON.stringify({ version: "build-2" })));
    vi.stubGlobal("fetch", consultar);
    function Navegacion() {
      useVersionApp();
      const navegar = useNavigate();
      return createElement("button", { onClick: () => navegar("/ventas") }, "Ir a ventas");
    }
    render(createElement(MemoryRouter, { initialEntries: ["/inicio"] }, createElement(Navegacion)));
    const { recargar } = interceptarRecarga();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(consultar).not.toHaveBeenCalled();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await Promise.resolve(); });
    expect(consultar).toHaveBeenCalledOnce();
    expect(mocks.vaciarCache).toHaveBeenCalledOnce();
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await Promise.resolve(); });
    expect(consultar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Ir a ventas" }));
    expect(recargar).toHaveBeenCalledOnce();
  });

  it("ignora una comprobación que termina después del desmontaje y libera el temporizador", async () => {
    vi.useFakeTimers();
    const { useVersionApp, INTERVALO_VERSION_MS } = await cargarConVersion("build-1");
    let resolver!: (respuesta: Response) => void;
    const consultar = vi.fn(() => new Promise<Response>((resolve) => { resolver = resolve; }));
    vi.stubGlobal("fetch", consultar);
    function Probe() { useVersionApp(); return null; }
    const { unmount } = render(createElement(MemoryRouter, null, createElement(Probe)));
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(consultar).toHaveBeenCalledOnce();
    unmount();
    resolver(new Response(JSON.stringify({ version: "build-2" })));
    await act(async () => { await Promise.resolve(); });
    expect(mocks.vaciarCache).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(INTERVALO_VERSION_MS * 2); });
    expect(consultar).toHaveBeenCalledOnce();
  });
});

describe("instalarRecargaPorChunkFallido", () => {
  it("previene ciclos de recarga para el mismo build", async () => {
    const { instalarRecargaPorChunkFallido } = await cargarConVersion("build-1");
    mocks.vaciarCache.mockClear();
    sessionStorage.clear();
    const { ventanaReal, recargar } = interceptarRecarga(true);
    instalarRecargaPorChunkFallido();
    const primero = new Event("vite:preloadError", { cancelable: true });
    ventanaReal.dispatchEvent(primero);
    expect(primero.defaultPrevented).toBe(true);
    expect(sessionStorage.getItem("magina:recarga-por-chunk")).toBe("build-1");
    expect(mocks.vaciarCache).toHaveBeenCalledOnce();
    expect(recargar).toHaveBeenCalledOnce();
    const segundo = new Event("vite:preloadError", { cancelable: true });
    ventanaReal.dispatchEvent(segundo);
    expect(segundo.defaultPrevented).toBe(false);
    expect(mocks.vaciarCache).toHaveBeenCalledOnce();
  });

  it("continúa si sessionStorage lanza error", async () => {
    const { instalarRecargaPorChunkFallido } = await cargarConVersion("build-1");
    mocks.vaciarCache.mockClear();
    vi.stubGlobal("sessionStorage", { getItem: () => { throw new Error("storage bloqueado"); }, setItem: () => { throw new Error("storage bloqueado"); } });
    const { ventanaReal, recargar } = interceptarRecarga(true);
    instalarRecargaPorChunkFallido();
    const error = new Event("vite:preloadError", { cancelable: true });
    ventanaReal.dispatchEvent(error);
    expect(error.defaultPrevented).toBe(true);
    expect(mocks.vaciarCache).toHaveBeenCalledOnce();
    expect(recargar).toHaveBeenCalledOnce();
  });
});

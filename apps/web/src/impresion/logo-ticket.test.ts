import { beforeEach, describe, expect, it, vi } from "vitest";

describe("logo-ticket", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("convierte RGBA a bitmap empaquetado y mezcla transparencia con blanco", async () => {
    const { logoDesdePixeles, ANCHO_LOGO_PUNTOS } = await import("./logo-ticket");
    const resultado = logoDesdePixeles(new Uint8ClampedArray([
      0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0,
    ]), 3, 1);
    expect(ANCHO_LOGO_PUNTOS).toBe(288);
    expect([...resultado.negro]).toEqual([1, 0, 0]);
    expect([...resultado.bytes]).toEqual([0x80]);
  });

  it("retorna null en respuestas HTTP fallidas y permite reintentar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const { cargarLogoTicket } = await import("./logo-ticket");
    expect(await cargarLogoTicket()).toBeNull();
    expect(await cargarLogoTicket()).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("procesa el canvas una sola vez y conserva el resultado en caché", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["logo"]) }));
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 2, height: 1 }));
    const contexto = {
      fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]) })),
      createImageData: vi.fn(() => ({ data: new Uint8ClampedArray(288 * 144 * 4) })),
      putImageData: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,logo");
    const { cargarLogoTicket } = await import("./logo-ticket");
    const primera = await cargarLogoTicket();
    const segunda = await cargarLogoTicket();
    expect(primera).toEqual(segunda);
    expect(primera).toMatchObject({ ancho: 288, alto: 144, dataUrl: "data:image/png;base64,logo" });
    expect(fetch).toHaveBeenCalledOnce();
    expect(contexto.drawImage).toHaveBeenCalledOnce();
    expect(contexto.putImageData).toHaveBeenCalledOnce();
  });

  it("devuelve null si falla la carga del logo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin red")));
    const { cargarLogoTicket: cargarConError } = await import("./logo-ticket");
    expect(await cargarConError()).toBeNull();
  });
});

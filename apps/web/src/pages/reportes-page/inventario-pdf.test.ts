import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReporteInventario } from "../../services/reportes.service";
import { descargarReporteInventarioPdf } from "./inventario-pdf";

const filtro = { desde: "2026-11-01", hasta: "2026-11-27" };

function producto(indice: number) {
  return {
    id: `producto-${indice}`,
    codigo: `REP-${indice}`,
    nombre: `Repuesto ${indice}`,
    marca: "Maguiña",
    categoria: indice % 2 ? "Motor" : null,
    unidad: "unidad",
    stockActual: indice % 2 ? "3.250" : "0",
    entradasPeriodo: "4",
    salidasPeriodo: "1",
    precioPromedioCompra: indice % 2 ? "12.50" : "0",
    cantidadCompraTotal: "2",
    precioPromedioVenta: indice % 2 ? "20.00" : "0",
  };
}

function reporte(items = [producto(1)]): ReporteInventario {
  return {
    rango: filtro,
    resumen: { productos: items.length, productosConStock: 1, sinStock: items.length - 1, productosConMovimiento: 1 },
    items,
  };
}

function prepararCanvas() {
  const textos: string[] = [];
  const contexto = {
    scale: vi.fn(), fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([255, 0, 0, 255, 20, 60, 100, 255]) })),
    putImageData: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    strokeRect: vi.fn(), fillText: vi.fn((text: string) => textos.push(text)),
    measureText: vi.fn((text: string) => ({ width: text.length * 5 })),
  } as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(contexto);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,/9j/2Q==");
  vi.stubGlobal("Image", class {
    naturalWidth = 80;
    naturalHeight = 40;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) { queueMicrotask(() => this.onload?.()); }
  });
  let blob: Blob | undefined;
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn((value: Blob) => { blob = value; return "blob:inventario"; }),
    revokeObjectURL: vi.fn(),
  });
  const descargas: Array<{ href: string; nombre: string }> = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    descargas.push({ href: this.href, nombre: this.download });
  });
  return { contexto, textos, descargas, getBlob: () => blob };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("descarga del reporte de inventario PDF", () => {
  it("genera un PDF de repuestos multipágina con categorías y precios faltantes", async () => {
    vi.useFakeTimers();
    const canvas = prepararCanvas();
    const items = Array.from({ length: 23 }, (_, indice) => producto(indice + 1));

    await descargarReporteInventarioPdf(reporte(items), filtro, "repuestos");

    expect(canvas.descargas).toEqual([{ href: "blob:inventario", nombre: "inventario-repuestos-2026-11-01-2026-11-27.pdf" }]);
    expect(await canvas.getBlob()?.text()).toContain("%PDF-1.4");
    expect(canvas.contexto.drawImage).toHaveBeenCalledTimes(5);
    expect(canvas.textos).toContain("Reporte de inventario · Inversiones Maguiña · Página 2 de 2");
    vi.runOnlyPendingTimers();
    expect((globalThis.URL as unknown as { revokeObjectURL: ReturnType<typeof vi.fn> }).revokeObjectURL).toHaveBeenCalledWith("blob:inventario");
  });

  it("pondera costos y ventas por cantidad para mototaxis y admite catálogos vacíos", async () => {
    const canvas = prepararCanvas();
    const datos = {
      ...reporte([]),
      mototaxis: {
        resumen: { modelos: 2, unidades: 5, modelosConStock: 1, sinStock: 1, modelosConMovimiento: 1 },
        items: [
          { id: "m1", codigo: "M1", nombre: "Modelo A", marca: "Marca A", stockActual: 3, entradasPeriodo: 3, salidasPeriodo: 0, precioPromedioCompra: "100", cantidadCompraTotal: "3", precioPromedioVenta: "180", cantidadVendidaTotal: "2", precioVentaActual: "200" },
          { id: "m2", codigo: "M2", nombre: "Modelo B", marca: "Marca B", stockActual: 2, entradasPeriodo: 2, salidasPeriodo: 0, precioPromedioCompra: "200", cantidadCompraTotal: "1", precioPromedioVenta: "0", cantidadVendidaTotal: "0", precioVentaActual: null },
        ],
      },
    } satisfies ReporteInventario;

    await descargarReporteInventarioPdf(datos, filtro, "mototaxis");

    const textoPdf = canvas.textos.join(" ").replace(/\u00a0/g, " ");
    expect(textoPdf).toContain("S/ 125.00");
    expect(textoPdf).toContain("S/ 200.00");
    expect(canvas.textos).toContain("Precio vigente");
    expect(canvas.textos).toContain("Sin precio");
    expect(canvas.descargas[0]?.nombre).toBe("inventario-mototaxis-2026-11-01-2026-11-27.pdf");
  });

  it("genera promedios vacíos y recorta descripciones extensas del inventario", async () => {
    const canvas = prepararCanvas();
    const itemLargo = { ...producto(1), nombre: "Filtro " + "de alto rendimiento ".repeat(30) };
    await descargarReporteInventarioPdf(reporte([itemLargo]), filtro, "repuestos");
    expect(canvas.textos.some((texto) => texto.endsWith("…"))).toBe(true);

    const datos = {
      ...reporte([]),
      mototaxis: { resumen: { modelos: 0, unidades: 0, modelosConStock: 0, sinStock: 0, modelosConMovimiento: 0 }, items: [] },
    } satisfies ReporteInventario;
    const otroCanvas = prepararCanvas();
    await descargarReporteInventarioPdf(datos, filtro, "mototaxis");
    expect(otroCanvas.textos).toContain("—");
  });

  it("informa si el navegador no puede preparar el lienzo ni cargar el logo", async () => {
    prepararCanvas();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(descargarReporteInventarioPdf(reporte(), filtro, "repuestos")).rejects.toThrow("No se pudo preparar la marca de agua");

    vi.restoreAllMocks();
    vi.stubGlobal("Image", class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) { queueMicrotask(() => this.onerror?.()); }
    });
    await expect(descargarReporteInventarioPdf(reporte(), filtro, "repuestos")).rejects.toThrow("No se pudo cargar el logo");
  });
});


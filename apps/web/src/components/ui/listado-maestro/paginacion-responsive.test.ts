import { describe, expect, it } from "vitest";
import { tamanioListadoSegunPantalla, tamanioTablaInicial } from "./paginacion-responsive";

describe("paginación adaptable", () => {
  it.each([
    [1366, 768, 10],
    [1024, 768, 10],
    [1920, 1080, 15],
    [768, 1024, 10],
    [844, 390, 8],
    [390, 844, 8],
  ])("elige filas para %i × %i", (ancho, alto, filasTabla) => {
    expect(tamanioListadoSegunPantalla(ancho, alto)).toBe(filasTabla);
  });

  it("usa el perfil actual para el tamaño inicial de tablas", () => {
    expect(tamanioListadoSegunPantalla(window.innerWidth)).toBe(10);
    const anchoAnterior = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const altoAnterior = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    expect(tamanioTablaInicial()).toBe(8);
    if (anchoAnterior) Object.defineProperty(window, "innerWidth", anchoAnterior);
    if (altoAnterior) Object.defineProperty(window, "innerHeight", altoAnterior);
  });

});

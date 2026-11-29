import { describe, expect, it } from "vitest";
import { tamanioListadoSegunPantalla, tamanioTablaInicial } from "./paginacion-responsive";

describe("paginación adaptable", () => {
  it.each([
    [1366, 768, 10, 12],
    [1024, 768, 10, 10],
    [768, 1024, 8, 8],
    [844, 390, 6, 6],
    [390, 844, 4, 4],
  ])("elige filas para %i × %i", (ancho, alto, filasTabla, filasTarjeta) => {
    expect(tamanioListadoSegunPantalla(ancho, "tabla", alto)).toBe(filasTabla);
    expect(tamanioListadoSegunPantalla(ancho, "tarjetas", alto)).toBe(filasTarjeta);
  });

  it("usa el perfil actual para el tamaño inicial de tablas", () => {
    expect(tamanioListadoSegunPantalla(window.innerWidth, "tabla")).toBe(10);
    const anchoAnterior = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const altoAnterior = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    expect(tamanioTablaInicial()).toBe(4);
    if (anchoAnterior) Object.defineProperty(window, "innerWidth", anchoAnterior);
    if (altoAnterior) Object.defineProperty(window, "innerHeight", altoAnterior);
  });

});

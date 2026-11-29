// @vitest-environment node
import { expect, it } from "vitest";
import { tamanioListadoSegunPantalla, tamanioTablaInicial } from "./paginacion-responsive";

it("usa dimensiones predeterminadas durante renderizado del lado del servidor", () => {
  expect(typeof globalThis.window).toBe("undefined");
  expect(tamanioListadoSegunPantalla(1366, "tabla")).toBe(10);
  expect(tamanioTablaInicial()).toBe(10);
});

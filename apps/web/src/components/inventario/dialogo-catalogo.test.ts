import { describe, expect, it } from "vitest";
import { estadoPrecio, fechaInventario, monedaInventario } from "./dialogo-catalogo";

describe("utilidades del catálogo de inventario", () => {
  it("formatea importes y fechas vacíos y presentes", () => {
    expect(monedaInventario(null)).toBe("—");
    expect(monedaInventario("")).toBe("—");
    expect(monedaInventario("12.5")).toContain("12.50");
    expect(fechaInventario(null)).toBe("—");
    expect(fechaInventario("2026-11-01")).not.toBe("—");
    expect(fechaInventario("2026-11-01T12:00:00Z")).not.toBe("—");
  });

  it("resuelve el estado vigente, programado, finalizado e inactivo", () => {
    const ahora = Date.parse("2026-11-28T12:00:00Z");
    expect(estadoPrecio({}, ahora)).toBe("Vigente");
    expect(estadoPrecio({ vigenteDesde: "2026-12-01T00:00:00Z" }, ahora)).toBe("Programado");
    expect(estadoPrecio({ vigenteHasta: "2026-11-01T00:00:00Z" }, ahora)).toBe("Finalizado");
    expect(estadoPrecio({ activo: false, vigenteHasta: "2026-11-01T00:00:00Z" }, ahora)).toBe("Inactivo");
  });
});

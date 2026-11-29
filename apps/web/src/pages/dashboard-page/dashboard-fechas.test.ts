import { describe, expect, it } from "vitest";
import { isoLocal, rangoMesActual, rangoUltimosDoceMeses } from "./dashboard-fechas";

describe("rangos de fechas del dashboard", () => {
  it("normaliza fechas locales y conserva el mes de referencia", () => {
    expect(isoLocal(new Date(2026, 10, 28))).toBe("2026-11-28");
    expect(rangoMesActual("2026-11-28")).toEqual({ desde: "2026-11-01", hasta: "2026-11-28" });
  });

  it("incluye los doce meses contando hacia atrás desde el mes de referencia", () => {
    expect(rangoUltimosDoceMeses("2026-11-28")).toEqual({ desde: "2025-12-01", hasta: "2026-11-28" });
  });
});

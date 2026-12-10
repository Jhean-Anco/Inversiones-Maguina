import { describe, expect, it } from "vitest";
import { completarFichas, datosFicha, fichaInicial, problemaFichas } from "./ficha-unidad";

const ficha = { vin: "S1", numeroMotor: "M1", anioModelo: "2027", color: "AZUL", categoriaVehicular: "L5", formulaRodante: "3X2", combustible: "GLP", torque: "HT", carroceria: "PASAJEROS" };

describe("ficha de la mototaxi", () => {
  it("parte del modelo y copia lo común al agregar unidades, sin borrar lo escrito", () => {
    const modelo = { categoriaVehicular: "L5", combustible: "Gasolina", carroceria: null };
    expect(fichaInicial(modelo)).toMatchObject({ vin: "", categoriaVehicular: "L5", combustible: "GASOLINA", carroceria: "", formulaRodante: "3X2" });
    const dos = completarFichas([ficha], 2);
    expect(dos[1]).toEqual({ ...ficha, vin: "", numeroMotor: "" });
    expect(completarFichas(dos, 1)).toBe(dos);
    expect(completarFichas([], 1.5)).toEqual([]);
    expect(completarFichas([], 2_000_000)).toHaveLength(100);
  });

  it("detecta datos faltantes, años inválidos y series o motores repetidos", () => {
    expect(problemaFichas([ficha])).toBe("");
    expect(problemaFichas([{ ...ficha, torque: " " }])).toBe("Completa la ficha de cada mototaxi: falta torque en la serie S1.");
    expect(problemaFichas([{ ...ficha, vin: "" }])).toBe("Completa la ficha de cada mototaxi: falta serie.");
    expect(problemaFichas([{ ...ficha, anioModelo: "27" }])).toBe("Revisa el año de la serie S1.");
    expect(problemaFichas([ficha, { ...ficha, vin: "s 1" }])).toContain("La serie");
    expect(problemaFichas([ficha, { ...ficha, vin: "S2" }])).toBe("El motor M1 está en más de una mototaxi.");
    expect(datosFicha(ficha).anioModelo).toBe(2027);
  });
});

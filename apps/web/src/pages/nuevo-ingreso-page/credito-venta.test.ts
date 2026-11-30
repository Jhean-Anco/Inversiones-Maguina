import { describe, expect, it } from "vitest";
import { validarCredito, type CuotaCredito } from "./credito-venta";

const cuota = (fecha: string, importe: string, numero = 1): CuotaCredito => ({ cuota: String(numero), fecha_de_pago: fecha, importe });

describe("validarCredito", () => {
  const emision = "2026-11-30";

  it("acepta cuotas que suman el saldo tras la inicial", () => {
    expect(validarCredito(300, 100, [cuota("2026-12-30", "100.00"), cuota("2027-01-29", "100.00", 2)], emision, true)).toBe("");
  });

  it("exige cliente identificado", () => {
    expect(validarCredito(300, 0, [cuota("2026-12-30", "300.00")], emision, false)).toMatch(/cliente identificado/);
  });

  it("rechaza una inicial igual o mayor al total", () => {
    expect(validarCredito(300, 300, [cuota("2026-12-30", "0.01")], emision, true)).toMatch(/menor que el total/);
  });

  it("limita a 12 cuotas", () => {
    const cuotas = Array.from({ length: 13 }, (_, i) => cuota(`2027-${String((i % 12) + 1).padStart(2, "0")}-15`, "1.00", i + 1));
    expect(validarCredito(13, 0, cuotas, emision, true)).toMatch(/entre 1 y 12/);
  });

  it("exige vencimientos posteriores a la emisión y en orden", () => {
    expect(validarCredito(100, 0, [cuota(emision, "100.00")], emision, true)).toMatch(/después de la fecha de emisión/);
    expect(validarCredito(100, 0, [cuota("2027-02-01", "50.00"), cuota("2027-01-01", "50.00", 2)], emision, true)).toMatch(/orden creciente/);
  });

  it("exige que la suma cuadre con el saldo", () => {
    expect(validarCredito(100, 0, [cuota("2026-12-30", "60.00"), cuota("2027-01-29", "30.00", 2)], emision, true)).toMatch(/deben sumar el saldo/);
  });
});

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import { test } from "node:test";
import { numero, redondear, ServicioIngresos, texto, uuidValido, validarFecha } from "./ingresos.service";

const servicio = new ServicioIngresos({} as never);

test("valida los datos iniciales antes de consultar la base al emitir una nota", async () => {
  await assert.rejects(servicio.emitirNota("id-invalido", {}, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), null, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), [], randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), { tipo: "AJUSTE" }, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), { tipo: "NOTA_CREDITO" }, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), { tipo: "NOTA_CREDITO", cuentaFinancieraId: null }, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), { tipo: "NOTA_DEBITO", cuentaFinancieraId: "" }, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), { tipo: "NOTA_CREDITO", cuentaFinancieraId: 42 }, randomUUID()), BadRequestException);
  await assert.rejects(servicio.emitirNota(randomUUID(), { tipo: "NOTA_DEBITO", cuentaFinancieraId: "inválido" }, randomUUID()), BadRequestException);
});

test("normaliza texto opcional y valida texto requerido, tipo y longitud", () => {
  assert.equal(texto(undefined, "Campo", 5), null);
  assert.equal(texto(null, "Campo", 5), null);
  assert.equal(texto("", "Campo", 5), null);
  assert.equal(texto("  abc  ", "Campo", 5), "abc");
  assert.equal(texto("   ", "Campo", 5), null);
  assert.throws(() => texto(undefined, "Campo", 5, true), /obligatorio/);
  assert.throws(() => texto("  ", "Campo", 5, true), /no es válido/);
  assert.throws(() => texto(12, "Campo", 5), /no es válido/);
  assert.throws(() => texto("demasiado", "Campo", 5), /no es válido/);
});

test("valida numeros finitos, escala decimal y limite inferior", () => {
  assert.equal(numero(12, "Importe", 2, 0), 12);
  assert.equal(numero(" 1.25 ", "Importe", 2, 0), 1.25);
  assert.equal(numero("0", "Importe", 2, 0), 0);
  for (const valor of [undefined, null, "", "   ", "abc", Number.NaN, Infinity, -1, "1.001"]) {
    assert.throws(() => numero(valor, "Importe", 2, 0), /debe tener hasta 2 decimales/);
  }
  assert.throws(() => numero("0", "Importe", 2, 0.01), /mayor que cero/);
});

test("reconoce UUID, valida fechas calendario y redondea importes", () => {
  assert.equal(uuidValido("00000000-0000-4000-8000-000000000001"), true);
  assert.equal(uuidValido("00000000-0000-4000-8000-00000000000z"), false);
  assert.equal(uuidValido(null), false);
  validarFecha("2024-02-29", "Fecha");
  assert.throws(() => validarFecha("2023-02-29", "Fecha"), /fecha real/);
  assert.throws(() => validarFecha("29/02/2024", "Fecha"), /fecha real/);
  assert.throws(() => validarFecha("2999-01-01", "Fecha"), /fecha real/);
  assert.equal(redondear(1.005), 1.01);
  assert.equal(redondear(10.126), 10.13);
});

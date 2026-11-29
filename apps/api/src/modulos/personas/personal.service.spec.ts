import assert from "node:assert/strict";
import { BadRequestException } from "@nestjs/common";
import { test } from "node:test";
import { ServicioPersonal } from "./personal.service";

const servicio = new ServicioPersonal();
const valido = {
  tipoDocumento: "DNI", numeroDocumento: "12345678", nombres: "Ana",
  apellidoPaterno: "Prueba", fechaIngreso: "2026-01-01",
};

test("el registro de personal rechaza estructuras y campos inválidos antes de consultar PostgreSQL", async () => {
  for (const valor of [null, [], "texto", 4, {}]) {
    await assert.rejects(servicio.registrar(valor), BadRequestException);
  }

  const casos = [
    { ...valido, tipoDocumento: "CE" },
    { ...valido, numeroDocumento: "123" },
    { ...valido, nombres: "   " },
    { ...valido, nombres: "N".repeat(121) },
    { ...valido, apellidoPaterno: "   " },
    { ...valido, apellidoPaterno: "A".repeat(121) },
    { ...valido, fechaIngreso: "01/01/2026" },
    { ...valido, fechaIngreso: "" },
  ];
  for (const caso of casos) {
    await assert.rejects(servicio.registrar(caso), BadRequestException);
  }
});

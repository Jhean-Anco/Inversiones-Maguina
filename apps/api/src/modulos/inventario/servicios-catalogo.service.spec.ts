import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException } from "@nestjs/common";
import { ServicioServiciosCatalogo, type DatosServicioCatalogo } from "./servicios-catalogo.service";

const validador = new ServicioServiciosCatalogo() as unknown as { validar: (datos: DatosServicioCatalogo, completo: boolean) => Record<string, unknown> };
const validar = (datos: DatosServicioCatalogo, completo = true) => validador.validar(datos, completo);

test("normaliza un servicio completo con IGV gravado por defecto", () => {
  assert.deepEqual(validar({ nombre: "  Cambio   de aceite ", descripcion: "  Incluye revisión ", precio: "25" }), {
    nombre: "Cambio de aceite", descripcion: "Incluye revisión", precio: "25.00", afectacionIgv: "GRAVADO",
  });
  assert.equal(validar({ nombre: "Lavado", precio: 0, descripcion: "  " }).descripcion, null);
});

test("rechaza nombre, precio, IGV y estado inválidos", () => {
  assert.throws(() => validar({ nombre: "A", precio: "10" }), BadRequestException);
  assert.throws(() => validar({ nombre: "Afinado", precio: "-1" }), /precio válido/);
  assert.throws(() => validar({ nombre: "Afinado", precio: "10.005" }), /precio válido/);
  assert.throws(() => validar({ nombre: "Afinado", precio: "" }), /precio válido/);
  assert.throws(() => validar({ nombre: "Afinado", precio: "10", afectacionIgv: "OTRO" }), /IGV/);
  assert.throws(() => validar({ nombre: "Afinado", precio: "10", activo: "si" }), /estado/);
  assert.throws(() => validar({ nombre: "Afinado", precio: "10", descripcion: "x".repeat(501) }), /500/);
  assert.throws(() => validar(null as unknown as DatosServicioCatalogo), /Completa/);
});

test("en una edición solo valida y devuelve los campos enviados", () => {
  assert.deepEqual(validar({ activo: false }, false), { activo: false });
  assert.deepEqual(validar({ precio: "18.5" }, false), { precio: "18.50" });
  assert.deepEqual(validar({}, false), {});
});

test("rechaza actualizar con un identificador inválido o sin datos", async () => {
  const servicio = new ServicioServiciosCatalogo();
  await assert.rejects(servicio.actualizar("x", { activo: true }), /no es válido/);
  await assert.rejects(servicio.actualizar("00000000-0000-4000-8000-000000000001", {}), /al menos un dato/);
});

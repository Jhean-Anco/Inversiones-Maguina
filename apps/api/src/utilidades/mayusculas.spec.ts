import assert from "node:assert/strict";
import { test } from "node:test";
import { aMayusculas } from "./mayusculas";

test("convierte texto libre a mayúsculas, incluso anidado y en arreglos", () => {
  const resultado = aMayusculas({
    nombre: "Filtro de aceite ñandú",
    descripcion: "para motor 200cc",
    detalle: [{ descripcion: "pastilla de freno", cantidad: 2 }],
    etiquetas: ["nuevo", "oferta"],
    activo: true,
  });
  assert.deepEqual(resultado, {
    nombre: "FILTRO DE ACEITE ÑANDÚ",
    descripcion: "PARA MOTOR 200CC",
    detalle: [{ descripcion: "PASTILLA DE FRENO", cantidad: 2 }],
    etiquetas: ["NUEVO", "OFERTA"],
    activo: true,
  });
});

test("conserva códigos, correos, URLs, credenciales e identificadores", () => {
  const entrada = {
    codigoInterno: "rep-001a",
    correo: "ventas@magina.pe",
    sitioWeb: "magina.pe",
    contrasena: "Secreta1",
    nombreUsuario: "admin",
    productoId: "abc",
    productosIds: ["x1", "x2"],
    claveIdempotencia: "k-1",
    numeroDocumento: "12345678",
    observacion: "ver https://ejemplo.com",
    contacto: "Juan@ejemplo.com",
    referencia: "3f1c2b9e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
  };
  const resultado = aMayusculas(entrada) as Record<string, unknown>;
  assert.deepEqual({ ...resultado, observacion: entrada.observacion }, entrada);
  assert.equal(resultado.observacion, "VER HTTPS://EJEMPLO.COM");
});

test("no transforma UUIDs aunque la clave no sea sensible", () => {
  assert.equal(aMayusculas("3f1c2b9e-1a2b-4c3d-8e9f-0a1b2c3d4e5f", "destino"), "3f1c2b9e-1a2b-4c3d-8e9f-0a1b2c3d4e5f");
});

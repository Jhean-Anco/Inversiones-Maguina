import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { cargarEntornoLocal, iniciar } from "./main";
import { ModuloAplicacion } from "./modulo-aplicacion";

const variablesRequeridas = [
  "NODE_ENV", "DATABASE_URL", "FRONTEND_ORIGIN", "AUTENTICACION_SECRETO", "NUBEFACT_RUTA", "NUBEFACT_TOKEN",
  "EMPRESA_RUC", "EMPRESA_RAZON_SOCIAL", "EMPRESA_DIRECCION", "PORT", "TRUST_PROXY",
] as const;

async function conEntornoValido(accion: () => Promise<void>) {
  const anterior = Object.fromEntries(variablesRequeridas.map((clave) => [clave, process.env[clave]]));
  const cargarEnvAnterior = process.loadEnvFile;
  try {
    Object.assign(process.env, {
      NODE_ENV: "test",
      DATABASE_URL: "postgres://ci:ci-only-password@127.0.0.1:55600/magina_test",
      FRONTEND_ORIGIN: "http://localhost:5173,https://magina.example",
      AUTENTICACION_SECRETO: "ci-only-random-secret-value-with-more-than-32-chars",
      NUBEFACT_RUTA: "https://example.invalid/api",
      NUBEFACT_TOKEN: "ci-only-fake-token",
      EMPRESA_RUC: "",
      EMPRESA_RAZON_SOCIAL: "",
      EMPRESA_DIRECCION: "",
      PORT: "3188",
    });
    process.loadEnvFile = () => undefined;
    await accion();
  } finally {
    process.loadEnvFile = cargarEnvAnterior;
    for (const clave of variablesRequeridas) {
      const valor = anterior[clave];
      if (valor === undefined) delete process.env[clave]; else process.env[clave] = valor;
    }
  }
}

test("cargarEntornoLocal usa el .env del directorio actual o la raíz del proyecto y tolera que falte", async () => {
  const carpetaTemporal = await mkdtemp(join(tmpdir(), "magina-main-env-"));
  const cwdAnterior = process.cwd();
  const cargarEnvAnterior = process.loadEnvFile;
  const llamadas: string[] = [];
  try {
    process.loadEnvFile = (ruta) => { llamadas.push(ruta == null ? "" : String(ruta)); };
    const raiz = join(carpetaTemporal, "con-env");
    const api = join(raiz, "apps", "api");
    await mkdir(api, { recursive: true });
    await writeFile(join(api, ".env"), "NODE_ENV=test\n");
    process.chdir(api);
    cargarEntornoLocal();
    assert.deepEqual(llamadas, [resolve(api, ".env")]);

    llamadas.length = 0;
    await rm(join(api, ".env"));
    await writeFile(join(raiz, ".env"), "NODE_ENV=test\n");
    cargarEntornoLocal();
    assert.deepEqual(llamadas, [resolve(raiz, ".env")]);

    llamadas.length = 0;
    const raizSinEnv = join(carpetaTemporal, "sin-env");
    const apiSinEnv = join(raizSinEnv, "apps", "api");
    await mkdir(apiSinEnv, { recursive: true });
    process.chdir(apiSinEnv);
    cargarEntornoLocal();
    assert.deepEqual(llamadas, []);
  } finally {
    process.chdir(cwdAnterior);
    process.loadEnvFile = cargarEnvAnterior;
    await rm(carpetaTemporal, { recursive: true, force: true });
  }
});

test("iniciar configura Nest, CORS, cookies, proxy y el puerto antes de escuchar", async () => {
  await conEntornoValido(async () => {
    const crearOriginal = NestFactory.create;
    const llamadas: Array<{ modulo: unknown; adaptador: unknown; cors: unknown; puerto: number; host: string; cookies: unknown[]; shutdown: number }> = [];
    Reflect.set(NestFactory, "create", async (modulo: unknown, adaptador: unknown) => {
      const estado = { modulo, adaptador, cors: undefined as unknown, puerto: 0, host: "", cookies: [] as unknown[], shutdown: 0 };
      llamadas.push(estado);
      return {
        register: async (plugin: unknown) => { estado.cookies.push(plugin); },
        enableCors: (cors: unknown) => { estado.cors = cors; },
        enableShutdownHooks: () => { estado.shutdown += 1; },
        listen: async (puerto: number, host: string) => { estado.puerto = puerto; estado.host = host; },
      };
    });
    const cargarEnvAnterior = process.loadEnvFile;
    try {
      process.loadEnvFile = () => undefined;
      for (const trustProxy of ["true", "false"]) {
        process.env.TRUST_PROXY = trustProxy;
        await iniciar();
      }
    } finally {
      Reflect.set(NestFactory, "create", crearOriginal);
      process.loadEnvFile = cargarEnvAnterior;
    }

    assert.equal(llamadas.length, 2);
    for (const llamada of llamadas) {
      assert.equal(llamada.modulo, ModuloAplicacion);
      assert.deepEqual(llamada.cors, {
        origin: ["http://localhost:5173", "https://magina.example"],
        credentials: true,
        methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      });
      assert.equal(llamada.puerto, 3188);
      assert.equal(llamada.host, "0.0.0.0");
      assert.equal(llamada.cookies.length, 2, "registra cookies y el límite de solicitudes");
      assert.equal(llamada.shutdown, 1);
    }
  });
});

test("iniciar propaga el error al registrar cookies y no abre una API parcialmente configurada", async () => {
  await conEntornoValido(async () => {
    const crearOriginal = NestFactory.create;
    const errorRegistro = new Error("No se pudo registrar el plugin de cookies");
    const llamadas = { cors: 0, shutdown: 0, listen: 0 };
    Reflect.set(NestFactory, "create", async () => ({
      register: async () => { throw errorRegistro; },
      enableCors: () => { llamadas.cors += 1; },
      enableShutdownHooks: () => { llamadas.shutdown += 1; },
      listen: async () => { llamadas.listen += 1; },
    }));
    try {
      process.loadEnvFile = () => undefined;
      await assert.rejects(iniciar(), errorRegistro);
    } finally {
      Reflect.set(NestFactory, "create", crearOriginal);
    }
    assert.deepEqual(llamadas, { cors: 0, shutdown: 0, listen: 0 });
  });
});

test("opcionesLimiteSolicitudes separa el contador del inicio de sesión y respeta LIMITE_SOLICITUDES_MINUTO", async () => {
  const { opcionesLimiteSolicitudes } = await import("./main");
  const anterior = process.env.LIMITE_SOLICITUDES_MINUTO;
  try {
    delete process.env.LIMITE_SOLICITUDES_MINUTO;
    let opciones = opcionesLimiteSolicitudes();
    assert.equal(opciones.max({ url: "/autenticacion/iniciar-sesion" }), 10);
    assert.equal(opciones.max({ url: "/ingresos?pagina=2" }), 600);
    assert.notEqual(opciones.keyGenerator({ url: "/autenticacion/iniciar-sesion", ip: "1.1.1.1" }), opciones.keyGenerator({ url: "/ingresos", ip: "1.1.1.1" }));
    assert.equal(opciones.allowList({ url: "/health" }), true);
    assert.match(opciones.errorResponseBuilder(undefined, { ttl: 1500 }).message, /2 s/);
    process.env.LIMITE_SOLICITUDES_MINUTO = "5000";
    opciones = opcionesLimiteSolicitudes();
    assert.equal(opciones.max({ url: "/ingresos" }), 5000);
  } finally {
    if (anterior === undefined) delete process.env.LIMITE_SOLICITUDES_MINUTO; else process.env.LIMITE_SOLICITUDES_MINUTO = anterior;
  }
});

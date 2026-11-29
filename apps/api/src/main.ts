import "reflect-metadata";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { ModuloAplicacion } from "./modulo-aplicacion";
import { validarConfiguracionEntorno } from "./configuracion-entorno";

export function cargarEntornoLocal() {
  const archivo = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "..", "..", ".env")].find(existsSync);
  if (archivo) process.loadEnvFile(archivo);
}

const RUTA_INICIO_SESION = "/autenticacion/iniciar-sesion";

/**
 * Límite de solicitudes por IP (detrás de proxy requiere TRUST_PROXY=true). El inicio de sesión lleva su propio
 * contador, estricto contra fuerza bruta; el resto del ERP comparte uno holgado que solo frena abusos.
 */
export function opcionesLimiteSolicitudes() {
  const esInicioSesion = (url: string) => url.split("?")[0] === RUTA_INICIO_SESION;
  const maximoGeneral = Number(process.env.LIMITE_SOLICITUDES_MINUTO) > 0 ? Number(process.env.LIMITE_SOLICITUDES_MINUTO) : 600;
  return {
    global: true,
    timeWindow: "1 minute",
    max: (solicitud: { url: string }) => (esInicioSesion(solicitud.url) ? 10 : maximoGeneral),
    keyGenerator: (solicitud: { url: string; ip: string }) => `${solicitud.ip}|${esInicioSesion(solicitud.url) ? "sesion" : "general"}`,
    allowList: (solicitud: { url: string }) => solicitud.url.startsWith("/health"),
    errorResponseBuilder: (_solicitud: unknown, contexto: { ttl: number }) => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: `Demasiadas solicitudes. Intenta de nuevo en ${Math.ceil(contexto.ttl / 1000)} s.`,
    }),
  };
}

export async function iniciar() {
  cargarEntornoLocal();
  const configuracion = validarConfiguracionEntorno();
  const app = await NestFactory.create<NestFastifyApplication>(
    ModuloAplicacion,
    new FastifyAdapter({ trustProxy: process.env.TRUST_PROXY === "true" }),
  );

  await app.register(cookie);
  await app.register(rateLimit, opcionesLimiteSolicitudes());
  app.enableCors({
    origin: configuracion.origenes,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  app.enableShutdownHooks();
  await app.listen(configuracion.puerto, "0.0.0.0");
}

if (require.main === module) void iniciar();

import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";

/**
 * Regla de negocio: el texto libre del ERP (nombres, descripciones, direcciones, observaciones…) se guarda en
 * MAYÚSCULAS. Lo sensible o técnico se conserva tal cual: códigos, correos, URLs, credenciales, identificadores,
 * claves de idempotencia, rutas de archivos y contenido binario.
 */
const CLAVES_SENSIBLES = /(codigo|correo|email|contrasena|password|clave|token|url|web|huella|ruta|mime|sha|usuario|id$|ids$|uuid|base64|contenido|archivo|firma|hash|secret|referencia|serie|numero|ruc|vin|placa|licencia|cci|ubigeo|fecha|moneda|periodo)/i;

const VALOR_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALOR_TECNICO = /^(https?:\/\/|data:|www\.)|@/i;

/** Rutas cuyo cuerpo jamás se transforma (credenciales y sesión). */
const RUTAS_EXCLUIDAS = /^\/autenticacion(\/|$|\?)/;

export function esClaveSensible(clave: string) {
  return CLAVES_SENSIBLES.test(clave);
}

function convertirTexto(valor: string) {
  if (VALOR_UUID.test(valor) || VALOR_TECNICO.test(valor)) return valor;
  return valor.toLocaleUpperCase("es-PE");
}

/** Devuelve una copia con los textos no sensibles en mayúsculas; la clave del padre se hereda a los arreglos. */
export function aMayusculas(valor: unknown, clave = ""): unknown {
  if (typeof valor === "string") return clave && esClaveSensible(clave) ? valor : convertirTexto(valor);
  if (Array.isArray(valor)) return valor.map((elemento) => aMayusculas(elemento, clave));
  if (valor && typeof valor === "object" && Object.getPrototypeOf(valor) === Object.prototype) {
    if (clave && esClaveSensible(clave)) return valor;
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aMayusculas(v, k)]));
  }
  return valor;
}

@Injectable()
export class InterceptorMayusculas implements NestInterceptor {
  intercept(contexto: ExecutionContext, siguiente: CallHandler) {
    const solicitud = contexto.switchToHttp().getRequest<{ url?: string; method?: string; body?: unknown }>();
    const metodo = (solicitud?.method ?? "GET").toUpperCase();
    if (solicitud && solicitud.body && metodo !== "GET" && !RUTAS_EXCLUIDAS.test(solicitud.url ?? "")) {
      solicitud.body = aMayusculas(solicitud.body);
    }
    return siguiente.handle();
  }
}

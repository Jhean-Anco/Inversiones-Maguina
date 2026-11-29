import { guardarCache, leerCache, TTL_REFERENCIA_MS, vaciarCache } from "../lib/cache-api";

const API = import.meta.env.VITE_API_URL ?? "";

export function urlApi(ruta: string) { return `${API}${ruta}`; }

export class ErrorApi extends Error {
  constructor(mensaje: string, readonly estado: number) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

const lecturasGetEnCurso = new Map<string, Promise<unknown>>();

/** Sube con cada escritura: una lectura iniciada antes no puede guardar en caché un dato ya superado. */
let generacionDatos = 0;

function invalidarTrasEscritura() {
  generacionDatos += 1;
  vaciarCache();
}

async function solicitarJson<T>(ruta: string, opciones: RequestInit): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(urlApi(ruta), { credentials: "include", ...opciones });
  } catch {
    throw new ErrorApi("No se pudo conectar con la API. Verifica que el servidor esté activo.", 0);
  }
  const contenido = await respuesta.json().catch(() => ({})) as { message?: string };
  if (!respuesta.ok) throw new ErrorApi(contenido.message ?? `La solicitud falló (${respuesta.status}).`, respuesta.status);
  return contenido as T;
}

export function solicitarApi<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const metodo = (opciones.method ?? "GET").toUpperCase();
  if (metodo !== "GET" && metodo !== "HEAD") {
    return solicitarJson<T>(ruta, opciones).then((respuesta) => { invalidarTrasEscritura(); return respuesta; });
  }
  if (opciones.signal || opciones.body) return solicitarJson<T>(ruta, opciones);

  const cabeceras = Array.from(new Headers(opciones.headers).entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([nombre, valor]) => `${nombre}:${valor}`)
    .join("|");
  const credenciales = opciones.credentials ?? "include";
  const clave = `${urlApi(ruta)}|${credenciales}|${opciones.mode ?? ""}|${opciones.cache ?? ""}|${cabeceras}`;
  const existente = lecturasGetEnCurso.get(clave);
  if (existente) return existente as Promise<T>;

  const solicitud = solicitarJson<T>(ruta, opciones);
  lecturasGetEnCurso.set(clave, solicitud);
  const retirar = () => { if (lecturasGetEnCurso.get(clave) === solicitud) lecturasGetEnCurso.delete(clave); };
  void solicitud.then(retirar, retirar);
  return solicitud;
}

/**
 * GET de datos de referencia con caché (ver `lib/cache-api`). Usar solo para datos que cambian poco y no dependen
 * de lo que registren otros usuarios al instante (no para saldos, correlativos ni listados operativos).
 */
export async function solicitarApiCacheada<T>(ruta: string, ttlMs = TTL_REFERENCIA_MS): Promise<T> {
  const clave = urlApi(ruta);
  const enCache = leerCache<T>(clave);
  if (enCache !== undefined) return enCache;
  const generacion = generacionDatos;
  const datos = await solicitarApi<T>(ruta);
  if (generacion === generacionDatos) guardarCache(clave, datos, ttlMs);
  return datos;
}

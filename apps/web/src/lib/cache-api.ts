import { createStore } from "zustand/vanilla";

/**
 * Caché en memoria de lecturas de referencia (catálogos, empresa, medios de pago). Reglas para no servir datos viejos:
 * - cada entrada expira a su `ttlMs`;
 * - cualquier escritura exitosa contra la API vacía toda la caché (una venta puede afectar varios catálogos);
 * - se vacía al cerrar sesión y al detectar una versión nueva del sistema.
 * Vive solo en memoria: recargar la página siempre parte de datos frescos.
 */
type EntradaCache = { datos: unknown; expiraEn: number };
type EstadoCache = { entradas: Record<string, EntradaCache> };

export const cacheApi = createStore<EstadoCache>(() => ({ entradas: {} }));

export const TTL_REFERENCIA_MS = 5 * 60_000;

export function leerCache<T>(clave: string, ahora = Date.now()): T | undefined {
  const entrada = cacheApi.getState().entradas[clave];
  if (!entrada) return undefined;
  if (entrada.expiraEn <= ahora) {
    cacheApi.setState(({ entradas }) => {
      const { [clave]: _vencida, ...resto } = entradas;
      return { entradas: resto };
    });
    return undefined;
  }
  return entrada.datos as T;
}

export function guardarCache(clave: string, datos: unknown, ttlMs: number, ahora = Date.now()) {
  cacheApi.setState(({ entradas }) => ({ entradas: { ...entradas, [clave]: { datos, expiraEn: ahora + ttlMs } } }));
}

export function vaciarCache() {
  cacheApi.setState({ entradas: {} });
}

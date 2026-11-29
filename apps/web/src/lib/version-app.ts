import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { vaciarCache } from "./cache-api";

/** Identificador del build actual (lo inyecta Vite). En desarrollo vale "dev" y no se consulta nada. */
export const VERSION_APP: string = typeof __VERSION_APP__ === "string" ? __VERSION_APP__ : "dev";

export const INTERVALO_VERSION_MS = 5 * 60_000;
const CLAVE_RECARGA_CHUNK = "magina:recarga-por-chunk";

let versionNuevaDetectada = false;

/** Consulta `/version.json` (sin caché HTTP) y devuelve true si el servidor ya publica otro build. */
export async function hayVersionNueva(consultar: typeof fetch = fetch): Promise<boolean> {
  if (VERSION_APP === "dev") return false;
  try {
    const respuesta = await consultar(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!respuesta.ok) return false;
    const { version } = await respuesta.json() as { version?: string };
    return typeof version === "string" && version !== VERSION_APP;
  } catch {
    return false;
  }
}

/**
 * Tras un despliegue, la pestaña abierta sigue con el JS anterior y sus chunks diferidos ya no existen en el servidor.
 * Este hook detecta el build nuevo (al volver a la pestaña y cada 5 min), vacía la caché de datos y recarga la página
 * en la siguiente navegación, nunca a mitad de un formulario.
 */
export function useVersionApp() {
  const { pathname } = useLocation();
  const rutaInicial = useRef(pathname);

  useEffect(() => {
    if (VERSION_APP === "dev") return;
    let vigente = true;
    const revisar = () => {
      if (document.visibilityState === "hidden" || versionNuevaDetectada) return;
      void hayVersionNueva().then((nueva) => {
        if (!vigente || !nueva) return;
        versionNuevaDetectada = true;
        vaciarCache();
      });
    };
    const temporizador = window.setInterval(revisar, INTERVALO_VERSION_MS);
    document.addEventListener("visibilitychange", revisar);
    return () => { vigente = false; window.clearInterval(temporizador); document.removeEventListener("visibilitychange", revisar); };
  }, []);

  useEffect(() => {
    if (pathname === rutaInicial.current) return;
    rutaInicial.current = pathname;
    if (versionNuevaDetectada) window.location.reload();
  }, [pathname]);
}

/**
 * Si un chunk diferido falla al cargar (build reemplazado), recarga una sola vez para traer el `index.html` nuevo.
 * La marca en sessionStorage evita un bucle si el fallo es de red y no de versión.
 */
export function instalarRecargaPorChunkFallido() {
  window.addEventListener("vite:preloadError", (evento) => {
    let yaRecargo = false;
    try { yaRecargo = sessionStorage.getItem(CLAVE_RECARGA_CHUNK) === VERSION_APP; } catch { /* sin almacenamiento */ }
    if (yaRecargo) return;
    evento.preventDefault();
    try { sessionStorage.setItem(CLAVE_RECARGA_CHUNK, VERSION_APP); } catch { /* sin almacenamiento */ }
    vaciarCache();
    window.location.reload();
  });
}

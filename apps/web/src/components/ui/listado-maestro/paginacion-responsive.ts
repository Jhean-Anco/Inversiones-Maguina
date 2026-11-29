import { getViewportProfile } from "../../../utilidades/viewport";



/**
 * Filas por página de los listados en tabla (todos los submódulos usan tabla con scroll,
 * también en móvil). Se elige según el perfil del dispositivo y su alto disponible.
 */
export function tamanioListadoSegunPantalla(ancho: number, alto = typeof window === "undefined" ? 768 : window.innerHeight) {
  const perfil = getViewportProfile(ancho, alto);
  if (perfil === "mobile-portrait" || perfil === "mobile-landscape") return 8;
  if (perfil === "tablet-portrait") return 10;
  return alto >= 1000 ? 15 : 10;
}

export function tamanioTablaInicial() {
  return tamanioListadoSegunPantalla(typeof window === "undefined" ? 1366 : window.innerWidth, typeof window === "undefined" ? 768 : window.innerHeight);
}

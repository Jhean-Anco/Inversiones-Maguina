import { useEffect, useRef } from "react";

/** Máximo de milisegundos entre teclas para considerarlas parte de una lectura del escáner. */
const INTERVALO_MAXIMO_TECLAS_MS = 100;
const LONGITUD_MINIMA_CODIGO = 3;
const LONGITUD_MAXIMA_CODIGO = 128;

/**
 * Detecta lecturas de un lector de código de barras (emula teclado: ráfaga rápida de teclas + Enter/Tab).
 * Al detectar una lectura bloquea el Enter (para que no envíe formularios ni active botones/enlaces),
 * quita el código que se haya escrito en el campo enfocado y entrega el código a `alLeer`.
 */
export function useLectorCodigoBarras(alLeer: (codigo: string) => void | Promise<void>, activo = true) {
  const alLeerRef = useRef(alLeer);
  alLeerRef.current = alLeer;

  useEffect(() => {
    if (!activo) return;
    let codigo = "";
    let ultimaTecla = 0;
    let objetivo: EventTarget | null = null;
    const reiniciar = () => { codigo = ""; objetivo = null; };

    const capturar = (evento: KeyboardEvent) => {
      const ahora = performance.now();
      if (evento.key === "Enter" || evento.key === "Tab") {
        const leido = codigo.trim();
        const destino = objetivo;
        const esLectura = leido.length >= LONGITUD_MINIMA_CODIGO && ahora - ultimaTecla < INTERVALO_MAXIMO_TECLAS_MS * 2;
        reiniciar();
        if (!esLectura) return;
        evento.preventDefault();
        evento.stopPropagation();
        if (destino instanceof HTMLInputElement || destino instanceof HTMLTextAreaElement) {
          const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(destino), "value")?.set;
          if (setter && destino.value.endsWith(leido)) {
            setter.call(destino, destino.value.slice(0, -leido.length));
            destino.dispatchEvent(new Event("input", { bubbles: true }));
          }
        }
        void alLeerRef.current(leido);
        return;
      }
      if (evento.key.length !== 1 || evento.ctrlKey || evento.altKey || evento.metaKey || evento.isComposing) {
        reiniciar();
        return;
      }
      if (!codigo || ahora - ultimaTecla > INTERVALO_MAXIMO_TECLAS_MS) {
        codigo = "";
        objetivo = evento.target;
      }
      ultimaTecla = ahora;
      codigo += evento.key;
      if (codigo.length > LONGITUD_MAXIMA_CODIGO) reiniciar();
    };
    window.addEventListener("keydown", capturar, true);
    return () => window.removeEventListener("keydown", capturar, true);
  }, [activo]);
}

type OpcionesEscaner<T> = {
  /** Consulta los artículos que coinciden con el código leído. */
  buscar: (codigo: string) => Promise<T[]>;
  /** Código interno del artículo, para preferir la coincidencia exacta. */
  codigoDe: (articulo: T) => string | null | undefined;
  /** Agrega el artículo (o suma una unidad si ya está en la lista). */
  alEncontrar: (articulo: T) => void;
  alError: (mensaje: string) => void;
  activo?: boolean;
};

const normalizar = (texto: string) => texto.trim().toLocaleLowerCase("es-PE");

/** Elige el artículo leído: coincidencia exacta de código o, si hay un único resultado, ese. */
export function articuloEscaneado<T>(articulos: T[], codigo: string, codigoDe: (articulo: T) => string | null | undefined): T | null {
  const buscado = normalizar(codigo);
  return articulos.find((articulo) => normalizar(codigoDe(articulo) ?? "") === buscado) ?? (articulos.length === 1 ? articulos[0] : null);
}

/**
 * Escáner listo para formularios: cada lectura agrega el artículo directamente (sin pasar por el buscador).
 * Guarda en caché las consultas por código para que lecturas repetidas sean instantáneas.
 */
export function useEscanerArticulos<T>({ buscar, codigoDe, alEncontrar, alError, activo = true }: OpcionesEscaner<T>) {
  const cache = useRef(new Map<string, Promise<T | null>>());
  const opciones = useRef({ buscar, codigoDe, alEncontrar, alError });
  opciones.current = { buscar, codigoDe, alEncontrar, alError };

  useLectorCodigoBarras(async (codigo) => {
    const clave = normalizar(codigo);
    let pendiente = cache.current.get(clave);
    if (!pendiente) {
      pendiente = opciones.current.buscar(codigo).then((articulos) => articuloEscaneado(articulos, codigo, opciones.current.codigoDe));
      cache.current.set(clave, pendiente);
    }
    try {
      const articulo = await pendiente;
      if (articulo) opciones.current.alEncontrar(articulo);
      else { cache.current.delete(clave); opciones.current.alError(`No se encontró ningún artículo con el código ${codigo}.`); }
    } catch (problema) {
      cache.current.delete(clave);
      opciones.current.alError(problema instanceof Error ? problema.message : "No se pudo buscar el código leído.");
    }
  }, activo);
}

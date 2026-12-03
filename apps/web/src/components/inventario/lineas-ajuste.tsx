import "./lineas-ajuste.css";
import { ChevronDown, Trash2 } from "lucide-react";
import { numeroCantidad, propsEntradaCantidad } from "../../utilidades/cantidad";

export const TIPOS_AJUSTE = { INGRESO: "Aumentar", RETIRO: "Disminuir", CONTEO: "Por conteo" } as const;
export type TipoAjuste = keyof typeof TIPOS_AJUSTE;

/** Una línea del ajuste: un producto con su stock actual y cuánto sumar, restar o el total contado. */
export type LineaAjuste = {
  id: string; nombre: string; detalle?: string | null; unidad: string;
  actual: number; saldoReferencia: string; tipo: TipoAjuste; cantidad: string;
};

const formato = (valor: number) => valor.toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
export const conSigno = (valor: number) => `${valor > 0 ? "+" : valor < 0 ? "−" : ""}${formato(Math.abs(valor))}`;

export function saldoFinal(linea: LineaAjuste) {
  if (!linea.cantidad.trim()) return linea.actual;
  const valor = numeroCantidad(linea.cantidad);
  return linea.tipo === "CONTEO" ? valor : linea.tipo === "INGRESO" ? linea.actual + valor : linea.actual - valor;
}

/** Devuelve el primer problema de las líneas o null si todas son válidas. */
export function validarLineas(lineas: LineaAjuste[], { enteros }: { enteros: boolean }) {
  if (!lineas.length) return "Agrega al menos un producto al ajuste.";
  for (const [indice, linea] of lineas.entries()) {
    const n = numeroCantidad(linea.cantidad);
    const prefijo = `Línea ${indice + 1} (${linea.nombre}):`;
    const formatoValido = enteros ? Number.isInteger(n) : Number(n.toFixed(3)) === n;
    if (!linea.cantidad.trim() || !Number.isFinite(n) || n < 0 || !formatoValido) return `${prefijo} ingresa una cantidad ${enteros ? "entera" : "con hasta 3 decimales"}.`;
    if (linea.tipo !== "CONTEO" && n === 0) return `${prefijo} la cantidad a ${linea.tipo === "INGRESO" ? "aumentar" : "disminuir"} debe ser mayor que cero.`;
    if (saldoFinal(linea) < 0) return `${prefijo} no se puede disminuir más stock del disponible (${formato(linea.actual)}).`;
  }
  return null;
}

export function TablaLineasAjuste({ lineas, enteros, alCambiar, alQuitar, deshabilitado }: {
  lineas: LineaAjuste[]; enteros: boolean; deshabilitado?: boolean;
  alCambiar: (id: string, cambios: Partial<Pick<LineaAjuste, "tipo" | "cantidad">>) => void; alQuitar: (id: string) => void;
}) {
  if (!lineas.length) return <p className="ajuste-lineas-vacio">Busca y agrega uno o varios productos. Cada uno puede aumentarse, disminuirse o ajustarse por conteo.</p>;
  return <ul className="ajuste-lineas" aria-label="Productos del ajuste">
    {lineas.map((linea) => {
      const final = saldoFinal(linea);
      const variacion = final - linea.actual;
      const porConteo = linea.tipo === "CONTEO";
      return <li key={linea.id} className="ajuste-linea">
        <div className="ajuste-linea-producto">
          <strong>{linea.nombre}</strong>
          <small>{[linea.detalle, `Stock actual: ${formato(linea.actual)} ${linea.unidad}`].filter(Boolean).join(" · ")}</small>
        </div>
        <label className="os-campo ajuste-linea-campo">Tipo
          <span className="os-select">
            <select value={linea.tipo} disabled={deshabilitado} aria-label={`Tipo de ajuste de ${linea.nombre}`} onChange={(evento) => alCambiar(linea.id, { tipo: evento.target.value as TipoAjuste })}>
              {Object.entries(TIPOS_AJUSTE).map(([clave, etiqueta]) => <option key={clave} value={clave}>{etiqueta}</option>)}
            </select>
            <ChevronDown aria-hidden="true" size={16} />
          </span>
        </label>
        <label className="os-campo ajuste-linea-campo">{porConteo ? "Total contado" : "Cantidad"}
          <input {...propsEntradaCantidad} inputMode={enteros ? "numeric" : "decimal"} required disabled={deshabilitado}
            value={linea.cantidad} placeholder={linea.unidad} aria-label={`${porConteo ? "Total contado" : "Cantidad"} de ${linea.nombre}`}
            onChange={(evento) => alCambiar(linea.id, { cantidad: evento.target.value })} />
        </label>
        <div className="ajuste-linea-final" aria-live="polite">
          <span>Final</span>
          <strong className={final < 0 ? "ajuste-baja" : undefined}>{formato(final)}</strong>
          <small className={variacion < 0 ? "ajuste-baja" : variacion > 0 ? "ajuste-alza" : undefined}>{linea.cantidad.trim() ? conSigno(variacion) : "—"}</small>
        </div>
        <button type="button" className="ajuste-linea-quitar" disabled={deshabilitado} aria-label={`Quitar ${linea.nombre}`} title="Quitar" onClick={() => alQuitar(linea.id)}><Trash2 aria-hidden="true" size={16} /></button>
      </li>;
    })}
  </ul>;
}

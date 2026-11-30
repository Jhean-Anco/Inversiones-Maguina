import { ChevronDown } from "lucide-react";
import { soles } from "./nuevo-ingreso-formatters";

export const MAXIMO_CUOTAS_CREDITO = 12;

export type CuotaCredito = { cuota: string; fecha_de_pago: string; importe: string };

const redondear = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100;

/** Error que impide emitir la venta al crédito, o cadena vacía si las cuotas cuadran (RS 193-2020/SUNAT). */
export function validarCredito(total: number, inicial: number, cuotas: CuotaCredito[], fechaEmision: string, clienteSeleccionado: boolean) {
  if (!clienteSeleccionado) return "Selecciona un cliente identificado con DNI o RUC para venderle al crédito.";
  if (inicial < 0 || inicial >= total) return "El pago inicial debe ser menor que el total; si se paga todo, elige Contado.";
  if (cuotas.length < 1 || cuotas.length > MAXIMO_CUOTAS_CREDITO) return `Indica entre 1 y ${MAXIMO_CUOTAS_CREDITO} cuotas.`;
  if (cuotas.some((cuota) => !cuota.fecha_de_pago || cuota.fecha_de_pago <= fechaEmision)) return "Cada cuota debe vencer después de la fecha de emisión.";
  if (cuotas.some((cuota, indice) => indice > 0 && cuota.fecha_de_pago <= cuotas[indice - 1].fecha_de_pago)) return "Las fechas de las cuotas deben ir en orden creciente.";
  if (cuotas.some((cuota) => !(Number(cuota.importe) > 0))) return "Cada cuota debe tener un importe mayor a cero.";
  const pendiente = redondear(total - inicial);
  const suma = redondear(cuotas.reduce((acumulado, cuota) => acumulado + Number(cuota.importe), 0));
  if (Math.round(suma * 100) !== Math.round(pendiente * 100)) return `Las cuotas suman ${soles(suma)} y deben sumar el saldo de ${soles(pendiente)}.`;
  return "";
}

type Props = {
  total: number; fechaEmision: string; inicial: string; cuotas: CuotaCredito[];
  onInicial: (valor: string) => void; onRepartir: (cantidad: number, saldo: number) => void;
  onCuota: (indice: number, campo: "fecha_de_pago" | "importe", valor: string) => void;
};

/** Pago inicial opcional y cronograma de cuotas de una venta al crédito. */
export function CreditoVenta({ total, fechaEmision, inicial, cuotas, onInicial, onRepartir, onCuota }: Props) {
  const saldo = Math.max(0, redondear(total - (Number(inicial) || 0)));
  const suma = redondear(cuotas.reduce((acumulado, cuota) => acumulado + (Number(cuota.importe) || 0), 0));
  const cuadra = Math.round(suma * 100) === Math.round(saldo * 100);
  return <div className="venta-cobro venta-credito" role="group" aria-label="Venta al crédito">
    <label className="venta-cobro-importe">Pago inicial (opcional)
      <span className="os-monto"><span aria-hidden="true">S/</span><input type="number" min="0" step="0.01" max={total} value={inicial} placeholder="0.00" aria-label="Pago inicial"
        onChange={(evento) => { onInicial(evento.target.value); onRepartir(cuotas.length, Math.max(0, total - (Number(evento.target.value) || 0))); }} /></span>
    </label>
    <label className="venta-cobro-importe">Número de cuotas
      <span className="os-select">
        <select aria-label="Número de cuotas" value={cuotas.length} onChange={(evento) => onRepartir(Number(evento.target.value), saldo)}>
          {Array.from({ length: MAXIMO_CUOTAS_CREDITO }, (_, indice) => <option key={indice + 1} value={indice + 1}>{indice + 1}</option>)}
        </select>
        <ChevronDown aria-hidden="true" size={16} />
      </span>
    </label>
    <ol className="venta-credito-cuotas">
      {cuotas.map((cuota, indice) => <li key={indice}>
        <span>Cuota {indice + 1}</span>
        <input type="date" min={fechaEmision} value={cuota.fecha_de_pago} required aria-label={`Vencimiento de la cuota ${indice + 1}`} onChange={(evento) => onCuota(indice, "fecha_de_pago", evento.target.value)} />
        <span className="os-monto"><span aria-hidden="true">S/</span><input type="number" min="0.01" step="0.01" value={cuota.importe} required aria-label={`Importe de la cuota ${indice + 1}`} onChange={(evento) => onCuota(indice, "importe", evento.target.value)} /></span>
      </li>)}
    </ol>
    <div className={`os-saldo${cuadra ? "" : " es-error"}`}><span>Cuotas {soles(suma)} de {soles(saldo)}</span><strong>{cuadra ? "Cuadra" : `Diferencia ${soles(redondear(saldo - suma))}`}</strong></div>
  </div>;
}

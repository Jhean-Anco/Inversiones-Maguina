import type { LineaOrden } from "./types";
import { importeLinea } from "../../domain/ingresos/importes-venta";
import { numeroCantidad } from "../../utilidades/cantidad";

/** Las ventas están exoneradas: el total de la orden no desglosa IGV. */
export function importesOrden(lineas: LineaOrden[]) {
  const centimos = lineas.reduce(
    (suma, linea) =>
      suma +
      Math.round(
        importeLinea(
          numeroCantidad(linea.cantidad),
          Number(linea.precioUnitario) || 0,
          Number(linea.descuento) || 0,
        ) * 100,
      ),
    0,
  );
  return { subtotal: centimos / 100, igv: 0, total: centimos / 100 };
}

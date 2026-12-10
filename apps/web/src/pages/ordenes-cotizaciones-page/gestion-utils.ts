import type { Cotizacion } from "../../services/ingresos.service";
import { importeLinea } from "../../domain/ingresos/importes-venta";
import { numeroCantidad } from "../../utilidades/cantidad";

export type LineaGestion = Record<string, unknown> & {
  tipo: "PRODUCTO" | "SERVICIO";
  nombreVisible: string;
  precioUnitario: string;
  cantidad: string;
  descuento: string;
  afectacionIgv: "GRAVADO" | "EXONERADO" | "INAFECTO";
};

export function importeLineaCotizacion(linea: Record<string, unknown>) {
  return importeLinea(
    numeroCantidad(linea.cantidad as string | number | undefined) || 1,
    Number(linea.precioUnitario ?? 0),
    Number(linea.descuento ?? 0),
  );
}

export function calcularTotalesCotizacion(lineas: Record<string, unknown>[]) {
  return {
    total:
      lineas.reduce(
        (suma, linea) => suma + Math.round(importeLineaCotizacion(linea) * 100),
        0,
      ) / 100,
  };
}

export function mensajeWhatsAppCotizacion(
  cotizacion: Cotizacion,
  dinero: (valor: number) => string,
) {
  const { total } = calcularTotalesCotizacion(cotizacion.detalles);
  return [
    `Cotización ${cotizacion.codigo}`,
    `Cliente: ${cotizacion.clienteNombre || "Clientes varios"}`,
    `Vigente hasta: ${cotizacion.vigenteHasta ?? "sin fecha"}`,
    ...cotizacion.detalles.map(
      (linea) =>
        `${String(linea.nombreVisible ?? linea.descripcion ?? "Artículo")} · Cant. ${Number(linea.cantidad ?? 1)} · ${dinero(importeLineaCotizacion(linea))}`,
    ),
    `Total a pagar: ${dinero(total)}`,
  ].join("\n");
}

import type { LineaCarrito } from "../../types/nuevo-ingreso";

const redondear = (monto: number) =>
  Math.round((monto + Number.EPSILON) * 100) / 100;

export function importeLinea(
  cantidad: number,
  precio: number,
  descuento: number,
) {
  return Math.max(0, redondear(redondear(cantidad * precio) - descuento));
}

export function precioRepuestoEnLinea(
  linea: Extract<LineaCarrito, { tipo: "PRODUCTO" }>,
) {
  if (!linea.listaPrecioCodigo) return linea.producto.precio || null;
  return (
    linea.producto.tramos?.find(
      (tramo) =>
        tramo.listaCodigo === linea.listaPrecioCodigo &&
        Number(tramo.cantidadMinima) <= Number(linea.cantidad),
    )?.precio ?? null
  );
}

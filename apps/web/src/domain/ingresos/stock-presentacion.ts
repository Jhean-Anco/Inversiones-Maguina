type ProductoConStock = { stockBase: string; factorAUnidadBase: string; presentacion: string };

/**
 * Stock en la presentación (p. ej. 40 000 mL con factor 1 000 = 40 Litro), truncado a 3 decimales.
 * Puede ser negativo: se permite vender sin existencias y el saldo queda en contra hasta registrar la compra.
 */
export function stockEnPresentacion({ stockBase, factorAUnidadBase }: Pick<ProductoConStock, "stockBase" | "factorAUnidadBase">) {
  const base = Number(stockBase), factor = Number(factorAUnidadBase);
  if (!Number.isFinite(base) || !Number.isFinite(factor) || factor <= 0) return 0;
  return Math.trunc(Number((base / factor).toFixed(9)) * 1000) / 1000;
}

/** Texto legible del stock en la presentación vendida, p. ej. «40 Litro». */
export function textoStockPresentacion(producto: ProductoConStock) {
  return `${stockEnPresentacion(producto).toLocaleString("es-PE", { maximumFractionDigits: 3 })} ${producto.presentacion}`;
}

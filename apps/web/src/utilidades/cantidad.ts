/** Convierte cantidades escritas con separador decimal coma o punto a número. */
export function numeroCantidad(valor: string | number | null | undefined): number {
  if (typeof valor === "number") return valor;
  const normalizado = String(valor ?? "").trim().replace(",", ".");
  return normalizado ? Number(normalizado) : 0;
}

export function cantidadPositivaValida(valor: string | number | null | undefined): boolean {
  const cantidad = numeroCantidad(valor);
  return Number.isFinite(cantidad) && cantidad > 0 && Number(cantidad.toFixed(3)) === cantidad;
}

/** Props comunes para capturar cantidades con el teclado decimal del dispositivo. */
export const propsEntradaCantidad = { type: "text" as const, inputMode: "decimal" as const, autoComplete: "off" as const };

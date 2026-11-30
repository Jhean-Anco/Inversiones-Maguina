import { ConflictException } from "@nestjs/common";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { db, comprobantesRelacionadosDetalle, ingresosDetalle, movimientosStock, saldosStock } from "@magina/database";

type Transaccion = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Movimiento ENTRADA que devuelve al stock lo recibido con una nota de crédito por devolución (motivo 07). */
export const ORIGEN_DEVOLUCION_NOTA = "NOTA_CREDITO";
/** Movimiento SALIDA que retira de nuevo ese stock cuando la nota se da de baja ante SUNAT. */
export const ORIGEN_BAJA_DEVOLUCION_NOTA = "NOTA_CREDITO_BAJA";
/** Código SUNAT de nota de crédito «Devolución por ítem». */
export const MOTIVO_DEVOLUCION_POR_ITEM = 7;

/**
 * Cantidad en unidad base ya devuelta (y no revertida) por notas de crédito sobre una línea de venta.
 * La usa la anulación de la venta para no devolver dos veces lo que ya regresó con la nota.
 */
export async function cantidadBaseDevueltaPorNotas(tx: Transaccion, ingresoDetalleId: string) {
  const [fila] = await tx.select({
    cantidad: sql<string>`coalesce(sum(case when ${movimientosStock.origenTipo} = ${ORIGEN_DEVOLUCION_NOTA} then ${movimientosStock.cantidadBase} else -${movimientosStock.cantidadBase} end), 0)::text`,
  }).from(movimientosStock)
    .innerJoin(comprobantesRelacionadosDetalle, eq(comprobantesRelacionadosDetalle.id, movimientosStock.origenDetalleId))
    .where(and(eq(comprobantesRelacionadosDetalle.ingresoDetalleId, ingresoDetalleId),
      sql`${movimientosStock.origenTipo} in (${ORIGEN_DEVOLUCION_NOTA}, ${ORIGEN_BAJA_DEVOLUCION_NOTA})`));
  return Number(fila?.cantidad ?? 0);
}

/** Líneas de producto de una nota con cantidad devuelta, convertidas a unidad base con el factor guardado en la venta. */
async function lineasDevueltas(tx: Transaccion, notaId: string) {
  const filas = await tx.select({
    detalleNotaId: comprobantesRelacionadosDetalle.id, ingresoDetalleId: ingresosDetalle.id, productoId: ingresosDetalle.productoId,
    cantidadDevuelta: comprobantesRelacionadosDetalle.cantidadDevuelta, factor: ingresosDetalle.factorAUnidadBase,
  }).from(comprobantesRelacionadosDetalle)
    .innerJoin(ingresosDetalle, eq(ingresosDetalle.id, comprobantesRelacionadosDetalle.ingresoDetalleId))
    .where(and(eq(comprobantesRelacionadosDetalle.comprobanteRelacionadoId, notaId), isNotNull(comprobantesRelacionadosDetalle.cantidadDevuelta),
      eq(ingresosDetalle.tipo, "PRODUCTO"), isNotNull(ingresosDetalle.productoId), isNotNull(ingresosDetalle.factorAUnidadBase)))
    .orderBy(asc(ingresosDetalle.productoId), asc(comprobantesRelacionadosDetalle.id));
  return filas.map((fila) => ({ ...fila, productoId: fila.productoId!, cantidadBase: (Number(fila.cantidadDevuelta) * Number(fila.factor)).toFixed(6) }));
}

/**
 * Devuelve al stock lo recibido con una nota de crédito por devolución, en la transacción del llamador.
 * Se llama cuando SUNAT acepta la nota. Es idempotente: el índice único (origen_tipo, origen_detalle_id) evita duplicar la entrada.
 * El costo del movimiento es el de la salida original de la venta, para que el kardex quede valorizado igual.
 */
export async function aplicarDevolucionStock(tx: Transaccion, notaId: string, usuarioId: string) {
  for (const linea of await lineasDevueltas(tx, notaId)) {
    const [salida] = await tx.select({ costo: movimientosStock.costoUnitarioBase }).from(movimientosStock)
      .where(and(eq(movimientosStock.origenTipo, "INGRESO"), eq(movimientosStock.origenDetalleId, linea.ingresoDetalleId))).limit(1);
    await tx.insert(saldosStock).values({ productoId: linea.productoId, cantidad: "0" }).onConflictDoNothing();
    const [anterior] = await tx.select({ cantidad: saldosStock.cantidad }).from(saldosStock).where(eq(saldosStock.productoId, linea.productoId)).for("update");
    const [movimiento] = await tx.insert(movimientosStock).values({
      productoId: linea.productoId, tipo: "ENTRADA", origenTipo: ORIGEN_DEVOLUCION_NOTA, origenId: notaId, origenDetalleId: linea.detalleNotaId,
      cantidadBase: linea.cantidadBase, costoUnitarioBase: salida?.costo ?? "0", observacion: "Devolución por nota de crédito", usuarioId,
    }).onConflictDoNothing().returning({ id: movimientosStock.id });
    if (!movimiento) continue;
    const [saldo] = await tx.update(saldosStock).set({ cantidad: sql`${saldosStock.cantidad} + ${linea.cantidadBase}::numeric`, actualizadoEn: new Date() })
      .where(eq(saldosStock.productoId, linea.productoId)).returning({ cantidad: saldosStock.cantidad });
    await tx.update(movimientosStock).set({ saldoAnterior: anterior?.cantidad ?? "0", saldoFinal: saldo.cantidad }).where(eq(movimientosStock.id, movimiento.id));
  }
}

/** Antes de comunicar la baja de una nota de devolución: lo devuelto tiene que seguir en stock para poder retirarlo. */
export async function validarBajaDevolucion(notaId: string) {
  await db.transaction(async (tx) => {
    const requerido = new Map<string, number>();
    for (const linea of await lineasDevueltas(tx, notaId)) {
      const [entrada] = await tx.select({ id: movimientosStock.id }).from(movimientosStock)
        .where(and(eq(movimientosStock.origenTipo, ORIGEN_DEVOLUCION_NOTA), eq(movimientosStock.origenDetalleId, linea.detalleNotaId))).limit(1);
      if (entrada) requerido.set(linea.productoId, (requerido.get(linea.productoId) ?? 0) + Number(linea.cantidadBase));
    }
    for (const [productoId, cantidad] of requerido) {
      const [saldo] = await tx.select({ cantidad: saldosStock.cantidad }).from(saldosStock).where(eq(saldosStock.productoId, productoId));
      if (Math.round(Number(saldo?.cantidad ?? 0) * 1_000_000) < Math.round(cantidad * 1_000_000)) {
        throw new ConflictException("Lo devuelto con esta nota ya se vendió o se ajustó. Registra un ajuste de stock antes de dar de baja la nota.");
      }
    }
  });
}

/** Retira del stock lo devuelto cuando SUNAT acepta la baja de la nota. Idempotente igual que la entrada. */
export async function revertirDevolucionStock(tx: Transaccion, notaId: string, usuarioId: string) {
  for (const linea of await lineasDevueltas(tx, notaId)) {
    const [entrada] = await tx.select({ cantidadBase: movimientosStock.cantidadBase, costo: movimientosStock.costoUnitarioBase }).from(movimientosStock)
      .where(and(eq(movimientosStock.origenTipo, ORIGEN_DEVOLUCION_NOTA), eq(movimientosStock.origenDetalleId, linea.detalleNotaId))).limit(1);
    if (!entrada) continue;
    const [anterior] = await tx.select({ cantidad: saldosStock.cantidad }).from(saldosStock).where(eq(saldosStock.productoId, linea.productoId)).for("update");
    const [movimiento] = await tx.insert(movimientosStock).values({
      productoId: linea.productoId, tipo: "SALIDA", origenTipo: ORIGEN_BAJA_DEVOLUCION_NOTA, origenId: notaId, origenDetalleId: linea.detalleNotaId,
      cantidadBase: entrada.cantidadBase, costoUnitarioBase: entrada.costo, observacion: "Baja de nota de crédito por devolución", usuarioId,
    }).onConflictDoNothing().returning({ id: movimientosStock.id });
    if (!movimiento) continue;
    const [saldo] = await tx.update(saldosStock).set({ cantidad: sql`${saldosStock.cantidad} - ${entrada.cantidadBase}::numeric`, actualizadoEn: new Date() })
      .where(and(eq(saldosStock.productoId, linea.productoId), sql`${saldosStock.cantidad} >= ${entrada.cantidadBase}::numeric`)).returning({ cantidad: saldosStock.cantidad });
    if (!saldo) throw new ConflictException("Lo devuelto con la nota ya no está en stock. Registra un ajuste de stock y vuelve a consultar la baja.");
    await tx.update(movimientosStock).set({ saldoAnterior: anterior?.cantidad ?? "0", saldoFinal: saldo.cantidad }).where(eq(movimientosStock.id, movimiento.id));
  }
}

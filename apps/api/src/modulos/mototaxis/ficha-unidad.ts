import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { and, asc, count, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  db,
  marcasProductos,
  modelosMototaxis,
  movimientosMototaxis,
  unidadesMototaxis,
} from "@magina/database";
import { esViolacionUnicidad } from "../../utilidades/error-postgres";

type Transaccion = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Datos de cada mototaxi física que exige el comprobante de venta (SERIE = `vin`). */
export type FichaUnidad = {
  vin: string;
  numeroMotor: string;
  anioModelo: number;
  color: string;
  categoriaVehicular: string;
  formulaRodante: string;
  combustible: string;
  torque: string;
  carroceria: string;
};

/** Máximo de `ingresos_detalle.descripcion`; NubeFact admite 250. */
const MAXIMO_DESCRIPCION = 240;

const CAMPOS_TEXTO = [
  ["vin", "el número de serie", 40],
  ["numeroMotor", "el número de motor", 100],
  ["color", "el color", 60],
  ["categoriaVehicular", "la categoría", 10],
  ["formulaRodante", "la fórmula rodante", 20],
  ["combustible", "el combustible", 60],
  ["torque", "el torque", 40],
  ["carroceria", "la carrocería", 120],
] as const;

export function validarFichaUnidad(
  valor: unknown,
  etiqueta: string,
): FichaUnidad {
  if (!valor || typeof valor !== "object" || Array.isArray(valor))
    throw new BadRequestException(`Completa la ficha de ${etiqueta}.`);
  const datos = valor as Record<string, unknown>;
  const textos: Record<string, string> = {};
  for (const [campo, nombre, maximo] of CAMPOS_TEXTO) {
    const bruto = datos[campo];
    const limpio =
      typeof bruto === "string"
        ? bruto.trim().replace(/\s+/g, " ").toLocaleUpperCase("es-PE")
        : "";
    if (!limpio)
      throw new BadRequestException(`Ingresa ${nombre} de ${etiqueta}.`);
    if (limpio.length > maximo)
      throw new BadRequestException(
        `Revisa ${nombre} de ${etiqueta}: admite hasta ${maximo} caracteres.`,
      );
    textos[campo] = limpio;
  }
  // La serie y el motor se comparan entre unidades: se guardan sin espacios.
  textos.vin = textos.vin.replaceAll(" ", "");
  textos.numeroMotor = textos.numeroMotor.replaceAll(" ", "");
  const anioModelo = Number(datos.anioModelo);
  if (!Number.isInteger(anioModelo) || anioModelo < 1990 || anioModelo > 2100)
    throw new BadRequestException(`Ingresa el año de ${etiqueta}.`);
  return { ...textos, anioModelo } as FichaUnidad;
}

/** Descripción de la mototaxi tal como va en la boleta o factura. */
export function describirUnidad(
  marca: string,
  modelo: string,
  ficha: FichaUnidad,
) {
  const descripcion =
    `VEHICULO CATEGORIA: ${ficha.categoriaVehicular}, MARCA:${marca}, AÑO:${ficha.anioModelo}, FORMULA RODANTE:${ficha.formulaRodante}, MODELO:${modelo}, COLOR:${ficha.color}, MOTOR:${ficha.numeroMotor}, SERIE:${ficha.vin}, COMBUSTIBLE:${ficha.combustible}, TORQUE:${ficha.torque}, CARROCERIA:${ficha.carroceria}`.toLocaleUpperCase(
      "es-PE",
    );
  if (descripcion.length > MAXIMO_DESCRIPCION) {
    throw new BadRequestException(
      `La ficha de la serie ${ficha.vin} suma ${descripcion.length} caracteres y el comprobante admite ${MAXIMO_DESCRIPCION}. Abrevia la carrocería o el combustible.`,
    );
  }
  return descripcion;
}

const nombreModelo = (modelo: { nombre: string; version: string | null }) =>
  [modelo.nombre, modelo.version].filter(Boolean).join(" ");

/** Da de alta las unidades físicas de un modelo con su ficha completa. Una serie dada de baja por anular su compra vuelve a ingresar. */
export async function registrarUnidades(
  tx: Transaccion,
  entrada: {
    modeloId: string;
    compraDetalleId: string | null;
    costo: string;
    fichas: FichaUnidad[];
    motivo: string;
    usuarioId: string;
  },
) {
  const [modelo] = await tx
    .select({
      nombre: modelosMototaxis.nombre,
      version: modelosMototaxis.version,
      marca: marcasProductos.nombre,
    })
    .from(modelosMototaxis)
    .innerJoin(
      marcasProductos,
      eq(modelosMototaxis.marcaId, marcasProductos.id),
    )
    .where(eq(modelosMototaxis.id, entrada.modeloId));
  if (!modelo)
    throw new NotFoundException("No se encontró el modelo de mototaxi.");
  const ids: string[] = [];
  for (const ficha of entrada.fichas) {
    describirUnidad(modelo.marca, nombreModelo(modelo), ficha);
    const [existente] = await tx
      .select()
      .from(unidadesMototaxis)
      .where(sql`upper(${unidadesMototaxis.vin}) = ${ficha.vin}`)
      .for("update");
    // Una unidad antigua sin ficha se completa; no duplica la existencia.
    const incompleta =
      existente?.estado === "DISPONIBLE" &&
      existente.modeloId === entrada.modeloId &&
      !existente.torque &&
      !entrada.compraDetalleId;
    if (existente && existente.estado !== "BAJA" && !incompleta)
      throw new ConflictException(
        `La serie ${ficha.vin} ya está registrada en otra mototaxi.`,
      );
    const [motor] = await tx
      .select({ vin: unidadesMototaxis.vin })
      .from(unidadesMototaxis)
      .where(
        and(
          sql`upper(${unidadesMototaxis.numeroMotor}) = ${ficha.numeroMotor}`,
          ne(unidadesMototaxis.estado, "BAJA"),
          sql`upper(${unidadesMototaxis.vin}) <> ${ficha.vin}`,
        ),
      )
      .limit(1);
    if (motor)
      throw new ConflictException(
        `El motor ${ficha.numeroMotor} ya está registrado en la serie ${motor.vin}.`,
      );
    const valores = {
      ...ficha,
      modeloId: entrada.modeloId,
      compraDetalleId:
        entrada.compraDetalleId ??
        (incompleta ? existente.compraDetalleId : null),
      costoAdquisicion: entrada.costo,
      estado: "DISPONIBLE",
    };
    try {
      const [unidad] = existente
        ? await tx
            .update(unidadesMototaxis)
            .set({ ...valores, actualizadoEn: new Date() })
            .where(eq(unidadesMototaxis.id, existente.id))
            .returning({ id: unidadesMototaxis.id })
        : await tx
            .insert(unidadesMototaxis)
            .values({
              ...valores,
              codigo: `UM-${randomUUID().slice(0, 13).toUpperCase()}`,
            })
            .returning({ id: unidadesMototaxis.id });
      await tx
        .insert(movimientosMototaxis)
        .values({
          unidadId: unidad.id,
          tipo: "RECEPCION",
          estadoAnterior: existente?.estado ?? null,
          estadoNuevo: "DISPONIBLE",
          motivo: entrada.motivo,
          usuarioId: entrada.usuarioId,
        });
      ids.push(unidad.id);
    } catch (error) {
      if (esViolacionUnicidad(error))
        throw new ConflictException(
          `La serie ${ficha.vin} ya está registrada en otra mototaxi.`,
        );
      throw error;
    }
  }
  return ids;
}

/** Unidades con ficha completa que pueden venderse de un modelo. */
export function listarUnidadesVendibles(modeloId: string) {
  return db
    .select({
      id: unidadesMototaxis.id,
      vin: unidadesMototaxis.vin,
      numeroMotor: unidadesMototaxis.numeroMotor,
      anioModelo: unidadesMototaxis.anioModelo,
      color: unidadesMototaxis.color,
      categoriaVehicular: unidadesMototaxis.categoriaVehicular,
      formulaRodante: unidadesMototaxis.formulaRodante,
      combustible: unidadesMototaxis.combustible,
      torque: unidadesMototaxis.torque,
      carroceria: unidadesMototaxis.carroceria,
    })
    .from(unidadesMototaxis)
    .where(
      and(
        eq(unidadesMototaxis.modeloId, modeloId),
        eq(unidadesMototaxis.estado, "DISPONIBLE"),
        isNotNull(unidadesMototaxis.torque),
      ),
    )
    .orderBy(asc(unidadesMototaxis.creadoEn), asc(unidadesMototaxis.vin))
    .limit(200);
}

/** Unidades físicas disponibles de un modelo, sin contar la serie indicada. */
export async function contarUnidadesDisponibles(
  tx: Transaccion,
  modeloId: string,
  exceptoVin?: string,
) {
  const [fila] = await tx
    .select({ total: count() })
    .from(unidadesMototaxis)
    .where(
      and(
        eq(unidadesMototaxis.modeloId, modeloId),
        eq(unidadesMototaxis.estado, "DISPONIBLE"),
        exceptoVin
          ? sql`upper(${unidadesMototaxis.vin}) <> ${exceptoVin}`
          : undefined,
      ),
    );
  return Number(fila.total);
}

/** Una venta sin serie elegida (nota de venta de existencias antiguas) no puede consumir el saldo de las unidades con ficha. */
export async function validarSaldoSinFicha(
  tx: Transaccion,
  modeloIds: string[],
) {
  for (const modeloId of new Set(modeloIds)) {
    const [modelo] = await tx
      .select({ saldo: modelosMototaxis.stockDisponible })
      .from(modelosMototaxis)
      .where(eq(modelosMototaxis.id, modeloId));
    if (
      modelo &&
      (await contarUnidadesDisponibles(tx, modeloId)) > modelo.saldo
    )
      throw new BadRequestException(
        "Elige la serie de la mototaxi que se vende: este modelo tiene unidades con ficha registrada.",
      );
  }
}

/** Marca como vendida la unidad elegida y devuelve la descripción del comprobante. */
export async function venderUnidad(
  tx: Transaccion,
  entrada: {
    unidadId: string;
    modeloId: string;
    marca: string;
    modelo: { nombre: string; version: string | null };
    usuarioId: string;
  },
) {
  const [unidad] = await tx
    .select()
    .from(unidadesMototaxis)
    .where(eq(unidadesMototaxis.id, entrada.unidadId))
    .for("update");
  if (!unidad || unidad.modeloId !== entrada.modeloId)
    throw new BadRequestException(
      "La mototaxi elegida no corresponde al modelo de la línea.",
    );
  if (unidad.estado !== "DISPONIBLE")
    throw new ConflictException(
      `La mototaxi de serie ${unidad.vin} ya no está disponible.`,
    );
  const descripcion = describirUnidad(
    entrada.marca,
    nombreModelo(entrada.modelo),
    validarFichaUnidad(unidad, `la serie ${unidad.vin}`),
  );
  await tx
    .update(unidadesMototaxis)
    .set({ estado: "VENDIDA", actualizadoEn: new Date() })
    .where(eq(unidadesMototaxis.id, unidad.id));
  await tx
    .insert(movimientosMototaxis)
    .values({
      unidadId: unidad.id,
      tipo: "VENTA",
      estadoAnterior: "DISPONIBLE",
      estadoNuevo: "VENDIDA",
      motivo: "VENTA",
      usuarioId: entrada.usuarioId,
    });
  return descripcion;
}

/** Al anular una venta, sus unidades vuelven a estar disponibles. */
export async function devolverUnidades(
  tx: Transaccion,
  unidadIds: string[],
  usuarioId: string,
) {
  if (!unidadIds.length) return;
  const devueltas = await tx
    .update(unidadesMototaxis)
    .set({ estado: "DISPONIBLE", actualizadoEn: new Date() })
    .where(
      and(
        inArray(unidadesMototaxis.id, unidadIds),
        eq(unidadesMototaxis.estado, "VENDIDA"),
      ),
    )
    .returning({ id: unidadesMototaxis.id });
  if (devueltas.length)
    await tx
      .insert(movimientosMototaxis)
      .values(
        devueltas.map(({ id }) => ({
          unidadId: id,
          tipo: "DEVOLUCION",
          estadoAnterior: "VENDIDA",
          estadoNuevo: "DISPONIBLE",
          motivo: "ANULACION_VENTA",
          usuarioId,
        })),
      );
}

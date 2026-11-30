import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { correlativosDocumentosInternos, db, serviciosCatalogo } from "@magina/database";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { esViolacionUnicidad } from "../../utilidades/error-postgres";

export type DatosServicioCatalogo = { nombre?: unknown; descripcion?: unknown; precio?: unknown; afectacionIgv?: unknown; activo?: unknown };
const AFECTACIONES = ["GRAVADO", "EXONERADO", "INAFECTO"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Catálogo de servicios (mano de obra) con precio sugerido para ventas, cotizaciones y órdenes. */
@Injectable()
export class ServicioServiciosCatalogo {
  listar(filtros: { busqueda?: string; estado?: string } = {}) {
    const busqueda = filtros.busqueda?.trim().slice(0, 100);
    const coincidencia = busqueda ? `%${busqueda.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const estado = filtros.estado === "INACTIVOS" ? eq(serviciosCatalogo.activo, false) : filtros.estado === "TODOS" ? undefined : eq(serviciosCatalogo.activo, true);
    return db.select().from(serviciosCatalogo)
      .where(and(estado, coincidencia ? or(ilike(serviciosCatalogo.nombre, coincidencia), ilike(serviciosCatalogo.codigo, coincidencia), ilike(serviciosCatalogo.descripcion, coincidencia)) : undefined))
      .orderBy(asc(serviciosCatalogo.nombre)).limit(busqueda ? 50 : 500);
  }

  async crear(datos: DatosServicioCatalogo) {
    const valores = this.validar(datos, true);
    try {
      return await db.transaction(async (tx) => {
        const [correlativo] = await tx.insert(correlativosDocumentosInternos).values({ tipo: "SERVICIO_CATALOGO", ultimoNumero: 1 })
          .onConflictDoUpdate({ target: correlativosDocumentosInternos.tipo, set: { ultimoNumero: sql`${correlativosDocumentosInternos.ultimoNumero} + 1` } })
          .returning({ numero: correlativosDocumentosInternos.ultimoNumero });
        const [servicio] = await tx.insert(serviciosCatalogo).values({ ...valores, codigo: `SRV-${String(correlativo.numero).padStart(6, "0")}` } as typeof serviciosCatalogo.$inferInsert).returning();
        return servicio;
      });
    } catch (error) { this.manejarError(error); }
  }

  async actualizar(id: string, datos: DatosServicioCatalogo) {
    if (!UUID.test(id)) throw new BadRequestException("El servicio no es válido.");
    const valores = this.validar(datos, false);
    if (!Object.keys(valores).length) throw new BadRequestException("Indica al menos un dato para actualizar.");
    try {
      const [servicio] = await db.update(serviciosCatalogo).set({ ...valores, actualizadoEn: new Date() }).where(eq(serviciosCatalogo.id, id)).returning();
      if (!servicio) throw new NotFoundException("No se encontró el servicio.");
      return servicio;
    } catch (error) { this.manejarError(error); }
  }

  private validar(datos: DatosServicioCatalogo, completo: boolean) {
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) throw new BadRequestException("Completa los datos del servicio.");
    const valores: Partial<typeof serviciosCatalogo.$inferInsert> = {};
    if (completo || datos.nombre !== undefined) {
      if (typeof datos.nombre !== "string" || datos.nombre.trim().length < 2 || datos.nombre.trim().length > 240) throw new BadRequestException("El nombre del servicio debe tener entre 2 y 240 caracteres.");
      valores.nombre = datos.nombre.trim().replace(/\s+/g, " ");
    }
    if (datos.descripcion !== undefined) {
      if (datos.descripcion !== null && typeof datos.descripcion !== "string") throw new BadRequestException("La descripción no es válida.");
      const descripcion = typeof datos.descripcion === "string" ? datos.descripcion.trim() : "";
      if (descripcion.length > 500) throw new BadRequestException("La descripción no puede superar los 500 caracteres.");
      valores.descripcion = descripcion || null;
    }
    if (completo || datos.precio !== undefined) {
      const precio = typeof datos.precio === "number" ? datos.precio : typeof datos.precio === "string" && datos.precio.trim() ? Number(datos.precio) : NaN;
      if (!Number.isFinite(precio) || precio < 0 || precio >= 1_000_000_000_000 || Number(precio.toFixed(2)) !== precio) throw new BadRequestException("Ingresa un precio válido con hasta 2 decimales.");
      valores.precio = precio.toFixed(2);
    }
    if (completo || datos.afectacionIgv !== undefined) {
      const afectacion = datos.afectacionIgv ?? "GRAVADO";
      if (!AFECTACIONES.includes(afectacion as typeof AFECTACIONES[number])) throw new BadRequestException("Selecciona una operación de IGV válida.");
      valores.afectacionIgv = afectacion as string;
    }
    if (datos.activo !== undefined) {
      if (typeof datos.activo !== "boolean") throw new BadRequestException("El estado del servicio no es válido.");
      valores.activo = datos.activo;
    }
    return valores;
  }

  private manejarError(error: unknown): never {
    if (error instanceof BadRequestException || error instanceof NotFoundException) throw error;
    if (esViolacionUnicidad(error)) throw new ConflictException("Ya existe un servicio con ese nombre.");
    throw error;
  }
}

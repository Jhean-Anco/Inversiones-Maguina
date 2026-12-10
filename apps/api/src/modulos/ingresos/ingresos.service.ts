import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  not,
  or,
  sql,
} from "drizzle-orm";
import {
  db,
  clientes,
  conductores,
  comprobantesRelacionados,
  comprobantesRelacionadosDetalle,
  cotizaciones,
  correlativosDocumentosInternos,
  cuentasFinancieras,
  entradasStockDetalle,
  garantiasModelosMototaxis,
  garantiasVentasMototaxis,
  guiasRemision,
  ingresos,
  ingresosDetalle,
  ingresosPagos,
  marcasProductos,
  movimientosModelosMototaxis,
  movimientosStock,
  nubefactCorrelativos,
  seriesComprobantes,
  ordenesServicio,
  personas,
  personasDocumentos,
  preciosProductos,
  productos,
  productosCodigos,
  productosPresentaciones,
  saldosStock,
  tiposDocumento,
  tiposListasPrecio,
  tiposPersona,
  ubigeosPeru,
  unidadesMedida,
  modelosMototaxis,
  transportistas,
  trabajadores,
} from "@magina/database";
import { validarConfiguracionEntorno } from "../../configuracion-entorno";
import { lineaRepuestoVigente } from "../inventario/compras-vigentes.sql";
import { fechaActualPeru } from "../../utilidades/fecha-peru";
import { consultarIdentidadPeru } from "../../utilidades/consulta-identidad-peru";
import { validarCuentaFinanciera } from "../finanzas/cuentas-financieras.util";
import { rucPeruValido } from "../../utilidades/ruc-peru";
import {
  contieneSinTildes,
  normalizarTextoBusqueda,
} from "../../utilidades/busqueda-texto";
import {
  analizarEstadoComprobante,
  validarElegibilidadReintento,
} from "./comprobante-emision.util";
import { ServicioAlmacenamiento } from "../almacenamiento/almacenamiento.service";
import {
  conPresupuesto,
  enviarANubefact,
  solicitudConsultaComprobante,
} from "./nubefact-cliente";
import {
  consultarEmisionInmediata,
  emisionPendienteDeConfirmacion,
} from "./consulta-inmediata";
import { enlacePdfNubefact } from "../impresion/representacion-impresa";

type AfectacionIgv = "GRAVADO" | "EXONERADO" | "INAFECTO";
type EstadoFiltroVentas =
  "TODAS" | "EMITIDAS" | "PENDIENTES" | "RECHAZADAS" | "ANULADAS";
import {
  bloquearModelos,
  moverSaldoModelo,
  precioVigenteModelo,
} from "../mototaxis/inventario-modelos";
import {
  listarUnidadesVendibles,
  validarSaldoSinFicha,
  venderUnidad,
} from "../mototaxis/ficha-unidad";
import {
  anularNotaVentaInterna,
  revertirEfectosVenta,
  validarVentaAnulable,
} from "./efectos-venta";
import {
  bajaPendiente,
  CODIGO_MOTIVO_NOTA_LIBERADA,
  creditoAplicadoASaldo,
  notaSinResultado,
} from "./saldos-venta";
import {
  aplicarDevolucionStock,
  MOTIVO_DEVOLUCION_POR_ITEM,
  revertirDevolucionStock,
  validarBajaDevolucion,
} from "./devolucion-stock";
import {
  registrarNotaAjuste,
  resolverNotasSinResultado,
  validarNotaDisponible,
} from "./notas-ajuste";

type Linea = {
  tipo?: unknown;
  presentacionId?: unknown;
  listaPrecioCodigo?: unknown;
  precioEsperado?: unknown;
  mototaxiModeloId?: unknown;
  mototaxiUnidadId?: unknown;
  cantidad?: unknown;
  precioUnitario?: unknown;
  descuento?: unknown;
  descripcion?: unknown;
  afectacionIgv?: unknown;
};
type DatosIngreso = {
  idempotencyKey?: unknown;
  fecha?: unknown;
  tipoComprobante?: unknown;
  ordenServicioId?: unknown;
  cotizacionId?: unknown;
  clienteId?: unknown;
  clienteDireccion?: unknown;
  clienteTipoDocumento?: unknown;
  clienteNumeroDocumento?: unknown;
  clienteNombre?: unknown;
  medioPago?: unknown;
  condicionPago?: unknown;
  fechaVencimientoPago?: unknown;
  importePagoInicial?: unknown;
  cuotasPago?: unknown;
  observacion?: unknown;
  detalles?: unknown;
};

const respuestaEstadoVenta = sql`coalesce(${ingresos.datosNubefact}->'consultaComprobante'->'respuesta', ${ingresos.datosNubefact}->'respuesta', '{}'::jsonb)`;
const textoEstadoVenta = sql`concat_ws(' ', ${respuestaEstadoVenta}->>'sunat_description', ${respuestaEstadoVenta}->>'sunat_note', ${respuestaEstadoVenta}->>'errors', ${respuestaEstadoVenta}->>'error', ${respuestaEstadoVenta}->>'mensaje', ${respuestaEstadoVenta}->>'message')`;
const estadoListadoVenta = sql<string>`case
  when ${ingresos.datosNubefact}->'anulacion'->>'estado' = 'ANULADO' or ${ingresos.estado} = 'ANULADO' then 'ANULADAS'
  when ${ingresos.datosNubefact}->'anulacion'->>'estado' = 'PENDIENTE' or ${ingresos.estado} = 'ANULACION_PENDIENTE' then 'PENDIENTES'
  when ${ingresos.datosNubefact}->'anulacion'->>'estado' = 'RECHAZADO' then 'RECHAZADAS'
  when coalesce(${respuestaEstadoVenta}->>'sunat_soap_error', '') <> '' then 'PENDIENTES'
  when lower(concat_ws(' ', ${respuestaEstadoVenta}->>'estado', ${respuestaEstadoVenta}->>'status', ${respuestaEstadoVenta}->>'estado_comprobante', ${textoEstadoVenta})) ~ '(pendient|en proceso|processing|en cola|queued|queue)' or ${ingresos.estado} = 'NUBEFACT_PENDIENTE' then 'PENDIENTES'
  when (${respuestaEstadoVenta}->>'aceptada_por_sunat' = 'false' and (lower(concat_ws(' ', ${respuestaEstadoVenta}->>'estado', ${respuestaEstadoVenta}->>'status', ${respuestaEstadoVenta}->>'estado_comprobante')) ~ '(rechaz|reject|deneg|denied|no aceptado)' or coalesce(${respuestaEstadoVenta}->>'sunat_responsecode', '') not in ('', '0', '0000') or ${textoEstadoVenta} ~* '(rechaz|no acept|inv[aá]lid|no coincide|no corresponde|no existe|inconsistente)')) then 'RECHAZADAS'
  when lower(concat_ws(' ', ${respuestaEstadoVenta}->>'estado', ${respuestaEstadoVenta}->>'status', ${respuestaEstadoVenta}->>'estado_comprobante')) ~ '(rechaz|reject|deneg|denied|no aceptado)' then 'RECHAZADAS'
  when ${respuestaEstadoVenta}->>'aceptada_por_sunat' = 'true' then 'EMITIDAS'
  when ${respuestaEstadoVenta}->>'sunat_ticket_numero' is not null or ${ingresos.estado} like 'ERROR%' then 'PENDIENTES'
  else 'EMITIDAS' end`;
export const MAXIMO_CUOTAS_CREDITO = 12;
export const mediosPago = [
  "EFECTIVO",
  "TARJETA",
  "TRANSFERENCIA",
  "BILLETERA_DIGITAL",
  "OTRO",
] as const;
const mediosPagoPorCuenta = {
  EFECTIVO: "EFECTIVO",
  BANCO: "TRANSFERENCIA",
  BILLETERA: "BILLETERA_DIGITAL",
  TARJETA: "TARJETA",
} as const;
const nombreMedioPago = {
  EFECTIVO: "Efectivo",
  TARJETA: "Tarjeta",
  TRANSFERENCIA: "Transferencia",
  BILLETERA_DIGITAL: "Billetera digital",
  OTRO: "Otro",
} as const;
function enlaceArchivoLocal(datos: Record<string, unknown>, tipo: string) {
  const archivos =
    datos.archivos && typeof datos.archivos === "object"
      ? (datos.archivos as Record<string, unknown>)
      : {};
  const guardados = Array.isArray(archivos.guardados)
    ? (archivos.guardados as Record<string, unknown>[])
    : [];
  const archivo = guardados.find(
    (item) => item.tipo === tipo && typeof item.ruta === "string",
  );
  return typeof archivo?.ruta === "string" ? archivo.ruta : null;
}

function respuestaActualComprobante(datos: Record<string, unknown>) {
  const consulta =
    datos.consultaComprobante && typeof datos.consultaComprobante === "object"
      ? (datos.consultaComprobante as Record<string, unknown>)
      : {};
  const respuestaConsultada =
    consulta.respuesta &&
    typeof consulta.respuesta === "object" &&
    !Array.isArray(consulta.respuesta)
      ? (consulta.respuesta as Record<string, unknown>)
      : null;
  const respuestaEmision =
    datos.respuesta &&
    typeof datos.respuesta === "object" &&
    !Array.isArray(datos.respuesta)
      ? (datos.respuesta as Record<string, unknown>)
      : {};
  return respuestaConsultada ?? respuestaEmision;
}

export function texto(
  valor: unknown,
  campo: string,
  maximo: number,
  requerido = false,
) {
  if (valor === undefined || valor === null || valor === "") {
    if (requerido) throw new BadRequestException(`${campo} es obligatorio.`);
    return null;
  }
  if (
    typeof valor !== "string" ||
    valor.trim().length > maximo ||
    (requerido && !valor.trim())
  )
    throw new BadRequestException(`${campo} no es válido.`);
  return valor.trim() || null;
}
export function correoValido(correo: string) {
  const separador = correo.indexOf("@");
  if (separador <= 0 || separador !== correo.lastIndexOf("@") || /\s/.test(correo)) return false;
  const dominio = correo.slice(separador + 1);
  const punto = dominio.indexOf(".");
  return punto > 0 && punto < dominio.length - 1;
}
export function numero(
  valor: unknown,
  campo: string,
  escala: number,
  minimo: number,
) {
  const n =
    typeof valor === "number"
      ? valor
      : typeof valor === "string" && valor.trim()
        ? Number(valor)
        : NaN;
  if (!Number.isFinite(n) || n < minimo || Number(n.toFixed(escala)) !== n)
    throw new BadRequestException(
      `${campo} debe tener hasta ${escala} decimales y ser mayor que ${minimo === 0 ? "o igual a cero" : "cero"}.`,
    );
  return n;
}
export const uuidValido = (valor: unknown) =>
  typeof valor === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
export const redondear = (valor: number) =>
  Math.round((valor + Number.EPSILON) * 100) / 100;
/** La empresa vende sin IGV (operación exonerada): ningún comprobante lo desglosa, venga lo que venga en la línea. */
const AFECTACION_VENTA: AfectacionIgv = "EXONERADO";
/** NubeFact exige informar la tasa aunque el IGV del documento sea cero. */
const TASA_REFERENCIAL_NUBEFACT = 18;
const obtenerRegimenTributario = () =>
  process.env.REGIMEN_TRIBUTARIO?.trim() || "NRUS";
const diasEntreFechas = (desde: string, hasta: string) =>
  Math.round(
    (Date.parse(`${hasta}T00:00:00.000Z`) -
      Date.parse(`${desde}T00:00:00.000Z`)) /
      86_400_000,
  );
export const validarFecha = (fecha: string, nombre: string) => {
  const parseada = new Date(`${fecha}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    Number.isNaN(parseada.getTime()) ||
    parseada.toISOString().slice(0, 10) !== fecha ||
    fecha > fechaActualPeru()
  ) {
    throw new BadRequestException(
      `${nombre} debe ser una fecha real y no futura.`,
    );
  }
};
function validarDetallesGestion(valor: unknown, permitirVacio: boolean) {
  if (
    !Array.isArray(valor) ||
    (!permitirVacio && valor.length === 0) ||
    valor.length > 100
  )
    throw new BadRequestException(
      permitirVacio
        ? "Los detalles deben ser una lista de hasta 100 líneas."
        : "Agrega entre 1 y 100 líneas.",
    );
  return valor.map((entrada, indice) => {
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada))
      throw new BadRequestException(`La línea ${indice + 1} no es válida.`);
    const linea = entrada as Record<string, unknown>;
    if (linea.tipo !== "PRODUCTO" && linea.tipo !== "SERVICIO")
      throw new BadRequestException(
        `La línea ${indice + 1} debe ser un repuesto o un trabajo.`,
      );
    if (linea.tipo === "PRODUCTO" && !uuidValido(linea.presentacionId))
      throw new BadRequestException(
        `Selecciona la presentación del repuesto en la línea ${indice + 1}.`,
      );
    const descripcion =
      linea.tipo === "SERVICIO"
        ? texto(
            linea.descripcion,
            `La descripción de la línea ${indice + 1}`,
            240,
            true,
          )!
        : (texto(
            linea.nombreVisible,
            `El nombre del repuesto en la línea ${indice + 1}`,
            240,
          ) ?? "Repuesto");
    const cantidadEntrada =
      typeof linea.cantidad === "string"
        ? linea.cantidad.trim().replace(",", ".")
        : linea.cantidad;
    const cantidad = numero(
      cantidadEntrada,
      `La cantidad de la línea ${indice + 1}`,
      3,
      0.001,
    );
    const precioUnitario = numero(
      linea.precioUnitario,
      `El precio de la línea ${indice + 1}`,
      4,
      0,
    );
    const descuento =
      linea.descuento === undefined
        ? 0
        : numero(
            linea.descuento,
            `El descuento de la línea ${indice + 1}`,
            2,
            0,
          );
    if (descuento > redondear(cantidad * precioUnitario))
      throw new BadRequestException(
        `El descuento de la línea ${indice + 1} supera su importe.`,
      );
    const afectacionIgv = linea.afectacionIgv ?? "GRAVADO";
    if (
      !(["GRAVADO", "EXONERADO", "INAFECTO"] as unknown[]).includes(
        afectacionIgv,
      )
    )
      throw new BadRequestException(
        `La afectación de IGV de la línea ${indice + 1} no es válida.`,
      );
    return linea.tipo === "PRODUCTO"
      ? {
          tipo: linea.tipo,
          presentacionId: linea.presentacionId as string,
          cantidad: cantidad.toFixed(3),
          precioUnitario: precioUnitario.toFixed(4),
          descuento: descuento.toFixed(2),
          afectacionIgv,
          nombreVisible: descripcion,
        }
      : {
          tipo: linea.tipo,
          descripcion,
          cantidad: cantidad.toFixed(3),
          precioUnitario: precioUnitario.toFixed(4),
          descuento: descuento.toFixed(2),
          afectacionIgv,
          nombreVisible: descripcion,
        };
  });
}

async function validarUnidadesDeRepuestos(detalles: unknown[]) {
  const presentaciones = detalles
    .flatMap((item) =>
      item &&
      typeof item === "object" &&
      (item as Record<string, unknown>).tipo === "PRODUCTO"
        ? [(item as Record<string, unknown>).presentacionId]
        : [],
    )
    .filter(uuidValido) as string[];
  const idsUnicos = [...new Set(presentaciones)];
  if (!idsUnicos.length) return;
  const activas = await db
    .select({ id: productosPresentaciones.id })
    .from(productosPresentaciones)
    .where(
      and(
        inArray(productosPresentaciones.id, idsUnicos),
        eq(productosPresentaciones.activo, true),
        eq(productosPresentaciones.esBase, true),
        eq(productosPresentaciones.seVende, true),
      ),
    );
  if (activas.length !== idsUnicos.length)
    throw new BadRequestException(
      "Cada repuesto debe usar la unidad configurada del producto.",
    );
}
/** Grupos que muestra el listado de guías de remisión; cada grupo reúne los estados que devuelve el proveedor. */
const estadosRechazadosGuia = [
  "ERROR_NUBEFACT",
  "ERROR_SUNAT",
  "RECHAZADO_SUNAT",
] as const;

@Injectable()
export class ServicioIngresos {
  async listarOrdenesServicio(busquedaEntrada?: string) {
    const busqueda = busquedaEntrada?.trim();
    const filas = await db
      .select({
        orden: ordenesServicio,
        nombres: personas.nombres,
        apellidoPaterno: personas.apellidoPaterno,
        apellidoMaterno: personas.apellidoMaterno,
        razonSocial: personas.razonSocial,
        telefono: clientes.telefono,
        correo: clientes.correo,
      })
      .from(ordenesServicio)
      .leftJoin(personas, eq(ordenesServicio.clienteId, personas.id))
      .leftJoin(clientes, eq(ordenesServicio.clienteId, clientes.personaId))
      .where(
        busqueda
          ? or(
              ilike(ordenesServicio.codigo, `%${busqueda}%`),
              ilike(ordenesServicio.vehiculoPlaca, `%${busqueda}%`),
              ilike(personas.nombres, `%${busqueda}%`),
              ilike(personas.razonSocial, `%${busqueda}%`),
              ilike(clientes.telefono, `%${busqueda}%`),
              ilike(clientes.correo, `%${busqueda}%`),
            )
          : undefined,
      )
      .orderBy(desc(ordenesServicio.actualizadoEn))
      .limit(200);
    const idsTecnicos = filas
      .map((fila) => fila.orden.trabajadorResponsableId)
      .filter((id): id is string => Boolean(id));
    const tecnicos = idsTecnicos.length
      ? await db
          .select({
            id: personas.id,
            nombres: personas.nombres,
            apellidoPaterno: personas.apellidoPaterno,
            apellidoMaterno: personas.apellidoMaterno,
          })
          .from(trabajadores)
          .innerJoin(personas, eq(trabajadores.personaId, personas.id))
          .where(inArray(trabajadores.personaId, idsTecnicos))
      : [];
    const nombreTecnico = new Map(
      tecnicos.map((persona) => [
        persona.id,
        [persona.nombres, persona.apellidoPaterno, persona.apellidoMaterno]
          .filter(Boolean)
          .join(" "),
      ]),
    );
    return filas.map((fila) => ({
      ...fila.orden,
      clienteNombre:
        fila.razonSocial ??
        ([fila.nombres, fila.apellidoPaterno, fila.apellidoMaterno]
          .filter(Boolean)
          .join(" ") ||
          null),
      clienteTelefono: fila.telefono,
      clienteCorreo: fila.correo,
      responsableNombre:
        nombreTecnico.get(fila.orden.trabajadorResponsableId ?? "") ?? null,
    }));
  }

  async crearOrdenServicio(valor: unknown, usuarioId: string) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException(
        "Completa los datos de la orden de servicio.",
      );
    const datos = valor as Record<string, unknown>;
    // El cliente es opcional: la orden puede registrarse sin él y asignarse al emitir la venta.
    let cliente: { id: string } | null = null;
    if (
      datos.clienteId !== undefined &&
      datos.clienteId !== null &&
      datos.clienteId !== ""
    ) {
      if (!uuidValido(datos.clienteId))
        throw new BadRequestException("El cliente seleccionado no es válido.");
      const [encontrado] = await db
        .select({ id: clientes.personaId })
        .from(clientes)
        .where(
          and(
            eq(clientes.personaId, datos.clienteId as string),
            eq(clientes.activo, true),
          ),
        )
        .limit(1);
      if (!encontrado)
        throw new NotFoundException("El cliente no está activo.");
      cliente = encontrado;
    }
    const placa = texto(
      datos.vehiculoPlaca,
      "La placa o identificador del vehículo",
      20,
      true,
    )!;
    const detalles = validarDetallesGestion(datos.detalles, true);
    await validarUnidadesDeRepuestos(detalles);
    const fechaRecepcion = texto(
      datos.fechaRecepcion,
      "La fecha de recepción",
      10,
      true,
    )!;
    const fechaAcabado = texto(
      datos.fechaAcabado,
      "La fecha estimada de acabado",
      10,
      true,
    )!;
    const motivo = texto(datos.motivo, "El motivo de ingreso", 2000) ?? "";
    const adelanto =
      datos.adelanto === undefined
        ? 0
        : numero(datos.adelanto, "El adelanto", 2, 0);
    const adelantoMedioPago =
      adelanto > 0
        ? texto(
            datos.adelantoMedioPago,
            "El medio de pago del adelanto",
            30,
            true,
          )!
        : null;
    const adelantoCuentaFinancieraId =
      adelanto > 0
        ? await validarCuentaFinanciera(
            datos.adelantoCuentaFinancieraId,
            adelantoMedioPago!,
            true,
          )
        : null;
    validarFecha(fechaRecepcion, "La fecha de recepción");
    validarFecha(fechaAcabado, "La fecha estimada de acabado");
    if (fechaAcabado < fechaRecepcion)
      throw new BadRequestException(
        "La fecha estimada de acabado no puede ser anterior a la fecha de recepción.",
      );
    const trabajadorResponsableId = uuidValido(datos.trabajadorResponsableId)
      ? (datos.trabajadorResponsableId as string)
      : null;
    if (
      !trabajadorResponsableId ||
      !(
        await db
          .select({ id: trabajadores.personaId })
          .from(trabajadores)
          .where(
            and(
              eq(trabajadores.personaId, trabajadorResponsableId),
              isNull(trabajadores.fechaCese),
            ),
          )
          .limit(1)
      )[0]
    )
      throw new BadRequestException(
        "Selecciona a la persona responsable de revisar el móvil.",
      );
    const condicionRecepcion = texto(
      datos.condicionRecepcion,
      "El comentario de recepción",
      2000,
    );
    const id = randomUUID();
    const serieOrden = await this.serieActiva("ORDEN_SERVICIO");
    const [correlativoOrden] = await db
      .insert(correlativosDocumentosInternos)
      .values({ tipo: "ORDEN_SERVICIO", ultimoNumero: 1 })
      .onConflictDoUpdate({
        target: correlativosDocumentosInternos.tipo,
        set: {
          ultimoNumero: sql`${correlativosDocumentosInternos.ultimoNumero} + 1`,
        },
      })
      .returning({ numero: correlativosDocumentosInternos.ultimoNumero });
    const codigoOrden = `${serieOrden}-${String(correlativoOrden.numero).padStart(6, "0")}`;
    const [orden] = await db
      .insert(ordenesServicio)
      .values({
        id,
        codigo: codigoOrden,
        clienteId: cliente?.id ?? null,
        vehiculoPlaca: placa.toLocaleUpperCase("es-PE"),
        trabajadorResponsableId,
        condicionRecepcion,
        motivo,
        adelanto: adelanto.toFixed(2),
        adelantoMedioPago,
        adelantoCuentaFinancieraId,
        diagnostico: texto(datos.diagnostico, "El diagnóstico", 5000),
        detalles,
        fechaRecepcion,
        fechaAcabado,
        claveEmision: randomUUID(),
        usuarioId,
      })
      .returning();
    return orden;
  }

  async actualizarOrdenServicio(id: string, valor: unknown, usuarioId: string) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException(
        "Los datos de actualización no son válidos.",
      );
    const [actual] = await db
      .select()
      .from(ordenesServicio)
      .where(eq(ordenesServicio.id, id))
      .limit(1);
    if (!actual)
      throw new NotFoundException("No se encontró la orden de servicio.");
    if (
      !["ABIERTA", "EN_PROCESO", "ESPERANDO_REPUESTOS", "COMPLETADA"].includes(
        actual.estado,
      )
    )
      throw new ConflictException("Esta orden ya no admite cambios.");
    const datos = valor as Record<string, unknown>;
    const estado = datos.estado === undefined ? actual.estado : datos.estado;
    if (
      !(
        [
          "ABIERTA",
          "EN_PROCESO",
          "ESPERANDO_REPUESTOS",
          "COMPLETADA",
        ] as unknown[]
      ).includes(estado)
    )
      throw new BadRequestException(
        "Selecciona un estado válido para la orden.",
      );
    const detalles =
      datos.detalles === undefined
        ? actual.detalles
        : validarDetallesGestion(datos.detalles, true);
    await validarUnidadesDeRepuestos(detalles);
    const fechaAcabado =
      datos.fechaAcabado === undefined
        ? actual.fechaAcabado
        : texto(datos.fechaAcabado, "La fecha estimada de acabado", 10, true)!;
    if (fechaAcabado) {
      validarFecha(fechaAcabado, "La fecha estimada de acabado");
      if (fechaAcabado < actual.fechaRecepcion)
        throw new BadRequestException(
          "La fecha estimada de acabado no puede ser anterior a la fecha de recepción.",
        );
    }
    const motivo =
      datos.motivo === undefined
        ? actual.motivo
        : (texto(datos.motivo, "El motivo de ingreso", 2000) ?? "");
    const trabajadorResponsableId =
      datos.trabajadorResponsableId === undefined
        ? actual.trabajadorResponsableId
        : uuidValido(datos.trabajadorResponsableId)
          ? (datos.trabajadorResponsableId as string)
          : null;
    if (
      !trabajadorResponsableId ||
      !(
        await db
          .select({ id: trabajadores.personaId })
          .from(trabajadores)
          .where(
            and(
              eq(trabajadores.personaId, trabajadorResponsableId),
              isNull(trabajadores.fechaCese),
            ),
          )
          .limit(1)
      )[0]
    )
      throw new BadRequestException(
        "Selecciona a la persona responsable de revisar el móvil.",
      );
    const adelanto =
      datos.adelanto === undefined
        ? Number(actual.adelanto)
        : numero(datos.adelanto, "El adelanto", 2, 0);
    const adelantoMedioPago =
      adelanto > 0
        ? datos.adelantoMedioPago === undefined
          ? actual.adelantoMedioPago
          : texto(
              datos.adelantoMedioPago,
              "El medio de pago del adelanto",
              30,
              true,
            )!
        : null;
    const adelantoCuentaFinancieraId =
      adelanto > 0
        ? await validarCuentaFinanciera(
            datos.adelantoCuentaFinancieraId ??
              actual.adelantoCuentaFinancieraId,
            adelantoMedioPago!,
            true,
          )
        : null;
    const [orden] = await db
      .update(ordenesServicio)
      .set({
        estado: estado as string,
        diagnostico:
          datos.diagnostico === undefined
            ? actual.diagnostico
            : texto(datos.diagnostico, "El diagnóstico", 5000),
        motivo,
        trabajadorResponsableId,
        condicionRecepcion:
          datos.condicionRecepcion === undefined
            ? actual.condicionRecepcion
            : texto(
                datos.condicionRecepcion,
                "El comentario de recepción",
                2000,
              ),
        adelanto: adelanto.toFixed(2),
        adelantoMedioPago,
        adelantoCuentaFinancieraId,
        fechaAcabado,
        detalles,
        notasTrabajo:
          typeof datos.notaAvance === "string" && datos.notaAvance.trim()
            ? [
                ...actual.notasTrabajo,
                {
                  fecha: new Date().toISOString(),
                  texto: texto(
                    datos.notaAvance,
                    "La nota de avance",
                    2000,
                    true,
                  )!,
                  usuarioId,
                },
              ]
            : actual.notasTrabajo,
        actualizadoEn: new Date(),
      })
      .where(
        and(
          eq(ordenesServicio.id, id),
          inArray(ordenesServicio.estado, [
            "ABIERTA",
            "EN_PROCESO",
            "ESPERANDO_REPUESTOS",
            "COMPLETADA",
          ]),
        ),
      )
      .returning();
    if (!orden)
      throw new ConflictException(
        "La orden cambió mientras la actualizabas. Recarga e inténtalo otra vez.",
      );
    return orden;
  }

  async emitirOrdenServicio(id: string, valor: unknown, usuarioId: string) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException(
        "Elige el comprobante para cerrar la orden.",
      );
    const datos = valor as Record<string, unknown>;
    const tipoComprobante =
      datos.tipoComprobante === "FACTURA"
        ? "FACTURA"
        : datos.tipoComprobante === "NOTA_VENTA"
          ? "NOTA_VENTA"
          : "BOLETA";
    const medioPago =
      typeof datos.saldoMedioPago === "string"
        ? datos.saldoMedioPago
        : typeof datos.medioPago === "string"
          ? datos.medioPago
          : "EFECTIVO";
    const [orden] = await db
      .update(ordenesServicio)
      .set({ estado: "EMITIENDO", actualizadoEn: new Date() })
      .where(
        and(
          eq(ordenesServicio.id, id),
          inArray(ordenesServicio.estado, [
            "ABIERTA",
            "EN_PROCESO",
            "ESPERANDO_REPUESTOS",
            "COMPLETADA",
          ]),
        ),
      )
      .returning();
    if (!orden)
      throw new ConflictException(
        "La orden ya fue cerrada, está en emisión o no existe.",
      );
    try {
      const totalOrden = redondear(
        orden.detalles.reduce(
          (total, linea) =>
            total +
            Math.max(
              0,
              redondear(
                redondear(
                  Number(linea.cantidad ?? 0) *
                    Number(linea.precioUnitario ?? 0),
                ) - Number(linea.descuento ?? 0),
              ),
            ),
          0,
        ),
      );
      const adelanto = redondear(Number(orden.adelanto ?? 0));
      if (adelanto > totalOrden)
        throw new BadRequestException(
          "El adelanto no puede superar el total de la orden.",
        );
      const saldo = redondear(totalOrden - adelanto);
      const medioPagoDocumento =
        saldo > 0 ? medioPago : (orden.adelantoMedioPago ?? medioPago);
      const cuentaAdelanto =
        adelanto > 0
          ? await validarCuentaFinanciera(
              orden.adelantoCuentaFinancieraId,
              orden.adelantoMedioPago,
              true,
            )
          : null;
      const cuentaSaldo =
        saldo > 0
          ? await validarCuentaFinanciera(
              datos.saldoCuentaFinancieraId,
              medioPago,
              true,
            )
          : null;
      let ingreso: Record<string, unknown>;
      if (typeof datos.ingresoId === "string" && uuidValido(datos.ingresoId)) {
        const [existente] = await db
          .select()
          .from(ingresos)
          .where(eq(ingresos.id, datos.ingresoId))
          .limit(1);
        if (!existente)
          throw new NotFoundException(
            "No se encontró la venta emitida para vincularla con la orden.",
          );
        if (
          existente.tipoComprobante !== tipoComprobante ||
          existente.clienteId !== orden.clienteId ||
          Math.abs(Number(existente.total) - totalOrden) > 0.01
        )
          throw new ConflictException(
            "La venta no coincide con el tipo, cliente o total de esta orden.",
          );
        if (tipoComprobante !== "NOTA_VENTA" && existente.estado !== "EMITIDO")
          throw new ConflictException(
            "El comprobante aún no fue confirmado por el proveedor. Cuando se confirme, vuelve a vincularlo desde la orden.",
          );
        const detallesVenta = await db
          .select()
          .from(ingresosDetalle)
          .where(eq(ingresosDetalle.ingresoId, existente.id));
        const detallesPendientes = [...detallesVenta];
        for (const detalle of orden.detalles) {
          const indice = detallesPendientes.findIndex((linea) => {
            if (
              linea.tipo !== detalle.tipo ||
              Math.abs(Number(linea.cantidad) - Number(detalle.cantidad ?? 0)) >
                0.001 ||
              Math.abs(
                Number(linea.precioUnitario) -
                  Number(detalle.precioUnitario ?? 0),
              ) > 0.0001 ||
              Math.abs(
                Number(linea.descuento) - Number(detalle.descuento ?? 0),
              ) > 0.01
            )
              return false;
            if (detalle.tipo === "PRODUCTO")
              return linea.presentacionId === detalle.presentacionId;
            if (detalle.tipo === "SERVICIO")
              return (
                linea.descripcion ===
                (detalle.descripcion ?? detalle.nombreVisible)
              );
            return false;
          });
          if (indice < 0)
            throw new ConflictException(
              "Las líneas emitidas no coinciden con los repuestos y servicios de la orden.",
            );
          detallesPendientes.splice(indice, 1);
        }
        if (detallesPendientes.length)
          throw new ConflictException(
            "La venta tiene líneas que no pertenecen a esta orden de servicio.",
          );
        ingreso = {
          id: existente.id,
          codigo: existente.codigo,
          tipoComprobante: existente.tipoComprobante,
          total: existente.total,
          estado: existente.estado,
        };
      } else {
        const creado = await this.crear(
          {
            idempotencyKey: orden.claveEmision,
            fecha: fechaActualPeru(),
            tipoComprobante,
            clienteId: orden.clienteId,
            medioPago: medioPagoDocumento,
            condicionPago: "CONTADO",
            observacion: `Orden de servicio ${orden.codigo} · Vehículo ${orden.vehiculoPlaca}${orden.motivo.trim() ? `. ${orden.motivo.trim()}` : ""}`,
            detalles: orden.detalles,
          },
          usuarioId,
          orden.detalles,
        );
        ingreso = creado as unknown as Record<string, unknown>;
      }
      const ingresoId = String(ingreso.id);
      const registrarAbono = async (
        importe: number,
        medio: string | null,
        cuenta: string | null,
        sufijo: string,
        observacion: string,
      ) => {
        if (importe <= 0 || !medio || !cuenta) return;
        const claveIdempotencia = createHash("sha1")
          .update(`${orden.claveEmision}:${sufijo}`)
          .digest("hex")
          .replace(
            /^(....)(....)(....)(....)(............).*$/,
            "$1-$2-5$3-a$4-$5",
          );
        await db
          .insert(ingresosPagos)
          .values({
            ingresoId,
            fechaPago: fechaActualPeru(),
            importeAplicado: importe.toFixed(2),
            importeRecibido: importe.toFixed(2),
            medioPago: medio,
            cuentaFinancieraId: cuenta,
            observacion,
            usuarioId,
            claveIdempotencia,
          })
          .onConflictDoNothing({ target: ingresosPagos.claveIdempotencia });
      };
      await registrarAbono(
        adelanto,
        orden.adelantoMedioPago,
        cuentaAdelanto,
        "adelanto",
        `Adelanto de la orden ${orden.codigo}`,
      );
      await registrarAbono(
        saldo,
        medioPago,
        cuentaSaldo,
        "saldo",
        `Saldo pagado al emitir la orden ${orden.codigo}`,
      );
      await db
        .update(ordenesServicio)
        .set({
          estado: "FACTURADA",
          fechaCierre: fechaActualPeru(),
          ingresoId,
          actualizadoEn: new Date(),
        })
        .where(eq(ordenesServicio.id, orden.id));
      return { ordenId: orden.id, ingreso };
    } catch (error) {
      await db
        .update(ordenesServicio)
        .set({ estado: "COMPLETADA", actualizadoEn: new Date() })
        .where(
          and(
            eq(ordenesServicio.id, orden.id),
            eq(ordenesServicio.estado, "EMITIENDO"),
          ),
        );
      throw error;
    }
  }

  async listarCotizaciones(busquedaEntrada?: string) {
    const busqueda = busquedaEntrada?.trim();
    const aplicaIgv = false;
    const filas = await db
      .select({
        cotizacion: cotizaciones,
        nombres: personas.nombres,
        apellidoPaterno: personas.apellidoPaterno,
        apellidoMaterno: personas.apellidoMaterno,
        razonSocial: personas.razonSocial,
        ingresoEstado: ingresos.estado,
        ingresoTipoComprobante: ingresos.tipoComprobante,
      })
      .from(cotizaciones)
      .leftJoin(personas, eq(cotizaciones.clienteId, personas.id))
      .leftJoin(ingresos, eq(cotizaciones.ingresoId, ingresos.id))
      .where(
        busqueda
          ? or(
              ilike(cotizaciones.codigo, `%${busqueda}%`),
              ilike(personas.nombres, `%${busqueda}%`),
              ilike(personas.razonSocial, `%${busqueda}%`),
            )
          : undefined,
      )
      .orderBy(desc(cotizaciones.creadoEn))
      .limit(200);
    return filas.map(({ cotizacion, ...cliente }) => ({
      ...cotizacion,
      aplicaIgv,
      clienteNombre:
        cliente.razonSocial ??
        ([cliente.nombres, cliente.apellidoPaterno, cliente.apellidoMaterno]
          .filter(Boolean)
          .join(" ") ||
          null),
      ingresoEstado: cliente.ingresoEstado,
      ingresoTipoComprobante: cliente.ingresoTipoComprobante,
    }));
  }

  async crearCotizacion(valor: unknown, usuarioId: string) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException("Completa la cotización.");
    const datos = valor as Record<string, unknown>;
    let cliente: { id: string } | undefined;
    if (
      datos.clienteId !== undefined &&
      datos.clienteId !== null &&
      datos.clienteId !== ""
    ) {
      if (!uuidValido(datos.clienteId))
        throw new BadRequestException("El cliente seleccionado no es valido.");
      const [encontrado] = await db
        .select({ id: clientes.personaId })
        .from(clientes)
        .where(
          and(
            eq(clientes.personaId, datos.clienteId as string),
            eq(clientes.activo, true),
          ),
        )
        .limit(1);
      cliente = encontrado;
      if (!cliente)
        throw new NotFoundException("El cliente seleccionado no esta activo.");
    }
    const detalles = validarDetallesGestion(datos.detalles, false);
    await validarUnidadesDeRepuestos(detalles);
    const fecha = fechaActualPeru();
    const id = randomUUID();
    const serieCotizacion = await this.serieActiva("COTIZACION");
    const [correlativoCotizacion] = await db
      .insert(correlativosDocumentosInternos)
      .values({ tipo: "COTIZACION", ultimoNumero: 1 })
      .onConflictDoUpdate({
        target: correlativosDocumentosInternos.tipo,
        set: {
          ultimoNumero: sql`${correlativosDocumentosInternos.ultimoNumero} + 1`,
        },
      })
      .returning({ numero: correlativosDocumentosInternos.ultimoNumero });
    const codigoCotizacion = `${serieCotizacion}-${String(correlativoCotizacion.numero).padStart(6, "0")}`;
    const [cotizacion] = await db
      .insert(cotizaciones)
      .values({
        id,
        codigo: codigoCotizacion,
        clienteId: cliente?.id ?? null,
        detalles,
        observacion: texto(datos.observacion, "La observación", 2000),
        fecha,
        vigenteHasta: texto(datos.vigenteHasta, "La vigencia", 10),
        claveEmision: randomUUID(),
        usuarioId,
      })
      .returning();
    return { ...cotizacion, aplicaIgv: false };
  }

  async actualizarCotizacion(id: string, valor: unknown) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException(
        "Los datos de actualización no son válidos.",
      );
    const [actual] = await db
      .select()
      .from(cotizaciones)
      .where(eq(cotizaciones.id, id))
      .limit(1);
    if (!actual) throw new NotFoundException("No se encontró la cotización.");
    if (
      actual.ingresoId ||
      !["BORRADOR", "ENVIADA", "ACEPTADA"].includes(actual.estado)
    )
      throw new ConflictException("Esta cotización ya no admite cambios.");

    const datos = valor as Record<string, unknown>;
    let clienteId = actual.clienteId;
    if (datos.clienteId !== undefined) {
      if (datos.clienteId === null || datos.clienteId === "") clienteId = null;
      else {
        if (!uuidValido(datos.clienteId))
          throw new BadRequestException(
            "El cliente seleccionado no es válido.",
          );
        clienteId = datos.clienteId as string;
        if (clienteId !== actual.clienteId) {
          const [cliente] = await db
            .select({ id: clientes.personaId })
            .from(clientes)
            .where(
              and(eq(clientes.personaId, clienteId), eq(clientes.activo, true)),
            )
            .limit(1);
          if (!cliente)
            throw new NotFoundException(
              "El cliente seleccionado no está activo.",
            );
        }
      }
    }
    const detalles =
      datos.detalles === undefined
        ? actual.detalles
        : validarDetallesGestion(datos.detalles, false);
    await validarUnidadesDeRepuestos(detalles);
    const observacion =
      datos.observacion === undefined
        ? actual.observacion
        : texto(datos.observacion, "La observación", 2000);
    const vigenteHasta =
      datos.vigenteHasta === undefined
        ? actual.vigenteHasta
        : texto(datos.vigenteHasta, "La vigencia", 10);
    if (vigenteHasta) {
      const fecha = new Date(`${vigenteHasta}T00:00:00.000Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(vigenteHasta) ||
        Number.isNaN(fecha.getTime()) ||
        fecha.toISOString().slice(0, 10) !== vigenteHasta
      )
        throw new BadRequestException("La fecha de vigencia no es válida.");
      if (vigenteHasta < actual.fecha)
        throw new BadRequestException(
          "La fecha de vigencia no puede ser anterior a la emisión.",
        );
    }
    const [cotizacion] = await db
      .update(cotizaciones)
      .set({
        clienteId,
        detalles,
        observacion,
        vigenteHasta,
        actualizadoEn: new Date(),
      })
      .where(
        and(
          eq(cotizaciones.id, id),
          isNull(cotizaciones.ingresoId),
          inArray(cotizaciones.estado, ["BORRADOR", "ENVIADA", "ACEPTADA"]),
        ),
      )
      .returning();
    if (!cotizacion)
      throw new ConflictException(
        "La cotización cambió o fue convertida mientras la actualizabas. Recarga e inténtalo otra vez.",
      );
    return { ...cotizacion, aplicaIgv: false };
  }

  async cambiarEstadoCotizacion(id: string, valor: unknown) {
    const estado =
      valor && typeof valor === "object" && !Array.isArray(valor)
        ? (valor as Record<string, unknown>).estado
        : null;
    if (
      !(["ENVIADA", "ACEPTADA", "RECHAZADA", "ANULADA"] as unknown[]).includes(
        estado,
      )
    )
      throw new BadRequestException(
        "Selecciona un estado válido para la cotización.",
      );
    const [cotizacion] = await db
      .update(cotizaciones)
      .set({ estado: estado as string, actualizadoEn: new Date() })
      .where(
        and(
          eq(cotizaciones.id, id),
          inArray(cotizaciones.estado, ["BORRADOR", "ENVIADA", "ACEPTADA"]),
        ),
      )
      .returning();
    if (!cotizacion)
      throw new NotFoundException(
        "La cotización no existe o ya fue convertida.",
      );
    return cotizacion;
  }

  async convertirCotizacion(id: string, valor: unknown, usuarioId: string) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException("Elige el comprobante de la venta.");
    const datos = valor as Record<string, unknown>;
    const [existente] = await db
      .select()
      .from(cotizaciones)
      .where(eq(cotizaciones.id, id))
      .limit(1);
    if (!existente)
      throw new NotFoundException("No se encontró la cotización.");
    if (existente.vigenteHasta && existente.vigenteHasta < fechaActualPeru())
      throw new ConflictException(
        "La cotización venció. Actualiza sus precios y vigencia antes de convertirla.",
      );
    await this.validarPreciosCotizados(existente.detalles);
    const [cotizacion] = await db
      .update(cotizaciones)
      .set({ estado: "CONVERTIDA", actualizadoEn: new Date() })
      .where(
        and(
          eq(cotizaciones.id, id),
          inArray(cotizaciones.estado, ["BORRADOR", "ENVIADA", "ACEPTADA"]),
        ),
      )
      .returning();
    if (!cotizacion)
      throw new ConflictException("La cotización ya no puede convertirse.");
    try {
      const ingreso = await this.crear(
        {
          idempotencyKey: cotizacion.claveEmision,
          fecha: fechaActualPeru(),
          tipoComprobante: datos.tipoComprobante ?? "BOLETA",
          clienteId: cotizacion.clienteId,
          medioPago:
            typeof datos.medioPago === "string" ? datos.medioPago : "EFECTIVO",
          condicionPago: "CONTADO",
          observacion: `Cotización ${cotizacion.codigo}${cotizacion.observacion ? ` · ${cotizacion.observacion}` : ""}`,
          detalles: cotizacion.detalles,
        },
        usuarioId,
        cotizacion.detalles,
      );
      await db
        .update(cotizaciones)
        .set({
          ingresoId: ingreso.id,
          estado: "CONVERTIDA",
          actualizadoEn: new Date(),
        })
        .where(eq(cotizaciones.id, cotizacion.id));
      return { cotizacionId: cotizacion.id, ingreso };
    } catch (error) {
      await db
        .update(cotizaciones)
        .set({ estado: "ACEPTADA", actualizadoEn: new Date() })
        .where(
          and(
            eq(cotizaciones.id, cotizacion.id),
            eq(cotizaciones.estado, "CONVERTIDA"),
          ),
        );
      throw error;
    }
  }

  private async validarPreciosCotizados(detalles: unknown) {
    if (!Array.isArray(detalles))
      throw new BadRequestException(
        "No se encontraron líneas válidas para emitir.",
      );
    await validarUnidadesDeRepuestos(detalles);
    for (const item of detalles) {
      if (
        !item ||
        typeof item !== "object" ||
        (item as Record<string, unknown>).tipo !== "PRODUCTO"
      )
        continue;
      const linea = item as Record<string, unknown>;
      if (!uuidValido(linea.presentacionId))
        throw new BadRequestException(
          "Una línea de repuesto no tiene una presentación válida.",
        );
      const cantidad = numero(
        linea.cantidad,
        "La cantidad de repuesto",
        3,
        0.001,
      );
      const precioCotizado = numero(
        linea.precioUnitario,
        "El precio cotizado",
        4,
        0,
      );
      const [precio] = await db
        .select({ valor: preciosProductos.precio })
        .from(preciosProductos)
        .innerJoin(
          tiposListasPrecio,
          and(
            eq(preciosProductos.tipoListaPrecioId, tiposListasPrecio.id),
            eq(tiposListasPrecio.codigo, "GENERAL"),
            eq(tiposListasPrecio.activo, true),
          ),
        )
        .where(
          and(
            eq(preciosProductos.presentacionId, linea.presentacionId as string),
            eq(preciosProductos.activo, true),
            lte(preciosProductos.cantidadMinima, String(cantidad)),
            sql`(${preciosProductos.vigenteDesde} IS NULL OR ${preciosProductos.vigenteDesde} <= now())`,
            sql`(${preciosProductos.vigenteHasta} IS NULL OR ${preciosProductos.vigenteHasta} > now())`,
          ),
        )
        .orderBy(desc(preciosProductos.cantidadMinima))
        .limit(1);
      if (!precio || Number(precio.valor) !== precioCotizado)
        throw new ConflictException(
          "Cambió el precio de un repuesto desde que se registró. Revisa y actualiza la orden o cotización antes de emitir.",
        );
    }
  }

  async listarUbigeos() {
    return db
      .select({
        codigo: ubigeosPeru.codigo,
        departamento: ubigeosPeru.departamento,
        provincia: ubigeosPeru.provincia,
        distrito: ubigeosPeru.distrito,
      })
      .from(ubigeosPeru)
      .orderBy(
        asc(ubigeosPeru.departamento),
        asc(ubigeosPeru.provincia),
        asc(ubigeosPeru.distrito),
      );
  }

  private codigoDocumentoParaGuia() {
    const serie = sql`${ingresos.datosNubefact}->'solicitud'->>'serie'`;
    const numero = sql`${ingresos.datosNubefact}->'solicitud'->>'numero'`;
    return sql<string>`case
      when nullif(${serie}, '') is not null and ${numero} ~ '^[0-9]+$'
        then ${serie} || '-' || lpad(${numero}, greatest(6, length(${numero})), '0')
      else ${ingresos.codigo}
    end`;
  }

  private condicionDocumentoParaGuia() {
    return and(
      or(
        and(
          inArray(ingresos.tipoComprobante, ["BOLETA", "FACTURA"]),
          eq(ingresos.estado, "EMITIDO"),
        ),
        and(
          eq(ingresos.tipoComprobante, "NOTA_VENTA"),
          eq(ingresos.estado, "REGISTRADO"),
        ),
      ),
      not(isNull(ingresos.clienteId)),
      exists(
        db
          .select({ id: ingresosDetalle.id })
          .from(ingresosDetalle)
          .where(
            and(
              eq(ingresosDetalle.ingresoId, ingresos.id),
              inArray(ingresosDetalle.tipo, ["PRODUCTO", "MOTOTAXI"]),
            ),
          ),
      ),
      exists(
        db
          .select({ id: clientes.personaId })
          .from(clientes)
          .innerJoin(personas, eq(clientes.personaId, personas.id))
          .where(
            and(
              eq(clientes.personaId, ingresos.clienteId),
              eq(clientes.activo, true),
              eq(personas.activo, true),
            ),
          ),
      ),
      sql`coalesce(${ingresos.datosNubefact}->'anulacion'->>'estado', '') NOT IN ('PENDIENTE', 'ANULADO')`,
    );
  }

  async buscarDocumentosParaGuia(busquedaEntrada?: string, tipo?: string) {
    const busqueda =
      typeof busquedaEntrada === "string"
        ? busquedaEntrada.trim().slice(0, 100)
        : "";
    if (busqueda.length === 1) return [];
    if (
      tipo &&
      tipo !== "BOLETA" &&
      tipo !== "FACTURA" &&
      tipo !== "NOTA_VENTA"
    ) {
      throw new BadRequestException("Selecciona un tipo de documento válido.");
    }
    const coincidencia = `%${busqueda.replace(/[\\%_]/g, "\\$&")}%`;
    const codigo = this.codigoDocumentoParaGuia();
    const numeracion = /^([a-z][a-z0-9]{1,3})\s*-\s*0*(\d+)$/i.exec(busqueda);
    const codigoNormalizado =
      numeracion && `${numeracion[1]}-${numeracion[2].padStart(6, "0")}`;
    const condicion = and(
      this.condicionDocumentoParaGuia(),
      tipo ? eq(ingresos.tipoComprobante, tipo) : undefined,
      busqueda
        ? or(
            ilike(codigo, coincidencia),
            ilike(ingresos.codigo, coincidencia),
            codigoNormalizado ? ilike(codigo, codigoNormalizado) : undefined,
            ilike(ingresos.clienteNombre, coincidencia),
            ilike(ingresos.clienteNumeroDocumento, coincidencia),
            exists(
              db
                .select({ id: ingresosDetalle.id })
                .from(ingresosDetalle)
                .where(
                  and(
                    eq(ingresosDetalle.ingresoId, ingresos.id),
                    inArray(ingresosDetalle.tipo, ["PRODUCTO", "MOTOTAXI"]),
                    or(
                      ilike(ingresosDetalle.descripcion, coincidencia),
                      ilike(ingresosDetalle.codigoProducto, coincidencia),
                    ),
                  ),
                ),
            ),
          )
        : undefined,
    );
    return db
      .select({
        id: ingresos.id,
        codigo,
        fecha: ingresos.fecha,
        tipoComprobante: ingresos.tipoComprobante,
        estado: ingresos.estado,
        clienteNombre: ingresos.clienteNombre,
        clienteNumeroDocumento: ingresos.clienteNumeroDocumento,
        total: ingresos.total,
      })
      .from(ingresos)
      .where(condicion)
      .orderBy(
        ...(busqueda
          ? [
              desc(
                sql`lower(${codigo}) = lower(${codigoNormalizado ?? busqueda})`,
              ),
            ]
          : []),
        desc(ingresos.fecha),
        desc(ingresos.creadoEn),
        desc(ingresos.id),
      )
      .limit(busqueda ? 30 : 10);
  }

  async obtenerDocumentoParaGuia(idEntrada: string) {
    if (!uuidValido(idEntrada))
      throw new BadRequestException("Selecciona un comprobante válido.");
    const condicion = and(
      eq(ingresos.id, idEntrada),
      eq(clientes.activo, true),
      eq(personas.activo, true),
      this.condicionDocumentoParaGuia(),
    );
    const [documento] = await db
      .select({
        id: ingresos.id,
        codigo: this.codigoDocumentoParaGuia(),
        fecha: ingresos.fecha,
        tipoComprobante: ingresos.tipoComprobante,
        clienteId: ingresos.clienteId,
        clienteNombre: personas.razonSocial,
        clienteNombres: personas.nombres,
        clienteApellidoPaterno: personas.apellidoPaterno,
        clienteApellidoMaterno: personas.apellidoMaterno,
        clienteTipoDocumento: tiposDocumento.codigo,
        clienteNumeroDocumento: personas.numeroDocumento,
        clienteDireccionFiscal: clientes.direccionFiscal,
        clienteDireccionEntrega: clientes.direccionEntrega,
      })
      .from(ingresos)
      .innerJoin(clientes, eq(ingresos.clienteId, clientes.personaId))
      .innerJoin(personas, eq(clientes.personaId, personas.id))
      .innerJoin(
        tiposDocumento,
        eq(personas.tipoDocumentoId, tiposDocumento.id),
      )
      .where(condicion)
      .limit(1);
    if (!documento || !documento.clienteId)
      throw new NotFoundException(
        "No se encontró un documento de venta válido con cliente registrado y bienes trasladables.",
      );
    const detalles = await db
      .select({
        id: ingresosDetalle.id,
        tipo: ingresosDetalle.tipo,
        codigo: ingresosDetalle.codigoProducto,
        descripcion: ingresosDetalle.descripcion,
        unidad: ingresosDetalle.unidadMedidaCodigo,
        cantidad: ingresosDetalle.cantidad,
      })
      .from(ingresosDetalle)
      .where(
        and(
          eq(ingresosDetalle.ingresoId, documento.id),
          inArray(ingresosDetalle.tipo, ["PRODUCTO", "MOTOTAXI"]),
        ),
      )
      .orderBy(asc(ingresosDetalle.creadoEn));
    if (!detalles.length)
      throw new BadRequestException(
        "El comprobante no contiene repuestos ni mototaxis trasladables.",
      );
    return {
      ...documento,
      clienteNombreCompleto:
        documento.clienteNombre ??
        [
          documento.clienteNombres,
          documento.clienteApellidoPaterno,
          documento.clienteApellidoMaterno,
        ]
          .filter(Boolean)
          .join(" "),
      clienteDireccion:
        documento.clienteDireccionEntrega ||
        documento.clienteDireccionFiscal ||
        "",
      detalles,
    };
  }

  async listarGuias(
    paginaEntrada?: string,
    porPaginaEntrada?: string,
    estadoEntrada?: string,
    busquedaEntrada?: string,
  ) {
    const pagina = Math.max(1, Number.parseInt(paginaEntrada ?? "1", 10) || 1);
    const porPagina = Math.min(
      50,
      Math.max(1, Number.parseInt(porPaginaEntrada ?? "10", 10) || 10),
    );
    const grupo =
      estadoEntrada &&
      ["TODAS", "EMITIDAS", "PENDIENTES", "RECHAZADAS"].includes(estadoEntrada)
        ? estadoEntrada
        : "TODAS";
    const busqueda = busquedaEntrada?.trim().slice(0, 100) ?? "";
    const patron = busqueda
      ? `%${normalizarTextoBusqueda(busqueda).replace(/[\\%_]/g, "\\$&")}%`
      : "";
    const codigoOrigen = this.codigoDocumentoParaGuia();
    const condicionBusqueda = patron
      ? or(
          contieneSinTildes(
            sql`concat_ws('-', ${guiasRemision.serie}, lpad(${guiasRemision.numero}::text, 6, '0'))`,
            patron,
          ),
          contieneSinTildes(codigoOrigen, patron),
          contieneSinTildes(ingresos.clienteNombre, patron),
          contieneSinTildes(ingresos.tipoComprobante, patron),
        )
      : undefined;
    const condicion =
      grupo === "EMITIDAS"
        ? eq(guiasRemision.estado, "EMITIDO")
        : grupo === "RECHAZADAS"
          ? inArray(guiasRemision.estado, [...estadosRechazadosGuia])
          : grupo === "PENDIENTES"
            ? not(
                inArray(guiasRemision.estado, [
                  "EMITIDO",
                  ...estadosRechazadosGuia,
                ]),
              )
            : undefined;
    const condicionListado = and(condicion, condicionBusqueda);
    const [[{ total }], [conteos]] = await Promise.all([
      db
        .select({ total: count() })
        .from(guiasRemision)
        .leftJoin(ingresos, eq(guiasRemision.ingresoId, ingresos.id))
        .where(condicionListado),
      db
        .select({
          todas: count(),
          emitidas: sql<number>`count(*) filter (where ${guiasRemision.estado} = 'EMITIDO')`,
          pendientes: sql<number>`count(*) filter (where ${guiasRemision.estado} <> 'EMITIDO' and ${guiasRemision.estado} not in ('ERROR_NUBEFACT', 'ERROR_SUNAT', 'RECHAZADO_SUNAT'))`,
          rechazadas: sql<number>`count(*) filter (where ${guiasRemision.estado} in ('ERROR_NUBEFACT', 'ERROR_SUNAT', 'RECHAZADO_SUNAT'))`,
        })
        .from(guiasRemision)
        .leftJoin(ingresos, eq(guiasRemision.ingresoId, ingresos.id))
        .where(condicionBusqueda),
    ]);
    const filas = await db
      .select({
        guia: guiasRemision,
        codigoOrigen,
        tipoOrigen: ingresos.tipoComprobante,
        clienteNombre: ingresos.clienteNombre,
      })
      .from(guiasRemision)
      .leftJoin(ingresos, eq(guiasRemision.ingresoId, ingresos.id))
      .where(condicionListado)
      .orderBy(desc(guiasRemision.creadoEn))
      .limit(porPagina)
      .offset((pagina - 1) * porPagina);
    const items = filas.map(
      ({ guia: fila, codigoOrigen, tipoOrigen, clienteNombre }) => {
        const datos =
          fila.datosNubefact && typeof fila.datosNubefact === "object"
            ? (fila.datosNubefact as Record<string, unknown>)
            : {};
        const respuesta =
          datos.respuesta && typeof datos.respuesta === "object"
            ? (datos.respuesta as Record<string, unknown>)
            : {};
        const comprobanteOrigen =
          datos.comprobanteOrigen && typeof datos.comprobanteOrigen === "object"
            ? (datos.comprobanteOrigen as Record<string, unknown>)
            : null;
        return {
          id: fila.id,
          tipo: fila.tipo,
          fecha: fila.fecha,
          codigo: `${fila.serie}-${String(fila.numero).padStart(6, "0")}`,
          ingresoId: fila.ingresoId,
          clienteNombre: clienteNombre ?? null,
          comprobanteOrigen:
            comprobanteOrigen && typeof comprobanteOrigen.codigo === "string"
              ? {
                  codigo: comprobanteOrigen.codigo,
                  tipo:
                    typeof comprobanteOrigen.tipo === "string"
                      ? comprobanteOrigen.tipo
                      : "",
                }
              : codigoOrigen && tipoOrigen
                ? { codigo: codigoOrigen, tipo: tipoOrigen }
                : null,
          estado: fila.estado,
          detalle:
            typeof respuesta.sunat_description === "string"
              ? respuesta.sunat_description
              : null,
          enlacePdf:
            typeof respuesta.enlace_del_pdf === "string"
              ? respuesta.enlace_del_pdf
              : null,
          enlaceXml:
            typeof respuesta.enlace_del_xml === "string"
              ? respuesta.enlace_del_xml
              : null,
          enlaceCdr:
            typeof respuesta.enlace_del_cdr === "string"
              ? respuesta.enlace_del_cdr
              : null,
        };
      },
    );
    return {
      items,
      pagina,
      porPagina,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / porPagina)),
      conteos: {
        todas: Number(conteos.todas),
        emitidas: Number(conteos.emitidas),
        pendientes: Number(conteos.pendientes),
        rechazadas: Number(conteos.rechazadas),
      },
    };
  }

  async emitirGuia(valor: unknown, usuarioId: string) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      throw new BadRequestException(
        "Completa los datos de la guía de remisión.",
      );
    const datos = valor as Record<string, unknown>;
    if (datos.tipo === "TRANSPORTISTA")
      throw new BadRequestException(
        "El sistema solo emite guías de remisión de remitente.",
      );
    const tipo = datos.tipo === "REMITENTE" ? datos.tipo : null;
    if (!tipo)
      throw new BadRequestException(
        "Selecciona guía de remisión de remitente.",
      );
    const tipoNumero = 7; // código NubeFact de la guía de remisión remitente
    const tipoCorrelativo = 5; // código interno en nubefact_correlativos (restricción 1..6, igual que la configuración de series)
    const estadoEmisor = await this.estadoNubefact();
    if (!estadoEmisor.credencialesConfiguradas)
      throw new BadRequestException(
        "Configura la ruta y el token de NubeFact antes de emitir una guía.",
      );
    const serie = await this.serieActiva("GUIA_REMITENTE");
    if (!/^T[A-Z0-9]{3}$/.test(serie))
      throw new BadRequestException(
        "Configura una serie de cuatro caracteres válida para la guía de remitente en el servidor.",
      );
    const requerido = (campo: string, etiqueta: string, maximo = 150) =>
      texto(datos[campo], etiqueta, maximo, true)!;
    const ingresoId = requerido("ingresoId", "El comprobante de venta", 36);
    const documentoOrigen = await this.obtenerDocumentoParaGuia(ingresoId);
    const fecha = fechaActualPeru();
    const inicio = requerido(
      "fechaInicio",
      "La fecha de inicio del traslado",
      10,
    );
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(inicio) ||
      Number.isNaN(Date.parse(`${inicio}T00:00:00.000Z`))
    )
      throw new BadRequestException(
        "La fecha de inicio del traslado no es válida.",
      );
    if (inicio < fecha)
      throw new BadRequestException(
        "La fecha de inicio del traslado no puede ser anterior a hoy.",
      );
    const documentoTipo =
      (
        { "01": "1", "04": "4", "06": "6", "07": "7" } as Record<string, string>
      )[documentoOrigen.clienteTipoDocumento] ?? "";
    if (!new Set(["1", "4", "6", "7", "A"]).has(documentoTipo))
      throw new BadRequestException(
        "El cliente del comprobante no tiene un tipo de documento válido para la guía.",
      );
    const documentoNumero = documentoOrigen.clienteNumeroDocumento;
    const nombre = documentoOrigen.clienteNombreCompleto;
    const direccion =
      texto(
        datos.clienteDireccion,
        "La dirección del destinatario/remitente",
        100,
      ) ?? documentoOrigen.clienteDireccion;
    if (!direccion)
      throw new BadRequestException(
        "Completa la dirección del cliente registrado antes de emitir la guía.",
      );
    const peso = numero(datos.pesoBrutoTotal, "El peso bruto total", 3, 0.001);
    const bultos = numero(datos.numeroBultos, "El número de bultos", 0, 1);
    const tipoTransporte =
      tipo === "REMITENTE"
        ? requerido("tipoTransporte", "El tipo de transporte", 2)
        : "";
    if (tipo === "REMITENTE" && !["01", "02"].includes(tipoTransporte))
      throw new BadRequestException("Selecciona transporte público o privado.");
    const itemsEntrada = Array.isArray(datos.items) ? datos.items : [];
    if (!itemsEntrada.length || itemsEntrada.length > 100)
      throw new BadRequestException("Agrega entre 1 y 100 bienes a trasladar.");
    const detallesOrigen = new Map(
      documentoOrigen.detalles.map((detalle) => [detalle.id, detalle]),
    );
    const idsDetalles = new Set<string>();
    const items = itemsEntrada.map((item, indice) => {
      if (!item || typeof item !== "object" || Array.isArray(item))
        throw new BadRequestException(`El bien ${indice + 1} no es válido.`);
      const linea = item as Record<string, unknown>;
      const detalleId =
        typeof linea.detalleId === "string" ? linea.detalleId : "";
      const origen = detallesOrigen.get(detalleId);
      if (!origen || idsDetalles.has(detalleId))
        throw new BadRequestException(
          `El bien ${indice + 1} no pertenece al comprobante seleccionado.`,
        );
      idsDetalles.add(detalleId);
      const cantidad = numero(
        linea.cantidad,
        `La cantidad del bien ${indice + 1}`,
        3,
        0.001,
      );
      if (cantidad > Number(origen.cantidad))
        throw new BadRequestException(
          `La cantidad de ${origen.descripcion} supera la del comprobante.`,
        );
      return {
        unidad_de_medida: origen.unidad ?? "NIU",
        codigo: origen.codigo ?? "",
        descripcion: origen.descripcion,
        cantidad,
      };
    });
    const partidaUbigeo = requerido("partidaUbigeo", "El ubigeo de partida", 6);
    const partidaDireccion = requerido(
      "partidaDireccion",
      "La dirección de partida",
      150,
    );
    const llegadaUbigeo = requerido("llegadaUbigeo", "El ubigeo de llegada", 6);
    const llegadaDireccion = requerido(
      "llegadaDireccion",
      "La dirección de llegada",
      150,
    );
    const ubigeosSeleccionados = await db
      .select({ codigo: ubigeosPeru.codigo })
      .from(ubigeosPeru)
      .where(inArray(ubigeosPeru.codigo, [partidaUbigeo, llegadaUbigeo]));
    if (
      ubigeosSeleccionados.length !==
      new Set([partidaUbigeo, llegadaUbigeo]).size
    )
      throw new BadRequestException(
        "Selecciona un departamento, provincia y distrito válidos para origen y destino.",
      );
    const solicitud: Record<string, unknown> = {
      operacion: "generar_guia",
      tipo_de_comprobante: tipoNumero,
      serie,
      numero: "",
      cliente_tipo_de_documento: documentoTipo,
      cliente_numero_de_documento: documentoNumero,
      cliente_denominacion: nombre,
      cliente_direccion: direccion,
      fecha_de_emision: `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}-${fecha.slice(0, 4)}`,
      observaciones:
        texto(datos.observaciones, "Las observaciones", 1000) ?? "",
      peso_bruto_total: peso,
      peso_bruto_unidad_de_medida: "KGM",
      numero_de_bultos: bultos,
      fecha_de_inicio_de_traslado: `${inicio.slice(8, 10)}-${inicio.slice(5, 7)}-${inicio.slice(0, 4)}`,
      punto_de_partida_ubigeo: partidaUbigeo,
      punto_de_partida_direccion: partidaDireccion,
      punto_de_partida_codigo_establecimiento_sunat: "0000",
      punto_de_llegada_ubigeo: llegadaUbigeo,
      punto_de_llegada_direccion: llegadaDireccion,
      punto_de_llegada_codigo_establecimiento_sunat: "0000",
      enviar_automaticamente_al_cliente: false,
      formato_de_pdf: "A4",
      items,
    };
    if (tipo === "REMITENTE") {
      solicitud.motivo_de_traslado = requerido(
        "motivoTraslado",
        "El motivo del traslado",
        2,
      );
      solicitud.tipo_de_transporte = tipoTransporte;
      if (tipoTransporte === "01") {
        const entrega = requerido(
          "fechaEntregaTransportista",
          "La fecha de entrega al transportista",
          10,
        );
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(entrega) ||
          Number.isNaN(Date.parse(`${entrega}T00:00:00.000Z`))
        )
          throw new BadRequestException(
            "La fecha de entrega al transportista no es válida.",
          );
        solicitud.fecha_de_entrega_al_transportista = `${entrega.slice(8, 10)}-${entrega.slice(5, 7)}-${entrega.slice(0, 4)}`;
        const transportistaId = requerido(
          "transportistaId",
          "El transportista registrado",
          36,
        );
        if (!uuidValido(transportistaId))
          throw new BadRequestException(
            "Selecciona un transportista del catálogo.",
          );
        const [transportista] = await db
          .select({
            ruc: personas.numeroDocumento,
            tipoDocumento: tiposDocumento.codigo,
            razonSocial: personas.razonSocial,
          })
          .from(transportistas)
          .innerJoin(personas, eq(transportistas.personaId, personas.id))
          .innerJoin(
            tiposDocumento,
            eq(personas.tipoDocumentoId, tiposDocumento.id),
          )
          .where(
            and(
              eq(transportistas.personaId, transportistaId),
              eq(transportistas.activo, true),
              eq(personas.activo, true),
            ),
          )
          .limit(1);
        if (
          !transportista ||
          transportista.tipoDocumento !== "06" ||
          !/^\d{11}$/.test(transportista.ruc)
        )
          throw new BadRequestException(
            "Selecciona un transportista activo con RUC válido.",
          );
        const denominacionTransportista = transportista.razonSocial;
        if (!denominacionTransportista)
          throw new BadRequestException(
            "Completa la razón social del transportista registrado.",
          );
        solicitud.transportista_documento_tipo = "6";
        solicitud.transportista_documento_numero = transportista.ruc;
        solicitud.transportista_denominacion = denominacionTransportista;
      }
      if (solicitud.motivo_de_traslado === "13")
        solicitud.motivo_de_traslado_otros_descripcion = requerido(
          "motivoTrasladoOtros",
          "La descripción del motivo de traslado",
          70,
        );
    } else {
      solicitud.destinatario_documento_tipo = documentoTipo;
      solicitud.destinatario_documento_numero = documentoNumero;
      solicitud.destinatario_denominacion = nombre;
    }
    solicitud.transportista_placa_numero = requerido(
      "placa",
      "La placa del vehículo",
      8,
    ).toLocaleUpperCase("es-PE");
    if (tipoTransporte === "02") {
      const conductorId = requerido(
        "conductorId",
        "El conductor registrado",
        36,
      );
      if (!uuidValido(conductorId))
        throw new BadRequestException("Selecciona un conductor del catálogo.");
      const [conductor] = await db
        .select({
          tipoDocumento: tiposDocumento.codigo,
          numeroDocumento: personas.numeroDocumento,
          nombres: personas.nombres,
          apellidoPaterno: personas.apellidoPaterno,
          apellidoMaterno: personas.apellidoMaterno,
          licencia: conductores.numeroLicencia,
        })
        .from(conductores)
        .innerJoin(personas, eq(conductores.personaId, personas.id))
        .innerJoin(
          tiposDocumento,
          eq(personas.tipoDocumentoId, tiposDocumento.id),
        )
        .where(
          and(
            eq(conductores.personaId, conductorId),
            eq(conductores.activo, true),
            eq(personas.activo, true),
          ),
        )
        .limit(1);
      if (!conductor)
        throw new BadRequestException(
          "El conductor seleccionado no está activo en el catálogo.",
        );
      const tipoDocumentoConductor =
        ({ "01": "1", "04": "4", "07": "7" } as Record<string, string>)[
          conductor.tipoDocumento
        ] ?? "";
      if (!tipoDocumentoConductor)
        throw new BadRequestException(
          "El conductor debe tener un documento compatible con la guía.",
        );
      solicitud.conductor_documento_tipo = tipoDocumentoConductor;
      solicitud.conductor_documento_numero = conductor.numeroDocumento;
      solicitud.conductor_nombre = conductor.nombres ?? "";
      solicitud.conductor_apellidos = [
        conductor.apellidoPaterno,
        conductor.apellidoMaterno,
      ]
        .filter(Boolean)
        .join(" ");
      solicitud.conductor_numero_licencia = conductor.licencia;
    }
    const [correlativo] = await db
      .insert(nubefactCorrelativos)
      .values({ serie, tipoComprobante: tipoCorrelativo, ultimoNumero: 1 })
      .onConflictDoUpdate({
        target: [
          nubefactCorrelativos.serie,
          nubefactCorrelativos.tipoComprobante,
        ],
        set: {
          ultimoNumero: sql`${nubefactCorrelativos.ultimoNumero} + 1`,
          actualizadoEn: new Date(),
        },
      })
      .returning({ numero: nubefactCorrelativos.ultimoNumero });
    solicitud.numero = correlativo.numero;
    const id = randomUUID();
    const comprobanteOrigen = {
      id: documentoOrigen.id,
      codigo: documentoOrigen.codigo,
      tipo: documentoOrigen.tipoComprobante,
    };
    await db
      .insert(guiasRemision)
      .values({
        id,
        ingresoId: documentoOrigen.id,
        tipo,
        fecha,
        serie,
        numero: correlativo.numero,
        estado: "NUBEFACT_PENDIENTE",
        datosNubefact: { solicitud, comprobanteOrigen },
        usuarioId,
      });
    let respuesta: Response;
    try {
      respuesta = await fetch(process.env.NUBEFACT_RUTA!.trim(), {
        method: "POST",
        headers: {
          Authorization: process.env.NUBEFACT_TOKEN!.trim(),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(solicitud),
        signal: AbortSignal.timeout(
          validarConfiguracionEntorno().timeoutNubefactMs,
        ),
      });
    } catch {
      return {
        id,
        tipo,
        codigo: `${serie}-${String(correlativo.numero).padStart(6, "0")}`,
        estado: "NUBEFACT_PENDIENTE",
        mensaje:
          "No hubo respuesta. Consulta el estado antes de volver a emitir.",
      };
    }
    let cuerpo: Record<string, unknown> = {};
    try {
      const json: unknown = await respuesta.json();
      if (json && typeof json === "object" && !Array.isArray(json))
        cuerpo = json as Record<string, unknown>;
    } catch {
      cuerpo = { error: "NubeFact no devolvió una respuesta válida." };
    }
    const error = cuerpo.errors ?? cuerpo.error ?? cuerpo.mensaje;
    const rechazado = !respuesta.ok || Boolean(error);
    await db
      .update(guiasRemision)
      .set({
        estado: rechazado ? "ERROR_NUBEFACT" : "PENDIENTE_SUNAT",
        datosNubefact: { solicitud, comprobanteOrigen, respuesta: cuerpo },
      })
      .where(eq(guiasRemision.id, id));
    return {
      id,
      tipo,
      codigo: `${serie}-${String(correlativo.numero).padStart(6, "0")}`,
      estado: rechazado ? "ERROR_NUBEFACT" : "PENDIENTE_SUNAT",
      mensaje: typeof error === "string" ? error : null,
    };
  }

  async consultarGuia(idEntrada: string) {
    if (!uuidValido(idEntrada))
      throw new BadRequestException("La guía no es válida.");
    const [guia] = await db
      .select()
      .from(guiasRemision)
      .where(eq(guiasRemision.id, idEntrada))
      .limit(1);
    if (!guia)
      throw new NotFoundException("No se encontró la guía de remisión.");
    const datos =
      guia.datosNubefact && typeof guia.datosNubefact === "object"
        ? (guia.datosNubefact as Record<string, unknown>)
        : {};
    const solicitud = {
      operacion: "consultar_guia",
      tipo_de_comprobante: guia.tipo === "REMITENTE" ? 7 : 8,
      serie: guia.serie,
      numero: guia.numero,
    };
    const respuesta = await fetch(process.env.NUBEFACT_RUTA!.trim(), {
      method: "POST",
      headers: {
        Authorization: process.env.NUBEFACT_TOKEN!.trim(),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(solicitud),
      signal: AbortSignal.timeout(
        validarConfiguracionEntorno().timeoutNubefactMs,
      ),
    });
    let cuerpo: Record<string, unknown> = {};
    try {
      const json: unknown = await respuesta.json();
      if (json && typeof json === "object" && !Array.isArray(json))
        cuerpo = json as Record<string, unknown>;
    } catch {
      cuerpo = { error: "NubeFact no devolvió una respuesta válida." };
    }
    const nuevoEstado =
      respuesta.ok && cuerpo.aceptada_por_sunat === true
        ? "EMITIDO"
        : respuesta.ok &&
            cuerpo.aceptada_por_sunat === false &&
            cuerpo.sunat_soap_error
          ? "RECHAZADO_SUNAT"
          : respuesta.ok
            ? "PENDIENTE_SUNAT"
            : "ERROR_NUBEFACT";
    await db
      .update(guiasRemision)
      .set({
        estado: nuevoEstado,
        datosNubefact: { ...datos, consulta: solicitud, respuesta: cuerpo },
      })
      .where(eq(guiasRemision.id, guia.id));
    return {
      id: guia.id,
      tipo: guia.tipo,
      codigo: `${guia.serie}-${String(guia.numero).padStart(6, "0")}`,
      estado: nuevoEstado,
      enlacePdf:
        typeof cuerpo.enlace_del_pdf === "string"
          ? cuerpo.enlace_del_pdf
          : null,
      enlaceXml:
        typeof cuerpo.enlace_del_xml === "string"
          ? cuerpo.enlace_del_xml
          : null,
      enlaceCdr:
        typeof cuerpo.enlace_del_cdr === "string"
          ? cuerpo.enlace_del_cdr
          : null,
      detalle:
        typeof cuerpo.sunat_description === "string"
          ? cuerpo.sunat_description
          : null,
    };
  }

  async mediosPagoDisponibles() {
    const cuentas = await db
      .select({ tipo: cuentasFinancieras.tipo })
      .from(cuentasFinancieras)
      .where(
        and(
          eq(cuentasFinancieras.activa, true),
          eq(cuentasFinancieras.moneda, "PEN"),
        ),
      );
    const disponibles = new Set<string>(
      cuentas.flatMap((cuenta) => {
        const medio =
          mediosPagoPorCuenta[cuenta.tipo as keyof typeof mediosPagoPorCuenta];
        return medio ? [medio] : [];
      }),
    );
    return mediosPago
      .filter((medioPago) => disponibles.has(medioPago))
      .map((codigo) => ({ codigo, nombre: nombreMedioPago[codigo] }));
  }

  constructor(private readonly almacenamiento: ServicioAlmacenamiento) {}

  private async actualizarAnulacionIngreso(
    id: string,
    datos: Record<string, unknown>,
    anulacion: Record<string, unknown>,
    estado: string,
    usuarioId: string,
  ) {
    await db.transaction(async (tx) => {
      const [venta] = await tx
        .select({ estado: ingresos.estado })
        .from(ingresos)
        .where(eq(ingresos.id, id))
        .for("update");
      if (!venta || (venta.estado === "ANULADO" && estado !== "ANULADO"))
        return;
      // Baja aceptada: el stock (repuestos y modelos), las garantías y los cobros se revierten en la misma transacción.
      if (estado === "ANULADO" && venta.estado !== "ANULADO")
        await revertirEfectosVenta(tx, id, usuarioId);
      await tx
        .update(ingresos)
        .set({
          estado: estado === "ANULACION_PENDIENTE" ? "EMITIDO" : estado,
          datosNubefact: { ...datos, anulacion },
        })
        .where(eq(ingresos.id, id));
    });
  }

  private async actualizarAnulacionNota(
    id: string,
    datos: Record<string, unknown>,
    anulacion: Record<string, unknown>,
    estado: string,
    usuarioId: string,
  ) {
    await db.transaction(async (tx) => {
      // Baja aceptada de una nota por devolución: lo que había vuelto al stock sale de nuevo.
      if (estado === "ANULADO")
        await revertirDevolucionStock(tx, id, usuarioId);
      // Una nota dada de baja libera el motivo para poder emitir otra del mismo tipo sobre el comprobante.
      await tx
        .update(comprobantesRelacionados)
        .set({
          estado: estado === "ANULACION_PENDIENTE" ? "EMITIDO" : estado,
          ...(estado === "ANULADO"
            ? { codigoMotivo: CODIGO_MOTIVO_NOTA_LIBERADA }
            : {}),
          datosNubefact: { ...datos, anulacion },
        })
        .where(eq(comprobantesRelacionados.id, id));
    });
  }

  private async enviarAnulacion(
    tipo: "BOLETA" | "FACTURA" | "NOTA_CREDITO" | "NOTA_DEBITO",
    serie: string,
    numero: number,
    fecha: string,
    entidadTipo: "INGRESO" | "COMPROBANTE_RELACIONADO",
    id: string,
    datos: Record<string, unknown>,
    motivoEntrada: unknown,
    usuarioId: string,
    persistir: (
      anulacion: Record<string, unknown>,
      estado: string,
    ) => Promise<void>,
  ) {
    const motivo =
      typeof motivoEntrada === "string" ? motivoEntrada.trim() : "";
    if (!motivo || motivo.length > 100)
      throw new BadRequestException(
        "El motivo de anulación es obligatorio y admite hasta 100 caracteres.",
      );
    if (diasEntreFechas(fecha, fechaActualPeru()) > 7)
      throw new BadRequestException(
        "Venció el plazo de 7 días calendario para comunicar la baja del documento a SUNAT.",
      );
    const respuestaAnterior = respuestaActualComprobante(datos);
    if (respuestaAnterior.aceptada_por_sunat !== true)
      throw new BadRequestException(
        "Solo se puede comunicar la baja de un documento aceptado por SUNAT.",
      );
    const anterior =
      datos.anulacion && typeof datos.anulacion === "object"
        ? (datos.anulacion as Record<string, unknown>)
        : null;
    if (anterior?.estado === "ANULADO")
      throw new BadRequestException("El documento ya figura anulado.");
    if (anterior?.estado === "PENDIENTE")
      throw new BadRequestException(
        "La anulación está pendiente. Consulta su resultado antes de volver a intentarlo.",
      );
    const emisor = await this.estadoNubefact();
    if (!emisor.credencialesConfiguradas)
      throw new BadRequestException(
        "Configura la conexión de NubeFact antes de comunicar la baja.",
      );
    const tipoNumero = (
      { FACTURA: 1, BOLETA: 2, NOTA_CREDITO: 3, NOTA_DEBITO: 4 } as const
    )[tipo];
    const solicitud = {
      operacion: "generar_anulacion",
      tipo_de_comprobante: tipoNumero,
      serie,
      numero,
      fecha: `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}-${fecha.slice(0, 4)}`,
      motivo,
      codigo_unico: `${tipo}-${serie}-${numero}-${id}`,
    };
    const solicitadoEn = new Date().toISOString();
    let anulacion: Record<string, unknown> = {
      estado: "PENDIENTE",
      motivo,
      solicitud,
      respuesta: null,
      solicitadoEn,
      consultadoEn: null,
      usuarioId,
    };
    await persistir(anulacion, "ANULACION_PENDIENTE");
    let respuesta: Response;
    try {
      respuesta = await fetch(process.env.NUBEFACT_RUTA!.trim(), {
        method: "POST",
        headers: {
          Authorization: process.env.NUBEFACT_TOKEN!.trim(),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(solicitud),
        signal: AbortSignal.timeout(
          validarConfiguracionEntorno().timeoutNubefactMs,
        ),
      });
    } catch {
      return {
        estado: "ANULACION_PENDIENTE",
        mensaje:
          "NubeFact no confirmó la respuesta. Consulta el estado de la anulación antes de volver a intentarlo.",
      };
    }
    let cuerpo: Record<string, unknown>;
    try {
      const json: unknown = await respuesta.json();
      cuerpo =
        json && typeof json === "object" && !Array.isArray(json)
          ? (json as Record<string, unknown>)
          : { respuesta: json };
    } catch {
      cuerpo = { error: "NubeFact no devolvió una respuesta JSON válida." };
    }
    const errores = cuerpo.errors ?? cuerpo.error ?? cuerpo.mensaje;
    const codigoRespuesta = cuerpo.sunat_responsecode;
    const codigoConError =
      codigoRespuesta !== null &&
      codigoRespuesta !== undefined &&
      String(codigoRespuesta) !== "0";
    const rechazado =
      !respuesta.ok ||
      codigoConError ||
      (typeof errores === "string"
        ? Boolean(errores.trim())
        : Array.isArray(errores)
          ? errores.length > 0
          : Boolean(errores));
    const aceptado =
      cuerpo.aceptada_por_sunat === true || cuerpo.anulado === true;
    anulacion = {
      ...anulacion,
      estado: aceptado ? "ANULADO" : rechazado ? "RECHAZADO" : "PENDIENTE",
      respuesta: cuerpo,
      consultadoEn: new Date().toISOString(),
      detalle:
        typeof cuerpo.sunat_description === "string"
          ? cuerpo.sunat_description
          : typeof errores === "string"
            ? errores
            : null,
    };
    await persistir(
      anulacion,
      aceptado ? "ANULADO" : rechazado ? "EMITIDO" : "ANULACION_PENDIENTE",
    );
    const archivos = await this.archivarNubeFact(
      entidadTipo,
      id,
      `${tipo}_ANULACION`,
      `${serie}-${String(numero).padStart(6, "0")}-ANULACION`,
      cuerpo,
    );
    if (archivos.guardados.length) {
      anulacion = { ...anulacion, archivos };
      await persistir(
        anulacion,
        aceptado ? "ANULADO" : rechazado ? "EMITIDO" : "ANULACION_PENDIENTE",
      );
    }
    return {
      estado:
        anulacion.estado === "PENDIENTE"
          ? "ANULACION_PENDIENTE"
          : anulacion.estado,
      motivo,
      detalle: anulacion.detalle ?? null,
      ticket: cuerpo.sunat_ticket_numero ?? null,
      archivos,
    };
  }

  private async consultarAnulacion(
    tipo: "BOLETA" | "FACTURA" | "NOTA_CREDITO" | "NOTA_DEBITO",
    serie: string,
    numero: number,
    entidadId: string,
    datos: Record<string, unknown>,
    persistir: (
      anulacion: Record<string, unknown>,
      estado: string,
    ) => Promise<void>,
    automatica = false,
  ) {
    const anulacionAnterior =
      datos.anulacion && typeof datos.anulacion === "object"
        ? (datos.anulacion as Record<string, unknown>)
        : null;
    if (!anulacionAnterior || anulacionAnterior.estado !== "PENDIENTE")
      throw new BadRequestException(
        "No hay una comunicación de baja pendiente para consultar.",
      );
    const tipoNumero = (
      { FACTURA: 1, BOLETA: 2, NOTA_CREDITO: 3, NOTA_DEBITO: 4 } as const
    )[tipo];
    const consulta = {
      operacion: "consultar_anulacion",
      tipo_de_comprobante: tipoNumero,
      serie,
      numero,
    };
    let respuesta: Response;
    try {
      respuesta = await fetch(process.env.NUBEFACT_RUTA!.trim(), {
        method: "POST",
        headers: {
          Authorization: process.env.NUBEFACT_TOKEN!.trim(),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(consulta),
        signal: AbortSignal.timeout(
          validarConfiguracionEntorno().timeoutNubefactMs,
        ),
      });
    } catch {
      return {
        estado: "ANULACION_PENDIENTE",
        mensaje:
          "No hubo respuesta al consultar la comunicación. Intenta consultar nuevamente.",
      };
    }
    let cuerpo: Record<string, unknown>;
    let ilegible = false;
    try {
      const json: unknown = await respuesta.json();
      cuerpo =
        json && typeof json === "object" && !Array.isArray(json)
          ? (json as Record<string, unknown>)
          : { respuesta: json };
    } catch {
      ilegible = true;
      cuerpo = { error: "NubeFact no devolvió una respuesta JSON válida." };
    }
    // En el seguimiento automático un fallo HTTP o una respuesta ilegible no es un rechazo de SUNAT: la baja sigue pendiente.
    if (automatica && (!respuesta.ok || ilegible))
      return {
        estado: "ANULACION_PENDIENTE",
        mensaje: `NubeFact no devolvió un resultado de la baja (HTTP ${respuesta.status}).`,
      };
    const error = cuerpo.errors ?? cuerpo.error ?? cuerpo.sunat_soap_error;
    const aceptado =
      cuerpo.aceptada_por_sunat === true || cuerpo.anulado === true;
    const rechazado =
      !respuesta.ok ||
      Boolean(typeof error === "string" && error.trim()) ||
      (cuerpo.sunat_responsecode !== null &&
        cuerpo.sunat_responsecode !== undefined &&
        cuerpo.sunat_responsecode !== "0" &&
        !aceptado);
    const nuevoEstado = aceptado
      ? "ANULADO"
      : rechazado
        ? "RECHAZADO"
        : "PENDIENTE";
    const anulacion = {
      ...anulacionAnterior,
      estado: nuevoEstado,
      consulta,
      respuesta: cuerpo,
      consultadoEn: new Date().toISOString(),
      detalle:
        typeof cuerpo.sunat_description === "string"
          ? cuerpo.sunat_description
          : typeof error === "string"
            ? error
            : null,
    };
    await persistir(
      anulacion,
      aceptado ? "ANULADO" : rechazado ? "EMITIDO" : "ANULACION_PENDIENTE",
    );
    if (aceptado) {
      const tipoOriginal = (
        anulacionAnterior.solicitud as Record<string, unknown> | undefined
      )?.tipo_de_comprobante;
      const nombreTipo =
        tipoOriginal === 1
          ? "FACTURA"
          : tipoOriginal === 2
            ? "BOLETA"
            : tipoOriginal === 3
              ? "NOTA_CREDITO"
              : "NOTA_DEBITO";
      const archivos = await this.archivarNubeFact(
        nombreTipo.startsWith("NOTA_") ? "COMPROBANTE_RELACIONADO" : "INGRESO",
        entidadId,
        `${nombreTipo}_ANULACION`,
        `${serie}-${String(numero).padStart(6, "0")}-ANULACION`,
        cuerpo,
      );
      if (archivos.guardados.length)
        await persistir({ ...anulacion, archivos }, "ANULADO");
    }
    return {
      estado: nuevoEstado,
      detalle: anulacion.detalle ?? null,
      ticket: cuerpo.sunat_ticket_numero ?? anulacionAnterior.ticket ?? null,
    };
  }

  async anularIngreso(idEntrada: string, entrada: unknown, usuarioId: string) {
    if (!uuidValido(idEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada))
      throw new BadRequestException("Ingresa el motivo de la anulación.");
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.id, idEntrada))
      .limit(1);
    if (!venta) throw new NotFoundException("No se encontró la venta.");
    if (
      !["BOLETA", "FACTURA"].includes(venta.tipoComprobante) ||
      venta.estado !== "EMITIDO"
    )
      throw new BadRequestException(
        "Solo se puede anular una boleta o factura emitida y aún no anulada.",
      );
    if ((entrada as Record<string, unknown>).confirmoNoEntregado !== true)
      throw new BadRequestException(
        "Confirma que el comprobante no fue entregado al cliente antes de comunicar su baja.",
      );
    const [notaVigente] = await db
      .select({ id: comprobantesRelacionados.id })
      .from(comprobantesRelacionados)
      .where(
        and(
          eq(comprobantesRelacionados.ingresoOrigenId, venta.id),
          inArray(comprobantesRelacionados.estado, [
            "EMITIDO",
            "ANULACION_PENDIENTE",
          ]),
        ),
      )
      .limit(1);
    if (notaVigente)
      throw new BadRequestException(
        "Primero resuelve la baja de las notas electrónicas vinculadas antes de anular el comprobante original.",
      );
    await resolverNotasSinResultado(venta.id);
    const [notaAceptadaTarde] = await db
      .select({ id: comprobantesRelacionados.id })
      .from(comprobantesRelacionados)
      .where(
        and(
          eq(comprobantesRelacionados.ingresoOrigenId, venta.id),
          notaSinResultado,
        ),
      )
      .limit(1);
    if (notaAceptadaTarde)
      throw new ConflictException(
        "Hay una nota electrónica sin resultado confirmado. Consulta su estado antes de anular el comprobante.",
      );
    await validarVentaAnulable(venta.id);
    const datos =
      venta.datosNubefact && typeof venta.datosNubefact === "object"
        ? (venta.datosNubefact as Record<string, unknown>)
        : {};
    const solicitud =
      datos.solicitud && typeof datos.solicitud === "object"
        ? (datos.solicitud as Record<string, unknown>)
        : {};
    if (
      typeof solicitud.serie !== "string" ||
      !Number.isInteger(Number(solicitud.numero))
    )
      throw new BadRequestException(
        "La venta no conserva una serie y número NubeFact válidos.",
      );
    return this.enviarAnulacion(
      venta.tipoComprobante as "BOLETA" | "FACTURA",
      solicitud.serie,
      Number(solicitud.numero),
      venta.fecha,
      "INGRESO",
      venta.id,
      datos,
      (entrada as Record<string, unknown>).motivo,
      usuarioId,
      (anulacion, estado) =>
        this.actualizarAnulacionIngreso(
          venta.id,
          datos,
          anulacion,
          estado,
          usuarioId,
        ),
    );
  }

  async consultarAnulacionIngreso(
    idEntrada: string,
    usuarioId: string,
    automatica = false,
  ) {
    if (!uuidValido(idEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.id, idEntrada))
      .limit(1);
    if (!venta) throw new NotFoundException("No se encontró la venta.");
    const datos =
      venta.datosNubefact && typeof venta.datosNubefact === "object"
        ? (venta.datosNubefact as Record<string, unknown>)
        : {};
    const solicitud =
      datos.solicitud && typeof datos.solicitud === "object"
        ? (datos.solicitud as Record<string, unknown>)
        : {};
    if (
      typeof solicitud.serie !== "string" ||
      !Number.isInteger(Number(solicitud.numero))
    )
      throw new BadRequestException(
        "El comprobante no conserva una numeración válida.",
      );
    return this.consultarAnulacion(
      venta.tipoComprobante as "BOLETA" | "FACTURA",
      solicitud.serie,
      Number(solicitud.numero),
      venta.id,
      datos,
      (anulacion, estado) =>
        this.actualizarAnulacionIngreso(
          venta.id,
          datos,
          anulacion,
          estado,
          usuarioId,
        ),
      automatica,
    );
  }

  /** Anulación interna de una nota de venta: revierte stock, garantías y cobros al instante, sin comunicar baja a SUNAT. */
  anularNotaVenta(idEntrada: string, entrada: unknown, usuarioId: string) {
    return anularNotaVentaInterna(idEntrada, entrada, usuarioId);
  }

  async anularNota(
    ingresoId: string,
    notaId: string,
    entrada: unknown,
    usuarioId: string,
  ) {
    if (![ingresoId, notaId].every(uuidValido))
      throw new BadRequestException(
        "Los identificadores del comprobante no son válidos.",
      );
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada))
      throw new BadRequestException("Ingresa el motivo de la anulación.");
    const [nota] = await db
      .select()
      .from(comprobantesRelacionados)
      .where(
        and(
          eq(comprobantesRelacionados.id, notaId),
          eq(comprobantesRelacionados.ingresoOrigenId, ingresoId),
        ),
      )
      .limit(1);
    if (!nota)
      throw new NotFoundException("No se encontró la nota electrónica.");
    if (nota.estado !== "EMITIDO")
      throw new BadRequestException(
        "Solo se puede anular una nota electrónica emitida y aún no anulada.",
      );
    if ((entrada as Record<string, unknown>).confirmoNoEntregado !== true)
      throw new BadRequestException(
        "Confirma que la nota no fue entregada al cliente antes de comunicar su baja.",
      );
    const [venta] = await db
      .select({ estado: ingresos.estado })
      .from(ingresos)
      .where(eq(ingresos.id, ingresoId))
      .limit(1);
    if (!venta || !["EMITIDO", "ANULACION_PENDIENTE"].includes(venta.estado))
      throw new BadRequestException(
        "No se puede anular la nota porque su comprobante original no esta vigente.",
      );
    const datos =
      nota.datosNubefact && typeof nota.datosNubefact === "object"
        ? (nota.datosNubefact as Record<string, unknown>)
        : {};
    await validarBajaDevolucion(nota.id);
    return this.enviarAnulacion(
      nota.tipoComprobante as "NOTA_CREDITO" | "NOTA_DEBITO",
      nota.serie,
      nota.numero,
      nota.fecha,
      "COMPROBANTE_RELACIONADO",
      nota.id,
      datos,
      (entrada as Record<string, unknown>).motivo,
      usuarioId,
      (anulacion, estado) =>
        this.actualizarAnulacionNota(
          nota.id,
          datos,
          anulacion,
          estado,
          usuarioId,
        ),
    );
  }

  async consultarAnulacionNota(
    ingresoId: string,
    notaId: string,
    automatica = false,
  ) {
    if (![ingresoId, notaId].every(uuidValido))
      throw new BadRequestException(
        "Los identificadores del comprobante no son válidos.",
      );
    const [nota] = await db
      .select()
      .from(comprobantesRelacionados)
      .where(
        and(
          eq(comprobantesRelacionados.id, notaId),
          eq(comprobantesRelacionados.ingresoOrigenId, ingresoId),
        ),
      )
      .limit(1);
    if (!nota)
      throw new NotFoundException("No se encontró la nota electrónica.");
    const datos =
      nota.datosNubefact && typeof nota.datosNubefact === "object"
        ? (nota.datosNubefact as Record<string, unknown>)
        : {};
    return this.consultarAnulacion(
      nota.tipoComprobante as "NOTA_CREDITO" | "NOTA_DEBITO",
      nota.serie,
      nota.numero,
      nota.id,
      datos,
      (anulacion, estado) =>
        this.actualizarAnulacionNota(
          nota.id,
          datos,
          anulacion,
          estado,
          nota.usuarioId,
        ),
      automatica,
    );
  }

  private async archivarNubeFact(
    entidadTipo: string,
    entidadId: string,
    tipoComprobante: string,
    codigo: string,
    respuesta: Record<string, unknown>,
  ) {
    try {
      // La descarga de PDF/XML/CDR no retiene la venta más de 12 s: lo pendiente lo completa el seguimiento automático.
      const archivos = await conPresupuesto(
        this.almacenamiento.archivarDocumentosNubeFact(
          entidadTipo,
          entidadId,
          tipoComprobante,
          codigo,
          respuesta,
        ),
        12_000,
      );
      return (
        archivos ?? {
          guardados: [],
          errores: [
            {
              tipo: "GENERAL",
              mensaje:
                "La descarga de los documentos tardó demasiado; se completará automáticamente.",
            },
          ],
        }
      );
    } catch (causa) {
      return {
        guardados: [],
        errores: [
          {
            tipo: "GENERAL",
            mensaje:
              causa instanceof Error
                ? causa.message
                : "No se pudieron archivar los documentos de NubeFact.",
          },
        ],
      };
    }
  }

  async reintentarEmision(ingresoIdEntrada: string) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.id, ingresoIdEntrada))
      .limit(1);
    if (!venta) throw new NotFoundException("No se encontró la venta.");
    const datosAnteriores =
      venta.datosNubefact && typeof venta.datosNubefact === "object"
        ? (venta.datosNubefact as Record<string, unknown>)
        : {};
    const consultaComprobante =
      datosAnteriores.consultaComprobante &&
      typeof datosAnteriores.consultaComprobante === "object"
        ? (datosAnteriores.consultaComprobante as Record<string, unknown>)
        : {};
    const respuestaConsultada =
      consultaComprobante.respuesta &&
      typeof consultaComprobante.respuesta === "object"
        ? (consultaComprobante.respuesta as Record<string, unknown>)
        : null;
    const respuestaAnterior =
      respuestaConsultada ??
      (datosAnteriores.respuesta &&
      typeof datosAnteriores.respuesta === "object"
        ? (datosAnteriores.respuesta as Record<string, unknown>)
        : {});
    validarElegibilidadReintento({
      tipoComprobante: venta.tipoComprobante,
      fecha: venta.fecha,
      estado: venta.estado,
      datos: datosAnteriores,
      respuesta: respuestaAnterior,
      fechaHoy: fechaActualPeru(),
    });
    const [reclamo] = await db
      .update(ingresos)
      .set({ estado: "NUBEFACT_PENDIENTE" })
      .where(and(eq(ingresos.id, venta.id), eq(ingresos.estado, venta.estado)))
      .returning({ id: ingresos.id });
    if (!reclamo)
      throw new ConflictException(
        "La venta cambió de estado. Actualiza el listado antes de volver a intentar.",
      );
    try {
      const detalles = await db
        .select()
        .from(ingresosDetalle)
        .where(eq(ingresosDetalle.ingresoId, venta.id));
      const comprobante = {
        ...venta,
        tipoComprobante: venta.tipoComprobante as "BOLETA" | "FACTURA",
        condicionPago: venta.condicionPago as "CONTADO" | "CREDITO",
      };
      return await this.emitirComprobante(comprobante, detalles, {
        datosAnteriores,
        codigoUnico: randomUUID().replaceAll("-", "").slice(0, 20),
      });
    } catch (problema) {
      if (
        problema instanceof BadRequestException ||
        problema instanceof NotFoundException
      ) {
        await db
          .update(ingresos)
          .set({ estado: venta.estado, datosNubefact: datosAnteriores })
          .where(
            and(
              eq(ingresos.id, venta.id),
              eq(ingresos.estado, "NUBEFACT_PENDIENTE"),
            ),
          );
      }
      throw problema;
    }
  }

  async consultarEstadoComprobante(ingresoIdEntrada: string) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.id, ingresoIdEntrada))
      .limit(1);
    if (!venta) throw new NotFoundException("No se encontró la venta.");
    if (
      venta.tipoComprobante !== "BOLETA" &&
      venta.tipoComprobante !== "FACTURA"
    ) {
      throw new BadRequestException(
        "Solo se puede consultar el rechazo de una boleta o factura electrónica.",
      );
    }
    const datos =
      venta.datosNubefact && typeof venta.datosNubefact === "object"
        ? (venta.datosNubefact as Record<string, unknown>)
        : {};
    const solicitudOriginal =
      datos.solicitud && typeof datos.solicitud === "object"
        ? (datos.solicitud as Record<string, unknown>)
        : {};
    const serie =
      typeof solicitudOriginal.serie === "string"
        ? solicitudOriginal.serie.trim()
        : "";
    const numero = Number(solicitudOriginal.numero ?? datos.numero);
    if (!serie || !Number.isInteger(numero) || numero < 1)
      throw new ConflictException(
        "No se encontró la serie y número del comprobante para consultarlo en NubeFact.",
      );
    const consultaAnterior =
      datos.consultaComprobante && typeof datos.consultaComprobante === "object"
        ? (datos.consultaComprobante as Record<string, unknown>)
        : {};
    const respuestaAnterior =
      consultaAnterior.respuesta &&
      typeof consultaAnterior.respuesta === "object"
        ? (consultaAnterior.respuesta as Record<string, unknown>)
        : datos.respuesta && typeof datos.respuesta === "object"
          ? (datos.respuesta as Record<string, unknown>)
          : {};
    const estadoActual = analizarEstadoComprobante(
      venta.estado,
      datos,
      respuestaAnterior,
    ).estadoProveedor;
    if (
      ![
        "RECHAZADO_SUNAT",
        "PENDIENTE_CONFIRMACION",
        "EN_PROCESO",
        "ERROR_SUNAT",
        "ERROR_NUBEFACT",
        "ERROR_EMISION",
      ].includes(estadoActual)
    ) {
      throw new ConflictException(
        "Solo se puede consultar un comprobante pendiente, en proceso, con error o rechazado.",
      );
    }
    if (
      !process.env.NUBEFACT_RUTA?.trim() ||
      !process.env.NUBEFACT_TOKEN?.trim()
    )
      throw new BadRequestException(
        "NubeFact no está configurado para consultar comprobantes.",
      );

    const consulta = solicitudConsultaComprobante(
      venta.tipoComprobante,
      serie,
      numero,
    );
    let respuesta: Awaited<ReturnType<typeof enviarANubefact>>;
    try {
      respuesta = await enviarANubefact(consulta);
    } catch {
      throw new BadRequestException(
        "No se pudo consultar NubeFact. La emisión no se modificó; vuelve a intentar la consulta más tarde.",
      );
    }
    if (!respuesta.ok) {
      throw new BadRequestException(
        `NubeFact respondió con HTTP ${respuesta.status} al consultar el comprobante. La emisión no se modificó.`,
      );
    }
    const cuerpo: Record<string, unknown> = respuesta.cuerpo ?? {
      error: "NubeFact devolvió una respuesta que no se pudo interpretar.",
    };

    const consultaComprobante = {
      solicitud: consulta,
      respuesta: cuerpo,
      respuestaHttp: respuesta.status,
      consultadoEn: new Date().toISOString(),
    };
    const datosActualizados = { ...datos, consultaComprobante };
    const analisis = analizarEstadoComprobante(
      venta.estado,
      datosActualizados,
      cuerpo,
    );
    const consultaFinal =
      analisis.estadoProveedor === "ACEPTADO_SUNAT" ||
      analisis.estadoProveedor === "RECHAZADO_SUNAT";
    const estado =
      analisis.estadoProveedor === "ACEPTADO_SUNAT"
        ? "EMITIDO"
        : analisis.estadoProveedor === "RECHAZADO_SUNAT"
          ? "ERROR_NUBEFACT"
          : venta.estado;
    await db
      .update(ingresos)
      .set({
        ...(consultaFinal ? { estado } : {}),
        datosNubefact: datosActualizados,
      })
      .where(eq(ingresos.id, venta.id));
    if (estado === "EMITIDO") {
      const archivos = await this.archivarNubeFact(
        "INGRESO",
        venta.id,
        venta.tipoComprobante,
        `${serie}-${String(numero).padStart(6, "0")}`,
        cuerpo,
      );
      if (archivos)
        await db
          .update(ingresos)
          .set({ datosNubefact: { ...datosActualizados, archivos } })
          .where(eq(ingresos.id, venta.id));
    }
    return {
      estadoProveedor: analisis.estadoProveedor,
      detalleProveedor: analisis.detalleProveedor,
      respuestaHttp: respuesta.status,
      consultadoEn: consultaComprobante.consultadoEn,
    };
  }

  async listarVentas(filtros: {
    tipoVenta?: string;
    pagina?: string;
    porPagina?: string;
    busqueda?: string;
    tipoDocumento?: string;
    medioPago?: string;
    estado?: string;
    conSaldo?: string;
  }) {
    const tipoVenta =
      filtros.tipoVenta === "MOTOTAXIS"
        ? "MOTOTAXIS"
        : filtros.tipoVenta === "REPUESTOS"
          ? "REPUESTOS"
          : null;
    if (!tipoVenta)
      throw new BadRequestException(
        "Selecciona si deseas consultar ventas de repuestos o de mototaxis.",
      );
    const pagina = Math.max(1, Number.parseInt(filtros.pagina ?? "1", 10) || 1);
    const porPagina = Math.min(
      100,
      Math.max(1, Number.parseInt(filtros.porPagina ?? "10", 10) || 10),
    );
    const busqueda =
      typeof filtros.busqueda === "string"
        ? filtros.busqueda.trim().slice(0, 100)
        : "";
    const coincidencia = `%${busqueda.replace(/[\\%_]/g, "\\$&")}%`;
    const ventaTieneMototaxi = exists(
      db
        .select({ id: ingresosDetalle.id })
        .from(ingresosDetalle)
        .where(
          and(
            eq(ingresosDetalle.ingresoId, ingresos.id),
            eq(ingresosDetalle.tipo, "MOTOTAXI"),
          ),
        ),
    );
    const filtroTipo =
      tipoVenta === "MOTOTAXIS" ? ventaTieneMototaxi : not(ventaTieneMototaxi);
    const filtroDocumento =
      filtros.tipoDocumento &&
      ["BOLETA", "FACTURA", "NOTA_VENTA"].includes(filtros.tipoDocumento)
        ? eq(
            ingresos.tipoComprobante,
            filtros.tipoDocumento as "BOLETA" | "FACTURA" | "NOTA_VENTA",
          )
        : undefined;
    const filtroMedioPago =
      filtros.medioPago &&
      [
        "EFECTIVO",
        "TARJETA",
        "TRANSFERENCIA",
        "BILLETERA_DIGITAL",
        "OTRO",
      ].includes(filtros.medioPago)
        ? eq(ingresos.medioPago, filtros.medioPago)
        : undefined;
    const estadosValidos: EstadoFiltroVentas[] = [
      "TODAS",
      "EMITIDAS",
      "PENDIENTES",
      "RECHAZADAS",
      "ANULADAS",
    ];
    if (
      filtros.estado &&
      !estadosValidos.includes(filtros.estado as EstadoFiltroVentas)
    )
      throw new BadRequestException("Selecciona un estado de venta válido.");
    const estadoFiltro = (filtros.estado ?? "TODAS") as EstadoFiltroVentas;
    const filtroEstado =
      estadoFiltro !== "TODAS"
        ? sql`${estadoListadoVenta} = ${estadoFiltro}`
        : undefined;
    const pagosPorVenta = db
      .select({
        ingresoId: ingresosPagos.ingresoId,
        importeAplicado:
          sql<string>`coalesce(sum(${ingresosPagos.importeAplicado}), 0)::numeric(14,2)`.as(
            "importe_aplicado",
          ),
      })
      .from(ingresosPagos)
      .groupBy(ingresosPagos.ingresoId)
      .as("pagos_por_venta");
    const saldoPendiente = sql`case when ${ingresos.estado} = 'ANULADO' then 0 else greatest(${ingresos.total} - ${creditoAplicadoASaldo()} - coalesce(${pagosPorVenta.importeAplicado}, 0), 0) end`;
    const criterioSaldoPendiente = and(
      inArray(ingresos.tipoComprobante, ["BOLETA", "FACTURA"]),
      eq(ingresos.condicionPago, "CREDITO"),
      eq(ingresos.estado, "EMITIDO"),
      sql`${ingresos.datosNubefact}->'anulacion'->>'estado' IS DISTINCT FROM 'ANULADO'`,
      sql`${saldoPendiente} > 0`,
    );
    const filtroConSaldo =
      filtros.conSaldo === "true" ? criterioSaldoPendiente : undefined;
    const detallesCoinciden = busqueda
      ? exists(
          db
            .select({ id: ingresosDetalle.id })
            .from(ingresosDetalle)
            .where(
              and(
                eq(ingresosDetalle.ingresoId, ingresos.id),
                or(
                  ilike(ingresosDetalle.descripcion, coincidencia),
                  ilike(ingresosDetalle.codigoProducto, coincidencia),
                ),
              ),
            ),
        )
      : undefined;
    const filtroBusqueda = busqueda
      ? or(
          ilike(ingresos.codigo, coincidencia),
          ilike(ingresos.clienteNombre, coincidencia),
          ilike(ingresos.clienteNumeroDocumento, coincidencia),
          ilike(ingresos.estado, coincidencia),
          detallesCoinciden,
        )
      : undefined;
    const condicionBase = and(
      filtroTipo,
      filtroDocumento,
      filtroMedioPago,
      filtroBusqueda,
    );
    const condicion = and(condicionBase, filtroEstado, filtroConSaldo);
    const [filas, [conteo], totalesFiltrados, [totalConSaldo]] =
      await Promise.all([
        db
          .select({
            id: ingresos.id,
            codigo: ingresos.codigo,
            fecha: ingresos.fecha,
            tipoComprobante: ingresos.tipoComprobante,
            clienteNombre: ingresos.clienteNombre,
            clienteNumeroDocumento: ingresos.clienteNumeroDocumento,
            medioPago: ingresos.medioPago,
            condicionPago: ingresos.condicionPago,
            subtotal: ingresos.subtotal,
            igv: ingresos.igv,
            tasaIgv: ingresos.tasaIgv,
            total: ingresos.total,
            saldoPendiente: sql<string>`${saldoPendiente}::numeric(14,2)::text`,
            estado: ingresos.estado,
            datosNubefact: ingresos.datosNubefact,
          })
          .from(ingresos)
          .leftJoin(pagosPorVenta, eq(pagosPorVenta.ingresoId, ingresos.id))
          .where(condicion)
          .orderBy(desc(ingresos.fecha), desc(ingresos.creadoEn))
          .limit(porPagina)
          .offset((pagina - 1) * porPagina),
        db
          .select({ total: count() })
          .from(ingresos)
          .leftJoin(pagosPorVenta, eq(pagosPorVenta.ingresoId, ingresos.id))
          .where(condicion),
        db
          .select({ estado: estadoListadoVenta, cantidad: count() })
          .from(ingresos)
          .where(condicionBase)
          .groupBy(estadoListadoVenta),
        db
          .select({ total: count() })
          .from(ingresos)
          .leftJoin(pagosPorVenta, eq(pagosPorVenta.ingresoId, ingresos.id))
          .where(and(condicionBase, criterioSaldoPendiente)),
      ]);
    const detallesMototaxi =
      tipoVenta === "MOTOTAXIS" && filas.length
        ? await db
            .select({
              id: ingresosDetalle.id,
              ingresoId: ingresosDetalle.ingresoId,
              modeloId: ingresosDetalle.mototaxiModeloId,
              descripcion: ingresosDetalle.descripcion,
              cantidad: ingresosDetalle.cantidad,
              garantiaModeloActiva: exists(
                db
                  .select({ id: garantiasModelosMototaxis.id })
                  .from(garantiasModelosMototaxis)
                  .where(
                    and(
                      eq(
                        garantiasModelosMototaxis.modeloId,
                        ingresosDetalle.mototaxiModeloId,
                      ),
                      eq(garantiasModelosMototaxis.activa, true),
                    ),
                  ),
              ).mapWith(Boolean),
              garantiaAplicada: {
                id: garantiasVentasMototaxis.id,
                iniciaEn: garantiasVentasMototaxis.iniciaEn,
                terminaEn: garantiasVentasMototaxis.terminaEn,
                mesesVigencia: garantiasVentasMototaxis.mesesVigencia,
                cantidad: garantiasVentasMototaxis.cantidad,
                alcance: garantiasVentasMototaxis.alcance,
                exclusiones: garantiasVentasMototaxis.exclusiones,
              },
            })
            .from(ingresosDetalle)
            .leftJoin(
              garantiasVentasMototaxis,
              eq(garantiasVentasMototaxis.ingresoDetalleId, ingresosDetalle.id),
            )
            .where(
              and(
                inArray(
                  ingresosDetalle.ingresoId,
                  filas.map((fila) => fila.id),
                ),
                eq(ingresosDetalle.tipo, "MOTOTAXI"),
              ),
            )
        : [];
    const idsNotasVenta = filas
      .filter((fila) => fila.tipoComprobante === "NOTA_VENTA")
      .map((fila) => fila.id);
    const lineasImpresionNota = idsNotasVenta.length
      ? await db
          .select({
            id: ingresosDetalle.id,
            ingresoId: ingresosDetalle.ingresoId,
            descripcion: ingresosDetalle.descripcion,
            cantidad: ingresosDetalle.cantidad,
            precioUnitario: ingresosDetalle.precioUnitario,
            total: ingresosDetalle.total,
          })
          .from(ingresosDetalle)
          .where(inArray(ingresosDetalle.ingresoId, idsNotasVenta))
          .orderBy(asc(ingresosDetalle.creadoEn))
      : [];
    const lineasNotaPorVenta = new Map<string, typeof lineasImpresionNota>();
    for (const linea of lineasImpresionNota)
      lineasNotaPorVenta.set(linea.ingresoId, [
        ...(lineasNotaPorVenta.get(linea.ingresoId) ?? []),
        linea,
      ]);
    const mototaxisPorVenta = new Map<string, typeof detallesMototaxi>();
    for (const detalle of detallesMototaxi)
      mototaxisPorVenta.set(detalle.ingresoId, [
        ...(mototaxisPorVenta.get(detalle.ingresoId) ?? []),
        {
          ...detalle,
          garantiaAplicada: detalle.garantiaAplicada?.id
            ? detalle.garantiaAplicada
            : null,
        },
      ]);
    const items = filas.map((fila) => {
      const datos =
        fila.datosNubefact && typeof fila.datosNubefact === "object"
          ? (fila.datosNubefact as Record<string, unknown>)
          : {};
      const solicitud =
        datos.solicitud && typeof datos.solicitud === "object"
          ? (datos.solicitud as Record<string, unknown>)
          : {};
      const serie = typeof solicitud.serie === "string" ? solicitud.serie : "";
      const numero = Number(solicitud.numero ?? 0);
      const consultaComprobante =
        datos.consultaComprobante &&
        typeof datos.consultaComprobante === "object"
          ? (datos.consultaComprobante as Record<string, unknown>)
          : {};
      const respuestaConsulta =
        consultaComprobante.respuesta &&
        typeof consultaComprobante.respuesta === "object"
          ? (consultaComprobante.respuesta as Record<string, unknown>)
          : null;
      const respuestaOriginal =
        datos.respuesta && typeof datos.respuesta === "object"
          ? (datos.respuesta as Record<string, unknown>)
          : {};
      const estadoConsulta = respuestaConsulta
        ? analizarEstadoComprobante(fila.estado, datos, respuestaConsulta)
            .estadoProveedor
        : "";
      const respuesta =
        consultaComprobante.respuesta &&
        [
          "ACEPTADO_SUNAT",
          "RECHAZADO_SUNAT",
          "PENDIENTE_CONFIRMACION",
          "EN_PROCESO",
        ].includes(estadoConsulta)
          ? respuestaConsulta!
          : respuestaOriginal;
      const estadoDocumento = analizarEstadoComprobante(
        fila.estado,
        datos,
        respuesta,
      );
      const anulacion =
        datos.anulacion && typeof datos.anulacion === "object"
          ? (datos.anulacion as Record<string, unknown>)
          : null;
      const estadoAnulacion =
        typeof anulacion?.estado === "string" ? anulacion.estado : null;
      return {
        id: fila.id,
        codigoVenta: fila.codigo,
        codigoComprobante:
          serie && numero
            ? `${serie}-${String(numero).padStart(6, "0")}`
            : fila.codigo,
        fecha: fila.fecha,
        tipoComprobante: fila.tipoComprobante,
        clienteNombre: fila.clienteNombre,
        mototaxis: mototaxisPorVenta.get(fila.id) ?? [],
        lineasImpresion:
          fila.tipoComprobante === "NOTA_VENTA"
            ? (lineasNotaPorVenta.get(fila.id) ?? []).map(
                ({ descripcion, cantidad, precioUnitario, total }) => ({
                  descripcion,
                  cantidad,
                  precioUnitario,
                  total,
                }),
              )
            : undefined,
        clienteNumeroDocumento: fila.clienteNumeroDocumento,
        medioPago: fila.medioPago,
        condicionPago: fila.condicionPago,
        subtotal: fila.subtotal,
        igv: fila.igv,
        tasaIgv: fila.tasaIgv,
        total: fila.total,
        saldoPendiente: fila.saldoPendiente,
        estado:
          estadoAnulacion === "PENDIENTE"
            ? "ANULACION_PENDIENTE"
            : estadoAnulacion === "ANULADO"
              ? "ANULADO"
              : fila.estado,
        estadoAnulacion,
        motivoAnulacion:
          typeof anulacion?.motivo === "string" ? anulacion.motivo : null,
        estadoProveedor:
          estadoAnulacion === "ANULADO"
            ? "ANULADO"
            : estadoAnulacion === "PENDIENTE"
              ? "ANULACION_PENDIENTE"
              : estadoAnulacion === "RECHAZADO"
                ? "BAJA_RECHAZADA"
                : estadoDocumento.estadoProveedor,
        detalleProveedor: estadoAnulacion
          ? typeof anulacion?.detalle === "string"
            ? anulacion.detalle
            : estadoAnulacion === "PENDIENTE"
              ? "La comunicacion fue enviada y SUNAT aun no confirma el resultado."
              : null
          : estadoDocumento.detalleProveedor,
        enlacePdf:
          enlaceArchivoLocal(datos, "PDF") ??
          enlaceArchivoLocal(datos, "HTML") ??
          enlacePdfNubefact(respuesta, respuestaConsulta, respuestaOriginal),
        enlaceXml:
          enlaceArchivoLocal(datos, "XML") ??
          (typeof respuesta.enlace_del_xml === "string"
            ? respuesta.enlace_del_xml
            : null),
        enlaceCdr:
          enlaceArchivoLocal(datos, "CDR") ??
          (typeof respuesta.enlace_del_cdr === "string"
            ? respuesta.enlace_del_cdr
            : null),
      };
    });
    const total = conteo?.total ?? 0;
    const conteos = {
      todas: 0,
      emitidas: 0,
      pendientes: 0,
      rechazadas: 0,
      anuladas: 0,
      conSaldo: Number(totalConSaldo?.total ?? 0),
    };
    for (const fila of totalesFiltrados) {
      const propiedad = (
        {
          EMITIDAS: "emitidas",
          PENDIENTES: "pendientes",
          RECHAZADAS: "rechazadas",
          ANULADAS: "anuladas",
        } as const
      )[fila.estado as Exclude<EstadoFiltroVentas, "TODAS">];
      if (propiedad) {
        conteos[propiedad] = Number(fila.cantidad);
        conteos.todas += Number(fila.cantidad);
      }
    }
    return {
      items: items.map((item) => ({
        ...item,
        saldoPendiente: item.saldoPendiente ?? "0.00",
      })),
      pagina,
      porPagina,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / porPagina)),
      conteos,
    };
  }

  async obtenerFuenteNota(ingresoIdEntrada: string) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.id, ingresoIdEntrada))
      .limit(1);
    if (
      !venta ||
      !["BOLETA", "FACTURA"].includes(venta.tipoComprobante) ||
      venta.estado !== "EMITIDO"
    )
      throw new BadRequestException(
        "Solo puedes consultar el detalle de boletas o facturas emitidas correctamente.",
      );
    const originales = await db
      .select()
      .from(ingresosDetalle)
      .where(eq(ingresosDetalle.ingresoId, venta.id))
      .orderBy(asc(ingresosDetalle.creadoEn));
    const notasEmitidas = await db
      .select({
        datosNubefact: comprobantesRelacionados.datosNubefact,
        tipo: comprobantesRelacionados.tipoComprobante,
      })
      .from(comprobantesRelacionados)
      .where(
        and(
          eq(comprobantesRelacionados.ingresoOrigenId, venta.id),
          inArray(comprobantesRelacionados.estado, [
            "EMITIDO",
            "ANULACION_PENDIENTE",
          ]),
        ),
      );
    const descuentosPorDetalle = new Map<string, number>();
    const devueltoPorDetalle = new Map<string, number>();
    for (const nota of notasEmitidas) {
      if (nota.tipo !== "NOTA_CREDITO") continue;
      const datos =
        nota.datosNubefact && typeof nota.datosNubefact === "object"
          ? (nota.datosNubefact as Record<string, unknown>)
          : {};
      const lineas = Array.isArray(datos.lineasOrigen)
        ? (datos.lineasOrigen as {
            ingresoDetalleId?: unknown;
            montoAjuste?: unknown;
            cantidadDevuelta?: unknown;
          }[])
        : [];
      for (const linea of lineas)
        if (typeof linea.ingresoDetalleId === "string") {
          descuentosPorDetalle.set(
            linea.ingresoDetalleId,
            redondear(
              (descuentosPorDetalle.get(linea.ingresoDetalleId) ?? 0) +
                Number(linea.montoAjuste ?? 0),
            ),
          );
          if (linea.cantidadDevuelta != null)
            devueltoPorDetalle.set(
              linea.ingresoDetalleId,
              Number(
                (
                  (devueltoPorDetalle.get(linea.ingresoDetalleId) ?? 0) +
                  Number(linea.cantidadDevuelta)
                ).toFixed(3),
              ),
            );
        }
    }
    return {
      id: venta.id,
      codigo: venta.codigo,
      tipoComprobante: venta.tipoComprobante,
      fecha: venta.fecha,
      clienteNombre: venta.clienteNombre,
      clienteNumeroDocumento: venta.clienteNumeroDocumento,
      total: venta.total,
      moneda: "PEN",
      lineas: originales.map((linea) => ({
        id: linea.id,
        tipo: linea.tipo,
        codigo: linea.codigoProducto,
        descripcion: linea.descripcion,
        cantidad: linea.cantidad,
        unidad: linea.unidadMedidaCodigo,
        presentacion: linea.presentacion,
        precioUnitario: linea.precioUnitario,
        subtotal: linea.subtotal,
        igv: linea.igv,
        total: linea.total,
        afectacionIgv: linea.afectacionIgv,
        creditoAplicado: (descuentosPorDetalle.get(linea.id) ?? 0).toFixed(2),
        cantidadDevuelta: (devueltoPorDetalle.get(linea.id) ?? 0).toFixed(3),
        saldoParaCredito: Math.max(
          0,
          Number(linea.total) - (descuentosPorDetalle.get(linea.id) ?? 0),
        ).toFixed(2),
      })),
    };
  }

  async listarNotas(ingresoIdEntrada: string) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    const filas = await db
      .select()
      .from(comprobantesRelacionados)
      .where(eq(comprobantesRelacionados.ingresoOrigenId, ingresoIdEntrada))
      .orderBy(desc(comprobantesRelacionados.creadoEn));
    return filas.map((fila) => {
      const datos =
        fila.datosNubefact && typeof fila.datosNubefact === "object"
          ? (fila.datosNubefact as Record<string, unknown>)
          : {};
      const respuesta =
        datos.respuesta && typeof datos.respuesta === "object"
          ? (datos.respuesta as Record<string, unknown>)
          : {};
      const anulacion =
        datos.anulacion && typeof datos.anulacion === "object"
          ? (datos.anulacion as Record<string, unknown>)
          : null;
      return {
        id: fila.id,
        tipoComprobante: fila.tipoComprobante,
        codigoComprobante: `${fila.serie}-${String(fila.numero).padStart(6, "0")}`,
        codigoMotivo:
          Number(
            datos.solicitud && typeof datos.solicitud === "object"
              ? (datos.solicitud as Record<string, unknown>)
                  .tipo_de_nota_de_credito ||
                  (datos.solicitud as Record<string, unknown>)
                    .tipo_de_nota_de_debito
              : 0,
          ) || fila.codigoMotivo,
        motivo: fila.motivo,
        fecha: fila.fecha,
        total: fila.total,
        importeReembolsado:
          fila.tipoComprobante === "NOTA_CREDITO"
            ? (fila.importeReembolsado ?? fila.total)
            : null,
        estado:
          anulacion?.estado === "PENDIENTE"
            ? "ANULACION_PENDIENTE"
            : anulacion?.estado === "ANULADO"
              ? "ANULADO"
              : fila.estado,
        estadoAnulacion:
          typeof anulacion?.estado === "string" ? anulacion.estado : null,
        motivoAnulacion:
          typeof anulacion?.motivo === "string" ? anulacion.motivo : null,
        enlacePdf:
          enlaceArchivoLocal(datos, "PDF") ??
          enlacePdfNubefact(
            (datos.consultaComprobante as Record<string, unknown> | undefined)
              ?.respuesta,
            respuesta,
          ),
        enlaceXml:
          enlaceArchivoLocal(datos, "XML") ??
          (typeof respuesta.enlace_del_xml === "string"
            ? respuesta.enlace_del_xml
            : null),
        enlaceCdr:
          enlaceArchivoLocal(datos, "CDR") ??
          (typeof respuesta.enlace_del_cdr === "string"
            ? respuesta.enlace_del_cdr
            : null),
      };
    });
  }

  async emitirNota(
    ingresoIdEntrada: string,
    entrada: unknown,
    usuarioId: string,
  ) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada))
      throw new BadRequestException("Completa los datos de la nota.");
    const datos = entrada as Record<string, unknown>;
    const tipo =
      datos.tipo === "NOTA_DEBITO"
        ? "NOTA_DEBITO"
        : datos.tipo === "NOTA_CREDITO"
          ? "NOTA_CREDITO"
          : null;
    if (!tipo)
      throw new BadRequestException("Selecciona nota de crédito o débito.");
    const cuentaFinancieraId = await validarCuentaFinanciera(
      datos.cuentaFinancieraId,
      datos.medioPago,
      true,
    );
    if (
      datos.motivo !== undefined &&
      datos.motivo !== "DESCUENTO" &&
      datos.motivo !== "DEVOLUCION"
    )
      throw new BadRequestException(
        "Selecciona un motivo válido para la nota.",
      );
    const esDevolucion =
      tipo === "NOTA_CREDITO" && datos.motivo === "DEVOLUCION";
    if (tipo === "NOTA_DEBITO" && datos.motivo === "DEVOLUCION")
      throw new BadRequestException(
        "La devolución solo se registra con una nota de crédito.",
      );
    const motivoCodigo =
      tipo === "NOTA_CREDITO"
        ? esDevolucion
          ? MOTIVO_DEVOLUCION_POR_ITEM
          : 5
        : 2;
    const motivo =
      tipo === "NOTA_CREDITO"
        ? esDevolucion
          ? "Devolución por ítem"
          : "Descuento por ítem"
        : "Aumento de valor por ítem";
    if (
      !Array.isArray(datos.lineas) ||
      datos.lineas.length === 0 ||
      datos.lineas.length > 100
    )
      throw new BadRequestException(
        "Selecciona uno o más productos o servicios para modificar.",
      );
    if (
      !datos.lineas.every(
        (linea) =>
          typeof linea === "object" && linea !== null && !Array.isArray(linea),
      )
    )
      throw new BadRequestException(
        "Una de las líneas seleccionadas no tiene un formato válido.",
      );
    const lineasEntrada = datos.lineas as Record<string, unknown>[];
    const idsLinea = lineasEntrada.map((linea) => linea.detalleId);
    if (
      idsLinea.some((id) => !uuidValido(id)) ||
      new Set(idsLinea).size !== idsLinea.length
    )
      throw new BadRequestException(
        "Las líneas seleccionadas no son válidas o están repetidas.",
      );
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.id, ingresoIdEntrada))
      .limit(1);
    if (!venta) throw new NotFoundException("No se encontró la venta.");
    if (
      !["BOLETA", "FACTURA"].includes(venta.tipoComprobante) ||
      venta.estado !== "EMITIDO"
    )
      throw new BadRequestException(
        "Solo puedes emitir notas sobre boletas o facturas emitidas correctamente por NubeFact.",
      );
    if (bajaPendiente(venta.datosNubefact))
      throw new ConflictException(
        "La baja de este comprobante está pendiente de respuesta de SUNAT. Consulta su resultado antes de emitir una nota.",
      );
    const emisor = await this.estadoNubefact();
    if (!emisor.credencialesConfiguradas)
      throw new BadRequestException(
        "Configura la conexión de NubeFact antes de emitir una nota.",
      );
    const datosOrigen =
      venta.datosNubefact && typeof venta.datosNubefact === "object"
        ? (venta.datosNubefact as Record<string, unknown>)
        : {};
    const solicitudOrigen =
      datosOrigen.solicitud && typeof datosOrigen.solicitud === "object"
        ? (datosOrigen.solicitud as Record<string, unknown>)
        : {};
    const origenSerie =
      typeof solicitudOrigen.serie === "string" ? solicitudOrigen.serie : "";
    const origenNumero = Number(solicitudOrigen.numero ?? 0);
    if (!origenSerie || !origenNumero)
      throw new BadRequestException(
        "El comprobante original no tiene una numeración de NubeFact válida.",
      );
    const originales = await db
      .select()
      .from(ingresosDetalle)
      .where(eq(ingresosDetalle.ingresoId, venta.id))
      .orderBy(asc(ingresosDetalle.creadoEn));
    const porId = new Map(originales.map((linea) => [linea.id, linea]));
    const notasEmitidas =
      tipo === "NOTA_CREDITO"
        ? await db
            .select({
              datosNubefact: comprobantesRelacionados.datosNubefact,
              total: comprobantesRelacionados.total,
            })
            .from(comprobantesRelacionados)
            .where(
              and(
                eq(comprobantesRelacionados.ingresoOrigenId, venta.id),
                eq(comprobantesRelacionados.tipoComprobante, "NOTA_CREDITO"),
                inArray(comprobantesRelacionados.estado, [
                  "EMITIDO",
                  "ANULACION_PENDIENTE",
                ]),
              ),
            )
        : [];
    let creditoAcumulado = 0;
    const creditosPorLinea = new Map<string, number>();
    const devueltoPorLinea = new Map<string, number>();
    for (const nota of notasEmitidas) {
      creditoAcumulado = redondear(creditoAcumulado + Number(nota.total));
      const datosNota =
        nota.datosNubefact && typeof nota.datosNubefact === "object"
          ? (nota.datosNubefact as Record<string, unknown>)
          : {};
      const detallesNota = Array.isArray(datosNota.lineasOrigen)
        ? (datosNota.lineasOrigen as {
            ingresoDetalleId?: unknown;
            montoAjuste?: unknown;
            cantidadDevuelta?: unknown;
          }[])
        : [];
      for (const detalleNota of detallesNota)
        if (typeof detalleNota.ingresoDetalleId === "string") {
          creditosPorLinea.set(
            detalleNota.ingresoDetalleId,
            redondear(
              (creditosPorLinea.get(detalleNota.ingresoDetalleId) ?? 0) +
                Number(detalleNota.montoAjuste ?? 0),
            ),
          );
          if (detalleNota.cantidadDevuelta != null)
            devueltoPorLinea.set(
              detalleNota.ingresoDetalleId,
              (devueltoPorLinea.get(detalleNota.ingresoDetalleId) ?? 0) +
                Number(detalleNota.cantidadDevuelta),
            );
        }
    }
    const seleccionadas = lineasEntrada.map((entradaLinea) => {
      const detalle = porId.get(entradaLinea.detalleId as string);
      if (!detalle)
        throw new BadRequestException(
          "Una línea seleccionada no pertenece al comprobante original.",
        );
      const monto = redondear(
        numero(
          entradaLinea.monto,
          `El ajuste de ${detalle.descripcion}`,
          2,
          0.01,
        ),
      );
      if (
        tipo === "NOTA_CREDITO" &&
        monto > Number(detalle.total) - (creditosPorLinea.get(detalle.id) ?? 0)
      )
        throw new BadRequestException(
          `El descuento de ${detalle.descripcion} supera el saldo disponible de esa línea.`,
        );
      if (!esDevolucion) return { detalle, monto, cantidadDevuelta: null };
      // La cantidad devuelta va en la presentación vendida (p. ej. 2 «Litro»); el stock la convierte con el factor guardado en la venta.
      if (
        detalle.tipo !== "PRODUCTO" ||
        !detalle.productoId ||
        !detalle.factorAUnidadBase
      )
        throw new BadRequestException(
          `Solo los repuestos se devuelven al stock; quita ${detalle.descripcion} de la devolución o emite una nota de descuento.`,
        );
      const cantidadDevuelta = numero(
        entradaLinea.cantidadDevuelta,
        `La cantidad devuelta de ${detalle.descripcion}`,
        3,
        0.001,
      );
      const disponible = Number(
        (
          Number(detalle.cantidad) - (devueltoPorLinea.get(detalle.id) ?? 0)
        ).toFixed(3),
      );
      if (cantidadDevuelta > disponible)
        throw new BadRequestException(
          `Solo puedes devolver hasta ${disponible} ${detalle.presentacion ?? ""} de ${detalle.descripcion}.`.replace(
            "  ",
            " ",
          ),
        );
      return { detalle, monto, cantidadDevuelta };
    });
    const monto = redondear(
      seleccionadas.reduce((suma, linea) => suma + linea.monto, 0),
    );
    if (
      tipo === "NOTA_CREDITO" &&
      monto > Number(venta.total) - creditoAcumulado
    )
      throw new BadRequestException(
        "La nota de crédito supera el saldo del comprobante original.",
      );
    await resolverNotasSinResultado(venta.id);
    await validarNotaDisponible(venta.id, tipo, motivoCodigo);
    const tipoNumero = tipo === "NOTA_CREDITO" ? 3 : 4;
    const tipoSerieNota = `${tipo}_${venta.tipoComprobante}`;
    const serieNota = await this.serieActiva(tipoSerieNota).catch(
      () => origenSerie,
    );
    const fecha = fechaActualPeru();
    const [correlativo] = await db
      .insert(nubefactCorrelativos)
      .values({
        serie: serieNota,
        tipoComprobante: tipoNumero,
        ultimoNumero: 1,
      })
      .onConflictDoUpdate({
        target: [
          nubefactCorrelativos.serie,
          nubefactCorrelativos.tipoComprobante,
        ],
        set: {
          ultimoNumero: sql`${nubefactCorrelativos.ultimoNumero} + 1`,
          actualizadoEn: new Date(),
        },
      })
      .returning({ numero: nubefactCorrelativos.ultimoNumero });
    const tasa = Number(venta.tasaIgv);
    const items = seleccionadas.map(
      ({ detalle, monto: importe, cantidadDevuelta }) => {
        const cantidadItem = cantidadDevuelta ?? Number(detalle.cantidad);
        // La nota replica al comprobante que modifica: solo lleva IGV si aquel, anterior a la venta exonerada, se emitió con IGV.
        const gravada = Number(detalle.igv) > 0;
        const baseItem = gravada
          ? redondear(importe / (1 + tasa / 100))
          : importe;
        const igvItem = redondear(importe - baseItem);
        return {
          unidad_de_medida:
            detalle.unidadMedidaCodigo ||
            (detalle.tipo === "PRODUCTO" ? "NIU" : "ZZ"),
          codigo: detalle.codigoProducto || "AJUSTE",
          descripcion: detalle.descripcion,
          cantidad: cantidadItem,
          valor_unitario: Number((baseItem / cantidadItem).toFixed(10)),
          precio_unitario: Number((importe / cantidadItem).toFixed(10)),
          descuento: "",
          subtotal: baseItem,
          tipo_de_igv: gravada
            ? 1
            : detalle.afectacionIgv === "EXONERADO"
              ? 8
              : 9,
          igv: igvItem,
          total: importe,
          anticipo_regularizacion: false,
          anticipo_documento_serie: "",
          anticipo_documento_numero: "",
        };
      },
    );
    const base = redondear(
      items.reduce((suma, item) => suma + item.subtotal, 0),
    );
    const igv = redondear(items.reduce((suma, item) => suma + item.igv, 0));
    const totalGravada = redondear(
      items
        .filter((item) => item.tipo_de_igv === 1)
        .reduce((suma, item) => suma + item.subtotal, 0),
    );
    const totalExonerada = redondear(
      items
        .filter((item) => item.tipo_de_igv === 8)
        .reduce((suma, item) => suma + item.subtotal, 0),
    );
    const totalInafecta = redondear(
      items
        .filter((item) => item.tipo_de_igv === 9)
        .reduce((suma, item) => suma + item.subtotal, 0),
    );
    const tipoDocumento = venta.tipoComprobante === "FACTURA" ? 1 : 2;
    const id = randomUUID();
    const solicitud = {
      operacion: "generar_comprobante",
      tipo_de_comprobante: tipoNumero,
      serie: serieNota,
      numero: correlativo.numero,
      codigo_unico: id,
      sunat_transaction: 1,
      cliente_tipo_de_documento:
        ({ DNI: 1, RUC: 6, CE: 4, PASAPORTE: 7 } as Record<string, number>)[
          venta.clienteTipoDocumento ?? ""
        ] ?? "-",
      cliente_numero_de_documento: venta.clienteNumeroDocumento ?? "-",
      cliente_denominacion: venta.clienteNombre ?? "CLIENTES VARIOS",
      cliente_direccion: venta.clienteDireccion ?? "",
      fecha_de_emision: `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}-${fecha.slice(0, 4)}`,
      fecha_de_vencimiento: "",
      moneda: 1,
      tipo_de_cambio: "",
      porcentaje_de_igv: tasa || TASA_REFERENCIAL_NUBEFACT,
      total_gravada: totalGravada || "",
      total_inafecta: totalInafecta || "",
      total_exonerada: totalExonerada || "",
      total_igv: igv,
      total: monto,
      documento_que_se_modifica_tipo: tipoDocumento,
      documento_que_se_modifica_serie: origenSerie,
      documento_que_se_modifica_numero: origenNumero,
      tipo_de_nota_de_credito: tipo === "NOTA_CREDITO" ? motivoCodigo : "",
      tipo_de_nota_de_debito: tipo === "NOTA_DEBITO" ? motivoCodigo : "",
      enviar_automaticamente_a_la_sunat: true,
      enviar_automaticamente_al_cliente: false,
      formato_de_pdf: "A4",
      condiciones_de_pago: "",
      medio_de_pago: "",
      cancelado: true,
      observaciones: texto(datos.observacion, "La observación", 240) ?? "",
      items,
    };
    const lineasOrigen = seleccionadas.map(
      ({ detalle, monto: montoAjuste, cantidadDevuelta }) => ({
        ingresoDetalleId: detalle.id,
        montoAjuste,
        cantidad: detalle.cantidad,
        ...(cantidadDevuelta === null
          ? {}
          : { cantidadDevuelta: cantidadDevuelta.toFixed(3) }),
      }),
    );
    await registrarNotaAjuste({
      id,
      ventaId: venta.id,
      tipo,
      codigoMotivo: motivoCodigo,
      motivo,
      fecha,
      serie: serieNota,
      numero: correlativo.numero,
      subtotal: base,
      igv,
      total: monto,
      cuentaFinancieraId,
      datosNubefact: { solicitud, lineasOrigen, cuentaFinancieraId },
      usuarioId,
      detalles: seleccionadas.map(({ detalle, cantidadDevuelta }) => ({
        ingresoDetalleId: detalle.id,
        cantidad: detalle.cantidad,
        cantidadDevuelta:
          cantidadDevuelta === null ? null : cantidadDevuelta.toFixed(3),
      })),
    });
    let respuesta: Response;
    try {
      respuesta = await fetch(process.env.NUBEFACT_RUTA!.trim(), {
        method: "POST",
        headers: {
          Authorization: process.env.NUBEFACT_TOKEN!.trim(),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(solicitud),
        signal: AbortSignal.timeout(
          validarConfiguracionEntorno().timeoutNubefactMs,
        ),
      });
    } catch {
      await db
        .update(comprobantesRelacionados)
        .set({
          estado: "ERROR_NUBEFACT",
          datosNubefact: {
            solicitud,
            lineasOrigen,
            cuentaFinancieraId,
            mensaje:
              "Sin respuesta del proveedor; confirma su estado en NubeFact antes de reintentar.",
          },
        })
        .where(eq(comprobantesRelacionados.id, id));
      throw new BadRequestException(
        "No hubo respuesta de NubeFact. Revisa el estado antes de volver a emitir.",
      );
    }
    let cuerpo: Record<string, unknown>;
    try {
      const json: unknown = await respuesta.json();
      cuerpo =
        typeof json === "object" && json !== null && !Array.isArray(json)
          ? (json as Record<string, unknown>)
          : {};
    } catch {
      cuerpo = {};
    }
    const errores = cuerpo.errors;
    const hayErrores =
      typeof errores === "string"
        ? errores.trim().length > 0
        : Array.isArray(errores)
          ? errores.length > 0
          : Boolean(errores);
    const aceptada =
      respuesta.ok &&
      !hayErrores &&
      (cuerpo.aceptada_por_sunat === true ||
        (typeof cuerpo.enlace_del_pdf === "string" && !!cuerpo.enlace_del_pdf));
    await db.transaction(async (tx) => {
      await tx
        .update(comprobantesRelacionados)
        .set({
          estado: aceptada ? "EMITIDO" : "ERROR_NUBEFACT",
          datosNubefact: {
            solicitud,
            respuesta: cuerpo,
            lineasOrigen,
            cuentaFinancieraId,
          },
        })
        .where(eq(comprobantesRelacionados.id, id));
      // Nota aceptada por devolución: lo devuelto vuelve al stock en la misma transacción.
      if (aceptada && esDevolucion)
        await aplicarDevolucionStock(tx, id, usuarioId);
    });
    if (!aceptada)
      throw new BadRequestException(
        typeof errores === "string"
          ? errores
          : "NubeFact no confirmó la emisión de la nota.",
      );
    const codigoComprobante = `${serieNota}-${String(correlativo.numero).padStart(6, "0")}`;
    const archivos = await this.archivarNubeFact(
      "COMPROBANTE_RELACIONADO",
      id,
      tipo,
      codigoComprobante,
      cuerpo,
    );
    await db
      .update(comprobantesRelacionados)
      .set({
        datosNubefact: {
          solicitud,
          respuesta: cuerpo,
          lineasOrigen,
          cuentaFinancieraId,
          archivos,
        },
      })
      .where(eq(comprobantesRelacionados.id, id));
    return {
      id,
      tipoComprobante: tipo,
      codigoComprobante,
      estado: "EMITIDO",
      archivos,
    };
  }

  async estadoNubefact() {
    const ruta = process.env.NUBEFACT_RUTA?.trim() ?? "";
    let rutaValida = false;
    try {
      const url = new URL(ruta);
      rutaValida = url.protocol === "https:" && !url.username && !url.password;
    } catch {
      /* Se informa como una ruta faltante o inválida. */
    }
    const credencialesConfiguradas = Boolean(
      rutaValida && process.env.NUBEFACT_TOKEN?.trim(),
    );
    const seriesGuardadas = await this.listarSeriesConfiguradas();
    const serieBoleta =
      seriesGuardadas.find(
        (item) => item.tipoComprobante === "BOLETA" && item.activa,
      )?.serie ?? "";
    const serieFactura =
      seriesGuardadas.find(
        (item) => item.tipoComprobante === "FACTURA" && item.activa,
      )?.serie ?? "";
    const seriesConfiguradas = /^B[A-Z0-9]{3}$/.test(serieBoleta);
    const serieFacturaConfigurada = /^F[A-Z0-9]{3}$/.test(serieFactura);
    const regimenTributario = obtenerRegimenTributario();
    const facturaPermitida = regimenTributario !== "NRUS";
    return {
      regimenTributario,
      credencialesConfiguradas,
      seriesConfiguradas,
      emisionHabilitada: credencialesConfiguradas && seriesConfiguradas,
      serieFacturaConfigurada,
      emisionFacturaHabilitada:
        credencialesConfiguradas && serieFacturaConfigurada && facturaPermitida,
    };
  }

  async listarSeriesConfiguradas() {
    const [series, correlativosFiscales, correlativosInternos] =
      await Promise.all([
        db
          .select()
          .from(seriesComprobantes)
          .orderBy(
            asc(seriesComprobantes.tipoComprobante),
            asc(seriesComprobantes.serie),
          ),
        db
          .select({
            serie: nubefactCorrelativos.serie,
            tipoComprobante: nubefactCorrelativos.tipoComprobante,
            ultimoNumero: nubefactCorrelativos.ultimoNumero,
          })
          .from(nubefactCorrelativos),
        db
          .select({
            tipo: correlativosDocumentosInternos.tipo,
            ultimoNumero: correlativosDocumentosInternos.ultimoNumero,
          })
          .from(correlativosDocumentosInternos),
      ]);
    const tipoNumero: Record<string, number> = {
      FACTURA: 1,
      BOLETA: 2,
      NOTA_CREDITO_FACTURA: 3,
      NOTA_CREDITO_BOLETA: 3,
      NOTA_DEBITO_FACTURA: 4,
      NOTA_DEBITO_BOLETA: 4,
      GUIA_REMITENTE: 5,
      GUIA_TRANSPORTISTA: 6,
    };
    return series
      .filter((item) => item.tipoComprobante !== "GUIA_TRANSPORTISTA")
      .map((item) => ({
        ...item,
        ultimoNumero:
          item.tipoComprobante === "NOTA_VENTA" ||
          item.tipoComprobante === "ORDEN_SERVICIO" ||
          item.tipoComprobante === "COTIZACION"
            ? Number(
                correlativosInternos.find(
                  (correlativo) => correlativo.tipo === item.tipoComprobante,
                )?.ultimoNumero ?? 0,
              )
            : Number(
                correlativosFiscales.find(
                  (correlativo) =>
                    correlativo.serie === item.serie &&
                    correlativo.tipoComprobante ===
                      tipoNumero[item.tipoComprobante],
                )?.ultimoNumero ?? 0,
              ),
      }));
  }

  async guardarSerieConfigurada(entrada: unknown) {
    if (!entrada || typeof entrada !== "object")
      throw new BadRequestException("Datos de serie inválidos.");
    const datos = entrada as Record<string, unknown>;
    const tipo = String(datos.tipoComprobante ?? "");
    const serie = String(datos.serie ?? "")
      .trim()
      .toUpperCase();
    const ultimoNumero = Number(datos.ultimoNumero ?? 0);
    if (
      !Number.isInteger(ultimoNumero) ||
      ultimoNumero < 0 ||
      ultimoNumero > 99_999_999
    )
      throw new BadRequestException(
        "El último correlativo debe ser un entero entre 0 y 99 999 999.",
      );
    if (tipo === "GUIA_TRANSPORTISTA")
      throw new BadRequestException(
        "Solo se permite configurar la serie de guía de remisión de remitente.",
      );
    const reglas: Record<string, RegExp> = {
      BOLETA: /^B[A-Z0-9]{3}$/,
      FACTURA: /^F[A-Z0-9]{3}$/,
      NOTA_CREDITO_FACTURA: /^F[A-Z0-9]{3}$/,
      NOTA_DEBITO_FACTURA: /^F[A-Z0-9]{3}$/,
      NOTA_CREDITO_BOLETA: /^B[A-Z0-9]{3}$/,
      NOTA_DEBITO_BOLETA: /^B[A-Z0-9]{3}$/,
      GUIA_REMITENTE: /^T[A-Z0-9]{3}$/,
      NOTA_VENTA: /^[A-Z0-9]{1,4}$/,
      ORDEN_SERVICIO: /^[A-Z0-9]{1,4}$/,
      COTIZACION: /^[A-Z0-9]{1,4}$/,
    };
    if (!reglas[tipo]?.test(serie))
      throw new BadRequestException(
        "La serie no cumple el formato esperado para ese tipo de documento.",
      );
    const correlativoTipo: Record<string, number> = {
      FACTURA: 1,
      BOLETA: 2,
      NOTA_CREDITO_FACTURA: 3,
      NOTA_CREDITO_BOLETA: 3,
      NOTA_DEBITO_FACTURA: 4,
      NOTA_DEBITO_BOLETA: 4,
      GUIA_REMITENTE: 5,
      GUIA_TRANSPORTISTA: 6,
    };
    const esInterna =
      tipo === "NOTA_VENTA" ||
      tipo === "ORDEN_SERVICIO" ||
      tipo === "COTIZACION";
    return db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('magina_series_documentos'), hashtext(${tipo}))`,
      );
      const ahora = new Date();
      await tx
        .update(seriesComprobantes)
        .set({ activa: false, actualizadoEn: ahora })
        .where(
          and(
            eq(seriesComprobantes.tipoComprobante, tipo),
            eq(seriesComprobantes.activa, true),
            sql`${seriesComprobantes.serie} <> ${serie}`,
          ),
        );
      await tx
        .insert(seriesComprobantes)
        .values({ tipoComprobante: tipo, serie, activa: true })
        .onConflictDoUpdate({
          target: [
            seriesComprobantes.tipoComprobante,
            seriesComprobantes.serie,
          ],
          set: { activa: true, actualizadoEn: ahora },
        });

      const [correlativo] = esInterna
        ? await tx
            .insert(correlativosDocumentosInternos)
            .values({ tipo, ultimoNumero })
            .onConflictDoUpdate({
              target: correlativosDocumentosInternos.tipo,
              set: {
                ultimoNumero: sql`greatest(${correlativosDocumentosInternos.ultimoNumero}, ${ultimoNumero})`,
              },
            })
            .returning({
              ultimoNumero: correlativosDocumentosInternos.ultimoNumero,
            })
        : await tx
            .insert(nubefactCorrelativos)
            .values({
              serie,
              tipoComprobante: correlativoTipo[tipo],
              ultimoNumero,
            })
            .onConflictDoUpdate({
              target: [
                nubefactCorrelativos.serie,
                nubefactCorrelativos.tipoComprobante,
              ],
              set: {
                ultimoNumero: sql`greatest(${nubefactCorrelativos.ultimoNumero}, ${ultimoNumero})`,
                actualizadoEn: ahora,
              },
            })
            .returning({ ultimoNumero: nubefactCorrelativos.ultimoNumero });
      return {
        tipoComprobante: tipo,
        serie,
        activa: true,
        ultimoNumero: correlativo.ultimoNumero,
      };
    });
  }

  private async serieActiva(tipo: string) {
    const [configurada] = await db
      .select({ serie: seriesComprobantes.serie })
      .from(seriesComprobantes)
      .where(
        and(
          eq(seriesComprobantes.tipoComprobante, tipo),
          eq(seriesComprobantes.activa, true),
        ),
      )
      .limit(1);
    if (configurada?.serie) return configurada.serie;
    throw new BadRequestException(
      `Configura una serie activa para ${tipo.toLocaleLowerCase("es-PE")}.`,
    );
  }

  async obtenerNumeraciones() {
    const serieBoleta = await this.serieActiva("BOLETA").catch(() => null);
    const serieFactura = await this.serieActiva("FACTURA").catch(() => null);
    const serieNotaVenta = await this.serieActiva("NOTA_VENTA").catch(
      () => null,
    );
    const serieOrden = await this.serieActiva("ORDEN_SERVICIO").catch(
      () => null,
    );
    const serieCotizacion = await this.serieActiva("COTIZACION").catch(
      () => null,
    );
    const serieGuiaRemitente = await this.serieActiva("GUIA_REMITENTE").catch(
      () => null,
    );
    const correlativos = await db
      .select({
        serie: nubefactCorrelativos.serie,
        tipoComprobante: nubefactCorrelativos.tipoComprobante,
        ultimoNumero: nubefactCorrelativos.ultimoNumero,
      })
      .from(nubefactCorrelativos);
    let ultimoNumeroNota = 0;
    try {
      const [correlativoNota] = await db
        .select({ ultimoNumero: correlativosDocumentosInternos.ultimoNumero })
        .from(correlativosDocumentosInternos)
        .where(eq(correlativosDocumentosInternos.tipo, "NOTA_VENTA"))
        .limit(1);
      ultimoNumeroNota = Number(correlativoNota?.ultimoNumero ?? 0);
    } catch {
      const patronNota = serieNotaVenta ? `^${serieNotaVenta}-([0-9]+)$` : "^$";
      const [ultimaNota] = await db
        .select({
          ultimoNumero: sql<
            number | null
          >`max(substring(${ingresos.codigo} from ${patronNota})::integer)`,
        })
        .from(ingresos)
        .where(
          and(
            eq(ingresos.tipoComprobante, "NOTA_VENTA"),
            sql`${ingresos.codigo} ~ ${patronNota.replace("([0-9]+)", "[0-9]+")}`,
          ),
        );
      ultimoNumeroNota = Number(ultimaNota?.ultimoNumero ?? 0);
    }
    const siguiente = (serie: string | null, tipo: number) =>
      serie
        ? Number(
            correlativos.find(
              (fila) => fila.serie === serie && fila.tipoComprobante === tipo,
            )?.ultimoNumero ?? 0,
          ) + 1
        : null;
    const formato = (serie: string | null, numero: number | null) =>
      serie && numero ? `${serie}-${String(numero).padStart(6, "0")}` : null;
    const numeroBoleta = siguiente(serieBoleta, 2);
    const numeroFactura = siguiente(serieFactura, 1);
    const numeroGuiaRemitente = siguiente(serieGuiaRemitente, 5);
    const numeroNotaVenta = serieNotaVenta ? ultimoNumeroNota + 1 : null;
    const [correlativoOrden] = await db
      .select({ ultimoNumero: correlativosDocumentosInternos.ultimoNumero })
      .from(correlativosDocumentosInternos)
      .where(eq(correlativosDocumentosInternos.tipo, "ORDEN_SERVICIO"))
      .limit(1);
    const numeroOrdenServicio = serieOrden
      ? Number(correlativoOrden?.ultimoNumero ?? 0) + 1
      : null;
    const [correlativoCotizacion] = await db
      .select({ ultimoNumero: correlativosDocumentosInternos.ultimoNumero })
      .from(correlativosDocumentosInternos)
      .where(eq(correlativosDocumentosInternos.tipo, "COTIZACION"))
      .limit(1);
    const numeroCotizacion = serieCotizacion
      ? Number(correlativoCotizacion?.ultimoNumero ?? 0) + 1
      : null;
    return {
      BOLETA: {
        serie: serieBoleta,
        numero: numeroBoleta,
        codigo: formato(serieBoleta, numeroBoleta),
      },
      FACTURA: {
        serie: serieFactura,
        numero: numeroFactura,
        codigo: formato(serieFactura, numeroFactura),
      },
      GUIA_REMITENTE: {
        serie: serieGuiaRemitente,
        numero: numeroGuiaRemitente,
        codigo: formato(serieGuiaRemitente, numeroGuiaRemitente),
      },
      NOTA_VENTA: {
        serie: serieNotaVenta,
        numero: numeroNotaVenta,
        codigo:
          serieNotaVenta && numeroNotaVenta
            ? `${serieNotaVenta}-${String(numeroNotaVenta).padStart(6, "0")}`
            : null,
      },
      ORDEN_SERVICIO: {
        serie: serieOrden,
        numero: numeroOrdenServicio,
        codigo:
          serieOrden && numeroOrdenServicio
            ? `${serieOrden}-${String(numeroOrdenServicio).padStart(6, "0")}`
            : null,
      },
      COTIZACION: {
        serie: serieCotizacion,
        numero: numeroCotizacion,
        codigo:
          serieCotizacion && numeroCotizacion
            ? `${serieCotizacion}-${String(numeroCotizacion).padStart(6, "0")}`
            : null,
        aplicaIgv: false,
      },
    };
  }

  private async recuperarPorIdempotencia(
    clave: string,
    huella: string,
  ): Promise<any | null> {
    const [venta] = await db
      .select()
      .from(ingresos)
      .where(eq(ingresos.claveIdempotencia, clave))
      .limit(1);
    if (!venta) return null;
    if (venta.huellaSolicitud !== huella)
      throw new ConflictException(
        "La clave de esta solicitud ya se usó con otros datos.",
      );
    const detalles = await db
      .select()
      .from(ingresosDetalle)
      .where(eq(ingresosDetalle.ingresoId, venta.id));
    const nubefact =
      venta.datosNubefact &&
      typeof venta.datosNubefact === "object" &&
      "estado" in venta.datosNubefact
        ? venta.datosNubefact
        : null;
    return { ...venta, detalles, nubefact };
  }

  private async emitirComprobante(
    ventaEntrada: {
      id: string;
      tipoComprobante: "BOLETA" | "FACTURA";
      fecha: string;
      clienteTipoDocumento: string | null;
      clienteNumeroDocumento: string | null;
      clienteNombre: string | null;
      clienteDireccion: string | null;
      clienteCorreo?: string | null;
      medioPago: string;
      condicionPago: "CONTADO" | "CREDITO";
      fechaVencimientoPago: string | null;
      cuotasPago: { cuota: number; fechaDePago: string; importe: string }[];
      observacion: string | null;
      total: string;
      igv: string;
      tasaIgv: string;
    },
    detallesEntrada: (typeof ingresosDetalle.$inferSelect)[],
    reintento?: {
      datosAnteriores: Record<string, unknown>;
      codigoUnico: string;
    },
  ) {
    // Una venta registrada antes con IGV (p. ej. un reintento de emisión) también se emite exonerada; el total cobrado no cambia.
    const detalles = detallesEntrada.map((detalle) => ({
      ...detalle,
      subtotal: detalle.total,
      igv: "0.00",
      afectacionIgv: AFECTACION_VENTA,
      afectoIgv: false,
    }));
    const venta = {
      ...ventaEntrada,
      subtotal: ventaEntrada.total,
      igv: "0.00",
      tasaIgv: "0.00",
    };
    const estado = await this.estadoNubefact();
    const esFactura = venta.tipoComprobante === "FACTURA";
    if (
      esFactura ? !estado.emisionFacturaHabilitada : !estado.emisionHabilitada
    )
      throw new BadRequestException(
        `Configura en el servidor la ruta, las credenciales y la serie de ${esFactura ? "facturas" : "boletas"} de NubeFact antes de emitir.`,
      );
    const tipoNumero = esFactura ? 1 : 2;
    const serie = await this.serieActiva(esFactura ? "FACTURA" : "BOLETA");
    const [correlativo] = await db
      .insert(nubefactCorrelativos)
      .values({ serie, tipoComprobante: tipoNumero, ultimoNumero: 1 })
      .onConflictDoUpdate({
        target: [
          nubefactCorrelativos.serie,
          nubefactCorrelativos.tipoComprobante,
        ],
        set: {
          ultimoNumero: sql`${nubefactCorrelativos.ultimoNumero} + 1`,
          actualizadoEn: new Date(),
        },
      })
      .returning({ numero: nubefactCorrelativos.ultimoNumero });
    const redondearCentimos = (n: number) =>
      Math.round((n + Number.EPSILON) * 100) / 100;
    const items = detalles.map((detalle) => {
      const cantidad = Number(detalle.cantidad);
      const precioBrutoUnitario = Number(detalle.precioUnitario);
      const descuento = Number(detalle.descuento);
      return {
        unidad_de_medida:
          detalle.unidadMedidaCodigo ||
          (detalle.tipo === "PRODUCTO" ? "NIU" : "ZZ"),
        codigo: detalle.codigoProducto || "SERVICIO",
        descripcion: detalle.descripcion,
        cantidad,
        valor_unitario: Number(precioBrutoUnitario.toFixed(10)),
        precio_unitario: Number(precioBrutoUnitario.toFixed(10)),
        descuento: descuento || "",
        subtotal: Number(detalle.subtotal),
        tipo_de_igv: 8,
        igv: 0,
        total: Number(detalle.total),
        anticipo_regularizacion: false,
        anticipo_documento_serie: "",
        anticipo_documento_numero: "",
      };
    });
    const totalExonerada = redondearCentimos(
      detalles.reduce((suma, detalle) => suma + Number(detalle.subtotal), 0),
    );
    const totalDescuento = redondearCentimos(
      items.reduce(
        (s, item) =>
          s + (typeof item.descuento === "number" ? item.descuento : 0),
        0,
      ),
    );
    const codigoDocumento = (
      { DNI: 1, RUC: 6, CE: 4, PASAPORTE: 7 } as Record<string, number>
    )[venta.clienteTipoDocumento ?? ""];
    const fecha = `${venta.fecha.slice(8, 10)}-${venta.fecha.slice(5, 7)}-${venta.fecha.slice(0, 4)}`;
    const fechaVencimiento = venta.fechaVencimientoPago
      ? `${venta.fechaVencimientoPago.slice(8, 10)}-${venta.fechaVencimientoPago.slice(5, 7)}-${venta.fechaVencimientoPago.slice(0, 4)}`
      : "";
    const trama = {
      operacion: "generar_comprobante",
      tipo_de_comprobante: tipoNumero,
      serie,
      numero: correlativo.numero,
      sunat_transaction: 1,
      cliente_tipo_de_documento: codigoDocumento ?? "-",
      cliente_numero_de_documento: venta.clienteNumeroDocumento ?? "-",
      cliente_denominacion: venta.clienteNombre ?? "CLIENTES VARIOS",
      cliente_direccion: venta.clienteDireccion ?? "",
      fecha_de_emision: fecha,
      fecha_de_vencimiento: fechaVencimiento,
      moneda: 1,
      tipo_de_cambio: "",
      porcentaje_de_igv: TASA_REFERENCIAL_NUBEFACT,
      descuento_global: "",
      total_descuento: totalDescuento || "",
      total_anticipo: "",
      total_gravada: "",
      total_inafecta: "",
      total_exonerada: totalExonerada || "",
      total_igv: 0,
      total_gratuita: "",
      total_otros_cargos: "",

      observaciones: venta.observacion ?? "",
      codigo_unico:
        reintento?.codigoUnico ?? venta.id.replaceAll("-", "").slice(0, 20),
      enviar_automaticamente_a_la_sunat: true,
      enviar_automaticamente_al_cliente: false,
      ...(esFactura &&
      venta.clienteCorreo &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(venta.clienteCorreo)
        ? { cliente_email: venta.clienteCorreo }
        : {}),
      condiciones_de_pago:
        venta.condicionPago === "CREDITO"
          ? `CRÉDITO CON VENCIMIENTO ${fechaVencimiento}`
          : "",
      medio_de_pago:
        venta.condicionPago === "CREDITO"
          ? ""
          : ((
              {
                EFECTIVO: "Efectivo",
                TARJETA: "Tarjeta",
                TRANSFERENCIA: "Transferencia bancaria",
                BILLETERA_DIGITAL: "Billetera digital",
                OTRO: "Otro",
              } as Record<string, string>
            )[venta.medioPago] ?? venta.medioPago),
      cancelado: venta.condicionPago === "CONTADO",
      formato_de_pdf: "A4",
      items,
      guias: [],
      venta_al_credito:
        venta.condicionPago === "CREDITO"
          ? venta.cuotasPago.map((cuota) => ({
              cuota: cuota.cuota,
              fecha_de_pago: `${cuota.fechaDePago.slice(8, 10)}-${cuota.fechaDePago.slice(5, 7)}-${cuota.fechaDePago.slice(0, 4)}`,
              importe: Number(cuota.importe),
            }))
          : [],
    };
    const total = Number(venta.total);
    const solicitud = { ...trama, total };
    const datosAnteriores = reintento?.datosAnteriores;
    const historialExistente = Array.isArray(
      datosAnteriores?.historialEmisiones,
    )
      ? datosAnteriores.historialEmisiones
      : [];
    const solicitudAnterior =
      datosAnteriores?.solicitud &&
      typeof datosAnteriores.solicitud === "object"
        ? (datosAnteriores.solicitud as Record<string, unknown>)
        : null;
    const consultaComprobanteAnterior =
      datosAnteriores?.consultaComprobante &&
      typeof datosAnteriores.consultaComprobante === "object"
        ? (datosAnteriores.consultaComprobante as Record<string, unknown>)
        : {};
    const respuestaConsultadaAnterior =
      consultaComprobanteAnterior.respuesta &&
      typeof consultaComprobanteAnterior.respuesta === "object"
        ? (consultaComprobanteAnterior.respuesta as Record<string, unknown>)
        : null;
    const respuestaAnterior =
      respuestaConsultadaAnterior ??
      (datosAnteriores?.respuesta &&
      typeof datosAnteriores.respuesta === "object"
        ? (datosAnteriores.respuesta as Record<string, unknown>)
        : {});
    const estadoAnterior = datosAnteriores
      ? analizarEstadoComprobante(
          "ERROR_NUBEFACT",
          datosAnteriores,
          respuestaAnterior,
        )
      : null;
    const historialEmisiones =
      reintento && solicitudAnterior
        ? [
            ...historialExistente,
            {
              codigoComprobante: `${String(solicitudAnterior.serie ?? "")}-${String(solicitudAnterior.numero ?? "")}`,
              estadoProveedor:
                estadoAnterior?.estadoProveedor ?? "RECHAZADO_SUNAT",
              detalleProveedor: estadoAnterior?.detalleProveedor ?? null,
              respuestaHttp: datosAnteriores?.respuestaHttp ?? null,
              solicitud: solicitudAnterior,
              respuesta: respuestaAnterior,
              respuestaInicial: datosAnteriores?.respuesta ?? null,
              consultaComprobante: Object.keys(consultaComprobanteAnterior)
                .length
                ? consultaComprobanteAnterior
                : null,
              reintentadoEn: new Date().toISOString(),
            },
          ]
        : historialExistente;
    const metadatosHistorial = historialEmisiones.length
      ? { historialEmisiones }
      : {};
    await db.transaction(async (tx) => {
      await tx
        .update(ingresos)
        .set({
          estado: "NUBEFACT_PENDIENTE",
          subtotal: venta.subtotal,
          igv: venta.igv,
          tasaIgv: venta.tasaIgv,
          datosNubefact: {
            ...metadatosHistorial,
            serie,
            numero: correlativo.numero,
            solicitud,
          },
        })
        .where(eq(ingresos.id, venta.id));
      await tx
        .update(ingresosDetalle)
        .set({
          subtotal: sql`${ingresosDetalle.total}`,
          igv: "0.00",
          afectacionIgv: AFECTACION_VENTA,
          afectoIgv: false,
        })
        .where(eq(ingresosDetalle.ingresoId, venta.id));
    });
    let respuesta: { ok: boolean; status: number };
    let cuerpo: Record<string, unknown>;
    try {
      const enviada = await enviarANubefact(solicitud);
      respuesta = enviada;
      cuerpo = enviada.cuerpo ?? {
        error: "La respuesta de NubeFact no contenía JSON válido.",
      };
    } catch {
      const resultado = {
        ...metadatosHistorial,
        estado: "ERROR",
        serie,
        numero: correlativo.numero,
        solicitud,
        mensaje:
          "No hubo respuesta del proveedor. Verifica el estado del comprobante en NubeFact antes de volver a emitir.",
      };
      await db
        .update(ingresos)
        .set({ estado: "NUBEFACT_PENDIENTE", datosNubefact: resultado })
        .where(eq(ingresos.id, venta.id));
      return { ...resultado, estado: "PENDIENTE" };
    }
    // NubeFact puede responder antes de que SUNAT termine: unas consultas rápidas resuelven el caso común sin que el usuario espere ni consulte a mano.
    if (respuesta.ok && emisionPendienteDeConfirmacion(cuerpo)) {
      const definitiva = await consultarEmisionInmediata({
        tipoComprobante: venta.tipoComprobante,
        serie,
        numero: correlativo.numero,
        esperasMs: validarConfiguracionEntorno().esperasConsultaInmediataMs,
      });
      if (definitiva) cuerpo = definitiva;
    }
    const errores = cuerpo.errors;
    const hayErrores =
      typeof errores === "string"
        ? errores.trim().length > 0
        : Array.isArray(errores)
          ? errores.length > 0
          : typeof errores === "object" && errores !== null
            ? Object.keys(errores).length > 0
            : Boolean(errores);
    const tienePdf =
      typeof cuerpo.enlace_del_pdf === "string" &&
      cuerpo.enlace_del_pdf.length > 0;
    const rechazado =
      cuerpo.aceptada_por_sunat === false ||
      (cuerpo.aceptada_por_sunat !== true &&
        (!respuesta.ok || hayErrores || !tienePdf));
    const datosNubefact = {
      ...metadatosHistorial,
      solicitud,
      respuesta: cuerpo,
      respuestaHttp: respuesta.status,
    };
    await db
      .update(ingresos)
      .set({ estado: rechazado ? "ERROR_NUBEFACT" : "EMITIDO", datosNubefact })
      .where(eq(ingresos.id, venta.id));
    const archivos = rechazado
      ? null
      : await this.archivarNubeFact(
          "INGRESO",
          venta.id,
          venta.tipoComprobante,
          `${serie}-${String(correlativo.numero).padStart(6, "0")}`,
          cuerpo,
        );
    if (archivos)
      await db
        .update(ingresos)
        .set({ datosNubefact: { ...datosNubefact, archivos } })
        .where(eq(ingresos.id, venta.id));
    const mensajeProveedor = [
      cuerpo.sunat_description,
      cuerpo.sunat_note,
      cuerpo.sunat_responsecode,
      cuerpo.sunat_soap_error,
      cuerpo.errors,
      cuerpo.error,
      cuerpo.mensaje,
      cuerpo.message,
    ]
      .flatMap((valor) =>
        typeof valor === "string"
          ? [valor.trim()]
          : Array.isArray(valor)
            ? valor.filter((item): item is string => typeof item === "string")
            : [],
      )
      .filter(Boolean)
      .join(" ");
    const analisisFinal = analizarEstadoComprobante(
      rechazado ? "ERROR_NUBEFACT" : "EMITIDO",
      datosNubefact,
      cuerpo,
    );
    const detalleProveedor = analisisFinal.detalleProveedor;
    const pendienteDeConfirmacion =
      rechazado && analisisFinal.estadoProveedor === "PENDIENTE_CONFIRMACION";
    const enlacePdf =
      archivos?.guardados.find((archivo) => archivo.tipo === "PDF")?.ruta ??
      cuerpo.enlace_del_pdf;
    return {
      estado: pendienteDeConfirmacion
        ? "PENDIENTE"
        : rechazado
          ? "ERROR"
          : "EMITIDO",
      serie,
      numero: correlativo.numero,
      codigo: `${serie}-${String(correlativo.numero).padStart(6, "0")}`,
      ...(rechazado
        ? {
            mensaje:
              detalleProveedor ||
              mensajeProveedor ||
              (!respuesta.ok
                ? `NubeFact respondió con estado HTTP ${respuesta.status}.`
                : "NubeFact no confirmó la emisión del comprobante."),
          }
        : { enlace: cuerpo.enlace, enlacePdf, archivos }),
    };
  }

  /**
   * Cuotas pendientes de las ventas al crédito. Lo cobrado y las notas de crédito cubren primero las cuotas más antiguas,
   * así que el saldo de la venta se reparte desde la última cuota hacia atrás.
   */
  async listarCuotasPorCobrar(filtros: { estado?: string; busqueda?: string }) {
    const estado = filtros.estado ?? "VENCIDAS";
    if (!["VENCIDAS", "POR_VENCER", "TODAS"].includes(estado))
      throw new BadRequestException("Selecciona un estado de cuota válido.");
    const busqueda = texto(filtros.busqueda, "La búsqueda", 120);
    const coincidencia = `%${busqueda ?? ""}%`;
    const pagosPorVenta = db
      .select({
        ingresoId: ingresosPagos.ingresoId,
        importeAplicado:
          sql<string>`coalesce(sum(${ingresosPagos.importeAplicado}), 0)::numeric(14,2)`.as(
            "importe_aplicado",
          ),
      })
      .from(ingresosPagos)
      .groupBy(ingresosPagos.ingresoId)
      .as("pagos_por_venta");
    const saldoPendiente = sql<string>`greatest(${ingresos.total} - ${creditoAplicadoASaldo()} - coalesce(${pagosPorVenta.importeAplicado}, 0), 0)::numeric(14,2)::text`;
    const filas = await db
      .select({
        id: ingresos.id,
        codigo: ingresos.codigo,
        fecha: ingresos.fecha,
        tipoComprobante: ingresos.tipoComprobante,
        clienteNombre: ingresos.clienteNombre,
        clienteNumeroDocumento: ingresos.clienteNumeroDocumento,
        clienteTelefono: clientes.telefono,
        total: ingresos.total,
        cuotasPago: ingresos.cuotasPago,
        saldoPendiente,
        datosNubefact: ingresos.datosNubefact,
      })
      .from(ingresos)
      .leftJoin(pagosPorVenta, eq(pagosPorVenta.ingresoId, ingresos.id))
      .leftJoin(clientes, eq(clientes.personaId, ingresos.clienteId))
      .where(
        and(
          inArray(ingresos.tipoComprobante, ["BOLETA", "FACTURA"]),
          eq(ingresos.condicionPago, "CREDITO"),
          eq(ingresos.estado, "EMITIDO"),
          sql`${ingresos.datosNubefact}->'anulacion'->>'estado' IS DISTINCT FROM 'ANULADO'`,
          sql`${saldoPendiente}::numeric > 0`,
          busqueda
            ? or(
                ilike(ingresos.codigo, coincidencia),
                ilike(ingresos.clienteNombre, coincidencia),
                ilike(ingresos.clienteNumeroDocumento, coincidencia),
              )
            : undefined,
        ),
      );
    const hoy = fechaActualPeru();
    const cuotas = filas
      .flatMap((fila) => {
        const solicitud = (
          fila.datosNubefact as {
            solicitud?: { serie?: unknown; numero?: unknown };
          } | null
        )?.solicitud;
        const codigoComprobante =
          typeof solicitud?.serie === "string" && Number(solicitud.numero)
            ? `${solicitud.serie}-${String(Number(solicitud.numero)).padStart(6, "0")}`
            : fila.codigo;
        let porRepartir = Number(fila.saldoPendiente);
        const pendientes: {
          cuota: number;
          fechaDePago: string;
          importe: string;
          pendiente: string;
        }[] = [];
        for (const cuota of [...fila.cuotasPago].reverse()) {
          if (porRepartir <= 0) break;
          const pendiente = Math.min(Number(cuota.importe), porRepartir);
          porRepartir = redondear(porRepartir - pendiente);
          pendientes.unshift({ ...cuota, pendiente: pendiente.toFixed(2) });
        }
        return pendientes.map((cuota) => ({
          ingresoId: fila.id,
          codigoComprobante,
          tipoComprobante: fila.tipoComprobante,
          fechaEmision: fila.fecha,
          clienteNombre: fila.clienteNombre,
          clienteNumeroDocumento: fila.clienteNumeroDocumento,
          clienteTelefono: fila.clienteTelefono,
          totalVenta: fila.total,
          saldoVenta: fila.saldoPendiente,
          cuota: cuota.cuota,
          totalCuotas: fila.cuotasPago.length,
          fechaVencimiento: cuota.fechaDePago,
          importeCuota: cuota.importe,
          pendiente: cuota.pendiente,
          diasVencida:
            cuota.fechaDePago < hoy
              ? diasEntreFechas(cuota.fechaDePago, hoy)
              : 0,
        }));
      })
      .sort(
        (a, b) =>
          a.fechaVencimiento.localeCompare(b.fechaVencimiento) ||
          a.codigoComprobante.localeCompare(b.codigoComprobante),
      );
    const vencidas = cuotas.filter((cuota) => cuota.diasVencida > 0);
    const porVencer = cuotas.filter((cuota) => cuota.diasVencida === 0);
    const suma = (lista: typeof cuotas) =>
      redondear(
        lista.reduce((total, cuota) => total + Number(cuota.pendiente), 0),
      ).toFixed(2);
    return {
      items:
        estado === "VENCIDAS"
          ? vencidas
          : estado === "POR_VENCER"
            ? porVencer
            : cuotas,
      conteos: {
        VENCIDAS: vencidas.length,
        POR_VENCER: porVencer.length,
        TODAS: cuotas.length,
      },
      totales: {
        VENCIDAS: suma(vencidas),
        POR_VENCER: suma(porVencer),
        TODAS: suma(cuotas),
      },
    };
  }

  async listarPagos(ingresoIdEntrada: string) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    const filas = await db
      .select({
        id: ingresosPagos.id,
        ingresoId: ingresosPagos.ingresoId,
        fechaPago: ingresosPagos.fechaPago,
        importeAplicado: ingresosPagos.importeAplicado,
        medioPago: ingresosPagos.medioPago,
        cuentaFinancieraId: ingresosPagos.cuentaFinancieraId,
        cuentaFinancieraNombre: cuentasFinancieras.nombre,
        referenciaPago: ingresosPagos.referenciaPago,
        observacion: ingresosPagos.observacion,
        usuarioId: ingresosPagos.usuarioId,
        creadoEn: ingresosPagos.creadoEn,
      })
      .from(ingresosPagos)
      .leftJoin(
        cuentasFinancieras,
        eq(ingresosPagos.cuentaFinancieraId, cuentasFinancieras.id),
      )
      .where(eq(ingresosPagos.ingresoId, ingresoIdEntrada))
      .orderBy(asc(ingresosPagos.fechaPago), asc(ingresosPagos.creadoEn));
    const [suma] = await db
      .select({
        importeAplicado: sql<string>`coalesce(sum(${ingresosPagos.importeAplicado}), 0)::numeric(14,2)`,
      })
      .from(ingresosPagos)
      .where(eq(ingresosPagos.ingresoId, ingresoIdEntrada));
    const [venta] = await db
      .select({
        total: ingresos.total,
        estado: ingresos.estado,
        credito: creditoAplicadoASaldo(),
      })
      .from(ingresos)
      .where(eq(ingresos.id, ingresoIdEntrada))
      .limit(1);
    if (!venta) throw new NotFoundException("No se encontró el comprobante.");
    // Una venta anulada devuelve sus cobros: no cuentan como cobrado ni dejan saldo por cobrar.
    const anulada = venta.estado === "ANULADO";
    const aplicado = anulada ? 0 : Number(suma?.importeAplicado ?? 0);
    return {
      items: filas,
      anulada,
      importeAplicadoTotal: aplicado.toFixed(2),
      saldoPendiente: anulada
        ? "0.00"
        : Math.max(
            0,
            redondear(Number(venta.total) - Number(venta.credito) - aplicado),
          ).toFixed(2),
    };
  }
  async registrarPago(
    ingresoIdEntrada: string,
    valor: unknown,
    usuarioId: string,
  ) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    if (typeof valor !== "object" || valor === null || Array.isArray(valor))
      throw new BadRequestException("Los datos del pago no son válidos.");
    const datos = valor as Record<string, unknown>;
    const claveIdempotencia = texto(
      datos.idempotencyKey,
      "La clave de pago",
      36,
      true,
    )!;
    if (!uuidValido(claveIdempotencia))
      throw new BadRequestException("La clave de pago no es válida.");
    const fechaPago = texto(datos.fechaPago, "La fecha del pago", 10, true)!;
    validarFecha(fechaPago, "La fecha del pago");
    const importeAplicado = numero(
      datos.importeAplicado,
      "El importe aplicado",
      2,
      0.01,
    );
    const medioPago = texto(datos.medioPago, "El medio de pago", 30, true)!;
    if (!(mediosPago as readonly string[]).includes(medioPago))
      throw new BadRequestException("Selecciona un medio de pago válido.");
    const cuentaFinancieraId = await validarCuentaFinanciera(
      datos.cuentaFinancieraId,
      medioPago,
      true,
    );
    const referenciaPago = texto(
      datos.referenciaPago,
      "La referencia del pago",
      120,
    );
    const observacion = texto(
      datos.observacion,
      "La observación del pago",
      500,
    );
    return db.transaction(async (tx) => {
      const [previo] = await tx
        .select({
          id: ingresosPagos.id,
          ingresoId: ingresosPagos.ingresoId,
          fechaPago: ingresosPagos.fechaPago,
          importeAplicado: ingresosPagos.importeAplicado,
          medioPago: ingresosPagos.medioPago,
          cuentaFinancieraId: ingresosPagos.cuentaFinancieraId,
          referenciaPago: ingresosPagos.referenciaPago,
          observacion: ingresosPagos.observacion,
          usuarioId: ingresosPagos.usuarioId,
          creadoEn: ingresosPagos.creadoEn,
        })
        .from(ingresosPagos)
        .where(eq(ingresosPagos.claveIdempotencia, claveIdempotencia))
        .limit(1);
      if (previo) {
        if (previo.ingresoId !== ingresoIdEntrada)
          throw new ConflictException(
            "La clave de pago ya fue usada para otro comprobante.",
          );
        return previo;
      }
      const [ingreso] = await tx
        .select()
        .from(ingresos)
        .where(eq(ingresos.id, ingresoIdEntrada))
        .for("update")
        .limit(1);
      if (!ingreso)
        throw new NotFoundException("No se encontró el comprobante.");
      if (
        !(
          ingreso.tipoComprobante === "BOLETA" ||
          ingreso.tipoComprobante === "FACTURA"
        ) ||
        ingreso.estado !== "EMITIDO"
      )
        throw new BadRequestException(
          "Registra cobros únicamente para comprobantes emitidos.",
        );
      if (bajaPendiente(ingreso.datosNubefact))
        throw new ConflictException(
          "La baja de este comprobante está pendiente de respuesta de SUNAT. Consulta su resultado antes de registrar cobros.",
        );
      const [notaDudosa] = await tx
        .select({ id: comprobantesRelacionados.id })
        .from(comprobantesRelacionados)
        .where(
          and(
            eq(comprobantesRelacionados.ingresoOrigenId, ingreso.id),
            eq(comprobantesRelacionados.tipoComprobante, "NOTA_CREDITO"),
            notaSinResultado,
          ),
        )
        .limit(1);
      if (notaDudosa)
        throw new ConflictException(
          "Hay una nota de crédito sin resultado confirmado. Consulta su estado antes de registrar cobros.",
        );
      const [creditoVenta] = await tx
        .select({ credito: creditoAplicadoASaldo(ingreso.id) })
        .from(ingresos)
        .where(eq(ingresos.id, ingreso.id))
        .limit(1);
      const [ultimoPago] = await tx
        .select({ fecha: sql<string>`max(${ingresosPagos.fechaPago})` })
        .from(ingresosPagos)
        .where(eq(ingresosPagos.ingresoId, ingresoIdEntrada));
      if (ultimoPago?.fecha && fechaPago < ultimoPago.fecha)
        throw new BadRequestException(
          "Registra los pagos en orden cronológico. Ya existe un pago hasta " +
            ultimoPago.fecha +
            ".",
        );
      const [sumaPagos] = await tx
        .select({
          total: sql<string>`coalesce(sum(${ingresosPagos.importeAplicado}), 0)::numeric(14,2)`,
        })
        .from(ingresosPagos)
        .where(eq(ingresosPagos.ingresoId, ingresoIdEntrada));
      const importeAplicadoPrevio = Number(sumaPagos?.total ?? 0);
      const inicialPendiente = Math.max(
        0,
        redondear(Number(ingreso.importePagoInicial) - importeAplicadoPrevio),
      );
      if (inicialPendiente > 0) {
        if (importeAplicadoPrevio > 0)
          throw new ConflictException(
            "Concilia el pago inicial existente antes de registrar otro cobro.",
          );
        if (Math.abs(importeAplicado - inicialPendiente) > 0.01)
          throw new BadRequestException(
            "El primer cobro debe coincidir con la inicial declarada de S/ " +
              inicialPendiente.toFixed(2) +
              ".",
          );
        if (fechaPago !== ingreso.fecha)
          throw new BadRequestException(
            "La inicial declarada debe registrarse con la fecha de emisión " +
              ingreso.fecha +
              ".",
          );
      }
      const saldo = Math.max(
        0,
        redondear(
          Number(ingreso.total) -
            Number(creditoVenta?.credito ?? 0) -
            importeAplicadoPrevio,
        ),
      );
      if (importeAplicado > saldo)
        throw new BadRequestException(
          "El importe supera el saldo pendiente de " + saldo.toFixed(2) + ".",
        );
      if (
        ingreso.condicionPago === "CONTADO" &&
        Math.round(importeAplicado * 100) !== Math.round(saldo * 100)
      )
        throw new BadRequestException(
          `La venta al contado debe cancelarse por el saldo completo de S/ ${saldo.toFixed(2)} en una sola operación.`,
        );
      const [pago] = await tx
        .insert(ingresosPagos)
        .values({
          ingresoId: ingresoIdEntrada,
          fechaPago,
          importeAplicado: importeAplicado.toFixed(2),
          esPagoInicial: inicialPendiente > 0,
          importeRecibido: importeAplicado.toFixed(2),
          medioPago,
          cuentaFinancieraId,
          referenciaPago,
          observacion,
          usuarioId,
          claveIdempotencia,
        })
        .returning({
          id: ingresosPagos.id,
          ingresoId: ingresosPagos.ingresoId,
          fechaPago: ingresosPagos.fechaPago,
          importeAplicado: ingresosPagos.importeAplicado,
          medioPago: ingresosPagos.medioPago,
          cuentaFinancieraId: ingresosPagos.cuentaFinancieraId,
          referenciaPago: ingresosPagos.referenciaPago,
          observacion: ingresosPagos.observacion,
          usuarioId: ingresosPagos.usuarioId,
          creadoEn: ingresosPagos.creadoEn,
        });
      return pago;
    });
  }

  /**
   * Cobro de una venta repartido en varias cuentas (p. ej., parte en caja y parte por transferencia), en una sola transacción.
   * Cada cuenta aparece una sola vez; solo el efectivo puede recibir más de lo aplicado (la diferencia es el vuelto).
   */
  async registrarCobroDividido(
    ingresoIdEntrada: string,
    valor: unknown,
    usuarioId: string,
  ) {
    if (!uuidValido(ingresoIdEntrada))
      throw new BadRequestException("El comprobante no es válido.");
    if (typeof valor !== "object" || valor === null || Array.isArray(valor))
      throw new BadRequestException("Los datos del cobro no son válidos.");
    const datos = valor as Record<string, unknown>;
    const claveIdempotencia = texto(
      datos.idempotencyKey,
      "La clave del cobro",
      36,
      true,
    )!;
    if (!uuidValido(claveIdempotencia))
      throw new BadRequestException("La clave del cobro no es válida.");
    const fechaPago = texto(datos.fechaPago, "La fecha del cobro", 10, true)!;
    validarFecha(fechaPago, "La fecha del cobro");
    if (
      !Array.isArray(datos.partes) ||
      datos.partes.length < 1 ||
      datos.partes.length > 8
    )
      throw new BadRequestException(
        "Indica entre una y ocho cuentas para el cobro.",
      );
    const partes: {
      medioPago: string;
      cuentaFinancieraId: string;
      importeAplicado: number;
      importeRecibido: number;
      claveIdempotencia: string;
    }[] = [];
    for (const [indice, entrada] of datos.partes.entries()) {
      if (
        typeof entrada !== "object" ||
        entrada === null ||
        Array.isArray(entrada)
      )
        throw new BadRequestException("Los datos del cobro no son válidos.");
      const parte = entrada as Record<string, unknown>;
      const medioPago = texto(parte.medioPago, "El medio de pago", 30, true)!;
      if (!(mediosPago as readonly string[]).includes(medioPago))
        throw new BadRequestException("Selecciona un medio de pago válido.");
      const cuentaFinancieraId = (await validarCuentaFinanciera(
        parte.cuentaFinancieraId,
        medioPago,
        true,
      ))!;
      const importeAplicado = numero(
        parte.importeAplicado,
        "El importe aplicado",
        2,
        0.01,
      );
      const importeRecibido =
        parte.importeRecibido === undefined ||
        parte.importeRecibido === null ||
        parte.importeRecibido === ""
          ? importeAplicado
          : numero(parte.importeRecibido, "El importe recibido", 2, 0);
      if (importeRecibido < importeAplicado)
        throw new BadRequestException(
          "El importe recibido no puede ser menor que el aplicado.",
        );
      if (importeRecibido > importeAplicado && medioPago !== "EFECTIVO")
        throw new BadRequestException(
          "Solo el efectivo puede recibir más del importe para dar vuelto.",
        );
      if (partes.some((otra) => otra.cuentaFinancieraId === cuentaFinancieraId))
        throw new BadRequestException(
          "No repitas la misma cuenta en el cobro.",
        );
      const clave = createHash("sha1")
        .update(`${claveIdempotencia}:${indice}`)
        .digest("hex")
        .replace(
          /^(........)(....)(...)(...)(............).*$/,
          "$1-$2-5$3-a$4-$5",
        );
      partes.push({
        medioPago,
        cuentaFinancieraId,
        importeAplicado,
        importeRecibido,
        claveIdempotencia: clave,
      });
    }
    const totalCobro = redondear(
      partes.reduce((suma, parte) => suma + parte.importeAplicado, 0),
    );
    const columnas = {
      id: ingresosPagos.id,
      ingresoId: ingresosPagos.ingresoId,
      fechaPago: ingresosPagos.fechaPago,
      importeAplicado: ingresosPagos.importeAplicado,
      importeRecibido: ingresosPagos.importeRecibido,
      medioPago: ingresosPagos.medioPago,
      cuentaFinancieraId: ingresosPagos.cuentaFinancieraId,
      creadoEn: ingresosPagos.creadoEn,
    };
    return db.transaction(async (tx) => {
      const previos = await tx
        .select(columnas)
        .from(ingresosPagos)
        .where(
          inArray(
            ingresosPagos.claveIdempotencia,
            partes.map((parte) => parte.claveIdempotencia),
          ),
        );
      if (previos.length) {
        if (previos.some((previo) => previo.ingresoId !== ingresoIdEntrada))
          throw new ConflictException(
            "La clave del cobro ya fue usada para otro comprobante.",
          );
        return previos;
      }
      const [ingreso] = await tx
        .select()
        .from(ingresos)
        .where(eq(ingresos.id, ingresoIdEntrada))
        .for("update")
        .limit(1);
      if (!ingreso)
        throw new NotFoundException("No se encontró el comprobante.");
      if (
        !(
          ingreso.tipoComprobante === "BOLETA" ||
          ingreso.tipoComprobante === "FACTURA"
        ) ||
        ingreso.estado !== "EMITIDO"
      )
        throw new BadRequestException(
          "Registra cobros únicamente para comprobantes emitidos.",
        );
      if (bajaPendiente(ingreso.datosNubefact))
        throw new ConflictException(
          "La baja de este comprobante está pendiente de respuesta de SUNAT. Consulta su resultado antes de registrar cobros.",
        );
      const [notaDudosa] = await tx
        .select({ id: comprobantesRelacionados.id })
        .from(comprobantesRelacionados)
        .where(
          and(
            eq(comprobantesRelacionados.ingresoOrigenId, ingreso.id),
            eq(comprobantesRelacionados.tipoComprobante, "NOTA_CREDITO"),
            notaSinResultado,
          ),
        )
        .limit(1);
      if (notaDudosa)
        throw new ConflictException(
          "Hay una nota de crédito sin resultado confirmado. Consulta su estado antes de registrar cobros.",
        );
      const [creditoVenta] = await tx
        .select({ credito: creditoAplicadoASaldo(ingreso.id) })
        .from(ingresos)
        .where(eq(ingresos.id, ingreso.id))
        .limit(1);
      const [ultimoPago] = await tx
        .select({ fecha: sql<string>`max(${ingresosPagos.fechaPago})` })
        .from(ingresosPagos)
        .where(eq(ingresosPagos.ingresoId, ingresoIdEntrada));
      if (ultimoPago?.fecha && fechaPago < ultimoPago.fecha)
        throw new BadRequestException(
          "Registra los pagos en orden cronológico. Ya existe un pago hasta " +
            ultimoPago.fecha +
            ".",
        );
      const [sumaPagos] = await tx
        .select({
          total: sql<string>`coalesce(sum(${ingresosPagos.importeAplicado}), 0)::numeric(14,2)`,
        })
        .from(ingresosPagos)
        .where(eq(ingresosPagos.ingresoId, ingresoIdEntrada));
      const importeAplicadoPrevio = Number(sumaPagos?.total ?? 0);
      const inicialPendiente = Math.max(
        0,
        redondear(Number(ingreso.importePagoInicial) - importeAplicadoPrevio),
      );
      if (inicialPendiente > 0)
        throw new ConflictException(
          "Registra la inicial declarada de la venta a crédito en un solo cobro.",
        );
      const saldo = Math.max(
        0,
        redondear(
          Number(ingreso.total) -
            Number(creditoVenta?.credito ?? 0) -
            importeAplicadoPrevio,
        ),
      );
      if (totalCobro > saldo)
        throw new BadRequestException(
          "El cobro supera el saldo pendiente de " + saldo.toFixed(2) + ".",
        );
      if (
        ingreso.condicionPago === "CONTADO" &&
        Math.round(totalCobro * 100) !== Math.round(saldo * 100)
      )
        throw new BadRequestException(
          `La venta al contado debe cobrarse completa: S/ ${saldo.toFixed(2)}.`,
        );
      return tx
        .insert(ingresosPagos)
        .values(
          partes.map((parte) => ({
            ingresoId: ingresoIdEntrada,
            fechaPago,
            importeAplicado: parte.importeAplicado.toFixed(2),
            importeRecibido: parte.importeRecibido.toFixed(2),
            medioPago: parte.medioPago,
            cuentaFinancieraId: parte.cuentaFinancieraId,
            usuarioId,
            claveIdempotencia: parte.claveIdempotencia,
            observacion:
              partes.length > 1 ? "Cobro dividido en varias cuentas" : null,
          })),
        )
        .returning(columnas);
    });
  }

  async buscarClientes(busquedaEntrada?: string) {
    const busqueda =
      typeof busquedaEntrada === "string"
        ? busquedaEntrada.trim().slice(0, 100)
        : "";
    const coincidencia = `%${busqueda.replace(/[\\%_]/g, "\\$&")}%`;
    const filtroBusqueda = busqueda
      ? or(
          ilike(personas.numeroDocumento, coincidencia),
          ilike(personas.razonSocial, coincidencia),
          exists(
            db
              .select({ id: personasDocumentos.id })
              .from(personasDocumentos)
              .where(
                and(
                  eq(personasDocumentos.personaId, personas.id),
                  ilike(personasDocumentos.numeroDocumento, coincidencia),
                ),
              ),
          ),
          ilike(
            sql`concat_ws(' ', ${personas.nombres}, ${personas.apellidoPaterno}, ${personas.apellidoMaterno})`,
            coincidencia,
          ),
          ilike(clientes.nombreComercial, coincidencia),
          ilike(clientes.contactoNombre, coincidencia),
          ilike(clientes.correo, coincidencia),
          ilike(clientes.telefono, coincidencia),
        )
      : undefined;
    const clientesEncontrados = await db
      .select({
        id: personas.id,
        tipoPersona: tiposPersona.codigo,
        tipoDocumento: tiposDocumento.codigo,
        numeroDocumento: personas.numeroDocumento,
        nombres: personas.nombres,
        apellidoPaterno: personas.apellidoPaterno,
        apellidoMaterno: personas.apellidoMaterno,
        fechaNacimiento: personas.fechaNacimiento,
        razonSocial: personas.razonSocial,
        nombreComercial: clientes.nombreComercial,
        contactoNombre: clientes.contactoNombre,
        correo: clientes.correo,
        telefono: clientes.telefono,
        direccion: clientes.direccionFiscal,
        direccionEntrega: clientes.direccionEntrega,
        observacion: clientes.observacion,
      })
      .from(clientes)
      .innerJoin(personas, eq(clientes.personaId, personas.id))
      .innerJoin(tiposPersona, eq(personas.tipoPersonaId, tiposPersona.id))
      .innerJoin(
        tiposDocumento,
        eq(personas.tipoDocumentoId, tiposDocumento.id),
      )
      .where(
        and(
          eq(clientes.activo, true),
          eq(personas.activo, true),
          filtroBusqueda,
        ),
      )
      .orderBy(
        desc(clientes.creadoEn),
        asc(personas.razonSocial),
        asc(personas.apellidoPaterno),
        asc(personas.nombres),
      )
      .limit(50);
    if (!clientesEncontrados.length) return [];
    const documentosAdicionales = await db
      .select({
        personaId: personasDocumentos.personaId,
        tipoDocumento: tiposDocumento.codigo,
        numeroDocumento: personasDocumentos.numeroDocumento,
      })
      .from(personasDocumentos)
      .innerJoin(
        tiposDocumento,
        eq(personasDocumentos.tipoDocumentoId, tiposDocumento.id),
      )
      .where(
        inArray(
          personasDocumentos.personaId,
          clientesEncontrados.map((cliente) => cliente.id),
        ),
      );
    const porPersona = new Map<
      string,
      { tipoDocumento: string; numeroDocumento: string }[]
    >();
    for (const documento of documentosAdicionales)
      porPersona.set(documento.personaId, [
        ...(porPersona.get(documento.personaId) ?? []),
        {
          tipoDocumento: documento.tipoDocumento,
          numeroDocumento: documento.numeroDocumento,
        },
      ]);
    return clientesEncontrados.map((cliente) => ({
      ...cliente,
      documentos: [
        {
          tipoDocumento: cliente.tipoDocumento,
          numeroDocumento: cliente.numeroDocumento,
        },
        ...(porPersona.get(cliente.id) ?? []),
      ],
    }));
  }

  async listarClientes(
    paginaEntrada?: string,
    porPaginaEntrada?: string,
    busquedaEntrada?: string,
  ) {
    const pagina = Math.max(1, Number.parseInt(paginaEntrada ?? "1", 10) || 1);
    const porPagina = Math.min(
      50,
      Math.max(1, Number.parseInt(porPaginaEntrada ?? "10", 10) || 10),
    );
    const busqueda =
      typeof busquedaEntrada === "string"
        ? busquedaEntrada.trim().slice(0, 100)
        : "";
    const coincidencia = `%${busqueda.replace(/[\\%_]/g, "\\$&")}%`;
    const filtroBusqueda = busqueda
      ? or(
          ilike(personas.numeroDocumento, coincidencia),
          ilike(personas.razonSocial, coincidencia),
          exists(
            db
              .select({ id: personasDocumentos.id })
              .from(personasDocumentos)
              .where(
                and(
                  eq(personasDocumentos.personaId, personas.id),
                  ilike(personasDocumentos.numeroDocumento, coincidencia),
                ),
              ),
          ),
          ilike(
            sql`concat_ws(' ', ${personas.nombres}, ${personas.apellidoPaterno}, ${personas.apellidoMaterno})`,
            coincidencia,
          ),
          ilike(clientes.nombreComercial, coincidencia),
          ilike(clientes.contactoNombre, coincidencia),
          ilike(clientes.correo, coincidencia),
          ilike(clientes.telefono, coincidencia),
        )
      : undefined;
    const condicion = and(
      eq(clientes.activo, true),
      eq(personas.activo, true),
      filtroBusqueda,
    );
    const [{ total }] = await db
      .select({ total: count() })
      .from(clientes)
      .innerJoin(personas, eq(clientes.personaId, personas.id))
      .where(condicion);
    const clientesEncontrados = await db
      .select({
        id: personas.id,
        tipoPersona: tiposPersona.codigo,
        tipoDocumento: tiposDocumento.codigo,
        numeroDocumento: personas.numeroDocumento,
        nombres: personas.nombres,
        apellidoPaterno: personas.apellidoPaterno,
        apellidoMaterno: personas.apellidoMaterno,
        fechaNacimiento: personas.fechaNacimiento,
        razonSocial: personas.razonSocial,
        nombreComercial: clientes.nombreComercial,
        contactoNombre: clientes.contactoNombre,
        correo: clientes.correo,
        telefono: clientes.telefono,
        direccion: clientes.direccionFiscal,
        direccionEntrega: clientes.direccionEntrega,
        observacion: clientes.observacion,
      })
      .from(clientes)
      .innerJoin(personas, eq(clientes.personaId, personas.id))
      .innerJoin(tiposPersona, eq(personas.tipoPersonaId, tiposPersona.id))
      .innerJoin(
        tiposDocumento,
        eq(personas.tipoDocumentoId, tiposDocumento.id),
      )
      .where(condicion)
      .orderBy(
        desc(clientes.creadoEn),
        asc(personas.razonSocial),
        asc(personas.apellidoPaterno),
        asc(personas.nombres),
      )
      .limit(porPagina)
      .offset((pagina - 1) * porPagina);
    const documentosAdicionales = clientesEncontrados.length
      ? await db
          .select({
            personaId: personasDocumentos.personaId,
            tipoDocumento: tiposDocumento.codigo,
            numeroDocumento: personasDocumentos.numeroDocumento,
          })
          .from(personasDocumentos)
          .innerJoin(
            tiposDocumento,
            eq(personasDocumentos.tipoDocumentoId, tiposDocumento.id),
          )
          .where(
            inArray(
              personasDocumentos.personaId,
              clientesEncontrados.map((cliente) => cliente.id),
            ),
          )
      : [];
    const porPersona = new Map<
      string,
      { tipoDocumento: string; numeroDocumento: string }[]
    >();
    for (const documento of documentosAdicionales)
      porPersona.set(documento.personaId, [
        ...(porPersona.get(documento.personaId) ?? []),
        {
          tipoDocumento: documento.tipoDocumento,
          numeroDocumento: documento.numeroDocumento,
        },
      ]);
    const items = clientesEncontrados.map((cliente) => ({
      ...cliente,
      documentos: [
        {
          tipoDocumento: cliente.tipoDocumento,
          numeroDocumento: cliente.numeroDocumento,
        },
        ...(porPersona.get(cliente.id) ?? []),
      ],
    }));
    return {
      items,
      pagina,
      porPagina,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / porPagina)),
    };
  }

  async consultarIdentidadCliente(
    tipoDocumento?: string,
    numeroDocumento?: string,
  ) {
    return consultarIdentidadPeru(tipoDocumento, numeroDocumento);
  }

  async registrarCliente(valor: unknown) {
    if (typeof valor !== "object" || valor === null || Array.isArray(valor))
      throw new BadRequestException("Los datos del cliente no son válidos.");
    const datos = valor as Record<string, unknown>;
    const tipoDocumento = texto(
      datos.tipoDocumento,
      "El tipo de documento",
      12,
      true,
    )!;
    const codigosDocumento: Record<string, string> = {
      DNI: "01",
      RUC: "06",
      CE: "04",
      PASAPORTE: "07",
    };
    const codigoDocumento = codigosDocumento[tipoDocumento];
    if (!codigoDocumento)
      throw new BadRequestException(
        "Selecciona DNI, RUC, carné de extranjería o pasaporte.",
      );
    const numeroDocumento = texto(
      datos.numeroDocumento,
      "El número de documento",
      30,
      true,
    )!;
    if (tipoDocumento === "DNI" && !/^\d{8}$/.test(numeroDocumento))
      throw new BadRequestException("El DNI debe tener 8 dígitos.");
    if (tipoDocumento === "RUC" && !rucPeruValido(numeroDocumento))
      throw new BadRequestException(
        "El RUC debe tener 11 dígitos y un dígito verificador válido.",
      );
    if (tipoDocumento === "CE" && !/^[A-Za-z0-9-]{6,20}$/.test(numeroDocumento))
      throw new BadRequestException(
        "Revisa el número de carné de extranjería.",
      );
    if (
      tipoDocumento === "PASAPORTE" &&
      !/^[A-Za-z0-9-]{5,20}$/.test(numeroDocumento)
    )
      throw new BadRequestException("Revisa el número de pasaporte.");
    const personaSolicitada = datos.tipoPersona;
    const esJuridica =
      personaSolicitada === "JURIDICA" ||
      (!personaSolicitada &&
        tipoDocumento === "RUC" &&
        numeroDocumento.startsWith("20"));
    if (
      personaSolicitada !== undefined &&
      personaSolicitada !== "NATURAL" &&
      personaSolicitada !== "JURIDICA"
    )
      throw new BadRequestException("Selecciona persona natural o empresa.");
    if (
      esJuridica &&
      (tipoDocumento !== "RUC" || !numeroDocumento.startsWith("20"))
    )
      throw new BadRequestException(
        "Una empresa debe registrarse con RUC de persona jurídica.",
      );
    if (
      personaSolicitada === "NATURAL" &&
      tipoDocumento === "RUC" &&
      numeroDocumento.startsWith("20")
    )
      throw new BadRequestException(
        "Este RUC corresponde a una persona jurídica. Regístrala como empresa.",
      );
    const razonSocial = esJuridica
      ? texto(datos.razonSocial, "La razón social", 180, true)
      : null;
    const nombres = esJuridica
      ? null
      : texto(datos.nombres, "Los nombres", 120, true);
    const apellidoPaterno = esJuridica
      ? null
      : texto(datos.apellidoPaterno, "El apellido paterno", 120, true);
    const apellidoMaterno = esJuridica
      ? null
      : texto(datos.apellidoMaterno, "El apellido materno", 120);
    const fechaNacimiento = esJuridica
      ? null
      : texto(datos.fechaNacimiento, "La fecha de nacimiento", 10);
    if (
      fechaNacimiento &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(fechaNacimiento) ||
        Number.isNaN(Date.parse(fechaNacimiento)) ||
        new Date(fechaNacimiento + "T00:00:00").toISOString().slice(0, 10) !==
          fechaNacimiento ||
        fechaNacimiento > new Date().toISOString().slice(0, 10))
    ) {
      throw new BadRequestException(
        "Ingresa una fecha de nacimiento válida que no sea futura.",
      );
    }
    const direccionFiscal = texto(datos.direccion, "La dirección", 240);
    const nombreComercial = texto(
      datos.nombreComercial,
      "El nombre comercial",
      180,
    );
    const contactoNombre = texto(datos.contactoNombre, "El contacto", 180);
    const correo = texto(datos.correo, "El correo", 254);
    if (correo && !correoValido(correo))
      throw new BadRequestException("Ingresa un correo válido.");
    const telefono = texto(datos.telefono, "El teléfono", 30);
    if (telefono && !/^[+()\d .-]{6,30}$/.test(telefono))
      throw new BadRequestException("Ingresa un teléfono válido.");
    const direccionEntrega = texto(
      datos.direccionEntrega,
      "La dirección de entrega",
      240,
    );
    const observacion = texto(datos.observacion, "La observación", 1000);
    return db.transaction(async (tx) => {
      const [documento] = await tx
        .select({ id: tiposDocumento.id })
        .from(tiposDocumento)
        .where(
          and(
            eq(tiposDocumento.codigo, codigoDocumento),
            eq(tiposDocumento.activo, true),
          ),
        )
        .limit(1);
      const [tipo] = await tx
        .select({ id: tiposPersona.id })
        .from(tiposPersona)
        .where(
          and(
            eq(tiposPersona.codigo, esJuridica ? "JURIDICA" : "NATURAL"),
            eq(tiposPersona.activo, true),
          ),
        )
        .limit(1);
      if (!documento || !tipo)
        throw new BadRequestException(
          "Falta configurar el tipo de persona o documento en el catálogo.",
        );
      let [existente] = await tx
        .select({ id: personas.id, tipoPersonaId: personas.tipoPersonaId })
        .from(personas)
        .where(
          and(
            eq(personas.tipoDocumentoId, documento.id),
            eq(personas.numeroDocumento, numeroDocumento),
          ),
        )
        .limit(1);
      let documentoSecundario: { tipoId: string; numero: string } | null = null;
      if (!existente) {
        const [alias] = await tx
          .select({ id: personas.id })
          .from(personasDocumentos)
          .innerJoin(personas, eq(personasDocumentos.personaId, personas.id))
          .where(
            and(
              eq(personasDocumentos.tipoDocumentoId, documento.id),
              eq(personasDocumentos.numeroDocumento, numeroDocumento),
            ),
          )
          .limit(1);
        if (alias) existente = { id: alias.id, tipoPersonaId: tipo.id };
      }
      if (
        !existente &&
        !esJuridica &&
        tipoDocumento === "RUC" &&
        /^10\d{9}$/.test(numeroDocumento)
      ) {
        const [dni] = await tx
          .select({
            id: personas.id,
            tipoPersonaId: personas.tipoPersonaId,
            nombres: personas.nombres,
            apellidoPaterno: personas.apellidoPaterno,
            apellidoMaterno: personas.apellidoMaterno,
          })
          .from(personas)
          .innerJoin(
            tiposDocumento,
            eq(personas.tipoDocumentoId, tiposDocumento.id),
          )
          .where(
            and(
              eq(tiposDocumento.codigo, "01"),
              eq(personas.numeroDocumento, numeroDocumento.slice(2, 10)),
            ),
          )
          .limit(1);
        if (dni) {
          const normalizarNombre = (valor: string | null) =>
            (valor ?? "")
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .trim()
              .replace(/\s+/g, " ")
              .toLocaleUpperCase("es-PE");
          const coincideNombre =
            normalizarNombre(dni.nombres) === normalizarNombre(nombres) &&
            normalizarNombre(dni.apellidoPaterno) ===
              normalizarNombre(apellidoPaterno) &&
            normalizarNombre(dni.apellidoMaterno) ===
              normalizarNombre(apellidoMaterno);
          if (!coincideNombre)
            throw new ConflictException(
              "El DNI derivado de este RUC ya pertenece a otra ficha de cliente. Revisa los nombres y documentos antes de continuar.",
            );
          existente = dni;
          documentoSecundario = {
            tipoId: documento.id,
            numero: numeroDocumento,
          };
        }
      }
      if (existente) {
        if (fechaNacimiento)
          await tx
            .update(personas)
            .set({ fechaNacimiento })
            .where(eq(personas.id, existente.id));
        // Solo se deriva el DNI si la ficha no se halló ya por su DNI (en ese caso el secundario es el RUC 10).
        if (
          !documentoSecundario &&
          !esJuridica &&
          tipoDocumento === "RUC" &&
          /^10\d{9}$/.test(numeroDocumento)
        ) {
          const [dniTipo] = await tx
            .select({ id: tiposDocumento.id })
            .from(tiposDocumento)
            .where(
              and(
                eq(tiposDocumento.codigo, "01"),
                eq(tiposDocumento.activo, true),
              ),
            )
            .limit(1);
          if (dniTipo)
            documentoSecundario = {
              tipoId: dniTipo.id,
              numero: numeroDocumento.slice(2, 10),
            };
        }
        if (documentoSecundario) {
          const [principalAjeno] = await tx
            .select({ id: personas.id })
            .from(personas)
            .where(
              and(
                eq(personas.tipoDocumentoId, documentoSecundario.tipoId),
                eq(personas.numeroDocumento, documentoSecundario.numero),
              ),
            )
            .limit(1);
          const [aliasAjeno] = await tx
            .select({ personaId: personasDocumentos.personaId })
            .from(personasDocumentos)
            .where(
              and(
                eq(
                  personasDocumentos.tipoDocumentoId,
                  documentoSecundario.tipoId,
                ),
                eq(
                  personasDocumentos.numeroDocumento,
                  documentoSecundario.numero,
                ),
              ),
            )
            .limit(1);
          if (
            (principalAjeno && principalAjeno.id !== existente.id) ||
            (aliasAjeno && aliasAjeno.personaId !== existente.id)
          )
            throw new ConflictException(
              "Este documento ya está vinculado a otra ficha de cliente.",
            );
          await tx
            .insert(personasDocumentos)
            .values({
              personaId: existente.id,
              tipoDocumentoId: documentoSecundario.tipoId,
              numeroDocumento: documentoSecundario.numero,
            })
            .onConflictDoNothing();
        }
        const [clienteExistente] = await tx
          .select({ id: clientes.personaId })
          .from(clientes)
          .where(eq(clientes.personaId, existente.id))
          .limit(1);
        if (!clienteExistente)
          await tx
            .insert(clientes)
            .values({
              personaId: existente.id,
              direccionFiscal,
              nombreComercial,
              contactoNombre,
              correo,
              telefono,
              direccionEntrega,
              observacion,
            });
        return { id: existente.id, creado: !clienteExistente };
      }
      const [persona] = await tx
        .insert(personas)
        .values({
          tipoPersonaId: tipo.id,
          nombres,
          apellidoPaterno,
          apellidoMaterno,
          fechaNacimiento,
          razonSocial,
          tipoDocumentoId: documento.id,
          numeroDocumento,
        })
        .returning({ id: personas.id });
      if (
        !esJuridica &&
        tipoDocumento === "RUC" &&
        /^10\d{9}$/.test(numeroDocumento)
      ) {
        const [dni] = await tx
          .select({ id: tiposDocumento.id })
          .from(tiposDocumento)
          .where(
            and(
              eq(tiposDocumento.codigo, "01"),
              eq(tiposDocumento.activo, true),
            ),
          )
          .limit(1);
        if (dni) {
          const dniNumero = numeroDocumento.slice(2, 10);
          const [dniPrincipal] = await tx
            .select({ id: personas.id })
            .from(personas)
            .where(
              and(
                eq(personas.tipoDocumentoId, dni.id),
                eq(personas.numeroDocumento, dniNumero),
              ),
            )
            .limit(1);
          if (dniPrincipal)
            throw new ConflictException(
              "El DNI de este RUC ya está asociado a otra ficha de cliente.",
            );
          await tx
            .insert(personasDocumentos)
            .values({
              personaId: persona.id,
              tipoDocumentoId: dni.id,
              numeroDocumento: dniNumero,
            })
            .onConflictDoNothing();
        }
      }
      await tx
        .insert(clientes)
        .values({
          personaId: persona.id,
          direccionFiscal,
          nombreComercial,
          contactoNombre,
          correo,
          telefono,
          direccionEntrega,
          observacion,
        });
      return { id: persona.id, creado: true };
    });
  }

  async actualizarCliente(id: string, valor: unknown) {
    if (!uuidValido(id))
      throw new BadRequestException("Selecciona un cliente válido.");
    if (typeof valor !== "object" || valor === null || Array.isArray(valor))
      throw new BadRequestException("Los datos del cliente no son válidos.");
    const datos = valor as Record<string, unknown>;
    const nombreComercial = texto(
      datos.nombreComercial,
      "El nombre comercial",
      180,
    );
    const contactoNombre = texto(datos.contactoNombre, "El contacto", 180);
    const correo = texto(datos.correo, "El correo", 254);
    if (correo && !correoValido(correo))
      throw new BadRequestException("Ingresa un correo válido.");
    const telefono = texto(datos.telefono, "El teléfono", 30);
    if (telefono && !/^[+()\d .-]{6,30}$/.test(telefono))
      throw new BadRequestException("Ingresa un teléfono válido.");
    const direccionFiscal = texto(datos.direccion, "La dirección fiscal", 240);
    const direccionEntrega = texto(
      datos.direccionEntrega,
      "La dirección de entrega",
      240,
    );
    const observacion = texto(datos.observacion, "La nota interna", 1000);
    const [actualizado] = await db
      .update(clientes)
      .set({
        nombreComercial,
        contactoNombre,
        correo,
        telefono,
        direccionFiscal,
        direccionEntrega,
        observacion,
        actualizadoEn: new Date(),
      })
      .where(and(eq(clientes.personaId, id), eq(clientes.activo, true)))
      .returning({ personaId: clientes.personaId });
    if (!actualizado)
      throw new NotFoundException("El cliente no existe o ya no está activo.");
    const [cliente] = await db
      .select({
        id: personas.id,
        tipoPersona: tiposPersona.codigo,
        tipoDocumento: tiposDocumento.codigo,
        numeroDocumento: personas.numeroDocumento,
        nombres: personas.nombres,
        apellidoPaterno: personas.apellidoPaterno,
        apellidoMaterno: personas.apellidoMaterno,
        fechaNacimiento: personas.fechaNacimiento,
        razonSocial: personas.razonSocial,
        nombreComercial: clientes.nombreComercial,
        contactoNombre: clientes.contactoNombre,
        correo: clientes.correo,
        telefono: clientes.telefono,
        direccion: clientes.direccionFiscal,
        direccionEntrega: clientes.direccionEntrega,
        observacion: clientes.observacion,
      })
      .from(clientes)
      .innerJoin(personas, eq(clientes.personaId, personas.id))
      .innerJoin(tiposPersona, eq(personas.tipoPersonaId, tiposPersona.id))
      .innerJoin(
        tiposDocumento,
        eq(personas.tipoDocumentoId, tiposDocumento.id),
      )
      .where(eq(personas.id, id))
      .limit(1);
    if (!cliente)
      throw new NotFoundException(
        "No se pudo recuperar el cliente actualizado.",
      );
    return cliente;
  }

  async buscarProductos(
    busquedaEntrada?: string,
    incluirCatalogo = false,
    limiteEntrada?: string,
    escaneoExacto = false,
    paraVenta = false,
  ) {
    const busqueda =
      typeof busquedaEntrada === "string"
        ? busquedaEntrada.trim().slice(0, 100)
        : "";
    if (busqueda.length < 4 && !incluirCatalogo) return [];
    const limiteSolicitado = Number.parseInt(limiteEntrada ?? "10", 10);
    const limiteResultados = Number.isFinite(limiteSolicitado)
      ? Math.max(1, Math.min(10, limiteSolicitado))
      : 10;
    const textoBusqueda = normalizarTextoBusqueda(busqueda);
    const coincidencia = `%${textoBusqueda.replace(/[\\%_]/g, "\\$&")}%`;
    const codigosExactos =
      escaneoExacto && busqueda
        ? await db
            .selectDistinct({ productoId: productosCodigos.productoId })
            .from(productosCodigos)
            .where(
              and(
                inArray(productosCodigos.tipo, ["BARRAS", "GTIN"]),
                sql`lower(${productosCodigos.codigo}) = lower(${busqueda})`,
              ),
            )
            .limit(2)
        : [];
    if (codigosExactos.length > 1) return [];
    const productoPorCodigoInterno =
      escaneoExacto && codigosExactos.length === 0 && busqueda
        ? (
            await db
              .select({ id: productos.id })
              .from(productos)
              .where(
                sql`lower(${productos.codigoInterno}) = lower(${busqueda})`,
              )
              .limit(1)
          )[0]?.id
        : undefined;
    if (
      escaneoExacto &&
      codigosExactos.length === 0 &&
      !productoPorCodigoInterno
    )
      return [];
    const productoPorCodigoExacto =
      codigosExactos[0]?.productoId ?? productoPorCodigoInterno;
    const preciosDisponibles = sql`
      from precios_productos precio
      join tipos_listas_precio lista on lista.id = precio.tipo_lista_precio_id
      where precio.presentacion_id = ${productosPresentaciones.id} and precio.producto_id = ${productos.id}
        and precio.activo and lista.activo
        and (precio.vigente_desde is null or precio.vigente_desde <= now())
        and (precio.vigente_hasta is null or precio.vigente_hasta > now())
    `;
    const mejorPrecio = sql<string | null>`(
      select precio.precio ${preciosDisponibles}
      and lista.codigo = 'GENERAL' and precio.cantidad_minima <= 1
      order by precio.cantidad_minima desc, precio.vigente_desde desc nulls last, precio.creado_en desc, precio.id limit 1
    )`;
    const tramos = sql`(
      select coalesce(jsonb_agg(jsonb_build_object(
        'precio', precio.precio::text, 'cantidadMinima', precio.cantidad_minima::text,
        'listaCodigo', lista.codigo, 'listaNombre', lista.nombre
      ) order by precio.cantidad_minima desc, precio.vigente_desde desc nulls last, precio.creado_en desc, precio.id), '[]'::jsonb)
      ${preciosDisponibles}
    )`;
    return db
      .select({
        productoId: productos.id,
        codigo: productos.codigoInterno,
        nombre: productos.nombre,
        marca: marcasProductos.nombre,
        afectacionIgv: productos.afectacionIgv,
        afectoIgv: productos.afectoIgv,
        presentacionId: productosPresentaciones.id,
        presentacion: unidadesMedida.nombre,
        unidadCodigo: productosPresentaciones.unidadMedidaCodigo,
        unidad: unidadesMedida.nombre,
        factorAUnidadBase: productosPresentaciones.factorAUnidadBase,
        precio: sql<string>`coalesce(${mejorPrecio}::text, '')`,
        listaPrecioCodigo: sql<string>`'GENERAL'`,
        listaPrecioNombre: sql<string>`'General'`,
        ...(paraVenta ? { tramos } : {}),
        stockBase: sql<string>`coalesce(${saldosStock.cantidad}, '0')`,
      })
      .from(productosPresentaciones)
      .innerJoin(
        productos,
        eq(productosPresentaciones.productoId, productos.id),
      )
      .innerJoin(marcasProductos, eq(productos.marcaId, marcasProductos.id))
      .innerJoin(
        unidadesMedida,
        eq(productosPresentaciones.unidadMedidaCodigo, unidadesMedida.codigo),
      )
      .leftJoin(saldosStock, eq(saldosStock.productoId, productos.id))
      .where(
        and(
          eq(productos.activo, true),
          eq(productosPresentaciones.activo, true),
          eq(productosPresentaciones.esBase, true),
          eq(productosPresentaciones.seVende, true),
          paraVenta ? undefined : sql`${mejorPrecio} is not null`,
          productoPorCodigoExacto
            ? and(
                eq(productos.id, productoPorCodigoExacto),
                eq(productosPresentaciones.esBase, true),
              )
            : incluirCatalogo && !busqueda
              ? undefined
              : or(
                  contieneSinTildes(productos.nombre, coincidencia),
                  contieneSinTildes(productos.descripcion, coincidencia),
                  contieneSinTildes(productos.codigoInterno, coincidencia),
                  contieneSinTildes(marcasProductos.nombre, coincidencia),
                  exists(
                    db
                      .select({ id: productosCodigos.id })
                      .from(productosCodigos)
                      .where(
                        and(
                          eq(productosCodigos.productoId, productos.id),
                          contieneSinTildes(
                            productosCodigos.codigo,
                            coincidencia,
                          ),
                        ),
                      ),
                  ),
                ),
        ),
      )
      .orderBy(
        asc(productos.nombre),
        desc(productosPresentaciones.esBase),
        asc(productosPresentaciones.id),
      )
      .limit(limiteResultados);
  }

  listarUnidadesMototaxi(modeloId: string) {
    if (!uuidValido(modeloId))
      throw new BadRequestException("Selecciona un modelo de mototaxi válido.");
    return listarUnidadesVendibles(modeloId);
  }

  async buscarMototaxisVenta(busquedaEntrada?: string) {
    const busqueda =
      typeof busquedaEntrada === "string"
        ? busquedaEntrada.trim().slice(0, 100)
        : "";
    if (busqueda.length < 2) return [];
    // Cada palabra puede estar en la marca, el modelo, la versión o el código; sin distinguir mayúsculas ni tildes.
    const palabras = normalizarTextoBusqueda(busqueda)
      .split(/\s+/)
      .map((palabra) => `%${palabra.replace(/[\\%_]/g, "\\$&")}%`);
    const textoModelo = sql`concat_ws(' ', ${marcasProductos.nombre}, ${modelosMototaxis.nombre}, ${modelosMototaxis.version}, ${modelosMototaxis.codigo})`;
    return db
      .select({
        mototaxiModeloId: modelosMototaxis.id,
        codigo: modelosMototaxis.codigo,
        marca: marcasProductos.nombre,
        modelo: modelosMototaxis.nombre,
        version: modelosMototaxis.version,
        precioVenta: precioVigenteModelo,
        stockDisponible: modelosMototaxis.stockDisponible,
        categoriaVehicular: modelosMototaxis.categoriaVehicular,
        combustible: modelosMototaxis.combustible,
        carroceria: modelosMototaxis.carroceria,
      })
      .from(modelosMototaxis)
      .innerJoin(
        marcasProductos,
        eq(modelosMototaxis.marcaId, marcasProductos.id),
      )
      .where(
        and(
          eq(modelosMototaxis.activo, true),
          ...palabras.map((patron) => contieneSinTildes(textoModelo, patron)),
        ),
      )
      .orderBy(
        desc(modelosMototaxis.stockDisponible),
        asc(modelosMototaxis.nombre),
        asc(modelosMototaxis.id),
      )
      .limit(10);
  }

  /** `lineasGuardadas` solo lo envían emitirOrdenServicio/convertirCotizacion: son las líneas ya registradas (y validadas) cuyo precio se conserva. */
  async crear(
    valor: unknown,
    usuarioId: string,
    lineasGuardadas?: Record<string, unknown>[],
  ) {
    if (typeof valor !== "object" || valor === null || Array.isArray(valor))
      throw new BadRequestException("Los datos del ingreso no son válidos.");
    const datos = valor as DatosIngreso;
    const fecha = texto(datos.fecha, "La fecha", 10, true)!;
    const fechaParseada = new Date(`${fecha}T00:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
      Number.isNaN(fechaParseada.getTime()) ||
      fechaParseada.toISOString().slice(0, 10) !== fecha
    )
      throw new BadRequestException("Indica una fecha válida.");
    const tipoComprobante = datos.tipoComprobante ?? "BOLETA";
    if (
      tipoComprobante !== "BOLETA" &&
      tipoComprobante !== "FACTURA" &&
      tipoComprobante !== "NOTA_VENTA"
    )
      throw new BadRequestException(
        "Selecciona boleta, factura o nota de venta interna.",
      );
    const regimenTributario = obtenerRegimenTributario();
    if (tipoComprobante === "FACTURA" && regimenTributario === "NRUS")
      throw new BadRequestException(
        "El régimen NRUS no permite emitir facturas.",
      );
    if (fecha > fechaActualPeru())
      throw new BadRequestException(
        "La fecha del comprobante no puede ser posterior a hoy.",
      );
    if (
      tipoComprobante === "FACTURA" &&
      diasEntreFechas(fecha, fechaActualPeru()) > 3
    )
      throw new BadRequestException(
        "La fecha de la factura supera el plazo de envío electrónico: NubeFact debe remitirla dentro de los 3 días calendario posteriores a su emisión.",
      );
    if (
      tipoComprobante === "BOLETA" &&
      diasEntreFechas(fecha, fechaActualPeru()) > 5
    )
      throw new BadRequestException(
        "La fecha de la boleta supera el plazo de envío individual por OSE: debe remitirse a NubeFact dentro de los 5 días calendario desde su emisión.",
      );
    const claveIdempotencia = texto(
      datos.idempotencyKey,
      "La clave de idempotencia",
      36,
      true,
    )!;
    if (!uuidValido(claveIdempotencia))
      throw new BadRequestException(
        "La clave de idempotencia no tiene un formato válido.",
      );
    if (
      typeof datos.medioPago !== "string" ||
      !mediosPago.includes(datos.medioPago as (typeof mediosPago)[number])
    )
      throw new BadRequestException("Selecciona un medio de pago.");
    const medioPago = datos.medioPago as string;
    const condicionPago =
      datos.condicionPago === undefined ? "CONTADO" : datos.condicionPago;
    if (condicionPago !== "CONTADO" && condicionPago !== "CREDITO")
      throw new BadRequestException("Selecciona una condición de pago válida.");
    if (condicionPago === "CREDITO" && tipoComprobante === "NOTA_VENTA")
      throw new BadRequestException(
        "La venta al crédito solo se emite con boleta o factura.",
      );
    const importePagoInicial =
      datos.importePagoInicial === undefined ||
      datos.importePagoInicial === null ||
      datos.importePagoInicial === ""
        ? 0
        : numero(datos.importePagoInicial, "El pago inicial", 2, 0);
    const vencimientoEnviado = texto(
      datos.fechaVencimientoPago,
      "La fecha de vencimiento",
      10,
    );
    const cuotasPago: {
      cuota: number;
      fechaDePago: string;
      importe: string;
    }[] = [];
    let fechaVencimientoPago: string | null = null;
    if (condicionPago === "CONTADO") {
      if (
        vencimientoEnviado ||
        (Array.isArray(datos.cuotasPago) && datos.cuotasPago.length > 0) ||
        importePagoInicial > 0
      )
        throw new BadRequestException(
          "La venta al contado no lleva pago inicial, cuotas ni fecha de vencimiento.",
        );
    } else {
      // SUNAT (RS 193-2020): cada cuota con importe y vencimiento posterior a la emisión; la suma se valida contra el total más abajo.
      if (
        !Array.isArray(datos.cuotasPago) ||
        datos.cuotasPago.length < 1 ||
        datos.cuotasPago.length > MAXIMO_CUOTAS_CREDITO
      )
        throw new BadRequestException(
          `Indica entre 1 y ${MAXIMO_CUOTAS_CREDITO} cuotas para la venta al crédito.`,
        );
      for (const [indice, entrada] of datos.cuotasPago.entries()) {
        if (
          typeof entrada !== "object" ||
          entrada === null ||
          Array.isArray(entrada)
        )
          throw new BadRequestException("Las cuotas no son válidas.");
        const cuota = entrada as Record<string, unknown>;
        const fechaDePago = texto(
          cuota.fechaDePago,
          `La fecha de la cuota ${indice + 1}`,
          10,
          true,
        )!;
        const parseada = new Date(`${fechaDePago}T00:00:00.000Z`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(fechaDePago) ||
          Number.isNaN(parseada.getTime()) ||
          parseada.toISOString().slice(0, 10) !== fechaDePago
        )
          throw new BadRequestException(
            `La fecha de la cuota ${indice + 1} no es una fecha real.`,
          );
        if (fechaDePago <= fecha)
          throw new BadRequestException(
            `La cuota ${indice + 1} debe vencer después de la fecha de emisión.`,
          );
        if (indice > 0 && fechaDePago <= cuotasPago[indice - 1].fechaDePago)
          throw new BadRequestException(
            "Las fechas de las cuotas deben ir en orden creciente.",
          );
        cuotasPago.push({
          cuota: indice + 1,
          fechaDePago,
          importe: numero(
            cuota.importe,
            `El importe de la cuota ${indice + 1}`,
            2,
            0.01,
          ).toFixed(2),
        });
      }
      fechaVencimientoPago = cuotasPago.at(-1)!.fechaDePago;
    }
    if (
      !Array.isArray(datos.detalles) ||
      datos.detalles.length < 1 ||
      datos.detalles.length > 100
    )
      throw new BadRequestException(
        "Agrega entre 1 y 100 productos o servicios.",
      );
    const estadoIntegracion =
      tipoComprobante === "NOTA_VENTA" ? null : await this.estadoNubefact();
    if (tipoComprobante === "BOLETA" && !estadoIntegracion?.emisionHabilitada)
      throw new BadRequestException(
        "Configura en el servidor la ruta, el token y la serie de boletas de NubeFact antes de emitir.",
      );
    if (
      tipoComprobante === "FACTURA" &&
      !estadoIntegracion?.emisionFacturaHabilitada
    )
      throw new BadRequestException(
        "Configura la conexión de NubeFact, la serie de facturas y un régimen que permita emitirlas antes de continuar.",
      );
    let clienteId: string | null = null;
    let clienteTipoDocumento = texto(
      datos.clienteTipoDocumento,
      "El tipo de documento",
      10,
    );
    let clienteNumeroDocumento = texto(
      datos.clienteNumeroDocumento,
      "El número de documento",
      20,
    );
    let clienteNombre =
      texto(datos.clienteNombre, "El cliente", 180) ?? "CLIENTES VARIOS";
    let clienteDireccion = texto(
      datos.clienteDireccion,
      "La dirección del cliente",
      240,
    );
    let clienteCorreo: string | null = null;
    if (
      datos.clienteId !== undefined &&
      datos.clienteId !== null &&
      datos.clienteId !== ""
    ) {
      if (!uuidValido(datos.clienteId))
        throw new BadRequestException("Selecciona un cliente válido.");
      const [cliente] = await db
        .select({
          id: personas.id,
          tipoDocumento: tiposDocumento.codigo,
          numeroDocumento: personas.numeroDocumento,
          nombres: personas.nombres,
          apellidoPaterno: personas.apellidoPaterno,
          apellidoMaterno: personas.apellidoMaterno,
          razonSocial: personas.razonSocial,
          direccion: clientes.direccionFiscal,
          correo: clientes.correo,
        })
        .from(clientes)
        .innerJoin(personas, eq(clientes.personaId, personas.id))
        .innerJoin(
          tiposDocumento,
          eq(personas.tipoDocumentoId, tiposDocumento.id),
        )
        .where(
          and(
            eq(clientes.personaId, datos.clienteId as string),
            eq(clientes.activo, true),
            eq(personas.activo, true),
          ),
        )
        .limit(1);
      if (!cliente)
        throw new NotFoundException(
          "El cliente ya no está activo. Vuelve a buscarlo.",
        );
      clienteId = cliente.id;
      const tipoSolicitado = (
        { DNI: "01", RUC: "06", CE: "04", PASAPORTE: "07" } as Record<
          string,
          string
        >
      )[clienteTipoDocumento ?? ""];
      if (tipoSolicitado && clienteNumeroDocumento) {
        const [tipoDocumentoSolicitado] = await db
          .select({ id: tiposDocumento.id })
          .from(tiposDocumento)
          .where(
            and(
              eq(tiposDocumento.codigo, tipoSolicitado),
              eq(tiposDocumento.activo, true),
            ),
          )
          .limit(1);
        const esPrincipal =
          cliente.tipoDocumento === tipoSolicitado &&
          cliente.numeroDocumento === clienteNumeroDocumento;
        const [esSecundario] = tipoDocumentoSolicitado
          ? await db
              .select({ id: personasDocumentos.id })
              .from(personasDocumentos)
              .where(
                and(
                  eq(personasDocumentos.personaId, cliente.id),
                  eq(
                    personasDocumentos.tipoDocumentoId,
                    tipoDocumentoSolicitado.id,
                  ),
                  eq(
                    personasDocumentos.numeroDocumento,
                    clienteNumeroDocumento,
                  ),
                ),
              )
              .limit(1)
          : [];
        if (!esPrincipal && !esSecundario)
          throw new BadRequestException(
            "El documento elegido no está asociado al cliente seleccionado.",
          );
      } else {
        clienteTipoDocumento =
          (
            {
              "01": "DNI",
              "06": "RUC",
              "04": "CE",
              "07": "PASAPORTE",
            } as Record<string, string>
          )[cliente.tipoDocumento] ?? cliente.tipoDocumento;
        clienteNumeroDocumento = cliente.numeroDocumento;
      }
      clienteNombre =
        cliente.razonSocial ??
        [cliente.nombres, cliente.apellidoPaterno, cliente.apellidoMaterno]
          .filter(Boolean)
          .join(" ");
      clienteDireccion = cliente.direccion;
      clienteCorreo = cliente.correo;
    }
    if (
      clienteTipoDocumento === "DNI" &&
      !/^\d{8}$/.test(clienteNumeroDocumento ?? "")
    )
      throw new BadRequestException("El DNI debe tener 8 dígitos.");
    if (
      clienteTipoDocumento === "RUC" &&
      !rucPeruValido(clienteNumeroDocumento ?? "")
    )
      throw new BadRequestException(
        "El RUC debe tener 11 dígitos y un dígito verificador válido.",
      );
    if (
      tipoComprobante === "FACTURA" &&
      (!clienteId ||
        clienteTipoDocumento !== "RUC" ||
        !rucPeruValido(clienteNumeroDocumento ?? "") ||
        !clienteNombre.trim())
    )
      throw new BadRequestException(
        "Para emitir una factura, selecciona un cliente registrado con RUC válido y razón social.",
      );
    if (tipoComprobante === "FACTURA" && clienteNombre.length > 100)
      throw new BadRequestException(
        "La razón social o denominación del cliente no puede superar los 100 caracteres permitidos por NubeFact.",
      );
    if (
      tipoComprobante === "FACTURA" &&
      (!clienteDireccion?.trim() || clienteDireccion.length > 100)
    )
      throw new BadRequestException(
        "La factura requiere la dirección fiscal del cliente, con un máximo de 100 caracteres. Actualiza la ficha del cliente.",
      );
    if (
      (clienteTipoDocumento && !clienteNumeroDocumento) ||
      (!clienteTipoDocumento && clienteNumeroDocumento)
    )
      throw new BadRequestException(
        "Completa juntos el tipo y número de documento del cliente.",
      );
    if (tipoComprobante === "NOTA_VENTA" && !clienteId)
      throw new BadRequestException(
        "Selecciona el cliente que recibe los productos o servicios para registrar la nota interna.",
      );
    const observacion = texto(datos.observacion, "La observación", 1000);
    let cotizacionVinculada: typeof cotizaciones.$inferSelect | null = null;
    if (datos.cotizacionId !== undefined) {
      if (!uuidValido(datos.cotizacionId))
        throw new BadRequestException("La cotización asociada no es válida.");
      const [cotizacion] = await db
        .select()
        .from(cotizaciones)
        .where(eq(cotizaciones.id, datos.cotizacionId as string))
        .limit(1);
      if (!cotizacion)
        throw new NotFoundException("No se encontró la cotización asociada.");
      if (
        cotizacion.ingresoId ||
        !["BORRADOR", "ENVIADA", "ACEPTADA"].includes(cotizacion.estado)
      )
        throw new ConflictException(
          "La cotización ya tiene un documento asociado o no está disponible.",
        );
      if (
        cotizacion.vigenteHasta &&
        cotizacion.vigenteHasta < fechaActualPeru()
      )
        throw new ConflictException(
          "La cotización venció. Actualiza su vigencia antes de emitir.",
        );
      if (cotizacion.clienteId && cotizacion.clienteId !== clienteId)
        throw new ConflictException(
          "La venta debe conservar el cliente de la cotización.",
        );
      cotizacionVinculada = cotizacion;
    }
    let ordenServicioVinculada: typeof ordenesServicio.$inferSelect | null =
      null;
    if (datos.ordenServicioId !== undefined) {
      if (!uuidValido(datos.ordenServicioId))
        throw new BadRequestException(
          "La orden de servicio asociada no es válida.",
        );
      const [orden] = await db
        .select()
        .from(ordenesServicio)
        .where(
          and(
            eq(ordenesServicio.id, datos.ordenServicioId as string),
            inArray(ordenesServicio.estado, [
              "ABIERTA",
              "EN_PROCESO",
              "ESPERANDO_REPUESTOS",
              "COMPLETADA",
            ]),
          ),
        )
        .limit(1);
      if (!orden || (orden.clienteId !== null && orden.clienteId !== clienteId))
        throw new ConflictException(
          "La orden ya no está disponible o no corresponde al cliente de la venta.",
        );
      if (
        !Array.isArray(datos.detalles) ||
        datos.detalles.length !== orden.detalles.length
      )
        throw new BadRequestException(
          "Los artículos de la venta deben corresponder a las líneas de la orden.",
        );
      ordenServicioVinculada = orden;
    }

    const lineas = datos.detalles.map((item, indice) => {
      if (typeof item !== "object" || item === null || Array.isArray(item))
        throw new BadRequestException(`La línea ${indice + 1} no es válida.`);
      const linea = item as Linea;
      const cantidad = numero(
        linea.cantidad,
        `Cantidad en línea ${indice + 1}`,
        3,
        0.001,
      );
      if (linea.tipo === "PRODUCTO") {
        if (!uuidValido(linea.presentacionId))
          throw new BadRequestException(
            `Selecciona una presentación válida en la línea ${indice + 1}.`,
          );
        let precioOrden: number | undefined;
        if (ordenServicioVinculada && linea.precioUnitario === undefined)
          throw new BadRequestException(
            "La orden de servicio requiere conservar el precio cotizado de cada repuesto.",
          );
        if (linea.precioUnitario !== undefined) {
          const guardada = (ordenServicioVinculada?.detalles ??
            lineasGuardadas)?.[indice];
          if (
            !guardada ||
            guardada.tipo !== "PRODUCTO" ||
            guardada.presentacionId !== linea.presentacionId ||
            Math.abs(Number(guardada.cantidad) - cantidad) > 0.001 ||
            Math.abs(
              Number(guardada.descuento ?? 0) - Number(linea.descuento ?? 0),
            ) > 0.01 ||
            guardada.afectacionIgv !== linea.afectacionIgv
          )
            throw new BadRequestException(
              "El repuesto no coincide con la línea registrada en la orden de servicio.",
            );
          precioOrden = numero(
            linea.precioUnitario,
            `Precio del repuesto en línea ${indice + 1}`,
            4,
            0,
          );
          if (Math.abs(precioOrden - Number(guardada.precioUnitario)) > 0.0001)
            throw new BadRequestException(
              "No se puede cambiar el precio cotizado del repuesto de la orden.",
            );
        }
        const descuento = numero(
          linea.descuento ?? "0",
          `Descuento en línea ${indice + 1}`,
          2,
          0,
        );
        const afectacionIgv = linea.afectacionIgv;
        if (
          afectacionIgv !== "GRAVADO" &&
          afectacionIgv !== "EXONERADO" &&
          afectacionIgv !== "INAFECTO"
        )
          throw new BadRequestException(
            `Selecciona el tipo de operación de la línea ${indice + 1}.`,
          );
        const listaPrecio =
          linea.listaPrecioCodigo === undefined
            ? "GENERAL"
            : texto(linea.listaPrecioCodigo, "La lista de precios", 30, true)!;
        const precioEsperado =
          linea.precioEsperado === undefined
            ? undefined
            : numero(linea.precioEsperado, "El precio mostrado", 4, 0);
        return {
          tipo: "PRODUCTO" as const,
          presentacionId: linea.presentacionId as string,
          cantidad,
          descuento,
          afectacionIgv,
          precio: precioOrden,
          listaPrecio,
          precioEsperado,
        };
      }
      if (linea.tipo === "SERVICIO") {
        const descripcion = texto(
          linea.descripcion,
          `Descripción del servicio ${indice + 1}`,
          240,
          true,
        )!;
        const precio = numero(
          linea.precioUnitario,
          `Precio en línea ${indice + 1}`,
          2,
          0,
        );
        const descuento = numero(
          linea.descuento ?? "0",
          `Descuento en línea ${indice + 1}`,
          2,
          0,
        );
        const afectacionIgv = linea.afectacionIgv;
        if (
          afectacionIgv !== "GRAVADO" &&
          afectacionIgv !== "EXONERADO" &&
          afectacionIgv !== "INAFECTO"
        )
          throw new BadRequestException(
            `Selecciona el tipo de operación del servicio ${indice + 1}.`,
          );
        const guardada = ordenServicioVinculada?.detalles[indice];
        if (
          ordenServicioVinculada &&
          (!guardada ||
            guardada.tipo !== "SERVICIO" ||
            descripcion !== (guardada.descripcion ?? guardada.nombreVisible) ||
            Math.abs(Number(guardada.cantidad) - cantidad) > 0.001 ||
            Math.abs(Number(guardada.precioUnitario) - precio) > 0.0001 ||
            Math.abs(Number(guardada.descuento ?? 0) - descuento) > 0.01 ||
            guardada.afectacionIgv !== afectacionIgv)
        )
          throw new BadRequestException(
            "El servicio no coincide con la línea registrada en la orden de servicio.",
          );
        return {
          tipo: "SERVICIO" as const,
          descripcion,
          cantidad,
          precio,
          descuento,
          afectacionIgv: afectacionIgv as AfectacionIgv,
        };
      }
      if (linea.tipo === "MOTOTAXI") {
        if (!uuidValido(linea.mototaxiModeloId))
          throw new BadRequestException(
            `Selecciona un modelo de mototaxi válido en la línea ${indice + 1}.`,
          );
        if (!Number.isInteger(cantidad) || cantidad > 2_147_483_647)
          throw new BadRequestException(
            "Ingresa una cantidad entera de mototaxis por modelo.",
          );
        const mototaxiUnidadId = linea.mototaxiUnidadId ?? null;
        if (mototaxiUnidadId !== null && !uuidValido(mototaxiUnidadId))
          throw new BadRequestException(
            `Selecciona una mototaxi válida en la línea ${indice + 1}.`,
          );
        if (mototaxiUnidadId !== null && cantidad !== 1)
          throw new BadRequestException(
            "Registra cada mototaxi en su propia línea, con cantidad 1.",
          );
        // El comprobante electrónico identifica al vehículo: serie, motor, año, color y demás datos de su ficha.
        if (mototaxiUnidadId === null && tipoComprobante !== "NOTA_VENTA")
          throw new BadRequestException(
            `Elige la serie de la mototaxi de la línea ${indice + 1}: su ficha va en el comprobante.`,
          );
        const precio = numero(
          linea.precioUnitario,
          `Precio de mototaxi ${indice + 1}`,
          2,
          0.01,
        );
        const descuento = numero(
          linea.descuento ?? "0",
          `Descuento en línea ${indice + 1}`,
          2,
          0,
        );
        const afectacionIgv = linea.afectacionIgv;
        if (
          afectacionIgv !== "GRAVADO" &&
          afectacionIgv !== "EXONERADO" &&
          afectacionIgv !== "INAFECTO"
        )
          throw new BadRequestException(
            `Selecciona el tipo de operación de la línea ${indice + 1}.`,
          );
        return {
          tipo: "MOTOTAXI" as const,
          mototaxiModeloId: linea.mototaxiModeloId as string,
          mototaxiUnidadId: mototaxiUnidadId as string | null,
          cantidad,
          precio,
          descuento,
          afectacionIgv,
        };
      }
      throw new BadRequestException(
        `El tipo de línea ${indice + 1} debe ser producto, servicio o mototaxi.`,
      );
    });
    const tiposLinea = new Set(lineas.map((linea) => linea.tipo));
    if (tiposLinea.has("MOTOTAXI") && tiposLinea.size > 1)
      throw new BadRequestException(
        "Registra la venta de mototaxis por separado de la venta de repuestos o servicios.",
      );

    const unidadesElegidas = lineas.flatMap((linea) =>
      linea.tipo === "MOTOTAXI" && linea.mototaxiUnidadId
        ? [linea.mototaxiUnidadId]
        : [],
    );
    if (new Set(unidadesElegidas).size !== unidadesElegidas.length)
      throw new BadRequestException(
        "Una misma mototaxi no puede repetirse en la venta.",
      );

    const huellaSolicitud = createHash("sha256")
      .update(
        JSON.stringify({
          usuarioId,
          fecha,
          tipoComprobante: datos.tipoComprobante,
          ordenServicioId: datos.ordenServicioId,
          clienteId,
          clienteTipoDocumento,
          clienteNumeroDocumento,
          clienteNombre,
          clienteDireccion,
          medioPago: datos.medioPago,
          condicionPago,
          importePagoInicial,
          fechaVencimientoPago,
          cuotasPago,
          observacion,
          lineas,
        }),
      )
      .digest("hex");
    const anterior = await this.recuperarPorIdempotencia(
      claveIdempotencia,
      huellaSolicitud,
    );
    if (anterior) return anterior;
    const tasaIgv = 0;

    let serieNotaVenta = "";
    if (tipoComprobante === "NOTA_VENTA")
      serieNotaVenta = await this.serieActiva("NOTA_VENTA");
    let ventaRegistrada: {
      id: string;
      codigo: string;
      fecha: string;
      tipoComprobante: "BOLETA" | "FACTURA" | "NOTA_VENTA";
      clienteTipoDocumento: string | null;
      clienteNumeroDocumento: string | null;
      clienteNombre: string | null;
      clienteDireccion: string | null;
      clienteCorreo: string | null;
      medioPago: string;
      condicionPago: "CONTADO" | "CREDITO";
      importePagoInicial: string;
      fechaVencimientoPago: string | null;
      cuotasPago: { cuota: number; fechaDePago: string; importe: string }[];
      observacion: string | null;
      subtotal: string;
      tasaIgv: string;
      igv: string;
      total: string;
      estado: string;
      detalles: (typeof ingresosDetalle.$inferInsert)[];
    };
    try {
      ventaRegistrada = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(918273645)`);
        const id = randomUUID();
        let codigo = `ING-${fecha.replaceAll("-", "")}-${id.slice(0, 8).toUpperCase()}`;
        if (tipoComprobante === "NOTA_VENTA") {
          const [correlativo] = await tx
            .insert(correlativosDocumentosInternos)
            .values({ tipo: "NOTA_VENTA", ultimoNumero: 1 })
            .onConflictDoUpdate({
              target: correlativosDocumentosInternos.tipo,
              set: {
                ultimoNumero: sql`${correlativosDocumentosInternos.ultimoNumero} + 1`,
              },
            })
            .returning({ numero: correlativosDocumentosInternos.ultimoNumero });
          codigo = `${serieNotaVenta}-${String(correlativo.numero).padStart(6, "0")}`;
        }
        const idsModelos = [
          ...new Set(
            lineas.flatMap((linea) =>
              linea.tipo === "MOTOTAXI" ? [linea.mototaxiModeloId] : [],
            ),
          ),
        ];
        if (idsModelos.length) await bloquearModelos(tx, idsModelos);
        const detallesGuardados: (typeof ingresosDetalle.$inferInsert)[] = [];
        let subtotalHeader = 0,
          igvHeader = 0,
          totalHeader = 0;

        for (const linea of lineas) {
          let producto:
            | {
                id: string;
                codigoInterno: string;
                nombre: string;
                afectoIgv: boolean;
                afectacionIgv: AfectacionIgv;
                marca: string;
              }
            | undefined;
          let modeloMototaxi: { id: string; codigo: string } | undefined;
          let presentacion:
            | {
                id: string;
                nombre: string;
                unidad: string;
                unidadCodigo: string;
                factor: string;
                precio: string;
              }
            | undefined;
          let descripcion: string,
            nombrePresentacion: string | null = null,
            unidadCodigo: string | null = null,
            factor: string | null = null,
            cantidadBase: string | null = null;
          let precioUnitario: number;
          const afectacionIgv = AFECTACION_VENTA,
            afectoIgv = false;

          if (linea.tipo === "PRODUCTO") {
            const filas = await tx
              .select({
                productoId: productos.id,
                codigo: productos.codigoInterno,
                nombre: productos.nombre,
                afectoIgv: productos.afectoIgv,
                afectacionIgv: productos.afectacionIgv,
                marca: marcasProductos.nombre,
                presentacionId: productosPresentaciones.id,
                presentacion: productosPresentaciones.nombre,
                unidad: unidadesMedida.nombre,
                unidadCodigo: productosPresentaciones.unidadMedidaCodigo,
                factor: productosPresentaciones.factorAUnidadBase,
                precio: preciosProductos.precio,
              })
              .from(productosPresentaciones)
              .innerJoin(
                productos,
                eq(productosPresentaciones.productoId, productos.id),
              )
              .innerJoin(
                marcasProductos,
                eq(productos.marcaId, marcasProductos.id),
              )
              .innerJoin(
                unidadesMedida,
                eq(
                  productosPresentaciones.unidadMedidaCodigo,
                  unidadesMedida.codigo,
                ),
              )
              .innerJoin(
                preciosProductos,
                and(
                  eq(
                    preciosProductos.presentacionId,
                    productosPresentaciones.id,
                  ),
                  eq(preciosProductos.productoId, productos.id),
                  eq(preciosProductos.activo, true),
                ),
              )
              .innerJoin(
                tiposListasPrecio,
                and(
                  eq(preciosProductos.tipoListaPrecioId, tiposListasPrecio.id),
                  eq(tiposListasPrecio.codigo, linea.listaPrecio),
                  eq(tiposListasPrecio.activo, true),
                ),
              )
              .where(
                and(
                  eq(productosPresentaciones.id, linea.presentacionId),
                  eq(productos.activo, true),
                  eq(productosPresentaciones.activo, true),
                  eq(productosPresentaciones.esBase, true),
                  eq(productosPresentaciones.seVende, true),
                  lte(preciosProductos.cantidadMinima, String(linea.cantidad)),
                  sql`(${preciosProductos.vigenteDesde} IS NULL OR ${preciosProductos.vigenteDesde} <= now())`,
                  sql`(${preciosProductos.vigenteHasta} IS NULL OR ${preciosProductos.vigenteHasta} > now())`,
                ),
              )
              .orderBy(
                desc(preciosProductos.cantidadMinima),
                sql`${preciosProductos.vigenteDesde} desc nulls last`,
                desc(preciosProductos.creadoEn),
                asc(preciosProductos.id),
              )
              .limit(1);
            const fila = filas[0];
            if (!fila)
              throw new NotFoundException(
                "El repuesto no está disponible o no tiene un precio vigente para la lista y cantidad seleccionadas.",
              );
            producto = {
              id: fila.productoId,
              codigoInterno: fila.codigo,
              nombre: fila.nombre,
              afectoIgv: fila.afectoIgv,
              afectacionIgv: fila.afectacionIgv as AfectacionIgv,
              marca: fila.marca,
            };
            presentacion = {
              id: fila.presentacionId,
              nombre: fila.presentacion,
              unidad: fila.unidad,
              unidadCodigo: fila.unidadCodigo,
              factor: fila.factor,
              precio: fila.precio,
            };
            descripcion = fila.nombre;
            nombrePresentacion = presentacion.nombre;
            unidadCodigo = presentacion.unidadCodigo;
            factor = presentacion.factor;
            if (
              linea.precioEsperado !== undefined &&
              Number(presentacion.precio) !== linea.precioEsperado
            )
              throw new ConflictException(
                `El precio de ${fila.nombre} cambió. Vuelve a agregar el repuesto para actualizarlo.`,
              );
            precioUnitario = linea.precio ?? Number(presentacion.precio);
            const base = Number(
              (linea.cantidad * Number(presentacion.factor)).toFixed(6),
            );
            cantidadBase = base.toFixed(6);
          } else if (linea.tipo === "MOTOTAXI") {
            const [modelo] = await tx
              .select({
                id: modelosMototaxis.id,
                codigo: modelosMototaxis.codigo,
                nombre: modelosMototaxis.nombre,
                marca: marcasProductos.nombre,
                version: modelosMototaxis.version,
                precio: precioVigenteModelo,
              })
              .from(modelosMototaxis)
              .innerJoin(
                marcasProductos,
                eq(modelosMototaxis.marcaId, marcasProductos.id),
              )
              .where(
                and(
                  eq(modelosMototaxis.id, linea.mototaxiModeloId),
                  eq(modelosMototaxis.activo, true),
                ),
              );
            if (!modelo)
              throw new NotFoundException(
                "El modelo de mototaxi ya no está disponible en el catálogo.",
              );
            if (modelo.precio == null)
              throw new BadRequestException(
                `Configura un precio de venta para ${modelo.marca} ${modelo.nombre}.`,
              );
            if (Number(modelo.precio) !== linea.precio)
              throw new BadRequestException(
                `El precio de ${modelo.marca} ${modelo.nombre} cambió. Vuelve a agregar el modelo para actualizarlo.`,
              );
            modeloMototaxi = modelo;
            descripcion = linea.mototaxiUnidadId
              ? await venderUnidad(tx, {
                  unidadId: linea.mototaxiUnidadId,
                  modeloId: modelo.id,
                  marca: modelo.marca,
                  modelo,
                  usuarioId,
                })
              : [modelo.marca, modelo.nombre, modelo.version]
                  .filter(Boolean)
                  .join(" ")
                  .slice(0, 240);
            unidadCodigo = "NIU";
            precioUnitario = Number(modelo.precio);
          } else {
            descripcion = linea.descripcion;
            precioUnitario = linea.precio;
          }

          const totalBruto = redondear(linea.cantidad * precioUnitario);
          const descuento = linea.descuento ?? 0;
          if (descuento > totalBruto)
            throw new BadRequestException(
              `El descuento de ${descripcion} supera el importe de la línea.`,
            );
          const maximoDescuento =
            (totalBruto *
              validarConfiguracionEntorno().descuentoMaximoPorcentaje) /
            100;
          if (descuento > redondear(maximoDescuento))
            throw new BadRequestException(
              `El descuento máximo permitido es ${validarConfiguracionEntorno().descuentoMaximoPorcentaje}% por línea.`,
            );
          const totalLineaBase = redondear(totalBruto - descuento);
          // Sin IGV: el precio va íntegro a la base.
          const igvLinea = 0;
          const subtotalLinea = totalLineaBase;
          const totalLinea = totalLineaBase;
          if (tipoComprobante !== "NOTA_VENTA" && descripcion.length > 250)
            throw new BadRequestException(
              `La descripción de la línea ${detallesGuardados.length + 1} supera los 250 caracteres permitidos por NubeFact.`,
            );
          subtotalHeader = redondear(subtotalHeader + subtotalLinea);
          igvHeader = redondear(igvHeader + igvLinea);
          totalHeader = redondear(totalHeader + totalLinea);
          detallesGuardados.push({
            id: randomUUID(),
            ingresoId: id,
            tipo: linea.tipo,
            productoId: producto?.id ?? null,
            mototaxiModeloId: modeloMototaxi?.id ?? null,
            mototaxiUnidadId:
              linea.tipo === "MOTOTAXI" ? linea.mototaxiUnidadId : null,
            presentacionId: presentacion?.id ?? null,
            codigoProducto:
              producto?.codigoInterno ?? modeloMototaxi?.codigo ?? null,
            descripcion,
            presentacion: nombrePresentacion,
            unidadMedidaCodigo: unidadCodigo,
            cantidad: linea.cantidad.toFixed(3),
            factorAUnidadBase: factor,
            cantidadBase,
            precioUnitario: precioUnitario.toFixed(4),
            descuento: descuento.toFixed(2),
            afectacionIgv,
            afectoIgv,
            subtotal: subtotalLinea.toFixed(2),
            igv: igvLinea.toFixed(2),
            total: totalLinea.toFixed(2),
          });
        }

        if (
          tipoComprobante === "BOLETA" &&
          totalHeader > 700 &&
          (!clienteTipoDocumento ||
            !clienteNumeroDocumento ||
            !clienteNombre.trim() ||
            clienteNombre === "CLIENTES VARIOS")
        ) {
          throw new BadRequestException(
            "Para una boleta cuyo importe supera S/ 700.00, SUNAT requiere el tipo y número de documento del comprador.",
          );
        }
        if (condicionPago === "CREDITO") {
          if (!clienteId || !clienteNumeroDocumento)
            throw new BadRequestException(
              "Selecciona un cliente identificado con DNI o RUC para venderle al crédito.",
            );
          if (importePagoInicial >= totalHeader)
            throw new BadRequestException(
              "El pago inicial debe ser menor que el total; si se paga todo, registra la venta al contado.",
            );
          const pendiente = redondear(totalHeader - importePagoInicial);
          const sumaCuotas = redondear(
            cuotasPago.reduce((suma, cuota) => suma + Number(cuota.importe), 0),
          );
          if (Math.round(sumaCuotas * 100) !== Math.round(pendiente * 100))
            throw new BadRequestException(
              `Las cuotas suman S/ ${sumaCuotas.toFixed(2)} y deben sumar el saldo pendiente de S/ ${pendiente.toFixed(2)}.`,
            );
        }

        await tx
          .insert(ingresos)
          .values({
            id,
            codigo,
            fecha,
            tipoComprobante,
            clienteId,
            clienteTipoDocumento,
            clienteNumeroDocumento,
            clienteNombre,
            clienteDireccion,
            medioPago,
            condicionPago: condicionPago as "CONTADO" | "CREDITO",
            fechaVencimientoPago,
            cuotasPago,
            importePagoInicial: importePagoInicial.toFixed(2),
            observacion,
            estado: "REGISTRADO",
            subtotal: subtotalHeader.toFixed(2),
            tasaIgv: tasaIgv.toFixed(2),
            igv: igvHeader.toFixed(2),
            total: totalHeader.toFixed(2),
            usuarioId,
            claveIdempotencia,
            huellaSolicitud,
          });
        await tx.insert(ingresosDetalle).values(detallesGuardados);
        for (const detalle of detallesGuardados) {
          if (
            detalle.tipo === "MOTOTAXI" &&
            detalle.mototaxiModeloId &&
            detalle.id
          ) {
            await moverSaldoModelo(tx, {
              modeloId: detalle.mototaxiModeloId,
              tipo: "VENTA",
              origenId: detalle.id,
              diferencia: -Number(detalle.cantidad),
              usuarioId,
            });
            continue;
          }
          if (
            detalle.tipo !== "PRODUCTO" ||
            !detalle.productoId ||
            !detalle.cantidadBase
          )
            continue;
          // Se vende aunque no haya existencias: el saldo puede quedar negativo hasta registrar la compra.
          await tx
            .insert(saldosStock)
            .values({ productoId: detalle.productoId, cantidad: "0" })
            .onConflictDoNothing();
          await tx
            .update(saldosStock)
            .set({
              cantidad: sql`${saldosStock.cantidad} - ${detalle.cantidadBase}`,
              actualizadoEn: new Date(),
            })
            .where(eq(saldosStock.productoId, detalle.productoId));
          const [costo] = await tx
            .select({
              valor: sql<string>`coalesce(sum(${entradasStockDetalle.cantidadBase} * ${entradasStockDetalle.costoUnitario} / nullif(${entradasStockDetalle.factorAUnidadBase}, 0)) / nullif(sum(${entradasStockDetalle.cantidadBase}), 0), 0)::numeric(14,6)`,
            })
            .from(entradasStockDetalle)
            .where(
              and(
                eq(entradasStockDetalle.productoId, detalle.productoId),
                lineaRepuestoVigente,
              ),
            );
          await tx
            .insert(movimientosStock)
            .values({
              productoId: detalle.productoId,
              tipo: "SALIDA",
              origenTipo: "INGRESO",
              origenId: id,
              origenDetalleId: detalle.id!,
              cantidadBase: detalle.cantidadBase,
              costoUnitarioBase: costo?.valor ?? "0",
              usuarioId,
            });
        }
        await validarSaldoSinFicha(
          tx,
          lineas.flatMap((linea) =>
            linea.tipo === "MOTOTAXI" && !linea.mototaxiUnidadId
              ? [linea.mototaxiModeloId]
              : [],
          ),
        );
        return {
          id,
          codigo,
          fecha,
          tipoComprobante: tipoComprobante as
            "BOLETA" | "FACTURA" | "NOTA_VENTA",
          clienteTipoDocumento,
          clienteNumeroDocumento,
          clienteNombre,
          clienteDireccion,
          clienteCorreo,
          medioPago,
          condicionPago: condicionPago as "CONTADO" | "CREDITO",
          importePagoInicial: importePagoInicial.toFixed(2),
          fechaVencimientoPago,
          cuotasPago,
          observacion,
          subtotal: subtotalHeader.toFixed(2),
          tasaIgv: tasaIgv.toFixed(2),
          igv: igvHeader.toFixed(2),
          total: totalHeader.toFixed(2),
          estado: "REGISTRADO",
          detalles: detallesGuardados,
        };
      });
    } catch (error) {
      let causa: unknown = error;
      let esDuplicado = false;
      while (typeof causa === "object" && causa !== null) {
        if ("code" in causa && causa.code === "23505") {
          esDuplicado = true;
          break;
        }
        causa = "cause" in causa ? causa.cause : undefined;
      }
      if (esDuplicado) {
        const repetida = await this.recuperarPorIdempotencia(
          claveIdempotencia,
          huellaSolicitud,
        );
        if (repetida) return repetida;
        throw new ConflictException(
          "La venta ya fue registrada por otra solicitud.",
        );
      }
      throw error;
    }
    if (ventaRegistrada.tipoComprobante === "NOTA_VENTA") {
      let archivos: {
        guardados: { id: string; tipo: string; nombre: string; ruta: string }[];
        errores: { tipo: string; mensaje: string }[];
      };
      try {
        const archivo = await this.almacenamiento.archivarDocumentoNotaVenta({
          ...ventaRegistrada,
          detalles: ventaRegistrada.detalles.map((detalle) => ({
            ...detalle,
            unidadMedidaCodigo: detalle.unidadMedidaCodigo ?? null,
          })),
        });
        archivos = {
          guardados: [
            {
              id: archivo.id,
              tipo: "HTML",
              nombre: archivo.nombre,
              ruta: archivo.ruta,
            },
          ],
          errores: [],
        };
      } catch (causa) {
        archivos = {
          guardados: [],
          errores: [
            {
              tipo: "HTML",
              mensaje:
                causa instanceof Error
                  ? causa.message
                  : "No se pudo archivar la nota de venta.",
            },
          ],
        };
      }
      await db
        .update(ingresos)
        .set({ datosNubefact: { archivos } })
        .where(eq(ingresos.id, ventaRegistrada.id));
      if (cotizacionVinculada)
        await db
          .update(cotizaciones)
          .set({
            ingresoId: ventaRegistrada.id,
            estado: "CONVERTIDA",
            actualizadoEn: new Date(),
          })
          .where(
            and(
              eq(cotizaciones.id, cotizacionVinculada.id),
              isNull(cotizaciones.ingresoId),
            ),
          );
      return { ...ventaRegistrada, nubefact: null, archivos };
    }
    const detallesEmitidos = await db
      .select()
      .from(ingresosDetalle)
      .where(eq(ingresosDetalle.ingresoId, ventaRegistrada.id));
    const comprobanteRegistrado = {
      ...ventaRegistrada,
      tipoComprobante: ventaRegistrada.tipoComprobante as "BOLETA" | "FACTURA",
    };
    const nubefact = await this.emitirComprobante(
      comprobanteRegistrado,
      detallesEmitidos,
    );
    if (cotizacionVinculada)
      await db
        .update(cotizaciones)
        .set({
          ingresoId: ventaRegistrada.id,
          estado: "CONVERTIDA",
          actualizadoEn: new Date(),
        })
        .where(
          and(
            eq(cotizaciones.id, cotizacionVinculada.id),
            isNull(cotizaciones.ingresoId),
          ),
        );
    const { clienteCorreo: _clienteCorreo, ...ventaRespuesta } =
      ventaRegistrada;
    return { ...ventaRespuesta, estado: nubefact.estado, nubefact };
  }
}

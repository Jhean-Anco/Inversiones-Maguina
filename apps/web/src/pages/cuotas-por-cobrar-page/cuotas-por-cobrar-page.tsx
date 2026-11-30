import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Wallet } from "lucide-react";
import { ListadoMaestro } from "../../components/ui/listado-maestro/listado-maestro";
import { BotonAccion } from "../../components/ui/boton-accion";
import { IconoWhatsApp } from "../../components/ui/icono-whatsapp";
import { NotificacionFlotante } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { PagoIngresoDialog } from "../../components/ingresos/pago-ingreso-dialog/pago-ingreso-dialog";
import { servicioIngresos, type CuotaPorCobrar, type CuotasPorCobrar, type EstadoCuotaPorCobrar } from "../../services/ingresos.service";
import { ventasClasses as c } from "../ventas-page/ventas-classes";
import { fecha, soles } from "../ventas-page/ventas-formatters";
import "./cuotas-por-cobrar.css";

const etiquetasEstado: Record<EstadoCuotaPorCobrar, string> = { VENCIDAS: "Vencidas", POR_VENCER: "Por vencer", TODAS: "Todas" };
const tonoVencida = "border-[#efcfcd] bg-[#fff4f3] text-[#9b2c2c]";
const tonoPorVencer = "border-[#c8deed] bg-[#eef6fb] text-[#17628b]";
const encabezado = <tr><th>Vencimiento</th><th>Comprobante</th><th>Cliente</th><th>Cuota</th><th>Pendiente</th><th>Estado</th><th>Acciones</th></tr>;

/** Número de WhatsApp de un celular peruano (9 dígitos que empiezan con 9), o null. */
export function numeroWhatsApp(telefono: string | null) {
  const digitos = telefono?.replace(/\D/g, "") ?? "";
  return /^9\d{8}$/.test(digitos) ? `51${digitos}` : /^519\d{8}$/.test(digitos) ? digitos : null;
}

function FilaCuota({ cuota, onPagar }: { cuota: CuotaPorCobrar; onPagar: (cuota: CuotaPorCobrar) => void }) {
  const cliente = cuota.clienteNombre?.trim() || "Clientes varios";
  const vencida = cuota.diasVencida > 0;
  const whatsapp = numeroWhatsApp(cuota.clienteTelefono);
  const recordar = () => window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola ${cliente}, te escribimos de *Inversiones Maguiña*. Te recordamos la cuota ${cuota.cuota} de ${cuota.totalCuotas} del comprobante ${cuota.codigoComprobante}, por ${soles(cuota.pendiente)}, ${vencida ? `vencida el ${fecha(cuota.fechaVencimiento)}` : `que vence el ${fecha(cuota.fechaVencimiento)}`}. ¡Gracias!`)}`, "_blank", "noopener,noreferrer");
  return <tr>
    <td>{fecha(cuota.fechaVencimiento)}</td>
    <td><strong className={c.documentCode}>{cuota.codigoComprobante}</strong><span className={c.minorText}>{cuota.tipoComprobante === "FACTURA" ? "Factura" : "Boleta"} · {fecha(cuota.fechaEmision)}</span></td>
    <td><span className={c.clientName}>{cliente}</span>{cuota.clienteNumeroDocumento && <span className={c.minorText}>{cuota.clienteNumeroDocumento}</span>}</td>
    <td>{cuota.cuota} de {cuota.totalCuotas}<span className={c.minorText}>de {soles(cuota.importeCuota)}</span></td>
    <td><strong className={c.total}>{soles(cuota.pendiente)}</strong><span className={c.minorText}>Saldo venta {soles(cuota.saldoVenta)}</span></td>
    <td><span className={`${c.status} ${vencida ? tonoVencida : tonoPorVencer}`}><i aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-current" />{vencida ? "Vencida" : "Por vencer"}</span>
      {vencida && <span className={c.minorText}>Hace {cuota.diasVencida} {cuota.diasVencida === 1 ? "día" : "días"}</span>}</td>
    <td><div className={c.rowActions}>
      <BotonAccion tono="positiva" etiqueta={`Registrar pago de ${cuota.codigoComprobante}`} onClick={() => onPagar(cuota)} icono={<Wallet aria-hidden="true" size={16} />} />
      {whatsapp && <BotonAccion tono="positiva" etiqueta={`Recordar por WhatsApp la cuota ${cuota.cuota} de ${cuota.codigoComprobante}`} onClick={recordar} icono={<IconoWhatsApp size={19} />} />}
    </div></td>
  </tr>;
}

/** Cuotas pendientes de las ventas al crédito; por defecto, las vencidas. */
export function CuotasPorCobrarPage() {
  const [estado, setEstado] = useState<EstadoCuotaPorCobrar>("VENCIDAS");
  const [busqueda, setBusqueda] = useState("");
  const [datos, setDatos] = useState<CuotasPorCobrar | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [cuotaEnPago, setCuotaEnPago] = useState<CuotaPorCobrar | null>(null);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    let vigente = true;
    const espera = window.setTimeout(() => {
      setCargando(true);
      servicioIngresos.listarCuotasPorCobrar(estado, busqueda)
        .then((respuesta) => { if (vigente) { setDatos(respuesta); setError(""); } })
        .catch((problema) => { if (vigente) setError(problema instanceof Error ? problema.message : "No se pudieron cargar las cuotas."); })
        .finally(() => { if (vigente) setCargando(false); });
    }, busqueda ? 300 : 0);
    return () => { vigente = false; window.clearTimeout(espera); };
  }, [estado, busqueda, revision]);

  return <section className={`${c.page} cuotas-por-cobrar-page`}>
    <div className={c.filtrosLinea}>
      <label className={`${c.search} ${c.buscadorLinea} listado-maestro-busqueda-icono`}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><input type="search" value={busqueda} placeholder="Buscar por comprobante o cliente" aria-label="Buscar cuotas" onChange={(evento) => setBusqueda(evento.target.value)} /></label>
      <label className={`${c.selectField} ${c.selectLinea}`}><select aria-label="Filtrar por estado" value={estado} onChange={(evento) => setEstado(evento.target.value as EstadoCuotaPorCobrar)}>
        {(Object.keys(etiquetasEstado) as EstadoCuotaPorCobrar[]).map((clave) => <option key={clave} value={clave}>{etiquetasEstado[clave]}{datos ? ` (${datos.conteos[clave]} · ${soles(datos.totales[clave])})` : ""}</option>)}
      </select><ChevronDown aria-hidden="true" /></label>
    </div>
    <ListadoMaestro
      variante="tabla"
      titulo="Cuotas por cobrar"
      registros={datos?.items ?? []}
      cargando={cargando && !datos}
      error={error}
      vacio={<div className={c.empty}><strong>{estado === "VENCIDAS" ? "No hay cuotas vencidas" : "No hay cuotas para mostrar"}</strong><span>Las cuotas aparecen al emitir ventas al crédito.</span></div>}
      claseCabecera={c.header}
      centrarCeldas={false}
      paginacion={{ modo: "local" }}
      encabezadoTabla={encabezado}
      renderizarFila={(cuota) => <FilaCuota key={`${cuota.ingresoId}-${cuota.cuota}`} cuota={cuota} onPagar={setCuotaEnPago} />}
      claseTabla={`${c.table} cuotas-tabla`}
      claseContenedor={c.tableScroll}
    />
    {mensaje && <NotificacionFlotante tipo="exito" mensaje={mensaje} onCerrar={() => setMensaje("")} />}
    {cuotaEnPago && createPortal(<PagoIngresoDialog ingresoId={cuotaEnPago.ingresoId} total={cuotaEnPago.totalVenta}
      onPaymentRecorded={() => { setMensaje(`Pago registrado en ${cuotaEnPago.codigoComprobante}.`); setRevision((actual) => actual + 1); }}
      onClose={() => setCuotaEnPago(null)} />, document.body)}
  </section>;
}

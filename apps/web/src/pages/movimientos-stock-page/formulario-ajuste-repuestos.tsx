import "../ordenes-servicio-page/orden-servicio-editor.css";
import "./formulario-ajuste-repuestos.css";
import { useEscanerArticulos } from "../../hooks/use-lector-codigo-barras";
import { servicioMovimientosStock } from "../../services/inventario/movimientos-stock.service";
import { ArrowLeft, ArrowRight, ChevronDown, MessageSquareText, Plus, Save, Search } from "lucide-react";
import { useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { MAX_RESULTADOS_CATALOGO, MIN_CARACTERES_BUSQUEDA_CATALOGO } from "../../components/catalogo/use-catalogo-recientes";
import { TablaLineasAjuste, saldoFinal } from "../../components/inventario/lineas-ajuste";
import { NotificacionFlotante } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { useConfirmarCancelacionFormulario } from "../../hooks/use-confirmar-cancelacion-formulario";
import { MOTIVOS_AJUSTE, type ModuloMovimientosStock } from "../../hooks/use-movimientos-stock";
import { useViewportProfile } from "../../utilidades/use-viewport-profile";

const LIMITE_OBSERVACION = 1000;

function Tarjeta({ paso, id, titulo, children }: { paso: number; id: string; titulo: string; children: ReactNode }) {
  return <section className="os-tarjeta" aria-labelledby={id}>
    <div className="os-tarjeta-cabecera"><div className="os-titulo"><span className="os-paso" aria-hidden="true">{paso}</span><h3 id={id}>{titulo}</h3></div></div>
    {children}
  </section>;
}

/** Ajuste de inventario de uno o varios repuestos: cada línea aumenta, disminuye o fija el stock por conteo. */
export function FormularioAjusteRepuestos({ modulo }: { modulo: ModuloMovimientosStock }) {
  const { cerrarModal, guardando, error, setError, guardar, productoBusqueda, setProductoBusqueda, productosEncontrados, buscandoProductos,
    elegirProducto, productosRecientes, elegirProductoReciente, lineas, cambiarLinea, quitarLinea,
    motivo, setMotivo, observacion, setObservacion } = modulo;
  useEscanerArticulos({
    buscar: (codigo) => servicioMovimientosStock.buscarProductos(codigo),
    codigoDe: (producto) => producto.codigo, alEncontrar: modulo.elegirProducto, alError: setError,
  });
  const formulario = useRef<HTMLFormElement>(null);
  const firma = JSON.stringify({ lineas: lineas.map(({ id, tipo, cantidad }) => ({ id, tipo, cantidad })), motivo, observacion });
  const cancelar = useConfirmarCancelacionFormulario(formulario, cerrarModal, "el ajuste de inventario", firma);
  const consulta = productoBusqueda.trim();
  const completas = lineas.filter((linea) => linea.cantidad.trim());
  const aumentos = completas.filter((linea) => saldoFinal(linea) > linea.actual).length;
  const disminuciones = completas.filter((linea) => saldoFinal(linea) < linea.actual).length;
  const negativas = lineas.some((linea) => saldoFinal(linea) < 0);
  // Celular y tablet: datos y resumen en dos pantallas.
  const enPasos = useViewportProfile() !== "laptop";
  const [paso, setPaso] = useState<1 | 2>(1);
  const verDatos = !enPasos || paso === 1;
  const verResumen = !enPasos || paso === 2;
  const cambiarPaso = (evento: MouseEvent<HTMLButtonElement>, destino: 1 | 2) => {
    if (destino === 2) {
      if (!lineas.length) { setError("Agrega al menos un repuesto al ajuste."); return; }
      if (!evento.currentTarget.form?.reportValidity()) return;
    }
    evento.currentTarget.closest(".os-editor")?.scrollTo?.({ top: 0 });
    setPaso(destino);
  };

  function enviar(evento: FormEvent<HTMLFormElement>) { void guardar(evento); }

  return <div className="os-editor ajuste-repuestos-editor">
    {error && <NotificacionFlotante mensaje={error} onCerrar={() => setError("")} />}
    <form ref={formulario} className="os-formulario" onSubmit={enviar} aria-busy={guardando}>
      <div className="os-indicadores">
        <span className="os-chip border-[#c8deed] bg-[#eef6fb] text-[#17628b]"><i className="bg-[#2a8bbd]" aria-hidden="true" />Quedará en el historial</span>
        <div className="os-numero"><span>REPUESTOS</span><strong>{lineas.length}</strong></div>
      </div>

      <div className={`os-disposicion${enPasos ? " es-pasos" : ""}`}>
        {verDatos && <fieldset className="os-columna ajuste-rep-columna" disabled={guardando}>
          <Tarjeta paso={1} id="ajuste-titulo-repuesto" titulo="Repuestos a ajustar *">
            <div className="os-buscador">
              <label className="os-buscador-campo">
                <Search aria-hidden="true" size={18} strokeWidth={2} />
                <input type="search" autoFocus value={productoBusqueda} autoComplete="off" placeholder="Buscar repuesto por nombre, código o marca…" aria-label="Buscar repuesto para ajustar"
                  onChange={(evento) => { setError(""); setProductoBusqueda(evento.target.value); }} onKeyDown={(evento) => { if (evento.key === "Enter") evento.preventDefault(); }} />
              </label>
              {consulta ? <div className="os-resultados" aria-live="polite">
                {consulta.length < MIN_CARACTERES_BUSQUEDA_CATALOGO ? <p className="os-resultados-estado">Escribe al menos cuatro caracteres para buscar en inventario.</p>
                  : buscandoProductos ? <p className="os-resultados-estado">Buscando en inventario…</p>
                  : productosEncontrados.length ? productosEncontrados.slice(0, MAX_RESULTADOS_CATALOGO).map((producto) => <button className="os-resultado" key={producto.id} type="button" onClick={() => elegirProducto(producto)}>
                    <span className="os-resultado-datos"><strong>{producto.nombre}</strong><small>{[producto.marca, producto.unidad, `Stock: ${Number(producto.cantidadActual).toLocaleString("es-PE")}`].filter(Boolean).join(" · ")}</small></span>
                    <Plus aria-hidden="true" size={16} />
                  </button>)
                  : <div className="os-resultados-estado"><strong>No hay repuestos para mostrar</strong><span>No encontramos «{consulta}» en inventario.</span></div>}
              </div> : <div className="os-recientes" aria-live="polite">
                <span className="os-recientes-titulo">Últimos repuestos seleccionados</span>
                {productosRecientes.length ? productosRecientes.map((item) => <button className="os-reciente" key={item.id} type="button" aria-label={`Volver a elegir ${item.nombre}`} title={item.detalle ?? undefined}
                  onClick={() => void elegirProductoReciente(item)}><Plus aria-hidden="true" size={13} strokeWidth={2.4} />{item.nombre}</button>)
                  : <span className="os-recientes-vacio">Aún no has seleccionado repuestos.</span>}
              </div>}
            </div>
            <TablaLineasAjuste lineas={lineas} enteros={false} alCambiar={cambiarLinea} alQuitar={quitarLinea} />
          </Tarjeta>

          <Tarjeta paso={2} id="ajuste-titulo-detalle" titulo="Motivo del ajuste">
            <div className="os-campos ajuste-rep-datos">
              <label className="os-campo">Motivo *
                <span className="os-select">
                  <select value={motivo} onChange={(evento) => setMotivo(evento.target.value)} required>
                    {MOTIVOS_AJUSTE.map((opcion) => <option key={opcion.codigo} value={opcion.codigo}>{opcion.nombre}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" size={16} />
                </span>
              </label>
            </div>
          </Tarjeta>

          <Tarjeta paso={3} id="ajuste-titulo-observacion" titulo="Observación">
            <div className="os-revision">
              <label className="os-campo">
                <span className="os-revision-titulo"><MessageSquareText aria-hidden="true" size={16} />Observación del ajuste <em className="os-opcional">Opcional</em></span>
                <textarea maxLength={LIMITE_OBSERVACION} rows={3} value={observacion} onChange={(evento) => setObservacion(evento.target.value)}
                  placeholder="Ej. En el conteo del viernes faltaron 2 filtros de aceite; se encontraron dañados en el almacén." />
                <small className="os-ayuda os-contador">{observacion.length}/{LIMITE_OBSERVACION}</small>
              </label>
            </div>
          </Tarjeta>
          {enPasos && <div className="os-acciones os-acciones-paso">
            <button className="os-guardar" type="button" disabled={!lineas.length} onClick={(evento) => cambiarPaso(evento, 2)}>Continuar al resumen<ArrowRight aria-hidden="true" size={18} /></button>
            <button className="os-cancelar" type="button" onClick={cancelar.solicitarCancelacion}>Cancelar</button>
          </div>}
        </fieldset>}

        {verResumen && <aside className="os-resumen" aria-label="Resumen del ajuste">
          {enPasos && <button className="os-volver" type="button" disabled={guardando} onClick={(evento) => cambiarPaso(evento, 1)}><ArrowLeft aria-hidden="true" size={16} />Volver a los datos</button>}
          <h3>Resumen del ajuste</h3>
          <dl className="os-importes">
            <div><dt>Repuestos</dt><dd>{lineas.length || "Pendiente"}</dd></div>
            <div><dt>Aumentan</dt><dd className={aumentos ? "ajuste-alza" : undefined}>{aumentos}</dd></div>
            <div><dt>Disminuyen</dt><dd className={disminuciones ? "ajuste-baja" : undefined}>{disminuciones}</dd></div>
            <div className="es-total"><dt>Líneas completas</dt><dd aria-live="polite" className={negativas ? "ajuste-baja" : undefined}>{completas.length}/{lineas.length}</dd></div>
          </dl>
          <p className="ajuste-nota">Todas las líneas se registran juntas con tu usuario, el motivo y la fecha; si una falla, no se aplica ninguna. No se puede retirar más stock del disponible.</p>
          <div className="os-acciones">
            <button className="os-guardar" type="submit" disabled={guardando || !lineas.length}><Save aria-hidden="true" size={18} />{guardando ? "Registrando ajuste…" : "Registrar ajuste"}</button>
            <button className="os-cancelar" type="button" disabled={guardando} onClick={cancelar.solicitarCancelacion}>Cancelar</button>
          </div>
        </aside>}
      </div>
    </form>
    {cancelar.dialogo}
  </div>;
}

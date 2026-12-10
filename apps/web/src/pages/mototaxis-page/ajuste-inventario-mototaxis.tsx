import "../ordenes-servicio-page/orden-servicio-editor.css";
import "../movimientos-stock-page/formulario-ajuste-repuestos.css";
import { useEscanerArticulos } from "../../hooks/use-lector-codigo-barras";
import { ArrowLeft, ArrowRight, ChevronDown, MessageSquareText, Plus, Save, Search } from "lucide-react";
import { MAX_RESULTADOS_CATALOGO, useCatalogoRecientes } from "../../components/catalogo/use-catalogo-recientes";
import { MOTIVOS_AJUSTE } from "../../hooks/use-movimientos-stock";
import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { RegistrarAccionPrincipal } from "../../components/ui/accion-principal/accion-principal";
import { ListadoMaestro } from "../../components/ui/listado-maestro/listado-maestro";
import { NotificacionFlotante } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { useConfirmarCancelacionFormulario } from "../../hooks/use-confirmar-cancelacion-formulario";
import { ErrorApi } from "../../services/api-cliente";
import { servicioMototaxis, type AjusteInventarioMototaxi, type ModeloMototaxi } from "../../services/mototaxis.service";
import { TablaLineasAjuste, saldoFinal, validarLineas, type LineaAjuste } from "../../components/inventario/lineas-ajuste";
import { useViewportProfile } from "../../utilidades/use-viewport-profile";
import { ventasClasses as c } from "../ventas-page/ventas-classes";
import "./mototaxis-listado.css";

const LIMITE_OBSERVACION = 2000;
const fechaHora = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" });
const nombreModelo = (marca: string, modelo: string, version: string | null) => `${marca} ${modelo}${version ? ` ${version}` : ""}`;
const conSigno = (valor: number) => `${valor > 0 ? "+" : valor < 0 ? "−" : ""}${Math.abs(valor)}`;

// Ajustes ya registrados: sin chips de estado; la píldora indica si el stock subió, bajó o no cambió.
const tonos = {
  ALZA: { etiqueta: "Aumento", caja: "border-[#b3d8c4] bg-[#e4f3ec] text-[#1b5e40]", punto: "bg-[#1b5e40]" },
  BAJA: { etiqueta: "Disminución", caja: "border-[#efcfcd] bg-[#fff4f3] text-[#9b2c2c]", punto: "bg-[#9b2c2c]" },
  SIN_CAMBIO: { etiqueta: "Sin diferencia", caja: "border-[#dbe3e9] bg-[#f3f6f9] text-[#52697d]", punto: "bg-[#52697d]" },
} as const;

type FiltroAjuste = "TODOS" | keyof typeof tonos;
const tipoAjuste = (ajuste: AjusteInventarioMototaxi): keyof typeof tonos => {
  const variacion = ajuste.cantidadContada - ajuste.cantidadSistema;
  return !ajuste.aplicado || variacion === 0 ? "SIN_CAMBIO" : variacion > 0 ? "ALZA" : "BAJA";
};

const encabezado = <tr><th>Fecha y hora</th><th>Modelo</th><th>Anterior</th><th>Variación</th><th>Final</th><th>Motivo</th><th>Responsable</th></tr>;

function FilaAjuste({ ajuste }: { ajuste: AjusteInventarioMototaxi }) {
  const variacion = ajuste.cantidadContada - ajuste.cantidadSistema;
  const tono = tonos[tipoAjuste(ajuste)];
  return <tr>
    <td className="whitespace-nowrap [font-variant-numeric:tabular-nums] text-[#142b42]"><time dateTime={ajuste.creadoEn}>{fechaHora.format(new Date(ajuste.creadoEn))}</time></td>
    <td>
      <strong className={c.clientName}>{nombreModelo(ajuste.marca, ajuste.modelo, ajuste.version)}</strong>
      <small className={c.minorText}>{ajuste.codigo}</small>
    </td>
    <td className="[font-variant-numeric:tabular-nums]">{ajuste.cantidadSistema}</td>
    <td>
      <span className={`${c.status} ${tono.caja}`} title={ajuste.aplicado ? tono.etiqueta : "Registro histórico: no modificó existencias"}><i className={`h-[7px] w-[7px] rounded-full ${tono.punto}`} aria-hidden="true" />{ajuste.aplicado ? `${conSigno(variacion)} und.` : "Histórico"}</span>
    </td>
    <td><span className={c.total}>{ajuste.aplicado ? ajuste.cantidadContada : "—"}</span></td>
    <td>
      <span className="block">{ajuste.motivo}</span>
      {ajuste.observacion && <small className={c.itemDetail} title={ajuste.observacion}>{ajuste.observacion}</small>}
    </td>
    <td>{ajuste.usuario}</td>
  </tr>;
}

function Tarjeta({ paso, id, titulo, children }: { paso: number; id: string; titulo: string; children: ReactNode }) {
  return <section className="os-tarjeta" aria-labelledby={id}>
    <div className="os-tarjeta-cabecera"><div className="os-titulo"><span className="os-paso" aria-hidden="true">{paso}</span><h3 id={id}>{titulo}</h3></div></div>
    {children}
  </section>;
}

const normalizar = (texto: string) => texto.toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Ajuste de inventario de uno o varios modelos de mototaxi: cada línea aumenta, disminuye o fija el stock por conteo. */
function FormularioAjusteMototaxis({ modelos, alCerrar, alGuardar }: { modelos: ModeloMototaxi[]; alCerrar: () => void; alGuardar: (mensaje: string) => void }) {
  const formulario = useRef<HTMLFormElement>(null);
  const recientes = useCatalogoRecientes("mototaxis-modelos");
  const [busqueda, setBusqueda] = useState("");
  const [lineas, setLineas] = useState<LineaAjuste[]>([]);
  const [motivo, setMotivo] = useState<string>(MOTIVOS_AJUSTE[0].nombre);
  const [observacion, setObservacion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const firma = JSON.stringify({ lineas: lineas.map(({ id, tipo, cantidad }) => ({ id, tipo, cantidad })), motivo, observacion });
  const cancelar = useConfirmarCancelacionFormulario(formulario, alCerrar, "el ajuste de inventario", firma);
  const consulta = busqueda.trim();
  const encontrados = useMemo(() => {
    const termino = normalizar(consulta);
    if (!termino) return [];
    return modelos.filter((modelo) => normalizar([modelo.marca, modelo.nombre, modelo.version, modelo.codigo].filter(Boolean).join(" ")).includes(termino)).slice(0, MAX_RESULTADOS_CATALOGO);
  }, [consulta, modelos]);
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
      if (!lineas.length) { setError("Agrega al menos un modelo al ajuste."); return; }
      if (!evento.currentTarget.form?.reportValidity()) return;
    }
    evento.currentTarget.closest(".os-editor")?.scrollTo?.({ top: 0 });
    setPaso(destino);
  };

  function elegir(modelo: ModeloMototaxi) {
    setBusqueda(""); setError("");
    setLineas((actuales) => actuales.some((linea) => linea.id === modelo.id)
      ? actuales.map((linea) => linea.id === modelo.id ? { ...linea, cantidad: String((Number(linea.cantidad) || 0) + 1) } : linea)
      : [...actuales, {
      id: modelo.id, nombre: nombreModelo(modelo.marca, modelo.nombre, modelo.version), detalle: modelo.codigo, unidad: "und.",
      actual: modelo.stockDisponible, saldoReferencia: String(modelo.stockDisponible), tipo: "INGRESO", cantidad: "",
    }]);
    recientes.registrar({ id: modelo.id, nombre: nombreModelo(modelo.marca, modelo.nombre, modelo.version), codigo: modelo.codigo, detalle: modelo.categoriaVehicular });
  }
  useEscanerArticulos({
    buscar: async (codigo) => modelos.filter((modelo) => modelo.codigo.trim().toLocaleLowerCase("es-PE") === codigo.trim().toLocaleLowerCase("es-PE")),
    codigoDe: (modelo) => modelo.codigo, alEncontrar: elegir, alError: setError,
  });
  const cambiarLinea = (id: string, cambios: Partial<Pick<LineaAjuste, "tipo" | "cantidad">>) => setLineas((actuales) => actuales.map((linea) => linea.id === id ? { ...linea, ...cambios } : linea));
  const quitarLinea = (id: string) => setLineas((actuales) => actuales.filter((linea) => linea.id !== id));

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const problema = validarLineas(lineas, { enteros: true });
    if (problema) { setError(problema); return; }
    if (lineas.some((linea) => saldoFinal(linea) > 2_147_483_647)) { setError("La cantidad es demasiado grande."); return; }
    setGuardando(true); setError("");
    try {
      const resultado = await servicioMototaxis.crearAjustesInventarioLote({
        lineas: lineas.map((linea) => ({ modeloId: linea.id, cantidadSistema: linea.actual, cantidadContada: saldoFinal(linea) })), motivo, observacion,
      });
      const [primero] = resultado.ajustes;
      alGuardar(resultado.ajustes.length === 1 ? `Ajuste ${primero.codigo} aplicado. Saldo final: ${primero.cantidadContada} mototaxis.` : `Ajuste aplicado a ${resultado.ajustes.length} modelos de mototaxi.`);
    } catch (problema) { setError(problema instanceof ErrorApi || problema instanceof Error ? problema.message : "No se pudo registrar el ajuste."); }
    finally { setGuardando(false); }
  }

  return <div className="os-editor ajuste-repuestos-editor ajuste-moto-editor">
    {error && <NotificacionFlotante mensaje={error} onCerrar={() => setError("")} />}
    <form ref={formulario} className="os-formulario" onSubmit={(evento) => void guardar(evento)} aria-busy={guardando}>
      <div className="os-indicadores">
        <span className="os-chip border-[#c8deed] bg-[#eef6fb] text-[#17628b]"><i className="bg-[#2a8bbd]" aria-hidden="true" />Quedará en el historial</span>
        <div className="os-numero"><span>MODELOS</span><strong>{lineas.length}</strong></div>
      </div>

      <div className={`os-disposicion${enPasos ? " es-pasos" : ""}`}>
        {verDatos && <fieldset className="os-columna ajuste-rep-columna" disabled={guardando}>
          <Tarjeta paso={1} id="ajuste-moto-titulo-modelo" titulo="Modelos a ajustar *">
            <div className="os-buscador">
              <label className="os-buscador-campo">
                <Search aria-hidden="true" size={18} strokeWidth={2} />
                <input type="search" autoFocus value={busqueda} autoComplete="off" placeholder="Buscar modelo por marca, nombre o código…" aria-label="Buscar modelo para ajustar"
                  onChange={(evento) => { setError(""); setBusqueda(evento.target.value); }} onKeyDown={(evento) => { if (evento.key === "Enter") evento.preventDefault(); }} />
              </label>
              {consulta ? <div className="os-resultados" aria-live="polite">
                {encontrados.length ? encontrados.map((modelo) => <button className="os-resultado" key={modelo.id} type="button" onClick={() => elegir(modelo)}>
                  <span className="os-resultado-datos"><strong>{nombreModelo(modelo.marca, modelo.nombre, modelo.version)}</strong><small>{modelo.categoriaVehicular} · Stock: {modelo.stockDisponible}</small></span>
                  <Plus aria-hidden="true" size={16} />
                </button>)
                  : <div className="os-resultados-estado"><strong>No hay modelos para mostrar</strong><span>No encontramos «{consulta}» en inventario.</span></div>}
              </div> : <div className="os-recientes" aria-live="polite">
                <span className="os-recientes-titulo">Últimos modelos seleccionados</span>
                {recientes.recientes.filter((item) => modelos.some((modelo) => modelo.id === item.id)).length
                  ? recientes.recientes.map((item) => { const modelo = modelos.find((m) => m.id === item.id); return modelo && <button className="os-reciente" key={item.id} type="button" aria-label={`Volver a elegir ${item.nombre}`}
                    onClick={() => elegir(modelo)}><Plus aria-hidden="true" size={13} strokeWidth={2.4} />{item.nombre}</button>; })
                  : <span className="os-recientes-vacio">Aún no has seleccionado modelos.</span>}
              </div>}
            </div>
            <TablaLineasAjuste lineas={lineas} enteros alCambiar={cambiarLinea} alQuitar={quitarLinea} />
          </Tarjeta>

          <Tarjeta paso={2} id="ajuste-moto-titulo-detalle" titulo="Motivo del ajuste">
            <div className="os-campos ajuste-rep-datos">
              <label className="os-campo">Motivo *
                <span className="os-select">
                  <select value={motivo} onChange={(evento) => setMotivo(evento.target.value)} required>
                    {MOTIVOS_AJUSTE.map((opcion) => <option key={opcion.codigo} value={opcion.nombre}>{opcion.nombre}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" size={16} />
                </span>
              </label>
            </div>
          </Tarjeta>

          <Tarjeta paso={3} id="ajuste-moto-titulo-observacion" titulo="Observación">
            <div className="os-revision">
              <label className="os-campo">
                <span className="os-revision-titulo"><MessageSquareText aria-hidden="true" size={16} />Observación del ajuste <em className="os-opcional">Opcional</em></span>
                <textarea maxLength={LIMITE_OBSERVACION} rows={3} value={observacion} onChange={(evento) => setObservacion(evento.target.value)}
                  placeholder="Ej. En el conteo del viernes faltó 1 mototaxi; se entregó sin registrar la venta." />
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
            <div><dt>Modelos</dt><dd>{lineas.length || "Pendiente"}</dd></div>
            <div><dt>Aumentan</dt><dd className={aumentos ? "ajuste-alza" : undefined}>{aumentos}</dd></div>
            <div><dt>Disminuyen</dt><dd className={disminuciones ? "ajuste-baja" : undefined}>{disminuciones}</dd></div>
            <div className="es-total"><dt>Líneas completas</dt><dd aria-live="polite" className={negativas ? "ajuste-baja" : undefined}>{completas.length}/{lineas.length}</dd></div>
          </dl>
          <p className="ajuste-nota">Todas las líneas se registran juntas con tu usuario, el motivo y la fecha; si una falla, no se aplica ninguna. La serie y el motor de cada mototaxi se piden al venderla. No se puede retirar más stock del disponible.</p>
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

export function AjusteInventarioMototaxis({ puedeAjustar }: { puedeAjustar: boolean }) {
  const [modelos, setModelos] = useState<ModeloMototaxi[]>([]);
  const [ajustes, setAjustes] = useState<AjusteInventarioMototaxi[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroAjuste>("TODOS");
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  async function cargar() {
    setCargando(true); setError("");
    try {
      const [catalogo, historial] = await Promise.all([servicioMototaxis.modelos("", true), servicioMototaxis.ajustesInventario()]);
      setModelos(catalogo); setAjustes(historial);
    } catch (problema) { setError(problema instanceof Error ? problema.message : "No se pudo cargar el inventario de mototaxis."); }
    finally { setCargando(false); }
  }
  useEffect(() => { void cargar(); }, []);

  const filtrados = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase("es");
    const porTipo = filtro === "TODOS" ? ajustes : ajustes.filter((ajuste) => tipoAjuste(ajuste) === filtro);
    if (!termino) return porTipo;
    return porTipo.filter((ajuste) => [ajuste.codigo, ajuste.marca, ajuste.modelo, ajuste.version, ajuste.motivo, ajuste.usuario, ajuste.observacion]
      .some((valor) => valor?.toLocaleLowerCase("es").includes(termino)));
  }, [ajustes, busqueda, filtro]);
  const conteos = useMemo(() => {
    const total = { ALZA: 0, BAJA: 0, SIN_CAMBIO: 0 };
    for (const ajuste of ajustes) total[tipoAjuste(ajuste)] += 1;
    return total;
  }, [ajustes]);

  const notificacion = aviso && <NotificacionFlotante tipo="exito" mensaje={aviso} onCerrar={() => setAviso("")} />;

  // El formulario se devuelve sin contenedor: así toma los márgenes y el scroll propio de `.os-editor`.
  if (abierto) return <>{notificacion}<FormularioAjusteMototaxis modelos={modelos} alCerrar={() => setAbierto(false)}
    alGuardar={(mensaje) => { setAbierto(false); setAviso(mensaje); void cargar(); }} /></>;

  return <section className={`${c.page} mototaxis-listado`}>
    {puedeAjustar && <RegistrarAccionPrincipal etiqueta="Nuevo ajuste de mototaxis" onClick={() => { setAviso(""); setAbierto(true); }} />}
    {notificacion}
    {error && !cargando && <NotificacionFlotante mensaje={error} onCerrar={() => setError("")} />}
    <div className={c.filtrosLinea}>
      <label className={`${c.search} ${c.buscadorLinea} listado-maestro-busqueda-icono`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
        <input type="search" value={busqueda} placeholder="Buscar modelo, código o motivo" aria-label="Buscar ajustes de inventario de mototaxis" onChange={(evento) => setBusqueda(evento.target.value)} />
      </label>
      <label className={`${c.selectField} ${c.selectLinea}`}>
        <select aria-label="Filtrar por variación" value={filtro} onChange={(evento) => setFiltro(evento.target.value as FiltroAjuste)}>
          <option value="TODOS">Todos ({ajustes.length})</option>
          <option value="ALZA">Aumentos ({conteos.ALZA})</option>
          <option value="BAJA">Disminuciones ({conteos.BAJA})</option>
          <option value="SIN_CAMBIO">Sin diferencia ({conteos.SIN_CAMBIO})</option>
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
    </div>
    <ListadoMaestro<AjusteInventarioMototaxi>
      variante="tabla"
      titulo="Ajustes de inventario de mototaxis"
      registros={filtrados}
      cargando={cargando}
      claseCabecera={c.header}
      claseTabla={`${c.table} mototaxis-tabla`}
      claseContenedor={c.tableScroll}
      resetKey={`${busqueda}|${filtro}`}
      paginacion={{ modo: "local" }}
      vacio={<div className={c.empty}><strong>No hay ajustes para mostrar</strong><span>{busqueda.trim() ? "Prueba con otra búsqueda." : filtro !== "TODOS" ? "Prueba con otro filtro." : "Los reconteos que registres aparecerán aquí."}</span></div>}
      encabezadoTabla={encabezado}
      renderizarFila={(ajuste) => <FilaAjuste key={ajuste.id} ajuste={ajuste} />}
    />
  </section>;
}

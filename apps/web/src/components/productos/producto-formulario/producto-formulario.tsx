import { NotificacionFlotante } from "../../ui/notificacion-flotante/notificacion-flotante";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Plus, Save, ScanBarcode, Sparkles } from "lucide-react";
import { Dialogo } from "../../ui/dialogo/dialogo";
import { type CatalogosProducto, type Producto } from "../../../services/inventario/productos.service";
import { useProductoFormulario } from "../../../hooks/use-producto-formulario";
import { ProductoCategoriaModal } from "../producto-categoria-modal/producto-categoria-modal";
import { AccionIcono } from "../../ui/accion-icono";
import { useConfirmarCancelacionFormulario } from "../../../hooks/use-confirmar-cancelacion-formulario";
import { Campo, clasesBoton, TarjetaFormulario } from "../../catalogo/campos-catalogo";
import { dialogosModeloClasses as d } from "../../catalogo/dialogos-catalogo-classes";

type PropiedadesProductoFormulario = {
  catalogos: CatalogosProducto;
  producto?: Producto | null;
  error: string;
  alCerrar: () => void;
  alGuardar: Parameters<typeof useProductoFormulario>[0]["alGuardar"];
  alCrearMarca: Parameters<typeof useProductoFormulario>[0]["alCrearMarca"];
  alCrearCategoria: Parameters<typeof useProductoFormulario>[0]["alCrearCategoria"];
  valoresIniciales?: Parameters<typeof useProductoFormulario>[0]["valoresIniciales"];
};

// Controles compactos de las filas editables (presentaciones, códigos y ficha), con el mismo borde y foco.
const control = "box-border h-[46px] w-full min-w-0 rounded-[10px] border border-[#c5d1db] bg-white px-3 text-[14px] text-[#142b42] outline-none transition-[border-color,box-shadow] placeholder:text-[#8a9aab] focus:border-[#2878b9] focus:shadow-[0_0_0_3px_#2878b933]";
const controlTabla = "box-border h-10 w-full min-w-0 rounded-[9px] border border-[#c5d1db] bg-white px-2.5 text-[13px] text-[#142b42] outline-none focus:border-[#2878b9] focus:shadow-[0_0_0_3px_#2878b933]";
const casilla = "size-[18px] cursor-pointer accent-[#0b2545] disabled:cursor-default";
const enlace = "justify-self-start border-0 bg-transparent p-0 text-[12px] font-bold text-[#2878b9] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2878b9]";
const agregar = "inline-flex h-[42px] items-center justify-center gap-1.5 justify-self-start rounded-[10px] border border-dashed border-[#9fb6ca] bg-[#f8fafc] px-4 text-[13px] font-bold text-[#0b2545] hover:border-[#2878b9] hover:bg-[#f5f9fd] max-sm:w-full max-sm:justify-self-stretch";
const secundario = "inline-flex h-[46px] min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#c5d1db] bg-white px-3 text-[13px] font-semibold text-[#3d566e] hover:border-[#8eacc9] hover:bg-[#f5f9fd] max-sm:px-2 [&>svg]:shrink-0";
const ayuda = "m-0 text-[11px] leading-snug text-[#6d8093]";
const vacio = "m-0 rounded-xl border border-dashed border-[#c5d1db] p-4 text-center text-[13px] text-[#52697d]";

function generarCodigoEAN13Interno() {
  const aleatorios = new Uint32Array(10);
  globalThis.crypto.getRandomValues(aleatorios);
  const base = `20${[...aleatorios].map((valor) => String(valor % 10)).join("")}`;
  const suma = [...base].reduce((total, digito, indice) => total + Number(digito) * (indice % 2 === 0 ? 1 : 3), 0);
  return `${base}${(10 - suma % 10) % 10}`;
}

/** Alta y edición de repuestos en `Dialogo`, con las tarjetas y campos de Órdenes de servicio. Un solo scroll: el del diálogo. */
export function ProductoFormulario({ catalogos, producto, error, alCerrar, alGuardar, alCrearMarca, alCrearCategoria, valoresIniciales }: PropiedadesProductoFormulario) {
  const formulario = useProductoFormulario({ producto, catalogos, valoresIniciales, alGuardar, alCrearMarca, alCrearCategoria });
  const codigoBase = catalogos.unidadesMedida.find((unidad) => unidad.codigo === formulario.unidadBaseCodigo)?.nombre ?? formulario.unidadBaseCodigo;
  const formularioRef = useRef<HTMLFormElement>(null);
  const firmaDatos = JSON.stringify(Object.fromEntries(Object.entries(formulario).filter(([clave, valor]) => typeof valor !== "function" && !["guardando", "errorLocal"].includes(clave))));
  const { solicitarCancelacion, dialogo } = useConfirmarCancelacionFormulario(formularioRef, alCerrar, formulario.modoEdicion ? "los cambios del repuesto" : "el repuesto", firmaDatos);
  const cambiarPresentacion = (indice: number, cambio: Partial<(typeof formulario.presentaciones)[number]>) =>
    formulario.setPresentaciones((actual) => actual.map((fila, i) => i === indice ? { ...fila, ...cambio } : fila));

  // En celular, Cancelar y el botón principal van en una sola línea (1 : 2) para dejar más alto al formulario.
  const pieProducto = <div className="flex w-full justify-end gap-2.5">
    <button className={`${clasesBoton.secundario} max-sm:min-h-[50px] max-sm:w-auto max-sm:flex-1 max-sm:px-3`} type="button" onClick={solicitarCancelacion} disabled={formulario.guardando}>Cancelar</button>
    <button className={`${clasesBoton.principal} max-sm:min-h-[50px] max-sm:w-auto max-sm:flex-[2] max-sm:px-3`} type="submit" form="producto-form" disabled={formulario.guardando}><Save className="size-4" aria-hidden="true" />{formulario.guardando ? "Guardando…" : formulario.modoEdicion ? "Guardar repuesto" : "Crear repuesto"}</button>
  </div>;
  const pieMarca = <>
    <button className={clasesBoton.secundario} type="button" disabled={formulario.creandoMarca} onClick={() => formulario.setMarcaModalAbierto(false)}>Cancelar</button>
    <button className={clasesBoton.principal} type="submit" form="marca-rapida-form" disabled={formulario.creandoMarca}><Save className="size-4" aria-hidden="true" />{formulario.creandoMarca ? "Guardando…" : "Guardar marca"}</button>
  </>;

  return createPortal(<>{dialogo}<Dialogo
    kicker="CATÁLOGO DE REPUESTOS"
    titulo={formulario.modoEdicion ? "Editar repuesto" : "Nuevo repuesto"}
    subtitulo="Los campos con * son obligatorios."
    ancho="lg"
    cerrable={!formulario.guardando}
    onCerrar={solicitarCancelacion}
    pie={pieProducto}
  >
    {!formulario.categoriaModalAbierto && !formulario.marcaModalAbierto && <NotificacionFlotante titulo={formulario.errorLocal ? "Revisa los datos del formulario" : "No se guardó el repuesto"} mensaje={formulario.errorLocal || error} />}
    <form id="producto-form" ref={formularioRef} className="grid gap-4 text-[#142b42]" aria-busy={formulario.guardando} onSubmit={formulario.guardar}>
      <TarjetaFormulario paso={1} titulo="Identificación" descripcion="Datos para encontrar el repuesto en ventas, compras y órdenes." columnas={2}>
        <Campo id="producto-nombre" etiqueta="Nombre del repuesto" requerido completo>
          {(p) => <input {...p} value={formulario.nombre} onChange={(event) => formulario.setNombre(event.target.value)} required minLength={2} maxLength={180} placeholder="Ej. Pastilla de freno delantero Honda Wave" />}
        </Campo>
        <div className="grid min-w-0 content-start gap-1.5">
          <Campo id="producto-categoria" etiqueta="Categoría" requerido tipo="select">
            {(p) => <select {...p} value={formulario.categoriaId} onChange={(event) => formulario.setCategoriaId(event.target.value)} required><option value="">Selecciona categoría</option>{formulario.categorias.map((opcion) => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}</select>}
          </Campo>
          <button className={enlace} type="button" onClick={() => { formulario.setErrorLocal(""); formulario.setCategoriaModalAbierto(true); }}>+ Agregar categoría</button>
        </div>
        <div className="grid min-w-0 content-start gap-1.5">
          <Campo id="producto-marca" etiqueta="Marca" requerido tipo="select">
            {(p) => <select {...p} value={formulario.marcaId} onChange={(event) => formulario.setMarcaId(event.target.value)} required><option value="">Selecciona marca</option>{formulario.marcas.map((opcion) => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}</select>}
          </Campo>
          <button className={enlace} type="button" onClick={() => { formulario.setErrorLocal(""); formulario.setMarcaModalAbierto(true); }}>+ Agregar marca</button>
        </div>
        <Campo id="producto-descripcion" etiqueta="Descripción para búsqueda" opcional completo>
          {(p) => <input {...p} value={formulario.descripcion} onChange={(event) => formulario.setDescripcion(event.target.value)} maxLength={3000} placeholder="Ej. Juego de 2 pastillas, compatible con Wave 110 y Biz 125" />}
        </Campo>
      </TarjetaFormulario>

      <TarjetaFormulario paso={2} titulo="Unidad y comprobante" columnas={formulario.modoEdicion ? 3 : 2}>
        <Campo id="producto-unidad" etiqueta="Unidad base de inventario" requerido tipo="select" ayuda="El stock se controlará en esta unidad.">
          {(p) => <select {...p} value={formulario.unidadBaseCodigo} onChange={(event) => formulario.setUnidadBaseCodigo(event.target.value)} required>{catalogos.unidadesMedida.map((unidad) => <option key={unidad.codigo} value={unidad.codigo}>{unidad.nombre}</option>)}</select>}
        </Campo>
        {formulario.modoEdicion && <Campo id="producto-stock-minimo" etiqueta="Stock mínimo para alertas" requerido ayuda={`En ${codigoBase}; 0 desactiva la alerta.`}>
          {(p) => <input {...p} type="number" min="0" step="0.001" value={formulario.stockMinimo} onChange={(event) => formulario.setStockMinimo(event.target.value)} inputMode="decimal" required />}
        </Campo>}
        <Campo id="producto-igv" etiqueta="Afectación del IGV" requerido tipo="select" ayuda="Se envía con el comprobante electrónico.">
          {(p) => <select {...p} value={formulario.afectacionIgv} onChange={(event) => formulario.setAfectacionIgv(event.target.value as "GRAVADO" | "EXONERADO" | "INAFECTO")}><option value="GRAVADO">Gravado con IGV</option><option value="EXONERADO">Exonerado</option><option value="INAFECTO">Inafecto</option></select>}
        </Campo>
      </TarjetaFormulario>

      <TarjetaFormulario paso={3} titulo="Presentaciones de compra y venta" descripcion="Cada factor indica cuántas unidades base se suman o descuentan. Ej.: 1 caja = 12 unidades." columnas={1}>
        <div className={d.tablaScroll}>
          <table className={`${d.tabla} [&_td]:px-2`}>
            <thead><tr><th>Presentación</th><th>Unidad</th><th>Equivale a</th><th>Compra</th><th>Venta</th><th><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>
              <tr>
                <td className="font-semibold text-[#142b42]">Unidad base</td>
                <td>{codigoBase} ({formulario.unidadBaseCodigo})</td>
                <td>1</td>
                <td><input className={casilla} type="checkbox" checked disabled aria-label="La unidad base siempre se compra" /></td>
                <td><input className={casilla} type="checkbox" checked disabled aria-label="La unidad base siempre se vende" /></td>
                <td><span className={`${d.pill} border-[#dbe3e9] bg-[#f3f6f9] text-[#52697d]`} title="La unidad base no se puede quitar">Base</span></td>
              </tr>
              {formulario.presentaciones.map((presentacion, indice) => <tr key={presentacion.clave}>
                <td className="min-w-[150px]"><input className={controlTabla} aria-label="Nombre de presentación" value={presentacion.nombre} onChange={(event) => cambiarPresentacion(indice, { nombre: event.target.value })} placeholder="Ej. Caja de 12" /></td>
                <td className="min-w-[140px]"><span className="relative block">
                  <select className={`${controlTabla} cursor-pointer appearance-none pr-8`} aria-label="Unidad de presentación" value={presentacion.unidadMedidaCodigo} onChange={(event) => cambiarPresentacion(indice, { unidadMedidaCodigo: event.target.value })}>{catalogos.unidadesMedida.map((unidad) => <option key={unidad.codigo} value={unidad.codigo}>{unidad.nombre} ({unidad.codigo})</option>)}</select>
                  <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[#52697d]" />
                </span></td>
                <td className="w-[110px]"><input className={`${controlTabla} text-center`} aria-label="Factor de conversión" type="number" min="0.000001" step="0.000001" value={presentacion.factorAUnidadBase} onChange={(event) => cambiarPresentacion(indice, { factorAUnidadBase: event.target.value })} /></td>
                <td><input className={casilla} aria-label="Se compra en esta presentación" type="checkbox" checked={presentacion.seCompra} onChange={(event) => cambiarPresentacion(indice, { seCompra: event.target.checked })} /></td>
                <td><input className={casilla} aria-label="Se vende en esta presentación" type="checkbox" checked={presentacion.seVende} onChange={(event) => cambiarPresentacion(indice, { seVende: event.target.checked })} /></td>
                <td><AccionIcono accion="eliminar" etiqueta="Eliminar presentación" onClick={() => formulario.setPresentaciones((actual) => actual.filter((_, i) => i !== indice))} /></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <button type="button" className={agregar} onClick={formulario.agregarPresentacion}><Plus className="size-4" aria-hidden="true" />Agregar presentación</button>
      </TarjetaFormulario>

      <TarjetaFormulario paso={4} titulo="Códigos de barras" descripcion="Escanéalo con el lector o genera uno interno EAN-13." columnas={1}>
        {formulario.codigos.length ? <div className="grid gap-2.5">
          {formulario.codigos.map((codigo, indice) => <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] max-sm:rounded-xl max-sm:border max-sm:border-[#dbe3e9] max-sm:bg-[#f8fafc] max-sm:p-2.5" key={codigo.clave}>
            <input id={`codigo-barras-${codigo.clave}`} className={`${control} max-sm:col-span-full`} aria-label="Código de barras, listo para lector" value={codigo.codigo} inputMode="numeric"
              onChange={(event) => formulario.setCodigos((actual) => actual.map((fila, i) => i === indice ? { ...fila, codigo: event.target.value } : fila))}
              onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} autoComplete="off" maxLength={100} placeholder="Enfoca aquí el lector o escribe el código" />
            <button type="button" className={secundario} onClick={() => document.getElementById(`codigo-barras-${codigo.clave}`)?.focus()}><ScanBarcode className="size-4" aria-hidden="true" />Escanear</button>
            <button type="button" className={secundario} onClick={() => formulario.setCodigos((actual) => actual.map((fila, i) => i === indice ? { ...fila, codigo: generarCodigoEAN13Interno() } : fila))}><Sparkles className="size-4" aria-hidden="true" />Generar EAN-13</button>
            <AccionIcono accion="eliminar" etiqueta="Eliminar código" onClick={() => formulario.setCodigos((actual) => actual.filter((_, i) => i !== indice))} />
          </div>)}
        </div> : <p className={vacio}>Sin códigos de barras. Agrega uno para venderlo con el lector.</p>}
        <button type="button" className={agregar} onClick={() => formulario.setCodigos((actual) => [...actual, { clave: crypto.randomUUID(), tipo: "BARRAS", codigo: "" }])}><Plus className="size-4" aria-hidden="true" />Agregar código de barras</button>
      </TarjetaFormulario>

      <TarjetaFormulario paso={5} titulo="Ficha técnica" descripcion="Solo las características que correspondan; por ejemplo, viscosidad, voltaje, medidas o aplicación." columnas={1}>
        {formulario.ficha.length ? <div className="grid gap-2.5">
          {formulario.ficha.map((dato, indice) => <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" key={dato.id}>
            <input className={control} aria-label="Característica técnica" value={dato.clave} onChange={(event) => formulario.setFicha((actual) => actual.map((fila, i) => i === indice ? { ...fila, clave: event.target.value } : fila))} maxLength={60} placeholder="Ej. Rosca" />
            <input className={control} aria-label="Valor de característica" value={dato.valor} onChange={(event) => formulario.setFicha((actual) => actual.map((fila, i) => i === indice ? { ...fila, valor: event.target.value } : fila))} maxLength={300} placeholder="Ej. M20 × 1.5" />
            <AccionIcono accion="eliminar" etiqueta="Eliminar característica" onClick={() => formulario.setFicha((actual) => actual.filter((_, i) => i !== indice))} />
          </div>)}
        </div> : <p className={vacio}>Sin características registradas.</p>}
        <button type="button" className={agregar} onClick={() => formulario.setFicha((actual) => [...actual, { id: globalThis.crypto?.randomUUID?.() ?? `ficha-${Date.now()}-${Math.random().toString(36).slice(2)}`, clave: "", valor: "" }])}><Plus className="size-4" aria-hidden="true" />Agregar característica</button>
        <p className={ayuda}>Las características vacías no se guardan.</p>
      </TarjetaFormulario>
    </form>
    {formulario.marcaModalAbierto && <Dialogo kicker="CATÁLOGO" titulo="Agregar marca" ancho="sm" cerrable={!formulario.creandoMarca} onCerrar={() => formulario.setMarcaModalAbierto(false)} pie={pieMarca}>
      <form id="marca-rapida-form" className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void formulario.crearMarca(); }}>
        <Campo id="marca-rapida-nombre" etiqueta="Nombre de la marca" requerido>
          {(p) => <input {...p} autoFocus value={formulario.marcaNueva} onChange={(event) => formulario.setMarcaNueva(event.target.value)} required minLength={2} maxLength={100} placeholder="Ej. Honda" />}
        </Campo>
      </form>
      {formulario.errorLocal && <NotificacionFlotante mensaje={formulario.errorLocal} />}
    </Dialogo>}
    {formulario.categoriaModalAbierto && <ProductoCategoriaModal nombre={formulario.categoriaNueva} error={formulario.errorLocal} guardando={formulario.creandoCategoria} alCambiarNombre={formulario.setCategoriaNueva} alCerrar={() => formulario.setCategoriaModalAbierto(false)} alCrear={() => { void formulario.crearCategoria(); }} />}
  </Dialogo></>, document.body);
}

import { Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { servicioIngresos, type DetalleDocumentoGuia } from "../../services/ingresos.service";
import { useEscanerArticulos } from "../../hooks/use-lector-codigo-barras";
import { numeroCantidad } from "../../utilidades/cantidad";
import { evitarEnvioBusqueda, SeccionGuia } from "./campos-guia";
import { propsEntradaCantidad } from "../../utilidades/cantidad";

const mismoCodigo = (a: string | null | undefined, b: string) => (a ?? "").trim().toLocaleLowerCase("es-PE") === b.trim().toLocaleLowerCase("es-PE");

const formatoCantidad = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 3 });

type Props = {
  bienes: DetalleDocumentoGuia[];
  cantidades: Record<string, string>;
  alCambiarCantidad: (id: string, cantidad: string | null) => void;
};

/** Bienes del comprobante de origen: buscador arriba y líneas `os-linea` con la cantidad a trasladar. */
export function BienesGuia({ bienes, cantidades, alCambiarCantidad }: Props) {
  const [busqueda, setBusqueda] = useState("");
  const seleccionados = bienes.filter((bien) => cantidades[bien.id] !== undefined);
  const [errorEscaneo, setErrorEscaneo] = useState("");
  // Cada lectura suma una unidad del bien del comprobante (sin superar la cantidad vendida).
  useEscanerArticulos({
    buscar: async (codigo) => {
      const directos = bienes.filter((bien) => mismoCodigo(bien.codigo, codigo));
      if (directos.length) return directos;
      const productos = await servicioIngresos.buscarProductos(codigo, false, true);
      return bienes.filter((bien) => bien.tipo === "PRODUCTO" && productos.some((producto) => mismoCodigo(bien.codigo, producto.codigo)));
    },
    codigoDe: (bien) => bien.codigo,
    alEncontrar: (bien) => {
      const maximo = numeroCantidad(bien.cantidad);
      const actual = cantidades[bien.id] === undefined ? 0 : numeroCantidad(cantidades[bien.id]);
      if (actual >= maximo) { setErrorEscaneo(`Ya se trasladan todas las unidades de ${bien.descripcion} del comprobante.`); return; }
      setErrorEscaneo("");
      alCambiarCantidad(bien.id, String(Number(Math.min(actual + 1, maximo).toFixed(3))));
    },
    alError: (mensaje) => setErrorEscaneo(mensaje.replace("ningún artículo", "ningún bien del comprobante")),
  });
  const disponibles = useMemo(() => {
    const consulta = busqueda.trim().toLocaleLowerCase("es-PE");
    return bienes.filter((bien) => cantidades[bien.id] === undefined && bien.descripcion.toLocaleLowerCase("es-PE").includes(consulta));
  }, [bienes, busqueda, cantidades]);

  return <SeccionGuia paso={3} id="guia-titulo-bienes" titulo="Bienes a trasladar"
    extra={<span className="os-contador">{seleccionados.length} {seleccionados.length === 1 ? "bien" : "bienes"}</span>}>
    <div className="guia-bloque">
      <div className="os-buscador">
        <label className="os-buscador-campo">
          <Search aria-hidden="true" size={18} />
          <input type="search" value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} onKeyDown={evitarEnvioBusqueda}
            placeholder="Buscar repuestos o mototaxis del comprobante" aria-label="Buscar bienes del comprobante" />
        </label>
        {disponibles.length > 0 ? <div className="os-resultados guia-resultados" role="list" aria-label="Bienes disponibles">
          {disponibles.map((bien) => <button key={bien.id} role="listitem" type="button" className="os-resultado" onClick={() => alCambiarCantidad(bien.id, bien.cantidad)}>
            <span className="os-resultado-datos">
              <strong>{bien.descripcion}</strong>
              <small>{bien.tipo === "MOTOTAXI" ? "Mototaxi" : "Repuesto"} · {formatoCantidad.format(Number(bien.cantidad))} {bien.unidad ?? "NIU"} en el comprobante</small>
            </span>
            <Plus aria-hidden="true" size={16} />
          </button>)}
        </div> : busqueda.trim() && <p className="os-resultados-estado"><strong>No encontramos «{busqueda.trim()}» en el comprobante</strong>Prueba con otro nombre.</p>}
      </div>
      {errorEscaneo && <p className="os-resultados-estado" role="alert"><strong>{errorEscaneo}</strong></p>}

      {seleccionados.length ? <div className="os-lineas" role="table" aria-label="Bienes a trasladar">
        <div className="os-lineas-cabecera" role="row"><span role="columnheader">DESCRIPCIÓN</span><span role="columnheader">EN COMPROBANTE</span><span role="columnheader">A TRASLADAR</span><span role="columnheader" aria-label="Quitar" /></div>
        {seleccionados.map((bien) => <div role="row" className="os-linea es-producto es-incluida" key={bien.id}>
          <div role="cell" className="os-linea-descripcion"><strong className="guia-linea-nombre" title={bien.descripcion}>{bien.descripcion}</strong><small className="os-ayuda">{bien.tipo === "MOTOTAXI" ? "Mototaxi" : "Repuesto"}</small></div>
          <span role="cell" className="guia-linea-celda">{formatoCantidad.format(Number(bien.cantidad))} {bien.unidad ?? "NIU"}</span>
          <label role="cell" className="os-linea-campo os-linea-cantidad"><span>A trasladar</span>
            <input {...propsEntradaCantidad} required value={cantidades[bien.id]}
              aria-label={`Cantidad a trasladar de ${bien.descripcion}`} onChange={(evento) => alCambiarCantidad(bien.id, evento.target.value)} />
          </label>
          <button type="button" className="os-linea-quitar" aria-label={`Quitar ${bien.descripcion}`} title="Quitar" onClick={() => alCambiarCantidad(bien.id, null)}><X aria-hidden="true" size={16} /></button>
        </div>)}
      </div> : <div className="os-vacio"><strong>Aún no hay bienes en la guía</strong><span>Búscalos arriba y agrégalos al traslado.</span></div>}
    </div>
  </SeccionGuia>;
}

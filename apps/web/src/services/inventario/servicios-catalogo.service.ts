import { solicitarApi } from "../api-cliente";

export type AfectacionServicio = "GRAVADO" | "EXONERADO" | "INAFECTO";
export type ServicioCatalogo = {
  id: string; codigo: string; nombre: string; descripcion: string | null; precio: string;
  afectacionIgv: AfectacionServicio; activo: boolean; creadoEn?: string; actualizadoEn?: string;
};
/** Datos con los que se precarga una línea de servicio elegida del catálogo. */
export type ServicioElegido = { descripcion: string; precio: string; afectacionIgv: AfectacionServicio };
export type DatosServicioCatalogo = { nombre: string; descripcion: string | null; precio: string; afectacionIgv: AfectacionServicio };

const RUTA = "/inventario/servicios";
const json = (metodo: "POST" | "PATCH", cuerpo: unknown) => ({ method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });

/** Catálogo de servicios (mano de obra) con precio sugerido. */
export const servicioServiciosCatalogo = {
  listar: (filtros: { busqueda?: string; estado?: "ACTIVOS" | "INACTIVOS" | "TODOS" } = {}) => {
    const parametros = new URLSearchParams();
    if (filtros.busqueda?.trim()) parametros.set("busqueda", filtros.busqueda.trim());
    if (filtros.estado) parametros.set("estado", filtros.estado);
    const consulta = parametros.toString();
    return solicitarApi<ServicioCatalogo[]>(`${RUTA}${consulta ? `?${consulta}` : ""}`);
  },
  crear: (datos: DatosServicioCatalogo) => solicitarApi<ServicioCatalogo>(RUTA, json("POST", datos)),
  actualizar: (id: string, datos: Partial<DatosServicioCatalogo> & { activo?: boolean }) => solicitarApi<ServicioCatalogo>(`${RUTA}/${id}`, json("PATCH", datos)),
};

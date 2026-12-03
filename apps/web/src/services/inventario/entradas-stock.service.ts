import { solicitarApi } from "../api-cliente";

type LineaDocumentoCompra = {
  codigo: string;
  descripcion: string;
  unidad: string;
  cantidad: string;
  costoUnitario: string;
  descuento: string;
  subtotal: string;
  total: string;
};

export type ProductoParaCompra = {
  productoId: string;
  codigoInterno: string;
  nombre: string;
  marca: string;
  presentacionId: string;
  presentacion: string;
  unidadMedidaCodigo: string;
  unidadMedida: string;
  factorAUnidadBase: string;
};

type DetalleEntradaStock = {
  id: string;
  productoId: string;
  presentacionId: string;
  detalleDocumentoId?: string | null;
  codigoProducto: string;
  nombreProducto: string;
  presentacion: string;
  unidad?: string | null;
  unidadMedidaCodigo: string;
  cantidad: string;
  factorAUnidadBase: string;
  cantidadBase: string;
  costoUnitario: string;
  subtotal: string;
};

export type EntradaStock = {
  id: string;
  codigo: string;
  fecha: string;
  tipoDocumento: string;
  numeroDocumento: string | null;
  proveedor: string | null;
  proveedorTipoPersona: string | null;
  proveedorTipoDocumento: string | null;
  proveedorNumeroDocumento: string | null;
  proveedorDireccion: string | null;
  medioPago?: string | null;
  montoPagado?: string | null;
  observacion?: string | null;
  total: string;
  totalDocumento?: string | null;
  cantidadProductos?: number;
  creadoEn: string;
  estado?: "REGISTRADA" | "ANULADA";
  anuladoEn?: string | null;
  anuladoPor?: string | null;
  motivoAnulacion?: string | null;
  detalles?: DetalleEntradaStock[];
  pagos?: Array<{ cuentaFinancieraId: string | null; medioPago: string; importePagado: string }>;
  detallesDocumento?: Array<Omit<LineaDocumentoCompra, "codigo" | "unidad"> & { id: string; orden: number; codigo: string | null; unidad: string | null }>;
};

export type FiltroEstadoPagoEntrada = "TODAS" | "PAGADAS" | "PENDIENTES" | "ANULADAS";
export type PaginaEntradasStock = { items: EntradaStock[]; total: number; pagina: number; porPagina: number; totalPaginas: number; conteosPago: { todas: number; pagadas: number; pendientes: number; anuladas?: number } };
export type DatosEntradaStock = {
  claveIdempotencia?: string;
  fecha: string;
  tipoDocumento: string;
  numeroDocumento: string;
  proveedor: string;
  proveedorTipoPersona: string | null;
  proveedorTipoDocumento: string | null;
  proveedorNumeroDocumento: string;
  proveedorDireccion: string;
  medioPago: string | null;
  cuentaFinancieraId: string | null;
  montoPagado: string;
  pagos: Array<{ cuentaFinancieraId: string; medioPago: string; importePagado: string }>;
  totalDocumento?: string | null;
  observacion: string;
  detalles: Array<{ productoId: string; presentacionId: string; cantidad: string; costoUnitario: string; importeTotal: string }>;
};

export const servicioEntradasStock = {
  listar(pagina: number, porPagina: number, busqueda: string, estadoPago: FiltroEstadoPagoEntrada = "TODAS") {
    const parametros = new URLSearchParams({ pagina: String(pagina), porPagina: String(porPagina), busqueda, estadoPago });
    return solicitarApi<PaginaEntradasStock>(`/inventario/entradas-stock?${parametros.toString()}`);
  },
  consultar: (id: string) => solicitarApi<EntradaStock>(`/inventario/entradas-stock/${id}`),
  anular: (id: string, motivo: string) => solicitarApi<EntradaStock>(`/inventario/entradas-stock/${encodeURIComponent(id)}/anular`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo }),
  }),
  buscarProductos: (busqueda: string) => solicitarApi<ProductoParaCompra[]>(`/inventario/entradas-stock/productos?busqueda=${encodeURIComponent(busqueda)}`),
  actualizar: (id: string, datos: DatosEntradaStock) => solicitarApi<EntradaStock>(`/inventario/entradas-stock/${encodeURIComponent(id)}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos),
  }),
  crear: (datos: DatosEntradaStock) => solicitarApi<EntradaStock>("/inventario/entradas-stock", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos),
  }),
};

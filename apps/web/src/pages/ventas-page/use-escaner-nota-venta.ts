import { lineaDesdeMototaxi, lineaDesdeProducto } from "../../domain/ingresos/edicion-nota-venta";
import { useEscanerArticulos } from "../../hooks/use-lector-codigo-barras";
import type { useEditarNotaVenta } from "../../hooks/use-editar-nota-venta";
import { servicioIngresos } from "../../services/ingresos.service";

const nuevaClave = () => `nueva-${Date.now()}-${Math.random().toString(16).slice(2)}`;

/** Escáner en la edición de una nota de venta: cada lectura agrega el artículo o suma una unidad. */
export function useEscanerNotaVenta(edicion: ReturnType<typeof useEditarNotaVenta>, esMototaxi: boolean, alAgregar?: () => void) {
  const activo = Boolean(edicion.formulario && edicion.nota?.editable);
  useEscanerArticulos({
    buscar: (codigo) => servicioIngresos.buscarProductos(codigo, false, true, true),
    codigoDe: (producto) => producto.codigo,
    alEncontrar: (producto) => { alAgregar?.(); edicion.agregarLinea(lineaDesdeProducto(nuevaClave(), producto)); },
    alError: edicion.setError, activo: activo && !esMototaxi,
  });
  useEscanerArticulos({
    buscar: (codigo) => servicioIngresos.buscarMototaxis(codigo),
    codigoDe: (mototaxi) => mototaxi.codigo,
    alEncontrar: (mototaxi) => { alAgregar?.(); edicion.agregarLinea(lineaDesdeMototaxi(nuevaClave(), mototaxi)); },
    alError: edicion.setError, activo: activo && esMototaxi,
  });
}

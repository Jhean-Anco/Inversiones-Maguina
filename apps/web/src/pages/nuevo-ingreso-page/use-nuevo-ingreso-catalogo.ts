import type { KeyboardEvent } from "react";
import { useEscanerArticulos } from "../../hooks/use-lector-codigo-barras";
import { servicioIngresos } from "../../services/ingresos.service";
import { useNuevoIngreso } from "../../hooks/use-nuevo-ingreso";

type Venta = ReturnType<typeof useNuevoIngreso>;

export function useNuevoIngresoCatalogo(venta: Venta, tipoVenta: "REPUESTOS" | "MOTOTAXIS" = "REPUESTOS") {
  const buscarProductoConEnter = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key !== "Enter") return;
    evento.preventDefault();
    const consulta = venta.busqueda.trim().toLocaleLowerCase("es-PE");
    const coincidenciaExacta = venta.resultados.find((producto) => producto.codigo.toLocaleLowerCase("es-PE") === consulta);
    if (coincidenciaExacta) venta.agregarProducto(coincidenciaExacta);
    else if (venta.resultados.length === 1) venta.agregarProducto(venta.resultados[0]);
  };

  const alError = (mensaje: string) => venta.setError(mensaje);
  useEscanerArticulos({
    buscar: (codigo) => servicioIngresos.buscarProductos(codigo, false, true, true),
    codigoDe: (producto) => producto.codigo, alEncontrar: venta.agregarProducto, alError, activo: tipoVenta === "REPUESTOS",
  });
  useEscanerArticulos({
    buscar: (codigo) => servicioIngresos.buscarMototaxis(codigo),
    codigoDe: (mototaxi) => mototaxi.codigo, alEncontrar: venta.agregarMototaxi, alError, activo: tipoVenta === "MOTOTAXIS",
  });

  return { buscarProductoConEnter };
}

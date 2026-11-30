import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ProductoParaIngreso } from "../../services/ingresos.service";
import type { CatalogoReciente } from "../../components/catalogo/use-catalogo-recientes";
import type { LineaOrden } from "./types";
import { OrdenServicioDetalle } from "./orden-servicio-detalle";
vi.mock("../../components/servicios/use-selector-servicio", () => ({ BotonAgregarServicio: ({ className, alAgregar, children }: { className: string; alAgregar: () => void; children: React.ReactNode }) => <button type="button" className={className} onClick={() => alAgregar()}>{children}</button> }));

const reciente: CatalogoReciente = { id: "pres-1", nombre: "Filtro de aire", codigo: "FIL-01", detalle: "Unidad" };
const producto = { productoId: "prod-1", codigo: "FIL-01", nombre: "Filtro de aire", marca: "Marca", afectoIgv: true, afectacionIgv: "GRAVADO", presentacionId: "pres-1", presentacion: "Unidad", unidadCodigo: "NIU", unidad: "Unidad", factorAUnidadBase: "1", precio: "18.5", stockBase: "5", listaPrecioCodigo: "GENERAL", listaPrecioNombre: "General" } as ProductoParaIngreso;
const productoLinea: LineaOrden = { tipo: "PRODUCTO", nombreVisible: "Filtro de aire", precioUnitario: "18.5", cantidad: "2", descuento: "0", afectacionIgv: "GRAVADO" };
const servicioLinea: LineaOrden = { tipo: "SERVICIO", nombreVisible: "", descripcion: "", precioUnitario: "0", cantidad: "1", descuento: "0", afectacionIgv: "GRAVADO" };
const propsBase = {
  lineas: [] as LineaOrden[], productos: [] as ProductoParaIngreso[], busqueda: "", recientes: [reciente], buscando: false, error: "",
  formatearSoles: (monto: number) => `S/ ${monto.toFixed(2)}`, onBusqueda: vi.fn(), onAgregarReciente: vi.fn(), onAgregarServicio: vi.fn(),
  onAgregarProducto: vi.fn(), onActualizarLinea: vi.fn(), onQuitarLinea: vi.fn(), onCrearRepuesto: vi.fn(),
};

describe("OrdenServicioDetalle", () => {
  it("muestra los recientes, explica la búsqueda corta y permite crear un repuesto cuando no aparece", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<OrdenServicioDetalle {...propsBase} />);
    await user.click(screen.getByRole("button", { name: "Volver a agregar Filtro de aire" }));
    expect(propsBase.onAgregarReciente).toHaveBeenCalledWith(reciente);
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect(propsBase.onAgregarServicio).toHaveBeenCalledOnce();

    rerender(<OrdenServicioDetalle {...propsBase} busqueda="fil" />);
    expect(screen.getByText(/Escribe al menos cuatro caracteres/)).toBeTruthy();
    rerender(<OrdenServicioDetalle {...propsBase} busqueda="filtro" />);
    expect(screen.getByText(/No encontramos/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Crear repuesto/ }));
    expect(propsBase.onCrearRepuesto).toHaveBeenCalledOnce();
  });

  it("muestra resultados y delega la selección del repuesto", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<OrdenServicioDetalle {...propsBase} busqueda="filtro" buscando />);
    expect(screen.getByText("Buscando en inventario…")).toBeTruthy();
    rerender(<OrdenServicioDetalle {...propsBase} busqueda="filtro" productos={[producto]} />);
    await user.click(screen.getByRole("button", { name: /Filtro de aire/ }));
    expect(propsBase.onAgregarProducto).toHaveBeenCalledWith(producto);
  });

  it("edita y elimina repuestos y servicios, y calcula los subtotales visibles", () => {
    const { rerender } = render(<OrdenServicioDetalle {...propsBase} lineas={[productoLinea, servicioLinea]} />);
    const productos = screen.getByRole("group", { name: "Productos de la orden" });
    const servicios = screen.getByRole("group", { name: "Servicios de la orden" });
    expect(within(productos).getByText("S/ 37.00")).toBeTruthy();
    fireEvent.change(within(servicios).getByRole("textbox", { name: "Descripción del servicio" }), { target: { value: "afinación" } });
    expect(propsBase.onActualizarLinea).toHaveBeenCalledWith(1, { descripcion: "AFINACIÓN", nombreVisible: "AFINACIÓN" });
    fireEvent.change(within(productos).getByRole("spinbutton", { name: "Cantidad de Filtro de aire" }), { target: { value: "0" } });
    expect(propsBase.onActualizarLinea).toHaveBeenCalledWith(0, { cantidad: "1" });
    fireEvent.change(within(servicios).getByRole("spinbutton", { name: "Precio unitario del servicio" }), { target: { value: "25" } });
    expect(propsBase.onActualizarLinea).toHaveBeenCalledWith(1, { precioUnitario: "25" });
    fireEvent.click(within(productos).getByRole("button", { name: "Quitar Filtro de aire" }));
    fireEvent.click(within(servicios).getByRole("button", { name: /Quitar/ }));
    expect(propsBase.onQuitarLinea).toHaveBeenNthCalledWith(1, 0);
    expect(propsBase.onQuitarLinea).toHaveBeenNthCalledWith(2, 1);
    rerender(<OrdenServicioDetalle {...propsBase} lineas={[]} recientes={[]} />);
    expect(screen.getByText("Aún no has seleccionado artículos.")).toBeTruthy();
    expect(screen.getByText("Agrega el primer repuesto o servicio")).toBeTruthy();
  });
});

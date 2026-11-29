import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode, FormEventHandler } from "react";
import type { useEntradasStock } from "../../../hooks/use-entradas-stock";
import { EntradaStockFormulario } from "./entrada-stock-formulario";

vi.mock("../../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_ref: unknown, cerrar: () => void) => ({ solicitarCancelacion: cerrar, dialogo: null }) }));
vi.mock("../../catalogo/catalogo-recientes", () => ({ CatalogoRecientes: ({ items, alSeleccionar }: { items: Array<{ id: string; nombre: string }>; alSeleccionar: (item: never) => void }) => <div>{items.map((item) => <button key={item.id} onClick={() => alSeleccionar(item as never)}>{item.nombre}</button>)}</div> }));
vi.mock("../../documentos/compra-documento", () => ({
  CompraCatalogo: ({ titulo, accion, children, valor, alBuscar, etiqueta }: { titulo: string; accion: ReactNode; children: ReactNode; valor: string; alBuscar: (value: string) => void; etiqueta: string }) => <section aria-label={titulo}><input aria-label={etiqueta} value={valor} onChange={(event) => alBuscar(event.target.value)} />{accion}{children}</section>,
  CompraDocumento: ({ titulo, catalogo, campos, detalle, pie, revision, onSubmit, enRevision }: { titulo: string; catalogo: ReactNode; campos: ReactNode; detalle: ReactNode; pie: ReactNode; revision: ReactNode; onSubmit: FormEventHandler<HTMLFormElement>; enRevision: boolean }) => <main><h1>{titulo}</h1><form noValidate onSubmit={onSubmit}>{campos}{catalogo}{enRevision ? revision : detalle}<button type="submit">{enRevision ? "Confirmar compra" : "Revisar compra"}</button></form>{pie}</main>,
  CompraPie: ({ alCancelar, alEditar, alObservar, observacion, pagos, alAgregarPago, alQuitarPago, enRevision }: { alCancelar: () => void; alEditar: () => void; alObservar: (value: string) => void; observacion: string; pagos: unknown[]; alAgregarPago: () => void; alQuitarPago: (id: string) => void; enRevision: boolean }) => <footer><button onClick={alCancelar}>Cancelar compra</button>{enRevision && <button onClick={alEditar}>Editar compra</button>}<input aria-label="Observación de compra" value={observacion} onChange={(event) => alObservar(event.target.value)} /><button onClick={alAgregarPago}>Agregar pago</button><button onClick={() => alQuitarPago("pay-1")}>Quitar pago</button><span>{pagos.length}</span></footer>,
  CompraRevision: ({ proveedor, documento, detalle }: { proveedor: ReactNode; documento: ReactNode; detalle: ReactNode }) => <section aria-label="Revisión de compra">{proveedor}{documento}{detalle}</section>,
}));
vi.mock("../../ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) => <p role="alert" onClick={onCerrar}>{mensaje}</p> }));
vi.mock("./proveedor-compra-repuestos", () => ({ ProveedorCompraRepuestos: ({ modulo }: { modulo: { proveedor: string } }) => <span>Proveedor: {modulo.proveedor}</span> }));

const producto = { presentacionId: "pr-1", nombre: "Filtro de aceite", codigoInterno: "REP-01", marca: "Honda", presentacion: "Unidad", factorAUnidadBase: "1", unidadMedidaCodigo: "NIU" };
const detalle = { clave: "det-1", nombre: "Filtro de aceite", codigo: "REP-01", presentacion: "Unidad", unidad: "NIU", cantidad: "2", factor: 1, costoUnitario: "10.0000", importeTotal: "20.00" };
function crearModulo(overrides: Record<string, unknown> = {}) {
  return {
    guardando: false, error: "", setError: vi.fn(), fecha: "2026-11-20", setFecha: vi.fn(), tipoDocumento: "FACTURA", setTipoDocumento: vi.fn(), numeroDocumento: "F001-10", setNumeroDocumento: vi.fn(),
    proveedor: "Proveedor Uno", proveedorTipoDocumento: "RUC", setProveedorTipoDocumento: vi.fn(), proveedorNumeroDocumento: "20123456789", limpiarProveedor: vi.fn(), observacion: "", setObservacion: vi.fn(), productoBusqueda: "", cambiarBusquedaProducto: vi.fn(), productosEncontrados: [producto], buscandoProductos: false,
    productoElegido: null, productosRecientes: [{ id: "recent-1", nombre: "Reciente" }], seleccionarProductoReciente: vi.fn(), seleccionarProductoCompra: vi.fn(), limpiarProductoElegido: vi.fn(),
    detalles: [detalle], setDetalles: vi.fn(), totalBorrador: 20, pagosCompra: [], setPagosCompra: vi.fn(), agregarPagoCompra: vi.fn(), quitarPagoCompra: vi.fn(), quitarDetalle: vi.fn(), guardar: vi.fn(), ...overrides,
  } as unknown as ReturnType<typeof useEntradasStock>;
}

describe("EntradaStockFormulario", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("permite revisar, editar y confirmar una compra con el detalle y proveedor", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    const cerrar = vi.fn();
    const alAgregarProducto = vi.fn();
    render(<EntradaStockFormulario modulo={modulo} cerrar={cerrar} alAgregarProducto={alAgregarProducto} />);
    expect(screen.getByRole("table", { name: "Repuestos de la compra" })).toBeTruthy();
    await user.type(screen.getByLabelText("Observación de compra"), "Compra urgente");
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));
    expect(screen.getByRole("heading", { name: "Revisar compra de repuestos" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Revisión de compra" }).textContent).toContain("Proveedor Uno");
    await user.click(screen.getByRole("button", { name: "Editar compra" }));
    expect(screen.getByRole("heading", { name: "Nueva compra de repuestos" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));
    await user.click(screen.getByRole("button", { name: "Confirmar compra" }));
    expect(modulo.guardar).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar compra" }));
    expect(cerrar).toHaveBeenCalled();
    expect(alAgregarProducto).not.toHaveBeenCalled();
  });

  it("cambia a documento sin proveedor y permite seleccionar productos recientes o encontrados", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ tipoDocumento: "SIN_DOCUMENTO" });
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText(/No necesitas registrar ni buscar un proveedor/)).toBeTruthy();
    expect(screen.queryByText(/Proveedor: /)).toBeNull();
    await user.click(screen.getByRole("button", { name: "+ Agregar producto" }));
    expect(screen.getByRole("button", { name: "+ Agregar producto" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Reciente" }));
    expect(modulo.seleccionarProductoReciente).toHaveBeenCalled();
  });

  it("muestra sugerencias y actualización de cantidad e importe por línea", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ productoBusqueda: "fil", productoElegido: null });
    const { rerender } = render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText(/al menos cuatro caracteres/)).toBeTruthy();
    const moduloFiltrado = crearModulo({ productoBusqueda: "filtro", productoElegido: null });
    rerender(<EntradaStockFormulario modulo={moduloFiltrado} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Seleccionar" }));
    expect(moduloFiltrado.seleccionarProductoCompra).toHaveBeenCalledWith(producto);
    await user.clear(screen.getByLabelText("Cantidad de Filtro de aceite"));
    await user.type(screen.getByLabelText("Cantidad de Filtro de aceite"), "4");
    expect(moduloFiltrado.setDetalles).toHaveBeenCalled();
    await user.clear(screen.getByLabelText("Precio total de Filtro de aceite"));
    await user.type(screen.getByLabelText("Precio total de Filtro de aceite"), "40");
    expect(moduloFiltrado.setDetalles).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Quitar Filtro de aceite" }));
    expect(moduloFiltrado.quitarDetalle).toHaveBeenCalledWith("det-1");
  });

  it("expone los estados de búsqueda, repuesto agregado y catálogo sin resultados", async () => {
    const user = userEvent.setup();
    const moduloBuscando = crearModulo({ buscandoProductos: true, productoBusqueda: "filtro" });
    const { rerender } = render(<EntradaStockFormulario modulo={moduloBuscando} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText("Buscando en inventario…")).toBeTruthy();

    const moduloAgregado = crearModulo({ productoElegido: producto });
    rerender(<EntradaStockFormulario modulo={moduloAgregado} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText("Repuesto agregado al detalle")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Buscar otro" }));
    expect(moduloAgregado.limpiarProductoElegido).toHaveBeenCalledOnce();

    const moduloVacio = crearModulo({ productoBusqueda: "filtro", productosEncontrados: [] });
    rerender(<EntradaStockFormulario modulo={moduloVacio} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText("Sin resultados")).toBeTruthy();
  });

  it("limpia proveedor y número de documento al cambiar a sin documento", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo de documento" }), "SIN_DOCUMENTO");
    expect(modulo.setTipoDocumento).toHaveBeenCalledWith("SIN_DOCUMENTO");
    expect(modulo.limpiarProveedor).toHaveBeenCalledOnce();
    expect(modulo.setNumeroDocumento).toHaveBeenCalledWith("");
  });

  it("restablece el tipo fiscal del proveedor al volver a factura y actualiza la fecha", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    const documento = screen.getByRole("combobox", { name: "Tipo de documento" });
    await user.selectOptions(documento, "BOLETA");
    await user.selectOptions(documento, "FACTURA");
    expect(modulo.setTipoDocumento).toHaveBeenNthCalledWith(1, "BOLETA");
    expect(modulo.setTipoDocumento).toHaveBeenNthCalledWith(2, "FACTURA");
    expect(modulo.setProveedorTipoDocumento).toHaveBeenCalledWith("RUC");
    fireEvent.change(screen.getByLabelText("Fecha de ingreso"), { target: { value: "2026-11-21" } });
    expect(modulo.setFecha).toHaveBeenCalledWith("2026-11-21");
  });

  it("conserva el costo si la cantidad es cero y reinicia el costo unitario si el total es cero", () => {
    const resultados: Array<typeof detalle[]> = [];
    const otraLinea = { ...detalle, clave: "det-2", nombre: "Bujía", codigo: "REP-02", unidad: "Unidad", presentacion: "Unidad" };
    const setDetalles = vi.fn((actualizar: unknown) => {
      if (typeof actualizar === "function") resultados.push((actualizar as (filas: typeof detalle[]) => typeof detalle[])([detalle, otraLinea]));
    });
    const modulo = crearModulo({ detalles: [detalle, otraLinea], setDetalles });
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText("REP-02 · Unidad")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cantidad de Filtro de aceite"), { target: { value: "0" } });
    expect(resultados[0][0]).toMatchObject({ cantidad: "0", costoUnitario: "10.0000" });
    expect(resultados[0][1]).toEqual(otraLinea);
    fireEvent.change(screen.getByLabelText("Precio total de Filtro de aceite"), { target: { value: "0" } });
    expect(resultados[1][0]).toMatchObject({ importeTotal: "0", costoUnitario: "0.0000" });
  });

  it("mantiene cero el costo cuando la cantidad de la línea está en cero", () => {
    const lineaSinCantidad = { ...detalle, cantidad: "0" };
    let resultado: typeof detalle[] = [];
    const modulo = crearModulo({
      detalles: [lineaSinCantidad],
      setDetalles: vi.fn((actualizar: unknown) => {
        if (typeof actualizar === "function") resultado = (actualizar as (filas: typeof detalle[]) => typeof detalle[])([lineaSinCantidad]);
      }),
    });
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Precio total de Filtro de aceite"), { target: { value: "40" } });
    expect(resultado[0]).toMatchObject({ importeTotal: "40", costoUnitario: "0.0000" });
  });

  it("muestra el tipo de documento alterno y un proveedor sin nombre durante la revisión", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ tipoDocumento: "OTRO", proveedor: "", detalles: [] });
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    const numero = screen.getByLabelText("Número del documento") as HTMLInputElement;
    expect(numero.required).toBe(false);
    await user.click(screen.getByRole("button", { name: "Revisar compra" }));
    expect(screen.getByRole("region", { name: "Revisión de compra" }).textContent).toContain("Sin nombre registrado");
    expect(screen.getByRole("region", { name: "Revisión de compra" }).textContent).toContain("OTRO");
  });

  it("muestra el estado vacío y el botón para cerrar un error", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ detalles: [], error: "No se pudo guardar" });
    render(<EntradaStockFormulario modulo={modulo} cerrar={vi.fn()} alAgregarProducto={vi.fn()} />);
    expect(screen.getByText("Agrega el primer repuesto")).toBeTruthy();
    await user.click(screen.getByRole("alert"));
    expect(modulo.setError).toHaveBeenCalledWith("");
  });
});

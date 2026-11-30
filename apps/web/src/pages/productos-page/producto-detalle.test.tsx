import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogosProducto, HistorialProducto, Producto } from "../../services/inventario/productos.service";
import { FichaRepuesto, PreciosRepuesto } from "./producto-detalle";

const mocks = vi.hoisted(() => ({ costos: vi.fn(), configurar: vi.fn(), corregir: vi.fn(), estadoPrecio: vi.fn((_item: { id?: string }, _ahora: number) => "Vigente") }));
vi.mock("../../services/inventario/productos.service", () => ({ servicioProductos: { costosCompra: mocks.costos, configurarPrecio: mocks.configurar, corregirPrecio: mocks.corregir } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar?: () => void }) => <p role="alert">{mensaje}{onCerrar && <button onClick={onCerrar}>Cerrar aviso</button>}</p> }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({ DialogoCatalogo: ({ titulo, articulo, codigo, acciones, children }: { titulo: string; articulo: string; codigo: string; acciones: ReactNode; children: ReactNode }) => <section role="dialog" aria-label={titulo}><header>{articulo} / {codigo}</header>{children}<footer>{acciones}</footer></section>, estadoPrecio: mocks.estadoPrecio, fechaInventario: (fecha?: string | null) => fecha ?? "Sin fecha", monedaInventario: (importe: string) => "S/ " + Number(importe).toFixed(2) }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, onCerrar }: { titulo: string; children: ReactNode; pie: ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}>{children}{pie}<button onClick={onCerrar}>Cerrar</button></section> }));

const presentacion = { id: "pres-1", clave: "UND", unidadMedidaCodigo: "UND", unidadMedida: "Unidad", nombre: "Unidad", factorAUnidadBase: "1", seCompra: true, seVende: true, esBase: true };
const producto: Producto = { id: "producto-1", codigoInterno: "REP-1", nombre: "Filtro", descripcion: "Filtro de aceite", categoriaId: "cat-1", categoria: "Motor", marcaId: "marca-1", marca: "Bosch", unidadBaseCodigo: "UND", stockActual: "4", stockMinimo: "1", precioGeneral: "20.00", unidadBase: "Unidad", afectacionIgv: "GRAVADO", afectoIgv: true, fichaTecnica: { original: true, observacion: null }, activo: true, creadoEn: "2026-01-01", actualizadoEn: "2026-01-02", codigos: [{ id: "codigo-1", tipo: "BARRAS", codigo: "1234567890128" }, { id: "codigo-2", tipo: "FABRICANTE", codigo: "OEM-1" }], presentaciones: [presentacion], precios: [{ id: "precio-1", presentacionId: "pres-1", presentacionClave: "UND", tipoListaPrecioId: "lista-1", tipoLista: "GENERAL", precio: "20.00", cantidadMinima: "1", vigenteDesde: "2020-01-01", vigenteHasta: null, usuario: null }] };
const historial: HistorialProducto = { movimientos: [{ id: "mov-1", tipo: "SALIDA", sentido: "RETIRO", cantidad: "2", fecha: "2026-11-20", motivo: "VENTA_DIRECTA" }], compra: { fecha: "2026-11-15", importe: "10.00" }, venta: { fecha: "2026-11-20", importe: "15.00" } };
const catalogos: CatalogosProducto = { categorias: [], marcas: [], unidadesMedida: [], tiposListasPrecio: [{ id: "lista-1", nombre: "General", codigo: "GENERAL" }] };

describe("producto-detalle", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.estadoPrecio.mockReturnValue("Vigente"); mocks.costos.mockResolvedValue({ ultima: { fecha: "2026-11-15", importe: "10.00" }, promedioPonderado: "9.50" }); mocks.configurar.mockResolvedValue(undefined); mocks.corregir.mockResolvedValue(undefined); });
  it("muestra datos, codigos, movimientos e historial", async () => { const user = userEvent.setup(); render(<FichaRepuesto producto={producto} historial={historial} alCerrar={vi.fn()} />); expect(screen.getByText("Filtro de aceite")).toBeTruthy(); expect(screen.getByText("original").nextElementSibling?.textContent).toBe("S\u00ed"); expect(screen.getByText("1234567890128")).toBeTruthy(); await user.click(screen.getByRole("button", { name: "Movimientos" })); expect(screen.getByText("salida")).toBeTruthy(); expect(screen.getByText("venta directa")).toBeTruthy(); expect(screen.getAllByRole("cell")[2].textContent).toContain("2"); await user.click(screen.getByRole("button", { name: "Historial comercial" })); expect(screen.getByText("S/ 10.00")).toBeTruthy(); expect(screen.getByText("S/ 15.00")).toBeTruthy(); });
  it("pide confirmacion antes de editar", async () => { const user = userEvent.setup(); const alEditar = vi.fn(); render(<FichaRepuesto producto={producto} historial={{ ...historial, movimientos: [], compra: null, venta: null }} alCerrar={vi.fn()} alEditar={alEditar} />); await user.click(screen.getByRole("button", { name: "Editar datos" })); expect(screen.getByRole("dialog", { name: "\u00bfEditar este repuesto?" })).toBeTruthy(); await user.click(screen.getByRole("button", { name: "S\u00ed, editar repuesto" })); expect(alEditar).toHaveBeenCalledOnce(); });
  it("configura un precio y recarga el producto", async () => { const user = userEvent.setup(); const alGuardar = vi.fn().mockResolvedValue({ ...producto, precioGeneral: "35.50" }); render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={alGuardar} puedeEditar />); expect(await screen.findByText("Costo promedio de compra")).toBeTruthy(); await user.type(screen.getByLabelText("Precio de venta (S/) *"), "35.50"); await user.click(screen.getByRole("button", { name: "Guardar precio" })); await waitFor(() => expect(mocks.configurar).toHaveBeenCalledWith("producto-1", expect.objectContaining({ presentacionId: "pres-1", tipoListaPrecioId: "lista-1", precio: "35.5000" }))); expect(alGuardar).toHaveBeenCalledOnce(); expect(await screen.findByText("Precio guardado.")).toBeTruthy(); expect(screen.getByLabelText("Precio de venta (S/) *")).toHaveProperty("value", ""); });
  it("corrige un precio tras confirmar y muestra fallos", async () => { const user = userEvent.setup(); mocks.corregir.mockRejectedValueOnce(new Error("Vigencia ya utilizada")); render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />); await screen.findByText("Costo promedio de compra"); await user.click(screen.getByRole("button", { name: /Editar precio/ })); await user.click(screen.getByRole("button", { name: "S\u00ed, editar precio" })); expect(screen.getByText("Editar precio de GENERAL")).toBeTruthy(); const precio = screen.getByLabelText("Precio de venta (S/) *"); await user.clear(precio); await user.type(precio, "24.00"); await user.click(screen.getByRole("button", { name: /Guardar correcci/ })); await waitFor(() => expect(mocks.corregir).toHaveBeenCalledWith("producto-1", "precio-1", "24.0000", "20.00")); expect((await screen.findByRole("alert")).textContent).toContain("Vigencia ya utilizada"); await user.click(screen.getByRole("button", { name: "Cerrar aviso" })); await user.click(screen.getByRole("button", { name: "Cancelar edici\u00f3n" })); expect(screen.getByRole("heading", { name: "Registrar precio" })).toBeTruthy(); });
  it("mantiene la ficha en lectura y maneja error de costo", async () => { mocks.costos.mockRejectedValueOnce(new Error("No disponible")); render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar={false} />); expect(await screen.findByRole("status")).toBeTruthy(); expect(screen.getByText("No se pudieron consultar los costos de compra.")).toBeTruthy(); expect(screen.queryByRole("button", { name: "Guardar precio" })).toBeNull(); expect(screen.getByText("Vigencias e historial")).toBeTruthy(); });
  it("muestra estados vacios para un repuesto inactivo", async () => { const user = userEvent.setup(); const incompleto = { ...producto, descripcion: null, activo: false, precioGeneral: null, fichaTecnica: { original: false, nota: null }, codigos: [], presentaciones: [] } as unknown as Producto; render(<FichaRepuesto producto={incompleto} historial={{ movimientos: [], compra: null, venta: null }} alCerrar={vi.fn()} />); expect(screen.getByText("Sin precio")).toBeTruthy(); expect(screen.getByText("Inactivo")).toBeTruthy(); expect(screen.getByText("No")).toBeTruthy(); expect(screen.queryByText(/Codigos/)).toBeNull(); await user.click(screen.getByRole("button", { name: "Movimientos" })); expect(screen.getByText(/no hay movimientos/)).toBeTruthy(); await user.click(screen.getByRole("button", { name: "Historial comercial" })); expect(screen.getByText("Sin compras")).toBeTruthy(); expect(screen.getByText("Sin ventas")).toBeTruthy(); });
  it("calcula el precio unitario desde un precio por paquete (S/ 40 por 1000 ml)", async () => { const user = userEvent.setup(); render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn().mockResolvedValue(producto)} puedeEditar />); await screen.findByText("Costo promedio de compra"); await user.type(screen.getByLabelText("Precio de venta (S/) *"), "35"); const cantidad = screen.getByLabelText(/Por cantidad/); await user.clear(cantidad); await user.type(cantidad, "1000"); expect(screen.getByText("S/ 0.0350 por cada unidad de la presentación.")).toBeTruthy(); await user.click(screen.getByRole("button", { name: "Guardar precio" })); await waitFor(() => expect(mocks.configurar).toHaveBeenCalledWith("producto-1", expect.objectContaining({ precio: "0.0350" }))); });
  it("avisa que se debe reabrir la ficha si no llega el producto actualizado", async () => { const user = userEvent.setup(); render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn().mockResolvedValue(null)} puedeEditar />); await screen.findByText("Costo promedio de compra"); await user.type(screen.getByLabelText("Precio de venta (S/) *"), "35.50"); await user.click(screen.getByRole("button", { name: "Guardar precio" })); expect(await screen.findByText(/Vuelve a abrir el repuesto/)).toBeTruthy(); });
  it("usa un mensaje generico para fallos que no son Error", async () => { const user = userEvent.setup(); mocks.configurar.mockRejectedValueOnce("fallo inesperado"); render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />); await screen.findByText("Costo promedio de compra"); await user.type(screen.getByLabelText("Precio de venta (S/) *"), "35.50"); await user.click(screen.getByRole("button", { name: "Guardar precio" })); expect(await screen.findByText("No se pudo guardar el precio.")).toBeTruthy(); });
  it("cubre codigos personalizados y entradas sin motivo", async () => { const user = userEvent.setup(); const custom = { ...producto, fichaTecnica: { original: null, nota: undefined }, codigos: [{ id: "codigo-x", tipo: "INTERNO", codigo: "X-1" }], presentaciones: [{ ...presentacion, seCompra: false, seVende: false }] } as unknown as Producto; const historialIncompleto = { movimientos: [{ id: "mov-2", tipo: "INGRESO", sentido: "INGRESO", cantidad: "0", fecha: null, motivo: null }], compra: null, venta: null } as unknown as HistorialProducto; render(<FichaRepuesto producto={custom} historial={historialIncompleto} alCerrar={vi.fn()} />); expect(screen.getByText("INTERNO")).toBeTruthy(); await user.click(screen.getByRole("button", { name: "Movimientos" })); expect(screen.getByText("+0")).toBeTruthy(); });
  it("maneja precios vacios, presentacion no vendible y costos sin importe", async () => { mocks.costos.mockResolvedValueOnce({ ultima: null, promedioPonderado: null }); const noVendible = { ...producto, presentaciones: [{ ...presentacion, esBase: false, seVende: false }], precios: [] } as unknown as Producto; const sinListas = { categorias: [], marcas: [], unidadesMedida: [], tiposListasPrecio: [] } as CatalogosProducto; render(<PreciosRepuesto producto={noVendible} catalogos={sinListas} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />); expect((await screen.findAllByText("Sin compras")).length).toBe(2); expect(screen.getByText(/no hay precios para este repuesto/)).toBeTruthy(); expect(screen.getByRole("button", { name: "Guardar precio" })).toHaveProperty("disabled", true); });

  it("configura una vigencia para otra presentación y lista", async () => {
    const user = userEvent.setup();
    const caja = { ...presentacion, id: "pres-caja", nombre: "Caja", esBase: false };
    const listas: CatalogosProducto = { ...catalogos, tiposListasPrecio: [...catalogos.tiposListasPrecio, { id: "lista-taller", nombre: "Taller", codigo: "TALLER" }] };
    render(<PreciosRepuesto producto={{ ...producto, presentaciones: [presentacion, caja] }} catalogos={listas} alCerrar={vi.fn()} alGuardar={vi.fn().mockResolvedValue(null)} puedeEditar />);
    await screen.findByText("Costo promedio de compra");
    await user.selectOptions(screen.getByLabelText(/Presentaci/), "pres-caja");
    await user.selectOptions(screen.getByLabelText("Lista *"), "lista-taller");
    await user.clear(screen.getByLabelText(/Desde cantidad/));
    await user.type(screen.getByLabelText(/Desde cantidad/), "3");
    fireEvent.change(screen.getByLabelText(/Vigente desde/), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText(/Fin de vigencia/), { target: { value: "2026-12-31" } });
    await user.type(screen.getByLabelText("Precio de venta (S/) *"), "45.50");
    await user.click(screen.getByRole("button", { name: "Guardar precio" }));
    await waitFor(() => expect(mocks.configurar).toHaveBeenCalledWith("producto-1", expect.objectContaining({
      presentacionId: "pres-caja", tipoListaPrecioId: "lista-taller", cantidadMinima: "3", precio: "45.5000", vigenteDesde: "2026-12-01", vigenteHasta: "2026-12-31",
    })));
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clasifica precios programados, vencidos y presentaciones archivadas", async () => {
    const user = userEvent.setup();
    mocks.estadoPrecio.mockImplementation((item: { id?: string }, _ahora: number) => item.id === "precio-1" ? "Programado" : "Vencido");
    const vencido = { ...producto.precios[0]!, id: "precio-2", presentacionId: "archivada", tipoListaPrecioId: "lista-1" };
    const articulo = { ...producto, precioGeneral: null, precios: [producto.precios[0]!, vencido] };
    render(<PreciosRepuesto producto={articulo} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />);
    await screen.findByText("Costo promedio de compra");
    expect(screen.getByText("Programado")).toBeTruthy();
    expect(screen.getByText("Vencido")).toBeTruthy();
    expect(screen.getByText("Sin precio")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Editar precio/ })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /Editar precio/ }));
    expect(screen.getByRole("dialog", { name: "¿Editar este precio?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver a los precios" }));

    const archivado = { ...producto, presentaciones: [], precios: [{ ...producto.precios[0]!, presentacionId: "archivada" }] };
    render(<PreciosRepuesto producto={archivado} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />);
    expect(await screen.findAllByText("Presentación archivada")).toHaveLength(2);
  });

  it("ignora el fallo tardío de costos y evita un segundo guardado simultáneo", async () => {
    let rechazar!: (error: Error) => void;
    mocks.costos.mockReturnValueOnce(new Promise((_resolve, reject) => { rechazar = reject; }));
    const desmontable = render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />);
    desmontable.unmount();
    rechazar(new Error("fuera de vista"));
    await waitFor(() => expect(mocks.costos).toHaveBeenCalledOnce());

    const user = userEvent.setup();
    let resolver!: (valor: undefined) => void;
    mocks.configurar.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
    render(<PreciosRepuesto producto={producto} catalogos={catalogos} alCerrar={vi.fn()} alGuardar={vi.fn()} puedeEditar />);
    await screen.findByText("Costo promedio de compra");
    await user.type(screen.getByLabelText("Precio de venta (S/) *"), "35.50");
    const formulario = document.querySelector("form")!;
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    expect(mocks.configurar).toHaveBeenCalledOnce();
    resolver(undefined);
  });
});

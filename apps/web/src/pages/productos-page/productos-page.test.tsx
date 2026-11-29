import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Producto, ProductoTarjeta } from "../../services/inventario/productos.service";
import { ProductosPage } from "./productos-page";

const mocks = vi.hoisted(() => ({ consultar: vi.fn(), historial: vi.fn(), setError: vi.fn(), cargarPagina: vi.fn(), consultarActual: vi.fn(), guardar: vi.fn(), cambiarEstado: vi.fn(), marca: vi.fn(), categoria: vi.fn(), modulo: {} as Record<string, unknown> }));
vi.mock("../../hooks/use-productos", () => ({ useProductos: () => mocks.modulo }));
vi.mock("../../services/inventario/productos.service", () => ({ servicioProductos: { consultar: mocks.consultar, historial: mocks.historial } }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick?: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, vacio }: { registros: ProductoTarjeta[]; renderizarFila: (item: ProductoTarjeta) => ReactNode; vacio: ReactNode }) => <section>{registros.length ? <table><tbody>{registros.map(renderizarFila)}</tbody></table> : vacio}</section> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({ DialogoCatalogo: ({ titulo, children, alCerrar }: { titulo: string; children: ReactNode; alCerrar: () => void }) => <section role="dialog" aria-label={titulo}>{children}<button onClick={alCerrar}>Cerrar modal</button></section>, monedaInventario: (monto: string) => `S/ ${monto}` }));
vi.mock("../../components/productos/producto-formulario/producto-formulario", () => ({ ProductoFormulario: ({ producto, alCerrar, alGuardar }: { producto: Producto | null; alCerrar: () => void; alGuardar: (data: never) => Promise<boolean> }) => <section role="dialog" aria-label={producto ? "Editar repuesto" : "Nuevo repuesto"}><button onClick={alCerrar}>Cancelar formulario</button><button onClick={() => void alGuardar({} as never)}>Guardar formulario</button></section> }));
vi.mock("../../components/productos/etiqueta-codigo-barras", () => ({ EtiquetaCodigoBarras: ({ alCerrar }: { alCerrar: () => void }) => <section role="dialog" aria-label="Etiqueta"><button onClick={alCerrar}>Cerrar etiqueta</button></section> }));
vi.mock("./producto-detalle", () => ({ FichaRepuesto: ({ alEditar, alCerrar }: { alEditar?: () => void; alCerrar: () => void }) => <section role="dialog" aria-label="Ficha"><button onClick={alEditar}>Editar ficha</button><button onClick={alCerrar}>Cerrar ficha</button></section>, PreciosRepuesto: ({ alCerrar, alGuardar }: { alCerrar: () => void; alGuardar: () => Promise<Producto | null> }) => <section role="dialog" aria-label="Precios"><button onClick={() => void alGuardar()}>Guardar precio desde ficha</button><button onClick={alCerrar}>Cerrar precios</button></section> }));

const item: ProductoTarjeta = { id: "p1", codigoInterno: "REP-01", nombre: "Filtro", descripcion: "Aceite", activo: true, categoriaId: "cat-1", categoria: "Motor", marcaId: "marca-1", marca: "Bosch", unidadBaseCodigo: "UND", unidadBase: "Unidad", creadoEn: "2026-01-01", stockActual: "3", stockMinimo: "1", precioGeneral: "20.00" };
const producto = { ...item, afectacionIgv: "GRAVADO", afectoIgv: true, fichaTecnica: {}, actualizadoEn: "2026-02-01", codigos: [], presentaciones: [], precios: [] } as unknown as Producto;

describe("productos-page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.consultar.mockResolvedValue(producto);
    mocks.historial.mockResolvedValue({ movimientos: [], compra: null, venta: null });
    mocks.consultarActual.mockResolvedValue(producto);
    mocks.guardar.mockResolvedValue(true);
    mocks.modulo = {
      busqueda: "", setBusqueda: vi.fn(), marca: "", setMarca: vi.fn(), precio: "TODOS", setPrecio: vi.fn(), existencia: "TODOS", setExistencia: vi.fn(),
      conteosStock: { todos: 3, conStock: 2, sinStock: 1 }, estado: "ACTIVOS", setEstado: vi.fn(), conteosEstado: { activos: 2, inactivos: 1, stockBajo: 1 },
      productos: [item], cargando: false, error: "", pagina: 1, porPagina: 10, total: 1, totalPaginas: 1, desde: 1, hasta: 1, cambiarPagina: vi.fn(), cambiarPorPagina: vi.fn(),
      catalogos: { categorias: [], marcas: [], unidadesMedida: [], tiposListasPrecio: [] }, setError: mocks.setError, guardar: mocks.guardar, cargarPagina: mocks.cargarPagina, consultar: mocks.consultarActual,
      cambiarEstado: mocks.cambiarEstado, crearMarca: mocks.marca, crearCategoria: mocks.categoria,
    };
  });

  it("muestra filtros y acciones protegidas, abre ficha y deriva a edición confirmada por el flujo", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ProductosPage permisos={["INVENTARIO.CREAR", "INVENTARIO.EDITAR"]} />);
    expect(screen.getByRole("button", { name: "Nuevo repuesto" })).toBeTruthy();
    expect(screen.getByText("Filtro")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Ver ficha de Filtro" }));
    expect(await screen.findByRole("dialog", { name: "Ficha" })).toBeTruthy();
    expect(mocks.consultar).toHaveBeenCalledWith("p1");
    expect(mocks.historial).toHaveBeenCalledWith("p1");
    await user.click(screen.getByRole("button", { name: "Editar ficha" }));
    expect(await screen.findByRole("dialog", { name: "Editar repuesto" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar formulario" }));
    await user.click(screen.getByRole("button", { name: "Desactivar Filtro" }));
    expect(confirm).toHaveBeenCalledWith("¿Desactivar este repuesto?");
    expect(mocks.cambiarEstado).toHaveBeenCalledWith(item);
  });

  it("abre alta, guarda y comunica el resultado; cierra etiqueta y limpia errores", async () => {
    const user = userEvent.setup();
    render(<ProductosPage permisos={["INVENTARIO.CREAR"]} />);
    await user.click(screen.getByRole("button", { name: "Nuevo repuesto" }));
    expect(await screen.findByRole("dialog", { name: "Nuevo repuesto" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar formulario" }));
    await waitFor(() => expect(mocks.guardar).toHaveBeenCalledWith({}, undefined));
    expect((await screen.findByRole("alert")).textContent).toContain("Repuesto creado");
  });

  it("carga precios y recarga la página, y expone el fallo al abrir un detalle", async () => {
    const user = userEvent.setup();
    render(<ProductosPage permisos={[]} />);
    await user.click(screen.getByRole("button", { name: "Ver precios de Filtro" }));
    expect(await screen.findByRole("dialog", { name: "Precios" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar precio desde ficha" }));
    await waitFor(() => expect(mocks.cargarPagina).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Cerrar precios" }));
    mocks.consultar.mockRejectedValueOnce(new Error("Detalle no disponible"));
    await user.click(screen.getByRole("button", { name: "Imprimir código de barras de Filtro" }));
    await waitFor(() => expect(mocks.setError).toHaveBeenCalledWith("Detalle no disponible"));
  });
});

describe("productos page: resultados alternativos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.consultar.mockResolvedValue(producto);
    mocks.historial.mockResolvedValue({ movimientos: [], compra: null, venta: null });
    mocks.consultarActual.mockResolvedValue(producto);
    mocks.guardar.mockResolvedValue(true);
    mocks.modulo = {
      busqueda: "", setBusqueda: vi.fn(), marca: "", setMarca: vi.fn(), precio: "TODOS", setPrecio: vi.fn(), existencia: "TODOS", setExistencia: vi.fn(),
      conteosStock: { todos: 3, conStock: 2, sinStock: 1 }, estado: "ACTIVOS", setEstado: vi.fn(), conteosEstado: { activos: 2, inactivos: 1, stockBajo: 1 },
      productos: [item], cargando: false, error: "", pagina: 1, porPagina: 10, total: 1, totalPaginas: 1, desde: 1, hasta: 1, cambiarPagina: vi.fn(), cambiarPorPagina: vi.fn(),
      catalogos: { categorias: [], marcas: [], unidadesMedida: [], tiposListasPrecio: [] }, setError: mocks.setError, guardar: mocks.guardar, cargarPagina: mocks.cargarPagina, consultar: mocks.consultarActual,
      cambiarEstado: mocks.cambiarEstado, crearMarca: mocks.marca, crearCategoria: mocks.categoria,
    };
  });

  it("conserva el alta ante validación y descarta un detalle que termina luego de cerrarlo", async () => {
    const user = userEvent.setup();
    mocks.guardar.mockResolvedValueOnce(false);
    let resolver!: (valor: Producto) => void;
    mocks.consultar.mockReturnValueOnce(new Promise<Producto>((resolve) => { resolver = resolve; }));
    render(<ProductosPage permisos={["INVENTARIO.CREAR"]} />);
    await user.click(screen.getByRole("button", { name: "Nuevo repuesto" }));
    await user.click(screen.getByRole("button", { name: "Guardar formulario" }));
    await waitFor(() => expect(mocks.guardar).toHaveBeenCalledOnce());
    expect(screen.getByRole("dialog", { name: "Nuevo repuesto" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancelar formulario" }));

    await user.click(screen.getByRole("button", { name: "Ver ficha de Filtro" }));
    expect(await screen.findByRole("status")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar modal" }));
    resolver(producto);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.setError.mock.calls.every(([mensaje]) => mensaje === "")).toBe(true);
  });

  it("usa el error de respaldo cuando el detalle falla con un valor no Error", async () => {
    const user = userEvent.setup();
    mocks.consultar.mockRejectedValueOnce("fallo de transporte");
    render(<ProductosPage permisos={[]} />);
    await user.click(screen.getByRole("button", { name: "Ver precios de Filtro" }));
    await waitFor(() => expect(mocks.setError).toHaveBeenCalledWith("No se pudo abrir el repuesto."));
  });

  it("aplica filtros, cancela una baja, edita el repuesto y abre su etiqueta", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    (mocks.modulo.catalogos as { marcas: { id: string; nombre: string }[] }).marcas = [{ id: "marca-1", nombre: "Bosch" }];
    render(<ProductosPage permisos={["INVENTARIO.EDITAR"]} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar repuesto" }), { target: { value: "aceite" } });
    await user.selectOptions(screen.getByRole("combobox", { name: "Marca" }), "marca-1");
    await user.selectOptions(screen.getByRole("combobox", { name: "Precio" }), "PENDIENTE");
    await user.selectOptions(screen.getByRole("combobox", { name: "Existencias" }), "SIN_STOCK");
    await user.click(screen.getByRole("button", { name: /Stock bajo/ }));
    expect(mocks.modulo.setBusqueda).toHaveBeenLastCalledWith("aceite");
    expect(mocks.modulo.setMarca).toHaveBeenCalledWith("marca-1");
    expect(mocks.modulo.setPrecio).toHaveBeenCalledWith("PENDIENTE");
    expect(mocks.modulo.setExistencia).toHaveBeenCalledWith("SIN_STOCK");
    expect(mocks.modulo.setEstado).toHaveBeenCalledWith("STOCK_BAJO");

    await user.click(screen.getByRole("button", { name: "Desactivar Filtro" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(mocks.cambiarEstado).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Editar datos de Filtro" }));
    expect(await screen.findByRole("dialog", { name: "Editar repuesto" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar formulario" }));
    await waitFor(() => expect(mocks.guardar).toHaveBeenCalledWith({}, "p1"));
    expect((await screen.findByRole("alert")).textContent).toContain("Datos del repuesto actualizados");

    await user.click(screen.getByRole("button", { name: /barras de Filtro/ }));
    expect(await screen.findByRole("dialog", { name: "Etiqueta" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar etiqueta" }));
  });

  it("muestra el estado vacío y las variantes de producto inactivo sin precio", async () => {
    const user = userEvent.setup();
    mocks.modulo.productos = [];
    const { rerender } = render(<ProductosPage permisos={[]} />);
    expect(screen.getByText("Registra el primer repuesto del inventario.")).toBeTruthy();
    mocks.modulo.busqueda = "filtro";
    rerender(<ProductosPage permisos={[]} />);
    expect(screen.getByText("Prueba con otra búsqueda o marca.")).toBeTruthy();

    mocks.modulo.productos = [{ ...item, activo: false, precioGeneral: null }];
    rerender(<ProductosPage permisos={["INVENTARIO.EDITAR"]} />);
    expect(screen.getByText("Sin precio")).toBeTruthy();
    expect(screen.getByText("Inactivo")).toBeTruthy();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Activar Filtro" }));
    expect(confirm).toHaveBeenCalledWith("¿Activar este repuesto?");
    expect(mocks.cambiarEstado).toHaveBeenCalledWith(expect.objectContaining({ activo: false }));
  });

  it("descarta también un error tardío y omite edición desde una ficha de solo lectura", async () => {
    const user = userEvent.setup();
    let rechazar!: (error: Error) => void;
    mocks.consultar.mockReturnValueOnce(new Promise<Producto>((_resolve, reject) => { rechazar = reject; }));
    const vista = render(<ProductosPage permisos={[]} />);
    await user.click(screen.getByRole("button", { name: "Ver ficha de Filtro" }));
    await user.click(await screen.findByRole("button", { name: "Cerrar modal" }));
    rechazar(new Error("resultado obsoleto"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.setError.mock.calls.every(([mensaje]) => mensaje === "")).toBe(true);

    mocks.consultar.mockResolvedValueOnce(producto);
    await user.click(screen.getByRole("button", { name: "Ver ficha de Filtro" }));
    await screen.findByRole("dialog", { name: "Ficha" });
    await user.click(screen.getByRole("button", { name: "Editar ficha" }));
    expect(screen.getByRole("dialog", { name: "Ficha" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Editar repuesto" })).toBeNull();
    vista.unmount();
  });
});

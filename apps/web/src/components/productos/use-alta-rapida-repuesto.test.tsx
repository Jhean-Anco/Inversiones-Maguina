import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAltaRapidaRepuesto } from "./use-alta-rapida-repuesto";

const mocks = vi.hoisted(() => ({ catalogos: vi.fn(), guardar: vi.fn(), buscar: vi.fn(), crearMarca: vi.fn(), crearCategoria: vi.fn(), buscarCreado: vi.fn(), error: vi.fn() }));

vi.mock("../../services/inventario/productos.service", () => ({ servicioProductos: {
  catalogos: mocks.catalogos, guardar: mocks.guardar, crearMarca: mocks.crearMarca, crearCategoria: mocks.crearCategoria,
} }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarProductos: mocks.buscar } }));
vi.mock("./producto-formulario/producto-formulario", () => ({
  ProductoFormulario: (props: any) => <section>
    <h2>Alta de repuesto</h2><output>{JSON.stringify(props.valoresIniciales)}</output>
    <button onClick={() => void props.alGuardar({ nombre: "Filtro", codigoBarras: "2000000000000" })}>Guardar</button>
    <button onClick={() => void props.alCrearMarca("Marca nueva")}>Crear marca</button>
    <button onClick={() => void props.alCrearCategoria("Categoría nueva")}>Crear categoría</button>
    <button onClick={props.alCerrar}>Cerrar</button>
  </section>,
}));

const catalogos = { categorias: [], marcas: [], unidadesMedida: [], tiposListasPrecio: [] };
const producto = { codigoInterno: "FIL-01", nombre: "Filtro" };
function Harness({ busqueda = " filtro " }: { busqueda?: string }) {
  const { abrir, dialogo } = useAltaRapidaRepuesto({ busqueda, alCrear: mocks.buscarCreado, alError: mocks.error });
  return <><button onClick={() => void abrir()}>Abrir alta</button>{dialogo}</>;
}

describe("useAltaRapidaRepuesto", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.catalogos.mockResolvedValue(catalogos);
    mocks.guardar.mockResolvedValue({ producto });
    mocks.buscar.mockResolvedValue([{ codigo: "FIL-01", nombre: "Filtro" }]);
  });

  it("precarga el texto y registra el producto encontrado por código interno", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir alta" }));
    expect(await screen.findByRole("heading", { name: "Alta de repuesto" })).toBeTruthy();
    expect(screen.getByText('{"nombre":"filtro"}')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mocks.buscarCreado).toHaveBeenCalledWith({ codigo: "FIL-01", nombre: "Filtro" }));
    expect(mocks.buscar).toHaveBeenCalledWith("FIL-01");
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it("precarga códigos de barras y reutiliza los catálogos al reabrir", async () => {
    render(<Harness busqueda="123456789012" />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir alta" }));
    expect(await screen.findByText('{"codigoBarras":"123456789012"}')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir alta" }));
    await waitFor(() => expect(mocks.catalogos).toHaveBeenCalledTimes(1));
  });

  it("permite reintentar si fallan los catálogos y entrega marcas y categorías creadas", async () => {
    mocks.catalogos.mockRejectedValueOnce(new Error("Sin conexión"));
    mocks.catalogos.mockResolvedValueOnce(catalogos);
    mocks.crearMarca.mockResolvedValue({ marca: { id: "m1", nombre: "Marca nueva" }, advertencia: "Duplicado" });
    mocks.crearCategoria.mockResolvedValue({ categoria: { id: "c1", nombre: "Categoría nueva" }, advertencia: null });
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir alta" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Crear marca" }));
    fireEvent.click(screen.getByRole("button", { name: "Crear categoría" }));
    await waitFor(() => expect(mocks.crearMarca).toHaveBeenCalledWith("Marca nueva"));
    expect(mocks.crearCategoria).toHaveBeenCalledWith("Categoría nueva");
  });

  it("informa cuando la búsqueda posterior no permite agregar el nuevo repuesto", async () => {
    mocks.buscar.mockResolvedValue([]);
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir alta" }));
    fireEvent.click(await screen.findByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("Búscalo para agregarlo")));
  });

  it("conserva el formulario y reporta fallos al guardar", async () => {
    mocks.guardar.mockRejectedValue(new Error("No autorizado"));
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir alta" }));
    fireEvent.click(await screen.findByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("No autorizado"));
    expect(screen.getByRole("heading", { name: "Alta de repuesto" })).toBeTruthy();
  });
});

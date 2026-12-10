import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useNuevoIngreso } from "./use-nuevo-ingreso";
import type { MototaxiParaIngreso, ProductoParaIngreso } from "../services/ingresos.service";

const mocks = vi.hoisted(() => ({
  navegar: vi.fn(), estadoNubefact: vi.fn(), buscarProductos: vi.fn(), buscarMototaxis: vi.fn(), buscarClientes: vi.fn(), crear: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => ({ ...await importOriginal<typeof import("react-router-dom")>(), useNavigate: () => mocks.navegar }));
vi.mock("../services/ingresos.service", () => ({ servicioIngresos: {
  estadoNubefact: mocks.estadoNubefact, buscarProductos: mocks.buscarProductos, buscarMototaxis: mocks.buscarMototaxis,
  buscarClientes: mocks.buscarClientes, crear: mocks.crear,
} }));
vi.mock("./use-nuevo-ingreso-clientes", () => ({ useNuevoIngresoClientes: ({ actualizarCampoNubefact }: { actualizarCampoNubefact: (campo: string, valor: string) => void }) => ({
  clienteSeleccionado: null, seleccionarCliente: vi.fn(), quitarCliente: vi.fn(),
}) }));

const producto = (extra: Partial<ProductoParaIngreso> = {}) => ({
  presentacionId: "pres-1", productoId: "prod-1", nombre: "Filtro", codigo: "FIL-1", presentacion: "Unidad", precio: "10.00", afectacionIgv: "GRAVADO", tramos: [],
  ...extra,
}) as ProductoParaIngreso;

const mototaxi = (extra: Partial<MototaxiParaIngreso> = {}) => ({
  mototaxiModeloId: "modelo-1", marca: "Marca", modelo: "M1", version: "Base", codigo: "MT-1", precioVenta: "5000", stockDisponible: 2,
  ...extra,
}) as unknown as MototaxiParaIngreso;

describe("useNuevoIngreso", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.estadoNubefact.mockResolvedValue({ emisionFacturaHabilitada: true, regimenTributario: "GENERAL" });
    mocks.buscarProductos.mockResolvedValue([]);
    mocks.buscarMototaxis.mockResolvedValue([]);
    mocks.buscarClientes.mockResolvedValue([]);
    mocks.crear.mockResolvedValue({ id: "ingreso-1", codigo: "B001-1" });
  });

  it("agrega y acumula repuestos, calcula totales y rechaza productos sin precio", async () => {
    const { result } = renderHook(() => useNuevoIngreso());
    await waitFor(() => expect(mocks.estadoNubefact).toHaveBeenCalled());
    act(() => result.current.agregarProducto(producto()));
    act(() => result.current.agregarProducto(producto({ precio: "12.50" })));
    expect(result.current.lineas).toHaveLength(1);
    expect(result.current.lineas[0]).toMatchObject({ cantidad: "2", listaPrecioCodigo: undefined });
    expect(result.current.totales.total).toBe(25);

    act(() => result.current.agregarProducto(producto({ presentacionId: "pres-2", precio: null, tramos: [] })));
    expect(result.current.error).toContain("Configura el precio");
    expect(result.current.lineas).toHaveLength(1);
  });

  it("controla precio, stock y cantidad al agregar mototaxis", async () => {
    const { result } = renderHook(() => useNuevoIngreso("MOTOTAXIS"));
    await waitFor(() => expect(mocks.estadoNubefact).toHaveBeenCalled());
    act(() => result.current.agregarMototaxi(mototaxi()));
    act(() => result.current.agregarMototaxi(mototaxi()));
    expect(result.current.lineas).toMatchObject([{ tipo: "MOTOTAXI", cantidad: "1" }, { tipo: "MOTOTAXI", cantidad: "1" }]);
    act(() => result.current.agregarMototaxi(mototaxi()));
    expect(result.current.error).toContain("supera el saldo disponible");

    act(() => result.current.agregarMototaxi(mototaxi({ mototaxiModeloId: "modelo-2", precioVenta: null })));
    expect(result.current.error).toContain("Configura el precio");
    act(() => result.current.agregarMototaxi(mototaxi({ mototaxiModeloId: "modelo-3", stockDisponible: 0 })));
    expect(result.current.error).toContain("sin existencias");
  });

  it("agrega servicios, valida cambios en líneas y permite quitarlas", async () => {
    const { result } = renderHook(() => useNuevoIngreso());
    act(() => result.current.agregarServicio());
    expect(result.current.lineas).toHaveLength(1);
    act(() => result.current.agregarServicio());
    expect(result.current.error).toContain("Completa el servicio actual");
    const clave = result.current.lineas[0].clave;
    act(() => result.current.actualizarLinea(clave, { descripcion: "Instalación", precio: "20" }));
    act(() => result.current.agregarServicio());
    expect(result.current.lineas).toHaveLength(2);
    act(() => result.current.quitarLinea(clave));
    expect(result.current.lineas).toHaveLength(1);
  });

  it("guarda con los datos de venta y refleja errores del servicio", async () => {
    const { result } = renderHook(() => useNuevoIngreso());
    act(() => result.current.agregarServicio());
    act(() => result.current.actualizarLinea(result.current.lineas[0].clave, { descripcion: "Mano de obra", precio: "25" }));
    act(() => result.current.actualizarCampoNubefact("cliente_numero_de_documento", "12345678"));
    const evento = { preventDefault: vi.fn() } as unknown as React.FormEvent<HTMLFormElement>;
    let creado;
    await act(async () => { creado = await result.current.guardar(evento); });
    expect(creado).toEqual({ id: "ingreso-1", codigo: "B001-1" });
    expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({
      tipoComprobante: "BOLETA", clienteNumeroDocumento: "12345678", condicionPago: "CONTADO",
      detalles: expect.arrayContaining([expect.objectContaining({ descripcion: "Mano de obra" })]),
    }));
    expect(evento.preventDefault).toHaveBeenCalled();

    mocks.crear.mockRejectedValueOnce(new Error("Servicio no disponible"));
    await act(async () => { await result.current.guardar(evento); });
    expect(result.current.error).toBe("Servicio no disponible");
    expect(result.current.guardando).toBe(false);
  });
});

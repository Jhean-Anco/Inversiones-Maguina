import { act, renderHook } from "@testing-library/react";
import type { KeyboardEvent } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClienteRegistrado } from "../../services/ingresos.service";
import { useGestionCliente } from "./use-gestion-cliente";

const mocks = vi.hoisted(() => ({ buscar: vi.fn(), registrar: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarClientes: mocks.buscar, registrarCliente: mocks.registrar } }));

const cliente = { id: "cl-1", tipoPersona: "NATURAL", tipoDocumento: "01", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Pérez" } as ClienteRegistrado;
const nombreCliente = (item: ClienteRegistrado) => `${item.nombres} ${item.apellidoPaterno}`;

describe("useGestionCliente", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.buscar.mockResolvedValue([cliente]); mocks.registrar.mockResolvedValue({ id: "cl-1" }); });

  it("valida búsquedas cortas y normaliza por documento o por nombre", async () => {
    const setError = vi.fn();
    const { result } = renderHook(() => useGestionCliente({ setError, nombreCliente }));
    act(() => result.current.cambiarBusquedaClienteCotizacion("1a"));
    expect(result.current.clienteBusqueda).toBe("1");
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(setError).toHaveBeenCalledWith("Ingresa al menos dos caracteres para buscar al cliente.");
    act(() => result.current.cambiarTipoDocumentoBusqueda("NOMBRE"));
    act(() => result.current.cambiarBusquedaClienteCotizacion(" Ana Pérez "));
    expect(result.current.clienteBusqueda).toBe(" Ana Pérez ");
  });

  it("busca por consulta recortada, marca resultados consultados y procesa errores", async () => {
    const setError = vi.fn();
    const { result } = renderHook(() => useGestionCliente({ setError, nombreCliente }));
    act(() => result.current.setClienteBusqueda("  Ana  "));
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(mocks.buscar).toHaveBeenCalledWith("Ana");
    expect(result.current).toMatchObject({ clientes: [cliente], clienteBusquedaConsultada: "Ana", buscandoClientes: false });
    mocks.buscar.mockRejectedValueOnce(new Error("API caída"));
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(setError).toHaveBeenCalledWith("API caída");
    mocks.buscar.mockRejectedValueOnce("fallo");
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(setError).toHaveBeenCalledWith("No se pudo buscar el cliente.");
    expect(result.current.buscandoClientes).toBe(false);
  });

  it("selecciona, cambia el tipo de búsqueda y limpia al cliente actual", () => {
    const { result } = renderHook(() => useGestionCliente({ setError: vi.fn(), nombreCliente }));
    act(() => result.current.seleccionarClienteCotizacion(cliente));
    expect(result.current).toMatchObject({ cliente, clienteBusqueda: "Ana Pérez", clientes: [], clienteBusquedaConsultada: "" });
    act(() => result.current.cambiarTipoDocumentoBusqueda("RUC"));
    expect(result.current).toMatchObject({ tipoDocumentoBusqueda: "RUC", clienteBusqueda: "", clientes: [] });
    act(() => result.current.limpiarClienteCotizacion());
    expect(result.current.cliente).toBeNull();
  });

  it("evita la búsqueda concurrente y maneja Enter sin enviar el formulario", async () => {
    let terminar: (items: ClienteRegistrado[]) => void = () => undefined;
    mocks.buscar.mockReturnValueOnce(new Promise<ClienteRegistrado[]>((resolve) => { terminar = resolve; }));
    const { result } = renderHook(() => useGestionCliente({ setError: vi.fn(), nombreCliente }));
    act(() => result.current.setClienteBusqueda("Ana"));
    let busqueda!: Promise<void>;
    act(() => { busqueda = result.current.ejecutarBusquedaCliente(); });
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(mocks.buscar).toHaveBeenCalledOnce();
    terminar([cliente]);
    await act(async () => { await busqueda; });
    const preventDefault = vi.fn();
    act(() => result.current.manejarEnterBusquedaCliente({ key: "Enter", preventDefault } as unknown as KeyboardEvent<HTMLInputElement>));
    expect(preventDefault).toHaveBeenCalledOnce();
  });

  it("registra y selecciona por id, con fallback por documento y mensaje si no aparece", async () => {
    const { result } = renderHook(() => useGestionCliente({ setError: vi.fn(), nombreCliente }));
    const datos = { numeroDocumento: "12345678" } as never;
    const creado = await act(async () => result.current.registrarYSeleccionarCliente(datos));
    expect(creado).toBeNull();
    expect(mocks.registrar).toHaveBeenCalledWith(datos);
    expect(result.current).toMatchObject({ cliente, clienteBusqueda: "Ana Pérez", mostrarFormularioCliente: false });

    mocks.registrar.mockResolvedValueOnce({ id: "otro" });
    mocks.buscar.mockResolvedValueOnce([{ ...cliente, id: "fallback" }]);
    const fallback = await act(async () => result.current.registrarYSeleccionarCliente(datos));
    expect(fallback).toBeNull();
    expect(result.current.cliente?.id).toBe("fallback");

    mocks.buscar.mockResolvedValueOnce([]);
    const noEncontrado = await act(async () => result.current.registrarYSeleccionarCliente(datos));
    expect(noEncontrado).toMatch(/no se pudo cargar en la cotización/i);
  });

  it("devuelve errores legibles al fallar el alta rápida", async () => {
    const { result } = renderHook(() => useGestionCliente({ setError: vi.fn(), nombreCliente }));
    mocks.registrar.mockRejectedValueOnce(new Error("DNI duplicado"));
    expect(await act(async () => result.current.registrarYSeleccionarCliente({} as never))).toBe("DNI duplicado");
    mocks.registrar.mockRejectedValueOnce(1);
    expect(await act(async () => result.current.registrarYSeleccionarCliente({} as never))).toBe("No se pudo registrar el cliente.");
  });
});

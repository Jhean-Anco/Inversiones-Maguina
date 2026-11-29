import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClienteRegistrado } from "../../services/ingresos.service";
import { useOrdenServicioClientes } from "./use-orden-servicio-clientes";

const mocks = vi.hoisted(() => ({ buscar: vi.fn(), registrar: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarClientes: mocks.buscar, registrarCliente: mocks.registrar } }));

const cliente: ClienteRegistrado = {
  id: "c1", tipoPersona: "NATURAL", tipoDocumento: "01", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null,
  fechaNacimiento: null, razonSocial: null, nombreComercial: null, contactoNombre: null, correo: null, telefono: null, direccion: null, direccionEntrega: null, observacion: null,
};

describe("búsqueda y selección de clientes en órdenes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("normaliza documentos, aplica el mínimo de búsqueda y selecciona por nombre", async () => {
    const setError = vi.fn();
    mocks.buscar.mockResolvedValue([cliente]);
    const { result } = renderHook(() => useOrdenServicioClientes({ setError }));
    act(() => { result.current.cambiarBusqueda("1a"); });
    expect(result.current.clienteBusqueda).toBe("1");
    await act(async () => { await result.current.buscarCliente(); });
    expect(setError).toHaveBeenCalledWith("Ingresa al menos dos caracteres para buscar al cliente.");

    act(() => { result.current.cambiarTipoDocumento("NOMBRE"); });
    act(() => { result.current.cambiarBusqueda(" Ana "); });
    await act(async () => { await result.current.buscarCliente(); });
    expect(mocks.buscar).toHaveBeenCalledWith("Ana");
    expect(result.current.clienteConsultado).toBe("Ana");
    expect(result.current.clientes).toEqual([cliente]);
    act(() => { result.current.seleccionarCliente(cliente); });
    expect(result.current.cliente?.id).toBe("c1");
    expect(result.current.clienteBusqueda).toBe("Ana Pérez");
    act(() => { result.current.limpiarBusqueda(); });
    expect(result.current.tipoDocumentoBusqueda).toBe("DNI");
    expect(result.current.cliente).toBeNull();
  });

  it("maneja errores de búsqueda y registra el cliente recién creado desde los resultados", async () => {
    const setError = vi.fn();
    mocks.buscar.mockRejectedValueOnce(new Error("Búsqueda sin conexión"))
      .mockResolvedValueOnce([{ ...cliente, id: "nuevo" }]);
    mocks.registrar.mockResolvedValue({ id: "nuevo" });
    const { result } = renderHook(() => useOrdenServicioClientes({ setError }));
    act(() => { result.current.cambiarTipoDocumento("RUC"); result.current.cambiarBusqueda("20-123"); });
    expect(result.current.clienteBusqueda).toBe("20123");
    await act(async () => { await result.current.buscarCliente(); });
    expect(setError).toHaveBeenCalledWith("Búsqueda sin conexión");
    act(() => { result.current.setMostrarFormularioCliente(true); });

    const respuesta = await result.current.registrarCliente({ tipoPersona: "JURIDICA", tipoDocumento: "RUC", numeroDocumento: "20123", razonSocial: "Empresa" });
    await waitFor(() => expect(result.current.cliente?.id).toBe("nuevo"));
    expect(respuesta).toBeNull();
    expect(result.current.mostrarFormularioCliente).toBe(false);
    expect(result.current.clienteBusqueda).toBe("Ana Pérez");
  });

  it("deja un mensaje recuperable si el alta no aparece en la búsqueda posterior", async () => {
    mocks.registrar.mockResolvedValue({ id: "nuevo" });
    mocks.buscar.mockResolvedValue([]);
    const { result } = renderHook(() => useOrdenServicioClientes({ setError: vi.fn() }));
    const mensaje = await result.current.registrarCliente({ tipoPersona: "NATURAL", tipoDocumento: "DNI", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Pérez" });
    expect(mensaje).toContain("se registró, pero no se pudo cargar en la orden");
  });

  it("maneja Enter, prepara otra busqueda y evita consultas duplicadas", async () => {
    const setError = vi.fn();
    let resolver!: (clientes: ClienteRegistrado[]) => void;
    mocks.buscar.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; })).mockResolvedValueOnce([]);
    const { result } = renderHook(() => useOrdenServicioClientes({ setError }));
    act(() => { result.current.seleccionarCliente(cliente); result.current.prepararEdicion("Nuevo nombre"); });
    expect(result.current.cliente).toBeNull();
    expect(result.current.clienteBusqueda).toBe("Nuevo nombre");
    act(() => { result.current.cambiarTipoDocumento("NOMBRE"); });
    act(() => { result.current.cambiarBusqueda("ab"); });
    act(() => { void result.current.buscarCliente(); });
    await waitFor(() => expect(mocks.buscar).toHaveBeenCalledTimes(1));
    act(() => { void result.current.buscarCliente(); });
    expect(mocks.buscar).toHaveBeenCalledTimes(1);
    await act(async () => { resolver([cliente]); await Promise.resolve(); });
    expect(result.current.clientes).toEqual([cliente]);
    act(() => { result.current.cambiarBusqueda("Ana"); });
    const enter = { key: "Enter", preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLInputElement>;
    act(() => { result.current.manejarEnterCliente(enter); });
    expect(enter.preventDefault).toHaveBeenCalledOnce();
    await waitFor(() => expect(mocks.buscar).toHaveBeenCalledTimes(2));
    act(() => { result.current.manejarEnterCliente({ key: "Tab", preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLInputElement>); result.current.limpiarBusqueda(); });
    expect(result.current.clienteBusqueda).toBe("");
    expect(result.current.tipoDocumentoBusqueda).toBe("DNI");
  });

  it("usa fallbacks de error no estandar y selecciona el registro por documento", async () => {
    const setError = vi.fn();
    mocks.buscar.mockRejectedValueOnce("fallo").mockResolvedValueOnce([{ ...cliente, id: "otro" }]);
    mocks.registrar.mockResolvedValueOnce({ id: "nuevo" });
    const { result } = renderHook(() => useOrdenServicioClientes({ setError }));
    act(() => { result.current.cambiarBusqueda("12345678"); });
    await act(async () => { await result.current.buscarCliente(); });
    expect(setError).toHaveBeenCalledWith("No se pudo buscar el cliente.");
    const respuesta = await result.current.registrarCliente({ tipoPersona: "NATURAL", tipoDocumento: "DNI", numeroDocumento: "12345678" });
    expect(respuesta).toBeNull();
    await waitFor(() => expect(result.current.cliente?.id).toBe("otro"));
    mocks.registrar.mockRejectedValueOnce("fallo");
    expect(await result.current.registrarCliente({ tipoPersona: "NATURAL", tipoDocumento: "DNI", numeroDocumento: "12345678" })).toBe("No se pudo registrar el cliente.");
  });

});

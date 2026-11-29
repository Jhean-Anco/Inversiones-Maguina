import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useNuevoIngresoClienteForm } from "./use-nuevo-ingreso-cliente-form";
import type { ClienteRegistrado } from "../../services/ingresos.service";

const mocks = vi.hoisted(() => ({ consultarIdentidadCliente: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { consultarIdentidadCliente: mocks.consultarIdentidadCliente } }));

function crearVenta() {
  let busquedaCliente = "";
  const venta = {
    buscarClientes: vi.fn().mockResolvedValue([]), quitarCliente: vi.fn(), setBusquedaCliente: vi.fn((value: string) => { busquedaCliente = value; }),
    guardarCliente: vi.fn().mockResolvedValue(true), seleccionarCliente: vi.fn(), seleccionarDocumentoCliente: vi.fn(),
    get busquedaCliente() { return busquedaCliente; }, buscandoClientes: false, clientesEncontrados: [] as ClienteRegistrado[],
  };
  return venta;
}

describe("useNuevoIngresoClienteForm", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("valida la longitud de DNI/RUC y notifica una búsqueda sin coincidencias", async () => {
    const venta = crearVenta();
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(result.current.errorBusquedaCliente).toContain("Ingresa 8");
    act(() => result.current.cambiarBusquedaDocumento("12a34567890"));
    expect(venta.setBusquedaCliente).toHaveBeenLastCalledWith("12345678");
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(venta.buscarClientes).toHaveBeenCalledWith("01");
    expect(result.current.busquedaSinResultados).toBe(true);
    expect(result.current.mostrarNotificacionSinCliente).toBe(true);

    act(() => result.current.cambiarTipoDocumentoBusqueda("06"));
    expect(result.current.longitudDocumentoBusqueda).toBe(11);
    expect(result.current.busquedaSinResultados).toBe(false);
  });

  it("prepara un alta, consulta identidad y guarda datos de persona jurídica", async () => {
    const venta = crearVenta();
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    act(() => result.current.cambiarTipoDocumentoBusqueda("06"));
    act(() => result.current.cambiarBusquedaDocumento("20123456789"));
    act(() => result.current.abrirRegistroCliente());
    expect(venta.quitarCliente).toHaveBeenCalled();
    expect(result.current.mostrarRegistroCliente).toBe(true);
    expect(result.current.numeroDocumentoNuevo).toBe("20123456789");
    expect(result.current.personaJuridicaNueva).toBe(true);
    expect(result.current.documentoNuevoValido).toBe(true);

    mocks.consultarIdentidadCliente.mockResolvedValue({ tipoPersona: "JURIDICA", razonSocial: "Empresa Uno", direccion: "Lima" });
    await act(async () => { await result.current.consultarIdentidadNueva(); });
    expect(result.current.razonSocialNueva).toBe("Empresa Uno");
    expect(result.current.direccionNueva).toBe("Lima");
    expect(result.current.identidadNuevaConsultada).toBe(true);
    await act(async () => { await result.current.guardarClienteNuevo(); });
    expect(venta.guardarCliente).toHaveBeenCalledWith(expect.objectContaining({ tipoDocumento: "RUC", razonSocial: "Empresa Uno", numeroDocumento: "20123456789" }));
    expect(result.current.mostrarRegistroCliente).toBe(false);
  });

  it("mantiene el formulario abierto si falla el guardado y admite seleccionar un documento secundario", async () => {
    const venta = crearVenta();
    venta.guardarCliente.mockResolvedValue(false);
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    act(() => result.current.cambiarBusquedaDocumento("12345678"));
    act(() => result.current.abrirRegistroCliente());
    await act(async () => { await result.current.guardarClienteNuevo(); });
    expect(result.current.mostrarRegistroCliente).toBe(true);

    const cliente = { id: "c1", tipoDocumento: "01", numeroDocumento: "12345678", documentos: [
      { tipoDocumento: "01", numeroDocumento: "12345678" }, { tipoDocumento: "06", numeroDocumento: "20123456789" },
    ] } as ClienteRegistrado;
    act(() => result.current.cambiarTipoDocumentoBusqueda("06"));
    act(() => result.current.cambiarBusquedaDocumento("20123456789"));
    act(() => result.current.seleccionarCliente(cliente));
    expect(venta.seleccionarCliente).toHaveBeenCalledWith(cliente);
    expect(venta.seleccionarDocumentoCliente).toHaveBeenCalledWith({ tipoDocumento: "06", numeroDocumento: "20123456789" });
    expect(result.current.modoCliente).toBe("buscar");
    act(() => result.current.limpiarFormularioCliente());
    expect(result.current.identidadNuevaConsultada).toBe(false);
  });

  it("muestra errores de consulta de identidad y completa datos personales", async () => {
    const venta = crearVenta();
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    act(() => result.current.setNumeroDocumentoNuevo("12345678"));
    expect(result.current.documentoNuevoValido).toBe(true);
    mocks.consultarIdentidadCliente.mockResolvedValueOnce({ tipoPersona: "NATURAL", nombres: "Ana", apellidoPaterno: "Paz", apellidoMaterno: "Sol", direccion: "Callao" });
    await act(async () => { await result.current.consultarIdentidadNueva(); });
    expect(result.current.nombresNuevo).toBe("Ana");
    expect(result.current.apellidoPaternoNuevo).toBe("Paz");
    expect(result.current.apellidoMaternoNuevo).toBe("Sol");

    mocks.consultarIdentidadCliente.mockRejectedValueOnce(new Error("APIS Perú no disponible"));
    await act(async () => { await result.current.consultarIdentidadNueva(); });
    await waitFor(() => expect(result.current.errorRegistroCliente).toContain("APIS"));
    expect(result.current.identidadNuevaConsultada).toBe(false);
  });
});

  it("validates RUC searches and leaves prior results untouched when lookup returns null", async () => {
    const venta = crearVenta();
    venta.buscarClientes.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    act(() => result.current.cambiarTipoDocumentoBusqueda("06"));
    act(() => result.current.cambiarBusquedaDocumento("12345678"));
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(result.current.errorBusquedaCliente).toContain("Ingresa 11");
    expect(venta.buscarClientes).not.toHaveBeenCalled();

    act(() => result.current.cambiarBusquedaDocumento("20123456789"));
    await act(async () => { await result.current.ejecutarBusquedaCliente(); });
    expect(venta.buscarClientes).toHaveBeenCalledWith("06");
    expect(result.current.busquedaClienteEjecutada).toBe("");
    expect(result.current.mostrarNotificacionSinCliente).toBe(false);
  });

  it("handles optional identity fields, generic lookup errors, and nonnumeric registration starts", async () => {
    const venta = crearVenta();
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    act(() => venta.setBusquedaCliente("customer-name"));
    act(() => result.current.abrirRegistroCliente());
    expect(result.current.numeroDocumentoNuevo).toBe("");

    act(() => result.current.setTipoDocumentoNuevo("RUC"));
    act(() => result.current.setNumeroDocumentoNuevo("20123456789"));
    mocks.consultarIdentidadCliente.mockResolvedValueOnce({ tipoPersona: "JURIDICA", razonSocial: null, direccion: null });
    await act(async () => { await result.current.consultarIdentidadNueva(); });
    expect(result.current.razonSocialNueva).toBe("");
    expect(result.current.direccionNueva).toBe("");

    act(() => result.current.setTipoDocumentoNuevo("CE"));
    act(() => result.current.setNumeroDocumentoNuevo("CE-ABC"));
    expect(result.current.personaJuridicaNueva).toBe(false);
    expect(result.current.documentoNuevoValido).toBe(true);
    await act(async () => { await result.current.consultarIdentidadNueva(); });
    expect(mocks.consultarIdentidadCliente).toHaveBeenCalledTimes(1);
    mocks.consultarIdentidadCliente.mockRejectedValueOnce("provider unavailable");
    act(() => result.current.setTipoDocumentoNuevo("DNI"));
    act(() => result.current.setNumeroDocumentoNuevo("12345678"));
    await act(async () => { await result.current.consultarIdentidadNueva(); });
    expect(result.current.errorRegistroCliente).toContain("APIS");
  });

  it("selects the first available document when a customer has no document list or a nonmatching secondary document", () => {
    const venta = crearVenta();
    const { result } = renderHook(() => useNuevoIngresoClienteForm(venta));
    const customer = { id: "c1", tipoDocumento: "01", numeroDocumento: "12345678", documentos: [] } as unknown as ClienteRegistrado;
    act(() => result.current.cambiarBusquedaDocumento("87654321"));
    act(() => result.current.seleccionarCliente(customer));
    expect(venta.seleccionarDocumentoCliente).toHaveBeenCalledWith({ tipoDocumento: "01", numeroDocumento: "12345678" });
  });

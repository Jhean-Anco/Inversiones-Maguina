import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { useEntradasStock } from "../../hooks/use-entradas-stock";
import { ProveedorCompra } from "./proveedor-compra";

const proveedor = { id: "prov-1", nombre: "Honda Perú SAC", tipoDocumento: "06", numeroDocumento: "20123456789", direccion: "Av. Lima" } as never;
function crearModulo(overrides: Record<string, unknown> = {}) {
  return {
    tipoDocumento: "BOLETA", proveedor: "", proveedorTipoDocumento: "RUC", proveedorTipoPersona: "", proveedorNumeroDocumento: "", proveedorDireccion: "",
    setProveedor: vi.fn(), setProveedorTipoDocumento: vi.fn(), setProveedorTipoPersona: vi.fn(), setProveedorNumeroDocumento: vi.fn(), setProveedorDireccion: vi.fn(),
    proveedoresEncontrados: [], buscandoProveedores: false, proveedorNoEncontrado: false, datosProveedorEditables: false, creandoProveedor: false,
    setDatosProveedorEditables: vi.fn(), buscarProveedor: vi.fn(), abrirRegistroProveedor: vi.fn(), crearProveedor: vi.fn(), seleccionarProveedor: vi.fn(), limpiarProveedor: vi.fn(), ...overrides,
  } as unknown as ReturnType<typeof useEntradasStock>;
}

describe("ProveedorCompra", () => {
  it("sanitiza el documento, detecta tipo de persona y busca con Enter o botón", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    render(<ProveedorCompra modulo={modulo} />);
    const documento = screen.getByLabelText(/documento del proveedor/i);
    fireEvent.change(documento, { target: { value: "20A123456789" } });
    expect(modulo.setProveedorNumeroDocumento).toHaveBeenCalledWith("20123456789");
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("JURIDICA");
    fireEvent.keyDown(documento, { key: "Enter" });
    await user.click(screen.getByRole("button", { name: "Buscar proveedor" }));
    expect(modulo.buscarProveedor).toHaveBeenCalledTimes(2);
  });

  it("ajusta la categoría de proveedor al cambiar entre DNI, RUC y extranjero", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ proveedorTipoPersona: "NATURAL", proveedorNumeroDocumento: "20123456789" });
    render(<ProveedorCompra modulo={modulo} />);
    await user.selectOptions(screen.getByLabelText(/Tipo de identificaci/), "DNI");
    expect(modulo.setProveedorTipoDocumento).toHaveBeenCalledWith("DNI");
    expect(modulo.setDatosProveedorEditables).toHaveBeenCalledWith(false);
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("NATURAL");
    await user.selectOptions(screen.getByLabelText(/Tipo de identificaci/), "EXT");
    expect(modulo.setProveedorTipoPersona).toHaveBeenLastCalledWith("NATURAL");
  });

  it("muestra resultados, desactiva el alta mientras hay coincidencias y selecciona proveedor", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ proveedoresEncontrados: [proveedor] });
    render(<ProveedorCompra modulo={modulo} />);
    expect(screen.getByRole("list", { name: "Proveedores encontrados" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Agregar proveedor" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: /Honda Perú SAC/ }));
    expect(modulo.seleccionarProveedor).toHaveBeenCalledWith(proveedor);
  });

  it("ofrece registro cuando no hay resultado y abre el formulario de proveedor", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ proveedorNumeroDocumento: "20999888777", proveedorNoEncontrado: true });
    render(<ProveedorCompra modulo={modulo} />);
    expect(screen.getByText("No encontramos este proveedor")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Registrar proveedor/ }));
    expect(modulo.abrirRegistroProveedor).toHaveBeenCalled();
  });

  it("edita nombre y dirección cuando los datos están habilitados y registra el proveedor", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ proveedorTipoPersona: "JURIDICA", datosProveedorEditables: true, creandoProveedor: true });
    render(<ProveedorCompra modulo={modulo} />);
    await user.type(screen.getByLabelText(/Nombre o raz/), "SAC");
    await user.type(screen.getByLabelText(/Direcci/), "Av. Central");
    expect(modulo.setProveedor).toHaveBeenCalled();
    expect(modulo.setProveedorDireccion).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Registrar proveedor" }));
    expect(modulo.crearProveedor).toHaveBeenCalled();
  });

  it("fija el proveedor ya elegido y permite cambiarlo", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ proveedor: "Honda Perú SAC", proveedorNumeroDocumento: "20123456789", proveedorDireccion: "Av. Lima" });
    render(<ProveedorCompra modulo={modulo} />);
    expect(screen.getByText("HP")).toBeTruthy();
    expect(screen.getByText("RUC 20123456789")).toBeTruthy();
    expect(screen.getByText("Av. Lima")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cambiar proveedor" }));
    expect(modulo.limpiarProveedor).toHaveBeenCalled();
  });

  it("maneja RUC personales/no clasificados y sanea un documento extranjero", async () => {
    const modulo = crearModulo({ proveedorNumeroDocumento: "15123456789" });
    const { rerender } = render(<ProveedorCompra modulo={modulo} />);
    fireEvent.change(screen.getByLabelText(/Tipo de identificaci/), { target: { value: "RUC" } });
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("NATURAL");

    const noClasificado = crearModulo({ proveedorNumeroDocumento: "11123456789" });
    rerender(<ProveedorCompra modulo={noClasificado} />);
    fireEvent.change(screen.getByLabelText(/Tipo de identificaci/), { target: { value: "RUC" } });
    expect(noClasificado.setProveedorTipoPersona).toHaveBeenCalledWith("");

    const extranjero = crearModulo({ proveedorTipoDocumento: "EXT", proveedorTipoPersona: "" });
    rerender(<ProveedorCompra modulo={extranjero} />);
    fireEvent.change(screen.getByLabelText(/documento del proveedor/i), { target: { value: "AB c/9-ñ$!" } });
    expect(extranjero.setProveedorNumeroDocumento).toHaveBeenCalledWith("AB c/9-");
    expect(extranjero.setProveedorTipoPersona).not.toHaveBeenCalled();
  });

  it("configura los límites de DNI y mantiene bloqueada la búsqueda mientras carga proveedores", () => {
    const modulo = crearModulo({ tipoDocumento: "BOLETA", proveedorTipoDocumento: "DNI", proveedorNumeroDocumento: "12345678", buscandoProveedores: true, proveedoresEncontrados: [{ id: "prov-ext", nombre: "Proveedor externo", tipoDocumento: "EXT", numeroDocumento: "P-123", direccion: "" }] });
    render(<ProveedorCompra modulo={modulo} />);
    const numero = screen.getByLabelText("Número de documento del proveedor") as HTMLInputElement;
    expect(numero.maxLength).toBe(8);
    expect(numero.placeholder).toBe("Ingresa DNI (8 dígitos)");
    expect((screen.getByRole("button", { name: "Buscando…" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Agregar proveedor" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("EXT · P-123")).toBeTruthy();
  });

  it("asigna categoría jurídica al cambiar a extranjero sin tipo de persona previo", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ proveedorTipoPersona: "" });
    render(<ProveedorCompra modulo={modulo} />);
    await user.selectOptions(screen.getByLabelText(/Tipo de identificaci/), "EXT");
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("JURIDICA");
  });
});

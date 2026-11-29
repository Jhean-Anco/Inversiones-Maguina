import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProveedorCompraRepuestos } from "./proveedor-compra-repuestos";

function makeModulo(overrides: Record<string, unknown> = {}) {
  return {
    tipoDocumento: "FACTURA",
    proveedor: "Proveedor Uno",
    proveedorTipoDocumento: "RUC",
    proveedorTipoPersona: "JURIDICA",
    proveedorNumeroDocumento: "20123456789",
    proveedorDireccion: "Av. Central",
    setProveedor: vi.fn(),
    setProveedorTipoDocumento: vi.fn(),
    setProveedorTipoPersona: vi.fn(),
    setProveedorNumeroDocumento: vi.fn(),
    setProveedorDireccion: vi.fn(),
    proveedoresEncontrados: [],
    buscandoProveedores: false,
    proveedorNoEncontrado: false,
    datosProveedorEditables: false,
    creandoProveedor: false,
    setDatosProveedorEditables: vi.fn(),
    buscarProveedor: vi.fn(),
    abrirRegistroProveedor: vi.fn(),
    crearProveedor: vi.fn(),
    seleccionarProveedor: vi.fn(),
    ...overrides,
  } as any;
}

describe("ProveedorCompraRepuestos", () => {
  it("deshabilita las acciones y quita el requerido en compras sin documento", () => {
    render(<ProveedorCompraRepuestos modulo={makeModulo({ tipoDocumento: "SIN_DOCUMENTO" })} />);
    expect((screen.getByLabelText("Tipo de identificación") as HTMLSelectElement).required).toBe(false);
    expect((screen.getByRole("button", { name: "Buscar proveedor" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Agregar proveedor" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("actualiza el tipo de persona al elegir RUC, DNI o un RUC sin prefijo reconocido", () => {
    const modulo = makeModulo({ proveedorNumeroDocumento: "20123456789" });
    render(<ProveedorCompraRepuestos modulo={modulo} />);
    fireEvent.change(screen.getByLabelText("Tipo de identificación"), { target: { value: "RUC" } });
    expect(modulo.setProveedorTipoDocumento).toHaveBeenCalledWith("RUC");
    expect(modulo.setDatosProveedorEditables).toHaveBeenCalledWith(false);
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("JURIDICA");
    fireEvent.change(screen.getByLabelText("Tipo de identificación"), { target: { value: "DNI" } });
    expect(modulo.setProveedorTipoPersona).toHaveBeenLastCalledWith("NATURAL");
    fireEvent.change(screen.getByLabelText("Tipo de identificación"), { target: { value: "RUC" } });
    const documento = screen.getByLabelText("RUC del proveedor");
    fireEvent.change(documento, { target: { value: "70123456789" } });
    expect(modulo.setProveedorNumeroDocumento).toHaveBeenCalledWith("70123456789");
    expect(modulo.setProveedorTipoPersona).toHaveBeenLastCalledWith("");
  });

  it("limpia caracteres no numéricos, limita DNI y conserva el tipo natural de RUC 10", () => {
    const modulo = makeModulo({ proveedorTipoDocumento: "DNI", proveedorNumeroDocumento: "12345678" });
    render(<ProveedorCompraRepuestos modulo={modulo} />);
    fireEvent.change(screen.getByLabelText("DNI del proveedor"), { target: { value: "12-345678999" } });
    expect(modulo.setProveedorNumeroDocumento).toHaveBeenCalledWith("12345678");
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("NATURAL");
    fireEvent.change(screen.getByLabelText("DNI del proveedor"), { target: { value: "10123456789" } });
    expect(modulo.setProveedorNumeroDocumento).toHaveBeenLastCalledWith("10123456");
  });

  it("permite identificación extranjera saneada y asigna persona jurídica si no existe tipo previo", () => {
    const modulo = makeModulo({ proveedorTipoDocumento: "EXT", proveedorTipoPersona: "", proveedorNumeroDocumento: "AB-12" });
    render(<ProveedorCompraRepuestos modulo={modulo} />);
    fireEvent.change(screen.getByLabelText("Tipo de identificación"), { target: { value: "EXT" } });
    expect(modulo.setProveedorTipoPersona).toHaveBeenCalledWith("JURIDICA");
    const documento = screen.getByLabelText("Documento extranjero");
    fireEvent.change(documento, { target: { value: "AB_12! /-" } });
    expect(modulo.setProveedorNumeroDocumento).toHaveBeenCalledWith("AB12 /-");
    expect((documento as HTMLInputElement).inputMode).toBe("text");
  });

  it("busca, muestra el estado vacío y deja crear un proveedor con datos editables", () => {
    const modulo = makeModulo({ proveedorNoEncontrado: true, datosProveedorEditables: true, creandoProveedor: true });
    render(<ProveedorCompraRepuestos modulo={modulo} />);
    expect(screen.getByRole("status").textContent).toContain("No encontramos este proveedor");
    fireEvent.click(screen.getByRole("button", { name: "Buscar proveedor" }));
    expect(modulo.buscarProveedor).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByLabelText("Nombre o razón social del proveedor"), { target: { value: "Distribuidora" } });
    expect(modulo.setProveedor).toHaveBeenCalledWith("Distribuidora");
    fireEvent.change(screen.getByLabelText("Dirección del proveedor"), { target: { value: "Jr. Lima" } });
    expect(modulo.setProveedorDireccion).toHaveBeenCalledWith("Jr. Lima");
    fireEvent.click(screen.getByRole("button", { name: "Registrar proveedor" }));
    expect(modulo.crearProveedor).toHaveBeenCalledOnce();
  });

  it("permite escoger resultados y bloquea registro duplicado o durante la búsqueda", () => {
    const proveedor = { id: "p1", nombre: "Distribuidora Norte", tipoDocumento: "06", numeroDocumento: "20123456789" };
    const modulo = makeModulo({ proveedoresEncontrados: [proveedor] });
    const { rerender } = render(<ProveedorCompraRepuestos modulo={modulo} />);
    expect(screen.getByLabelText("Proveedores encontrados")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Distribuidora Norte/ }));
    expect(modulo.seleccionarProveedor).toHaveBeenCalledWith(proveedor);
    expect((screen.getByRole("button", { name: "Agregar proveedor" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<ProveedorCompraRepuestos modulo={makeModulo({ buscandoProveedores: true, proveedoresEncontrados: [] })} />);
    expect(screen.getByRole("button", { name: "Buscando…" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Agregar proveedor" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("RUC del proveedor") as HTMLInputElement).disabled).toBe(true);
  });
});

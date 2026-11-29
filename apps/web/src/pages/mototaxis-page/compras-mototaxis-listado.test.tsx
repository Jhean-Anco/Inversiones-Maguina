import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import type { CompraMototaxi } from "../../services/mototaxis.service";
import { ComprasMototaxisListado } from "./compras-mototaxis-listado";

vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta }: { etiqueta: string }) => <button>{etiqueta}</button> }));

const compra = (extra: Partial<CompraMototaxi> = {}) => ({
  id: "c1", codigo: "CMP-1", fecha: "2026-02-11", estado: "REGISTRADA", saldo: "100", motivoAnulacion: null,
  documentoTipo: "FACTURA", documentoNumero: "F001-10", proveedor: "Proveedor Uno", unidades: 2, total: "1000",
  ...extra,
} as CompraMototaxi);

describe("ComprasMototaxisListado", () => {
  it("filtra, presenta compras con saldo, acciones y datos de documento opcionales", () => {
    const alBuscar = vi.fn(); const alCrear = vi.fn(); const alPagar = vi.fn(); const alAnular = vi.fn();
    render(<AlertasProvider><AccionPrincipalProvider><ComprasMototaxisListado compras={[
      compra(), compra({ id: "c2", codigo: "CMP-2", estado: "REGISTRADA", saldo: "0", documentoTipo: "DESCONOCIDO", documentoNumero: null, proveedor: "  ", unidades: 1 }),
      compra({ id: "c3", codigo: "CMP-3", estado: "ANULADA", saldo: "0", motivoAnulacion: null }),
    ]} cargando={false} busqueda="" alBuscar={alBuscar} alCrear={alCrear} alPagar={alPagar} alAnular={alAnular} /></AccionPrincipalProvider></AlertasProvider>);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar compras de mototaxis" }), { target: { value: "CMP" } });
    expect(alBuscar).toHaveBeenCalledWith("CMP");
    fireEvent.click(screen.getByRole("button", { name: "Crear compra de mototaxi" }));
    expect(alCrear).toHaveBeenCalledOnce();
    expect(screen.getByText("Con saldo")).toBeTruthy();
    expect(screen.getByText("Pagada")).toBeTruthy();
    expect(screen.queryByText("Anulada")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Filtrar por pago" }), { target: { value: "ANULADAS" } });
    expect(screen.getByText("Anulada")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Filtrar por pago" }), { target: { value: "TODAS" } });
    expect(screen.getByText("Sin proveedor")).toBeTruthy();
    expect(screen.getByText("DESCONOCIDO")).toBeTruthy();
    expect(screen.getByText("Falta pagar S/ 100.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pagar saldo de CMP-1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pagar saldo de CMP-1" }));
    expect(alPagar).toHaveBeenCalledWith(expect.objectContaining({ codigo: "CMP-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Anular compra CMP-1" }));
    expect(alAnular).toHaveBeenCalledWith(expect.objectContaining({ codigo: "CMP-1" }));
  });

  it("distingue catálogo vacío de una búsqueda sin resultados", () => {
    const { rerender } = render(<AlertasProvider><AccionPrincipalProvider><ComprasMototaxisListado compras={[]} cargando={false} busqueda="" alBuscar={vi.fn()} alCrear={vi.fn()} alPagar={vi.fn()} /></AccionPrincipalProvider></AlertasProvider>);
    expect(screen.getByText("Registra la primera compra de mototaxis para sumar unidades al inventario.")).toBeTruthy();
    rerender(<AlertasProvider><AccionPrincipalProvider><ComprasMototaxisListado compras={[]} cargando={false} busqueda="x" alBuscar={vi.fn()} alCrear={vi.fn()} alPagar={vi.fn()} /></AccionPrincipalProvider></AlertasProvider>);
    expect(screen.getByText("Prueba con otra búsqueda.")).toBeTruthy();
  });
});

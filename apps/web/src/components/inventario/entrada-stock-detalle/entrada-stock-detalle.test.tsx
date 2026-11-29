import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { EntradaStock } from "../../../services/inventario/entradas-stock.service";
import { EntradaStockDetalle } from "./entrada-stock-detalle";

vi.mock("../../ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, onCerrar }: { titulo: string; children: React.ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}><button onClick={onCerrar}>Cerrar detalle</button>{children}</section> }));
vi.mock("../../impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta }: { etiqueta: string }) => <button>{etiqueta}</button> }));
vi.mock("../../ui/confirmar-anulacion", () => ({ ConfirmarAnulacion: ({ titulo, onCancelar, onConfirmar }: { titulo: string; onCancelar: () => void; onConfirmar: (motivo: string) => void }) => <div role="dialog" aria-label={titulo}><button onClick={onCancelar}>Volver</button><button onClick={() => onConfirmar("Duplicada")}>Confirmar anulación</button></div> }));

const entrada = {
  id: "entrada-1", codigo: "CP01-000001", estado: "REGISTRADA", fecha: "2026-11-27", tipoDocumento: "FACTURA", numeroDocumento: "F001-123",
  proveedor: "Proveedor Uno", proveedorTipoDocumento: "RUC", proveedorNumeroDocumento: "20123456789", proveedorDireccion: "Lima", medioPago: "EFECTIVO",
  total: "100", totalDocumento: "100", montoPagado: "60", observacion: "Pago parcial", detalles: [{ id: "det-1", nombreProducto: "Filtro de aire", codigoProducto: "FIL-01", presentacion: "Unidad", unidadMedidaCodigo: "NIU", cantidad: "2", costoUnitario: "30", cantidadBase: "2", subtotal: "60" }],
} as unknown as EntradaStock;

describe("EntradaStockDetalle", () => {
  it("muestra compra, proveedor, saldo y detalle, y permite cerrarla", async () => {
    const user = userEvent.setup();
    const alCerrar = vi.fn();
    render(<EntradaStockDetalle entrada={entrada} alCerrar={alCerrar} />);
    expect(screen.getByRole("dialog", { name: "CP01-000001" })).toBeTruthy();
    expect(screen.getByText("Proveedor Uno")).toBeTruthy();
    expect(screen.getByText("Saldo pendiente S/ 40.00")).toBeTruthy();
    expect(screen.getByText("Filtro de aire")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimir compra CP01-000001" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar detalle" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it("cancela el flujo de anulación o confirma el motivo y el id", async () => {
    const user = userEvent.setup();
    const alAnular = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<EntradaStockDetalle entrada={entrada} alCerrar={vi.fn()} alAnular={alAnular} />);
    await user.click(screen.getByRole("button", { name: "Anular compra" }));
    expect(screen.getByRole("dialog", { name: /CP01-000001/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByText("Proveedor Uno")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Anular compra" }));
    await user.click(screen.getByRole("button", { name: "Confirmar anulación" }));
    expect(alAnular).toHaveBeenCalledWith("entrada-1", "Duplicada");
    rerender(<EntradaStockDetalle entrada={{ ...entrada, estado: "ANULADA", anuladoPor: "Operador", motivoAnulacion: "Duplicada" } as EntradaStock} alCerrar={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain("Duplicada");
    expect(screen.queryByRole("button", { name: "Anular compra" })).toBeNull();
  });

  it("presenta los valores de reserva si la compra no trae datos opcionales", () => {
    const incompleta = {
      ...entrada,
      estado: "REGISTRADA",
      tipoDocumento: "DOCUMENTO_NUEVO",
      numeroDocumento: "",
      proveedor: "",
      proveedorTipoDocumento: null,
      proveedorNumeroDocumento: null,
      proveedorDireccion: "",
      medioPago: "",
      total: null,
      totalDocumento: null,
      montoPagado: null,
      detalles: undefined,
    } as unknown as EntradaStock;
    render(<EntradaStockDetalle entrada={incompleta} alCerrar={vi.fn()} />);

    expect(screen.getByText("No especificado")).toBeTruthy();
    expect(screen.getByText(/Sin identificaci/)).toBeTruthy();
    expect(screen.getByText("DOCUMENTO_NUEVO")).toBeTruthy();
    expect(screen.getByText(/Sin n/)).toBeTruthy();
    expect(screen.getByText("Sin registrar")).toBeTruthy();
    expect(screen.getByText("Pago no registrado")).toBeTruthy();
    expect(screen.getByText("Saldo no registrado")).toBeTruthy();
    expect(screen.getByText(/0 art/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Anular compra" })).toBeNull();
  });
});

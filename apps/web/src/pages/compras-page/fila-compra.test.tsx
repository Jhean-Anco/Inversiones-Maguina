import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { EntradaStock } from "../../services/inventario/entradas-stock.service";
import { FilaCompra } from "./fila-compra";

const consultar = vi.hoisted(() => vi.fn());
vi.mock("../../services/inventario/entradas-stock.service", () => ({ servicioEntradasStock: { consultar } }));
vi.mock("../../components/inventario/entrada-stock-detalle/documento-compra", () => ({ documentoDeCompra: (compra: unknown) => compra }));
vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta, obtener }: { etiqueta: string; obtener: () => Promise<unknown> }) => <button onClick={() => void obtener()}>{etiqueta}</button> }));

const entrada: EntradaStock = {
  id: "entrada-1", codigo: "EC-0001", fecha: "2026-11-20", tipoDocumento: "FACTURA", numeroDocumento: "F001-01",
  proveedor: "  Proveedor Uno  ", proveedorTipoPersona: "JURIDICA", proveedorTipoDocumento: "RUC", proveedorNumeroDocumento: "20123456789",
  proveedorDireccion: null, medioPago: "TRANSFERENCIA", montoPagado: "40.00", observacion: null, total: "100.00", totalDocumento: null,
  cantidadProductos: 2, creadoEn: "2026-11-20T00:00:00.000Z", estado: "REGISTRADA",
};

describe("FilaCompra", () => {
  it("muestra saldo y acciones habilitadas para una compra vigente", async () => {
    const user = userEvent.setup();
    const alEditar = vi.fn();
    const alAnular = vi.fn();
    render(<table><tbody><FilaCompra entrada={entrada} alEditar={alEditar} alAnular={alAnular} /></tbody></table>);
    expect(screen.getByText("Con saldo").getAttribute("title")).toContain("Saldo pendiente");
    expect(screen.getByText("2 repuestos")).toBeTruthy();
    expect(screen.getByText("Proveedor Uno")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar compra EC-0001" }));
    await user.click(screen.getByRole("button", { name: "Anular compra EC-0001" }));
    expect(alEditar).toHaveBeenCalledWith(entrada);
    expect(alAnular).toHaveBeenCalledWith(entrada);
  });

  it("cubre compra pagada, edición bloqueada y anulaciones con campos opcionales", () => {
    const pagada = { ...entrada, totalDocumento: "40.00", montoPagado: "40.00", cantidadProductos: 1, numeroDocumento: null, estado: "REGISTRADA" as const };
    const vistaPagada = render(<table><tbody><FilaCompra entrada={pagada} alEditar={vi.fn()} editando /></tbody></table>);
    expect(screen.getByText(/Pagada/)).toBeTruthy();
    expect(screen.getByText("1 repuesto")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Abriendo EC-0001/ }) as HTMLButtonElement).disabled).toBe(true);
    vistaPagada.unmount();

    const anulada = { ...entrada, estado: "ANULADA" as const, motivoAnulacion: null, proveedor: "  ", proveedorTipoDocumento: null, proveedorNumeroDocumento: null, cantidadProductos: null as unknown as number, tipoDocumento: "OTRO" };
    render(<table><tbody><FilaCompra entrada={anulada} alEditar={vi.fn()} alAnular={vi.fn()} /></tbody></table>);
    expect(screen.getByText("Anulada").getAttribute("title")).toBe("Compra anulada");
    expect(screen.getByText("Sin proveedor")).toBeTruthy();
    expect(screen.getByText(/Otro/)).toBeTruthy();
    expect(screen.getByText("0 repuestos")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Editar compra/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Anular compra/ })).toBeNull();
  });

  it("loads the print document and covers paid purchase fallbacks", async () => {
    consultar.mockResolvedValueOnce({ id: entrada.id });
    const user = userEvent.setup();
    const pagada = { ...entrada, totalDocumento: null, montoPagado: null, total: "0.00", medioPago: null, tipoDocumento: "DOCUMENTO_NUEVO", cantidadProductos: null as unknown as number, numeroDocumento: null };
    render(<table><tbody><FilaCompra entrada={pagada} /></tbody></table>);

    expect(screen.getByText("Pagada").getAttribute("title")).toBe("Pagada");
    expect(screen.getByText("DOCUMENTO_NUEVO")).toBeTruthy();
    expect(screen.getByText("0 repuestos")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Imprimir compra EC-0001" }));
    expect(consultar).toHaveBeenCalledWith(entrada.id);
  });

  it("prioritizes the supplied reason for an annulled purchase", () => {
    const anulada = { ...entrada, estado: "ANULADA" as const, motivoAnulacion: "Registro duplicado" };
    render(<table><tbody><FilaCompra entrada={anulada} /></tbody></table>);
    expect(screen.getByText("Anulada").getAttribute("title")).toBe("Registro duplicado");
  });
});

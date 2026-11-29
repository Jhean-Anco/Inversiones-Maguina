import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VentaListado } from "../../services/ingresos.service";
import type { GarantiaModeloMototaxi } from "../../services/mototaxis.service";
import { AplicarGarantiaVentaDialog } from "./aplicar-garantia-venta-dialog";

const mocks = vi.hoisted(() => ({ garantiaModelo: vi.fn(), aplicarGarantiaVenta: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: mocks }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({
  DialogoCatalogo: ({ titulo, articulo, codigo, acciones, children }: { titulo: string; articulo: string; codigo: string; acciones: React.ReactNode; children: React.ReactNode }) => <section role="dialog" aria-label={titulo}><header>{articulo} · {codigo}</header>{children}<footer>{acciones}</footer></section>,
  fechaInventario: (fecha: string | null | undefined) => fecha ?? "—",
}));

const politica: GarantiaModeloMototaxi = { id: "g1", modeloId: "m1", activa: true, mesesVigencia: 12, alcance: "Motor y transmisión", exclusiones: "Desgaste natural" };
const venta = (extra: Partial<VentaListado> = {}) => ({
  id: "v1", codigoVenta: "V-1", codigoComprobante: "B001-1", fecha: "2026-10-01", tipoComprobante: "BOLETA",
  clienteNombre: "Ana", clienteNumeroDocumento: "12345678", medioPago: "EFECTIVO", condicionPago: "CONTADO", total: "100",
  estado: "EMITIDO", estadoProveedor: "ACEPTADO", estadoAnulacion: null, motivoAnulacion: null, detalleProveedor: null,
  enlacePdf: null, enlaceXml: null, enlaceCdr: null, mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: "m1", descripcion: "Modelo M1", cantidad: "2", garantiaAplicada: null }],
  ...extra,
} as VentaListado);

describe("aplicar garantía de venta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.garantiaModelo.mockResolvedValue(politica);
    mocks.aplicarGarantiaVenta.mockResolvedValue({});
  });

  it("consulta y muestra la política, aplica la garantía y cierra con confirmación", async () => {
    const onClose = vi.fn(); const onApplied = vi.fn();
    render(<AplicarGarantiaVentaDialog venta={venta()} onClose={onClose} onApplied={onApplied} />);
    await screen.findByText(/Pol.*tica del modelo/);
    expect(screen.getByText("Motor y transmisión")).toBeTruthy();
    expect(screen.getByText("Desgaste natural")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aplicar garantía" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Aplicar garant.*a/ }));
    await waitFor(() => expect(mocks.aplicarGarantiaVenta).toHaveBeenCalledWith("detalle-1"));
    expect(onApplied).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("maneja venta sin mototaxis o con línea sin modelo sin consultar una política", async () => {
    const onClose = vi.fn(); const onApplied = vi.fn();
    const { rerender } = render(<AplicarGarantiaVentaDialog venta={venta({ mototaxis: [] })} onClose={onClose} onApplied={onApplied} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(mocks.garantiaModelo).not.toHaveBeenCalled();
    rerender(<AplicarGarantiaVentaDialog venta={venta({ mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: null, descripcion: "Modelo sin ficha", cantidad: "1", garantiaAplicada: null }] })} onClose={onClose} onApplied={onApplied} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Aplicar garantía" }).hasAttribute("disabled")).toBe(true));
    expect(mocks.garantiaModelo).not.toHaveBeenCalled();
    expect(screen.getByText(/no tiene una garantía activa/)).toBeTruthy();
  });

  it("expone errores de consulta y de aplicación sin cerrar el diálogo", async () => {
    mocks.garantiaModelo.mockRejectedValueOnce(new Error("No disponible"));
    const { rerender } = render(<AplicarGarantiaVentaDialog venta={venta()} onClose={vi.fn()} onApplied={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("No disponible");
    mocks.garantiaModelo.mockResolvedValueOnce(politica);
    mocks.aplicarGarantiaVenta.mockRejectedValueOnce(new Error("Operación no autorizada"));
    rerender(<AplicarGarantiaVentaDialog venta={venta({ codigoComprobante: "B001-2", mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: "m2", descripcion: "Modelo M1", cantidad: "2", garantiaAplicada: null }] })} onClose={vi.fn()} onApplied={vi.fn()} />);
    await screen.findByText(/Pol.*tica del modelo/);
    fireEvent.click(screen.getByRole("button", { name: /Aplicar garant.*a/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("Operación no autorizada");
  });

  it("distingue garantía vencida, inactiva y una copia ya aplicada", async () => {
    mocks.garantiaModelo.mockResolvedValueOnce({ ...politica, activa: true });
    const { rerender } = render(<AplicarGarantiaVentaDialog venta={venta({ fecha: "2020-01-01" })} onClose={vi.fn()} onApplied={vi.fn()} />);
    await screen.findByText(/Pol.*tica del modelo/);
    expect(screen.getByText(/ya terminó/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aplicar garantía" }) as HTMLButtonElement).disabled).toBe(true);
    mocks.garantiaModelo.mockResolvedValueOnce({ ...politica, activa: false });
    rerender(<AplicarGarantiaVentaDialog venta={venta({ codigoComprobante: "B001-3", mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: "m2", descripcion: "Modelo M1", cantidad: "2", garantiaAplicada: null }] })} onClose={vi.fn()} onApplied={vi.fn()} />);
    expect(await screen.findByText(/no tiene una garantía activa/)).toBeTruthy();
    const aplicada = { id: "g1", iniciaEn: "2026-10-01", terminaEn: "2027-10-01", mesesVigencia: 12, cantidad: 2, alcance: "Motor", exclusiones: null };
    rerender(<AplicarGarantiaVentaDialog venta={venta({ mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: "m3", descripcion: "Modelo M1", cantidad: "2", garantiaAplicada: aplicada }] })} onClose={vi.fn()} onApplied={vi.fn()} />);
    expect(await screen.findByText(/Garant.*a aplicada a esta venta/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aplicar garantía" })).toBeNull();
    expect(screen.queryByText("Exclusiones")).toBeNull();
  });

  it("usa mensajes de respaldo para errores no tipados y muestra exclusiones guardadas", async () => {
    mocks.garantiaModelo.mockRejectedValueOnce("fallo sin Error");
    const onClose = vi.fn();
    const { rerender } = render(<AplicarGarantiaVentaDialog venta={venta({ clienteNombre: "   " })} onClose={onClose} onApplied={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/No se pudo consultar/);
    expect(screen.getByRole("dialog").textContent).toContain("Clientes varios");

    mocks.garantiaModelo.mockResolvedValueOnce(politica);
    mocks.aplicarGarantiaVenta.mockRejectedValueOnce("fallo sin Error");
    rerender(<AplicarGarantiaVentaDialog venta={venta({ codigoComprobante: "B001-4", mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: "m2", descripcion: "Modelo M1", cantidad: "2", garantiaAplicada: null }] })} onClose={onClose} onApplied={vi.fn()} />);
    await screen.findByText(/Pol.*tica del modelo/);
    fireEvent.click(screen.getByRole("button", { name: /Aplicar garant.*a/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/No se pudo aplicar/);

    const aplicada = { id: "g2", iniciaEn: "2026-10-01", terminaEn: "2027-10-01", mesesVigencia: 12, cantidad: 2, alcance: "Motor", exclusiones: "Desgaste" };
    rerender(<AplicarGarantiaVentaDialog venta={venta({ codigoComprobante: "B001-5", mototaxis: [{ id: "detalle-1", ingresoId: "v1", modeloId: "m3", descripcion: "Modelo M1", cantidad: "2", garantiaAplicada: aplicada }] })} onClose={onClose} onApplied={vi.fn()} />);
    expect(await screen.findByText(/Garant.*a aplicada a esta venta/)).toBeTruthy();
    expect(screen.getByText("Desgaste")).toBeTruthy();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GarantiaMototaxi, UnidadMototaxi } from "../../services/mototaxis.service";
import { MototaxiUnitRow } from "./mototaxi-unit-row";

const unidad: UnidadMototaxi = {
  id: "unidad-1", codigo: "MTX-001", modeloId: "modelo-1", marca: "Honda", modelo: "Cargo", version: "200",
  precioVenta: "12000", vin: "VIN123", numeroMotor: "MOT123", numeroChasis: "CHA123", anioModelo: 2026,
  color: "Rojo", placa: "ABC123", estado: "DISPONIBLE", costoAdquisicion: "9000", compraDetalleId: "detalle-1",
};
const garantia: GarantiaMototaxi = {
  id: "garantia-1", modeloId: "modelo-1", unidadId: unidad.id, compraDetalleId: "detalle-1", cantidad: 1,
  version: "200", codigo: "GAR-001", vin: unidad.vin, marca: "Honda", modelo: "Cargo", proveedor: "Proveedor Uno",
  porcentajeProveedor: "80", mesesVigencia: 24, iniciaEn: "2026-01-01", terminaEn: "2027-12-31", alcance: null, exclusiones: null,
};

describe("MototaxiUnitRow", () => {
  it("presenta datos completos sin garantía y oculta el cambio de estado sin permiso", () => {
    render(<table><tbody><MototaxiUnitRow unidad={unidad} garantia={undefined} fechaGarantia={null} costo="S/ 9,000.00" estado="Disponible" puedeCambiarEstado={false} onVerGarantia={vi.fn()} onCambiarEstado={vi.fn()} /></tbody></table>);
    expect(screen.getByText("Honda Cargo 200")).toBeTruthy();
    expect(screen.getByText("MTX-001 · 2026 · Rojo")).toBeTruthy();
    expect(screen.getByText("Motor MOT123 · Chasis CHA123")).toBeTruthy();
    expect(screen.getByText("Sin garantía registrada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cambiar estado" })).toBeNull();
  });

  it("muestra y abre la garantía y el cambio de estado de la unidad", () => {
    const onVerGarantia = vi.fn();
    const onCambiarEstado = vi.fn();
    render(<table><tbody><MototaxiUnitRow unidad={{ ...unidad, anioModelo: null, color: null, numeroChasis: null, estado: "GARANTIA" }} garantia={garantia} fechaGarantia="31 dic. 2027" costo="S/ 9,000.00" estado="En garantía" puedeCambiarEstado onVerGarantia={onVerGarantia} onCambiarEstado={onCambiarEstado} /></tbody></table>);
    expect(screen.getByText("MTX-001")).toBeTruthy();
    expect(screen.getByText("Motor MOT123")).toBeTruthy();
    expect(screen.getByText("Hasta 31 dic. 2027")).toBeTruthy();
    expect(screen.getByText("80% · 24 meses")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver garantía" }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiar estado" }));
    expect(onVerGarantia).toHaveBeenCalledOnce();
    expect(onCambiarEstado).toHaveBeenCalledOnce();
  });

  it("clasifica estados de baja como peligrosos y otros estados como informativos", () => {
    const { rerender } = render(<table><tbody><MototaxiUnitRow unidad={{ ...unidad, estado: "BAJA" }} garantia={undefined} fechaGarantia={null} costo="S/ 9,000.00" estado="De baja" puedeCambiarEstado={false} onVerGarantia={vi.fn()} onCambiarEstado={vi.fn()} /></tbody></table>);
    expect(screen.getByText("De baja").className).toContain("erp-danger");

    rerender(<table><tbody><MototaxiUnitRow unidad={{ ...unidad, estado: "EN_TRANSITO" }} garantia={undefined} fechaGarantia={null} costo="S/ 9,000.00" estado="En tránsito" puedeCambiarEstado={false} onVerGarantia={vi.fn()} onCambiarEstado={vi.fn()} /></tbody></table>);
    expect(screen.getByText("En tránsito").className).toContain("erp-info");
  });
});

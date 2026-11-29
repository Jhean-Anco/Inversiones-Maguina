import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GraficoPreciosMototaxi } from "./grafico-precios-mototaxi";

describe("GraficoPreciosMototaxi", () => {
  it("muestra el estado vacío con el tono de ventas", () => {
    const { container } = render(<GraficoPreciosMototaxi titulo="Ventas" datos={[]} tono="venta" />);
    expect(screen.getByText("Aún no hay movimientos para mostrar.")).toBeTruthy();
    expect(container.querySelector("section")?.className).toContain("is-venta");
  });

  it("dibuja un único mes y conserva su etiqueta y detalle accesible", () => {
    render(<GraficoPreciosMototaxi titulo="Compras" tono="compra" datos={[{ mes: "2026-02", promedio: "2500", cantidad: "2" }]} />);
    expect(screen.getByText("1 mes")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Compras, promedio por mes" })).toBeTruthy();
    expect(document.querySelectorAll("circle")).toHaveLength(1);
    expect(document.querySelector("circle")?.getAttribute("cx")).toBe("300");
    expect(screen.getByText(/2026-02:.*2 unidades/)).toBeTruthy();
    expect(screen.getByText(/Promedio mensual ponderado/)).toBeTruthy();
  });

  it("calcula puntos y etiquetas para varios meses y aplica tono venta", () => {
    const { container } = render(<GraficoPreciosMototaxi titulo="Precio de venta" tono="venta" datos={[
      { mes: "2026-01", promedio: "1000", cantidad: "1" },
      { mes: "2026-03", promedio: "1500", cantidad: "3" },
    ]} />);
    expect(screen.getByText("2 meses")).toBeTruthy();
    expect(container.querySelector("section")?.className).toContain("is-venta");
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    expect(container.querySelector("polyline")?.getAttribute("points")).toContain("24,");
    expect(container.querySelector("polyline")?.getAttribute("points")).toContain("576,");
    expect(container.querySelectorAll(".inventory-moto-chart-labels span")).toHaveLength(2);
  });
});

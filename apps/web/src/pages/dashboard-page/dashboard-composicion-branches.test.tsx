import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("recharts", async () => {
  const React = await import("react");
  const Chart = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Tooltip = ({ formatter }: { formatter?: (...args: any[]) => unknown }) => {
    const formatted = formatter?.(10, "Repuestos", { payload: { valor: 10, nombre: "Cobrado", soles: { PRODUCTO: 10 } } });
    const alterno = formatter?.(10, "Egresos", { payload: { valor: 10, nombre: "Pagado", soles: {} } });
    const desconocido = formatter?.(10, "Sin concepto", { payload: { valor: 10, nombre: "Otro", soles: {} } });
    return <output data-testid="chart-tooltip">{Array.isArray(formatted) ? String(formatted[0]) : String(formatted ?? "")}{String(alterno ?? "")}{String(desconocido ?? "")}</output>;
  };
  const Treemap = ({ content, children, data }: { content?: React.ReactElement; children?: React.ReactNode; data?: Array<{ name: string }> }) => {
    const name = data?.[0]?.name ?? "Nombre de tesela demasiado largo";
    const compacto = name === "pequeña";
    const porcentajes = name === "Sin porcentaje" ? {} : { [name]: 37 };
    return <div>{children}{content && React.cloneElement(content, { x: 0, y: 0, width: compacto ? 30 : 70, height: compacto ? 20 : 40, index: 1, name, porcentajes } as never)}</div>;
  };
  const Line = ({ dot }: { dot?: (props: { cx: number; cy: number; index: number; payload: { neto: number } }) => React.ReactNode }) => <div>{dot?.({ cx: 2, cy: 3, index: 0, payload: { neto: -1 } })}{dot?.({ cx: 4, cy: 5, index: 1, payload: { neto: 1 } })}{dot?.({ cx: 6, cy: 7, index: 2, payload: undefined as never })}</div>;
  const axis = ({ tickFormatter }: { tickFormatter?: (value: number) => string }) => <span>{tickFormatter?.(10)}</span>;
  const Cell = () => null;
  const ReferenceLine = () => null;
  return { Area: Chart, AreaChart: Chart, Bar: Chart, BarChart: Chart, CartesianGrid: Chart, Cell, ComposedChart: Chart, LabelList: Chart, Line, Pie: Chart, PieChart: Chart, ReferenceLine, ResponsiveContainer: Chart, Tooltip, Treemap, XAxis: axis, YAxis: axis };
});

import { CascadaCajaChart, IngresosEgresosChart, MapaVentasChart, MediosPagoChart, MezclaVentasChart } from "./dashboard-composicion";

const soles = (valor: string | number) => `S/ ${Number(valor).toFixed(2)}`;

describe("ramas de interacción de los gráficos del dashboard", () => {
  it("cubre textos, tooltips, escalas, teselas y colores de saldos", () => {
    const cascada = {
      cobrado: 0,
      saldoNeto: -20,
      pasos: [
        { clave: "inicio", nombre: "Inicial", tipo: "inicio" as const, valor: -10, rango: [0, 10] as [number, number] },
        { clave: "suma", nombre: "Ingreso", tipo: "suma" as const, valor: 5, rango: [0, 5] as [number, number] },
        { clave: "resta", nombre: "Egreso", tipo: "resta" as const, valor: -15, rango: [-15, 0] as [number, number] },
        { clave: "final", nombre: "Neto", tipo: "final" as const, valor: -20, rango: [-20, 0] as [number, number] },
      ],
    };
    const mesesVentas = [
      { clave: "2026-10", etiqueta: "oct", PRODUCTO: 0, SERVICIO: 0, MOTOTAXI: 0, total: 0 },
      { clave: "2026-11", etiqueta: "nov", PRODUCTO: 10, SERVICIO: 20, MOTOTAXI: 0, total: 30 },
    ];
    const flujo = [
      { clave: "2026-10", etiqueta: "oct", ingresos: 20, egresos: 5, neto: 15 },
      { clave: "2026-11", etiqueta: "nov", ingresos: 1, egresos: 30, neto: -29 },
    ];
    const { rerender } = render(<CascadaCajaChart cascada={cascada} soles={soles} />);
    expect(screen.getByRole("img", { name: /saldo neto/ })).toBeTruthy();
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("S/ 10.00");

    rerender(<MapaVentasChart teselas={[{ nombre: "Nombre de tesela demasiado largo", valor: 10, porcentaje: 37 }]} soles={soles} />);
    expect(screen.getByText("Nombre de tesela demasiado largo").tagName).toBe("LI");

    rerender(<MezclaVentasChart meses={mesesVentas} soles={soles} />);
    fireEvent.click(screen.getByRole("button", { name: "% del total" }));
    expect(screen.getByRole("img", { name: /Ventas de los últimos doce meses/ })).toBeTruthy();
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("10.00");
    fireEvent.click(screen.getByRole("button", { name: "Importe" }));
    expect(screen.getByRole("button", { name: "Importe" }).getAttribute("aria-pressed")).toBe("true");

    rerender(<MediosPagoChart medios={[{ nombre: "Efectivo", importe: 10 }]} soles={soles} />);
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("S/ 10.00");

    rerender(<IngresosEgresosChart meses={flujo} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /Cobros y pagos por mes/ })).toBeTruthy();
    rerender(<IngresosEgresosChart meses={[{ ...flujo[0], neto: 0 }]} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /saldo neto del año/ })).toBeTruthy();
    rerender(<IngresosEgresosChart meses={[{ ...flujo[0], ingresos: 0, egresos: 2, neto: 3 }]} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /Cobros y pagos por mes/ })).toBeTruthy();
    rerender(<IngresosEgresosChart meses={[{ ...flujo[0], neto: 3 }]} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /Cobros y pagos por mes/ })).toBeTruthy();
    rerender(<IngresosEgresosChart meses={[{ ...flujo[1], neto: -2 }]} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /saldo neto del año/ })).toBeTruthy();
    rerender(<CascadaCajaChart cascada={{ cobrado: 100, saldoNeto: 125, pasos: [
      { clave: "final-positivo", nombre: "Final", tipo: "final", valor: 125, rango: [0, 125] },
    ] }} soles={soles} nota="Saldo positivo." />);
    expect(screen.getByText(/De cada S\/ 100 cobrados quedan/)).toBeTruthy();
    rerender(<MapaVentasChart teselas={[{ nombre: "Corta", valor: 1, porcentaje: 100 }]} soles={soles} />);
    expect(screen.getByRole("img", { name: /Composici/ })).toBeTruthy();
    rerender(<MapaVentasChart teselas={[{ nombre: "Sin porcentaje", valor: 1, porcentaje: 0 }]} soles={soles} />);
    expect(screen.getByRole("img", { name: /Sin porcentaje/ })).toBeTruthy();
    rerender(<MezclaVentasChart meses={[{ clave: "2026-11", etiqueta: "nov", PRODUCTO: 0, SERVICIO: 0, MOTOTAXI: 0, total: 100 }]} soles={soles} />);
    expect(screen.getByRole("list", { name: /Leyenda del gráfico/ }).textContent).not.toContain("%");
    rerender(<IngresosEgresosChart meses={[]} moneda="PEN" />);
    expect(screen.getByText(/cobros ni pagos registrados/)).toBeTruthy();
    rerender(<IngresosEgresosChart meses={[{ clave: "2026-11", etiqueta: "nov", ingresos: 1, egresos: 1, neto: 0 }]} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /saldo neto del a/ })).toBeTruthy();
    rerender(<MapaVentasChart teselas={[{ nombre: "pequeña", valor: 1, porcentaje: 100 }]} soles={soles} />);
    expect(screen.getByRole("img", { name: /Composici/ })).toBeTruthy();
  });
});

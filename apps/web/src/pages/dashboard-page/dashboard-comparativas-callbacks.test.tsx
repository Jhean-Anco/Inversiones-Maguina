import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("recharts", () => {
  const Container = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  const Axis = ({ dataKey, tickFormatter }: { dataKey?: string; tickFormatter?: (value: unknown) => unknown }) => <output>{String(tickFormatter?.(dataKey ? "Etiqueta de prueba muy extensa 1234567890" : 1234) ?? "")}</output>;
  const Tooltip = ({ labelFormatter, formatter }: { labelFormatter?: (value: unknown) => unknown; formatter?: (value: unknown, name: unknown, item: { payload: { variacion: number | null } }) => unknown }) => {
    const valores = [
      formatter?.(12.34, "Ventas", { payload: { variacion: 12.34 } }),
      formatter?.(null, "Variación", { payload: { variacion: null } }),
      formatter?.(82.5, "Acumulado", { payload: { variacion: null } }),
      formatter?.(82.5, "Ventas", { payload: { variacion: null } }),
    ];
    return <output>{String(labelFormatter?.(7) ?? "")}{valores.map((valor, index) => <span key={index}>{String(Array.isArray(valor) ? valor[0] : valor)}</span>)}</output>;
  };
  return {
    Bar: Container,
    BarChart: Container,
    CartesianGrid: Container,
    Cell: Container,
    ComposedChart: Container,
    Line: Container,
    LineChart: Container,
    ReferenceLine: Container,
    ResponsiveContainer: Container,
    Tooltip,
    XAxis: Axis,
    YAxis: Axis,
  };
});

import { ParetoArticulosChart, RitmoChart, VariacionPorTipoChart } from "./dashboard-comparativas";

const soles = (valor: string | number) => `S/ ${Number(valor).toFixed(2)}`;

describe("formateadores accesibles de gráficos comparativos", () => {
  it("formatea variaciones con y sin base de comparación", () => {
    render(<VariacionPorTipoChart datos={[{ clave: "PRODUCTO", nombre: "Repuestos", actual: 12.34, anterior: 10, variacion: 23.4 }]} soles={soles} />);
    expect(screen.getByText(/12\.3%/)).toBeTruthy();
    expect(screen.getAllByText("Sin base de comparación").length).toBeGreaterThan(0);
  });

  it("recorta etiquetas Pareto y formatea importes y acumulados", () => {
    render(<ParetoArticulosChart datos={[{ nombre: "Filtro industrial para mototaxi", tipo: "PRODUCTO", total: 1234, acumulado: 82.5 }]} soles={soles} />);
    expect(screen.getByText("Etiqueta de pru…")).toBeTruthy();
    expect(screen.getByText("82.5%")).toBeTruthy();
    expect(screen.getByText(/S\/ 1\.2\s*K/)).toBeTruthy();
  });

  it("formatea el eje y la etiqueta diaria del ritmo", () => {
    render(<RitmoChart ritmo={{ puntos: [{ dia: 7, actual: 20, proyeccion: null, anterior: null, anioPasado: null }], acumuladoActual: 20, proyeccionCierre: null, cierreAnterior: 0, cierreAnioPasado: 0, hayAnterior: false, hayAnioPasado: false }} soles={soles} textos={{ este: "Este mes", anterior: "mes anterior" }} />);
    expect(screen.getByText("Día 7")).toBeTruthy();
    expect(screen.getByText(/S\/ 12\.3/)).toBeTruthy();
  });
});

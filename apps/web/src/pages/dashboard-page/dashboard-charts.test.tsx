import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CascadaCajaChart, IngresosEgresosChart, MapaVentasChart, MediosPagoChart, MezclaVentasChart } from "./dashboard-composicion";
import { ParetoArticulosChart, RitmoChart, VariacionPorTipoChart } from "./dashboard-comparativas";
import { MapaCalorHorarios } from "./dashboard-horarios";
import { IndicadoresClave } from "./dashboard-indicadores";

const soles = (valor: string | number) => `S/ ${Number(valor).toFixed(2)}`;

describe("gráficos del dashboard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("presenta variaciones vacías y dibuja los tipos con base positiva, nula y negativa", () => {
    const datos = [
      { clave: "PRODUCTO" as const, nombre: "Repuestos", actual: 150, anterior: 100, variacion: 50 },
      { clave: "SERVICIO" as const, nombre: "Servicios", actual: 0, anterior: 0, variacion: null },
      { clave: "MOTOTAXI" as const, nombre: "Mototaxis", actual: 20, anterior: 40, variacion: -50 },
    ];
    const { rerender } = render(<VariacionPorTipoChart datos={[]} soles={soles} />);
    expect(screen.getByText("No hay ventas para comparar todavía.")).toBeTruthy();
    rerender(<VariacionPorTipoChart datos={datos} soles={soles} />);
    expect(screen.getByRole("img", { name: /Repuestos 50.0%/ })).toBeTruthy();
    expect(screen.getByText("Servicios")).toBeTruthy();
    expect(screen.getByText("Mototaxis")).toBeTruthy();
  });

  it("muestra estados y curvas Pareto y de ritmo con datos y sin ellos", () => {
    const ritmo = {
      puntos: [{ dia: 1, actual: 10, proyeccion: 20, anterior: 5, anioPasado: 4 }],
      acumuladoActual: 10, proyeccionCierre: 20, cierreAnterior: 80, cierreAnioPasado: 70,
      hayAnterior: true, hayAnioPasado: true,
    };
    const { rerender } = render(<ParetoArticulosChart datos={[]} soles={soles} />);
    expect(screen.getByText("Aún no hay artículos vendidos en este periodo.")).toBeTruthy();
    rerender(<ParetoArticulosChart datos={[{ nombre: "Filtro industrial para mototaxi", tipo: "PRODUCTO", total: 120, acumulado: 100 }]} soles={soles} />);
    expect(screen.getByRole("img", { name: /Pareto de los 1 artículos más vendidos/ })).toBeTruthy();
    rerender(<RitmoChart ritmo={{ ...ritmo, acumuladoActual: 0, hayAnterior: false, hayAnioPasado: false }} soles={soles} textos={{ este: "Este mes", anterior: "mes anterior" }} />);
    expect(screen.getByText("Aún no hay ingresos para comparar.")).toBeTruthy();
    rerender(<RitmoChart ritmo={ritmo} soles={soles} textos={{ este: "Este mes", anterior: "mes anterior" }} />);
    expect(screen.getByRole("img", { name: /Ingresos acumulados/ })).toBeTruthy();
    expect(screen.getByRole("list", { name: "Leyenda del gráfico" }).textContent).toContain("Año pasado");
  });

  it("representa el ritmo sin proyección ni comparativos y permite solo el periodo anterior", () => {
    const base = {
      puntos: [{ dia: 1, actual: 10, proyeccion: null, anterior: null, anioPasado: null }],
      acumuladoActual: 10, proyeccionCierre: null, cierreAnterior: 0, cierreAnioPasado: 0,
      hayAnterior: false, hayAnioPasado: false,
    };
    const { rerender } = render(<RitmoChart ritmo={base} soles={soles} textos={{ este: "Este mes", anterior: "mes anterior" }} />);
    expect(screen.getByRole("list", { name: "Leyenda del gráfico" }).textContent).toBe("Este mes");
    expect(screen.queryByText(/Proyección al cierre/)).toBeNull();
    expect(screen.queryByText(/Año pasado:/)).toBeNull();

    rerender(<RitmoChart ritmo={{ ...base, hayAnterior: true, cierreAnterior: 35 }} soles={soles} textos={{ este: "Este mes", anterior: "mes anterior" }} />);
    expect(screen.getByRole("list", { name: "Leyenda del gráfico" }).textContent).toContain("Mes anterior");
    expect(screen.queryByText(/Proyección al cierre/)).toBeNull();
    expect(screen.queryByText(/Año pasado:/)).toBeNull();
  });

  it("muestra tarjetas KPI según permisos, moneda, margen y variaciones", () => {
    const props = {
      soles,
      ingresos: { actual: 100, anterior: 50, variacion: 100, serieActual: [10, 100], serieAnterior: [5, 50] },
      textos: { periodo: "del mes", comparacion: "mes anterior" },
      ticket: { actual: null, anterior: null, variacion: null },
      saldo: { actual: -20, anterior: 0, moneda: "USD" },
      margen: { actual: { porcentaje: 40, margen: 40, costo: 60, ventaConCosto: 100, ventaTotal: 120, cobertura: 83 }, anterior: null },
      mostrarMargen: true, mostrarIngresos: true, mostrarFinanzas: true,
    };
    const { rerender } = render(<IndicadoresClave {...props} mostrarIngresos={false} mostrarFinanzas={false} />);
    expect(screen.queryByRole("region", { name: "Indicadores clave" })).toBeNull();
    rerender(<IndicadoresClave {...props} />);
    expect(screen.getByRole("region", { name: "Indicadores clave" }).textContent).toContain("USD");
    expect(screen.getByText("Margen bruto")).toBeTruthy();
    expect(screen.getByText("Ingresos del mes").closest("article")?.textContent).toContain("100%");
    rerender(<IndicadoresClave {...props} margen={null} mostrarMargen={false} saldo={{ actual: 0, anterior: -10, moneda: "PEN" }} />);
    expect(screen.getByText("S/ 0.00")).toBeTruthy();
  });

  it("cubre indicadores cargando, sin datos, con margen sin cobertura y saldo positivo o neutro", () => {
    const base = { soles, textos: { periodo: "de hoy", comparacion: "ayer" }, ingresos: null, ticket: null, saldo: null, margen: null, mostrarMargen: true, mostrarIngresos: true, mostrarFinanzas: true };
    const vista = render(<IndicadoresClave {...base} />);
    expect(screen.getByText("Ingresos de hoy").closest("article")?.textContent).toContain("…");
    expect(screen.getByText("Ticket promedio").closest("article")?.textContent).toContain("…");
    expect(screen.getByText("Margen bruto").closest("article")?.textContent).toContain("…");
    expect(screen.getByText("Saldo neto de hoy").closest("article")?.textContent).toContain("…");

    vista.rerender(<IndicadoresClave {...base} ticket={{ actual: 25, anterior: 20, variacion: -25 }} margen={{ actual: null, anterior: { porcentaje: 5, margen: 5, costo: 95, ventaConCosto: 100, ventaTotal: 100, cobertura: 100 } }} />);
    expect(screen.getByText("Ticket promedio").closest("article")?.textContent).toContain("S/ 25.00");
    expect(screen.queryByText("Margen bruto")).toBeNull();

    vista.rerender(<IndicadoresClave {...base} mostrarIngresos={false} saldo={{ actual: 10, anterior: 0, moneda: "PEN" }} />);
    expect(screen.getByText("Saldo neto de hoy").closest("article")?.textContent).toContain("10.00");
  });

  it("representa cascada de caja con saldos positivos y negativos y mezcla de ventas", async () => {
    const user = userEvent.setup();
    const cascada = { cobrado: 100, saldoNeto: 80, pasos: [
      { clave: "COBRADO", nombre: "Cobrado", tipo: "inicio" as const, valor: 100, rango: [0, 100] as [number, number] },
      { clave: "COMPRA", nombre: "Compra", tipo: "resta" as const, valor: 20, rango: [80, 100] as [number, number] },
      { clave: "SALDO", nombre: "Saldo neto", tipo: "final" as const, valor: 80, rango: [0, 80] as [number, number] },
    ] };
    const meses = [{ clave: "2026-11", etiqueta: "nov*", PRODUCTO: 60, SERVICIO: 20, MOTOTAXI: 20, total: 100 }];
    const { rerender } = render(<CascadaCajaChart cascada={{ pasos: [], cobrado: 0, saldoNeto: 0 }} soles={soles} />);
    expect(screen.getByText("Aún no hay cobros ni pagos en este periodo.")).toBeTruthy();
    rerender(<CascadaCajaChart cascada={cascada} soles={soles} nota="Incluye adelantos." />);
    expect(screen.getByRole("img", { name: /saldo neto S\/ 80.00/ })).toBeTruthy();
    expect(screen.getByText(/De cada S\/ 100 cobrados/)).toBeTruthy();
    rerender(<CascadaCajaChart cascada={{ ...cascada, saldoNeto: -20 }} soles={soles} />);
    expect(screen.getByText(/Pagaste más de lo que cobraste/)).toBeTruthy();

    rerender(<MezclaVentasChart meses={[]} soles={soles} />);
    expect(screen.getByText("No hay ventas registradas en los últimos doce meses.")).toBeTruthy();
    rerender(<MezclaVentasChart meses={meses} soles={soles} />);
    expect(screen.getByRole("img", { name: /Ventas de los últimos doce meses/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "% del total" }));
    expect(screen.getByRole("button", { name: "% del total" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("dibuja composición de ventas y medios de pago o comunica su ausencia", () => {
    const { rerender } = render(<MapaVentasChart teselas={[]} soles={soles} />);
    expect(screen.getByText("Aún no hay ventas en este periodo.")).toBeTruthy();
    rerender(<MapaVentasChart teselas={[{ nombre: "Repuestos", valor: 90, porcentaje: 90 }, { nombre: "Servicios", valor: 10, porcentaje: 10 }]} soles={soles} />);
    expect(screen.getByRole("img", { name: /Composición de las ventas/ })).toBeTruthy();
    expect(screen.getByText("Servicios")).toBeTruthy();

    rerender(<MediosPagoChart medios={[]} soles={soles} />);
    expect(screen.getByText("Aún no hay ventas en este periodo.")).toBeTruthy();
    rerender(<MediosPagoChart medios={[{ nombre: "Efectivo", importe: 60 }, { nombre: "Tarjeta", importe: 40 }]} soles={soles} />);
    expect(screen.getByRole("img", { name: /Ventas por medio de pago: Efectivo 60%/ })).toBeTruthy();
    expect(screen.getByText("ventas")).toBeTruthy();
  });

  it("traza ingresos y egresos con saldo positivo, negativo y cruce del cero", () => {
    const meses = [
      { clave: "2026-10", etiqueta: "oct", ingresos: 50, egresos: 80, neto: -30 },
      { clave: "2026-11", etiqueta: "nov", ingresos: 100, egresos: 30, neto: 70 },
    ];
    const { rerender } = render(<IngresosEgresosChart meses={[]} moneda="PEN" />);
    expect(screen.getByText("Aún no hay cobros ni pagos registrados este año.")).toBeTruthy();
    rerender(<IngresosEgresosChart meses={meses} moneda="USD" />);
    expect(screen.getByRole("img", { name: /Cobros y pagos por mes en USD/ })).toBeTruthy();
    expect(screen.getByRole("list", { name: "Leyenda del gráfico" }).textContent).toContain("Saldo neto negativo");
    rerender(<IngresosEgresosChart meses={[{ ...meses[1], neto: 0 }]} moneda="PEN" />);
    expect(screen.getByRole("img", { name: /Cobros y pagos por mes en PEN/ })).toBeTruthy();
  });

  it("permite alternar el mapa de calor entre importe y operaciones y explica datos incompletos", async () => {
    const user = userEvent.setup();
    const horarios = {
      rango: { desde: "2026-11-01", hasta: "2026-11-27" }, ventasVigentes: 45, ventasConsideradas: 12,
      celdas: [{ dia: 5, hora: 9, operaciones: 2, total: "80" }, { dia: 5, hora: 10, operaciones: 1, total: "20" }, { dia: 8, hora: 9, operaciones: 4, total: "100" }],
    };
    const { rerender } = render(<MapaCalorHorarios horarios={{ ...horarios, ventasVigentes: 0, ventasConsideradas: 0, celdas: [] }} soles={soles} />);
    expect(screen.getByText("Aún no hay ventas con hora confiable para mostrar.")).toBeTruthy();
    rerender(<MapaCalorHorarios horarios={horarios} soles={soles} />);
    expect(screen.getByRole("table").textContent).toContain("Vie");
    expect(screen.getByText(/Las demás se cargaron otro día/)).toBeTruthy();
    expect(screen.getByText(/Aún son pocas/)).toBeTruthy();
    expect(screen.getByText(/Mejor franja/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Número de ventas" }));
    expect(screen.getByRole("button", { name: "Número de ventas" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("region", { name: /Mapa de calor/ })).toBeTruthy();
    fireEvent.scroll(screen.getByRole("region", { name: /Mapa de calor/ }));
  });
});




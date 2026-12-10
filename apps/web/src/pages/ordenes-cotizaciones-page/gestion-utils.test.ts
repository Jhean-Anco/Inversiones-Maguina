import { describe, expect, it } from "vitest";
import type { Cotizacion } from "../../services/ingresos.service";
import { calcularTotalesCotizacion, importeLineaCotizacion, mensajeWhatsAppCotizacion } from "./gestion-utils";

describe("utilidades de cotización", () => {
  it("calcula cantidades, descuentos y el total", () => {
    const detalles = [
      { cantidad: "2", precioUnitario: "118", descuento: "0", afectacionIgv: "GRAVADO" },
      { cantidad: "1", precioUnitario: "50", descuento: "10", afectacionIgv: "EXONERADO" },
    ];
    expect(importeLineaCotizacion({ cantidad: "2", precioUnitario: "10", descuento: "1" })).toBe(19);
    expect(importeLineaCotizacion({})).toBe(0);
    expect(calcularTotalesCotizacion(detalles)).toEqual({ total: 276 });
    expect(calcularTotalesCotizacion([])).toEqual({ total: 0 });
  });

  it("arma el texto de WhatsApp con datos presentes y valores por defecto", () => {
    const cotizacion = {
      codigo: "COT-1", clienteNombre: "Ana Ruiz", vigenteHasta: "2026-12-31", aplicaIgv: true,
      detalles: [{ nombreVisible: "Repuesto", cantidad: "2", precioUnitario: "10", descuento: "0", afectacionIgv: "GRAVADO" }],
    } as unknown as Cotizacion;
    const dinero = (valor: number) => `S/ ${valor.toFixed(2)}`;
    const texto = mensajeWhatsAppCotizacion(cotizacion, dinero);
    expect(texto).toContain("COT-1");
    expect(texto).toContain("Cliente: Ana Ruiz");
    expect(texto).toContain("S/ 20.00");
    expect(texto).not.toContain("IGV");

    const sinDatos = mensajeWhatsAppCotizacion({ ...cotizacion, codigo: "COT-2", clienteNombre: "", vigenteHasta: null, aplicaIgv: undefined,
      detalles: [{ descripcion: "Servicio", cantidad: undefined }, { cantidad: undefined }] } as unknown as Cotizacion, dinero);
    expect(sinDatos).toContain("Cliente: Clientes varios");
    expect(sinDatos).toContain("Vigente hasta: sin fecha");
    expect(sinDatos).toContain("Servicio · Cant. 1");
    expect(sinDatos).toContain("Artículo · Cant. 1");
  });
});

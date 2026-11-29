import { describe, expect, it } from "vitest";
import type { Cotizacion } from "../../services/ingresos.service";
import { calcularTotalesCotizacion, importeLineaCotizacion, mensajeWhatsAppCotizacion } from "./gestion-utils";

describe("utilidades de cotización", () => {
  it("calcula cantidades, descuentos, subtotal e IGV según la configuración", () => {
    const detalles = [
      { cantidad: "2", precioUnitario: "118", descuento: "0", afectacionIgv: "GRAVADO" },
      { cantidad: "1", precioUnitario: "50", descuento: "10", afectacionIgv: "EXONERADO" },
    ];
    expect(importeLineaCotizacion({ cantidad: "2", precioUnitario: "10", descuento: "1" })).toBe(19);
    expect(importeLineaCotizacion({})).toBe(0);
    expect(calcularTotalesCotizacion(detalles)).toEqual({ total: 276, subtotal: null, igv: null, tasaIgv: undefined });
    expect(calcularTotalesCotizacion(detalles, false)).toEqual({ total: 276, subtotal: 276, igv: 0, tasaIgv: undefined });
    expect(calcularTotalesCotizacion(detalles, true)).toMatchObject({ total: 276, subtotal: 240, igv: 36, tasaIgv: expect.any(Number) });
    expect(calcularTotalesCotizacion([], true)).toMatchObject({ total: 0, subtotal: 0, igv: 0 });
    expect(calcularTotalesCotizacion([{ cantidad: "1", precioUnitario: "118", afectacionIgv: undefined }], true)).toMatchObject({ total: 118, subtotal: 100, igv: 18 });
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
    expect(texto).toContain("IGV (18%)");

    const sinDatos = mensajeWhatsAppCotizacion({ ...cotizacion, codigo: "COT-2", clienteNombre: "", vigenteHasta: null, aplicaIgv: undefined,
      detalles: [{ descripcion: "Servicio", cantidad: undefined }, { cantidad: undefined }] } as unknown as Cotizacion, dinero);
    expect(sinDatos).toContain("Cliente: Clientes varios");
    expect(sinDatos).toContain("Vigente hasta: sin fecha");
    expect(sinDatos).toContain("Servicio · Cant. 1");
    expect(sinDatos).toContain("Artículo · Cant. 1");
    expect(sinDatos).toContain("Subtotal sin IGV: —");
    expect(sinDatos).toContain("IGV: —");
  });
});

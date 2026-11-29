import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Cotizacion } from "../../services/ingresos.service";

const mocks = vi.hoisted(() => ({
  documentoInterno: vi.fn(async (documento: unknown) => documento),
  emisorParaImpresion: vi.fn(async () => ({ razonSocial: "Taller Maguiña" })),
}));

vi.mock("../../impresion/documentos-internos", () => mocks);

import { documentoDeCotizacion } from "./documento-cotizacion";

describe("documentoDeCotizacion", () => {
  beforeEach(() => vi.clearAllMocks());

  it("recupera descripciones heredadas y aplica el nombre de repuesto cuando faltan", async () => {
    const cotizacion = {
      codigo: "COT-1", fecha: "2026-11-20", vigenteHasta: "2026-12-05", clienteNombre: "Ana", aplicaIgv: false,
      detalles: [
        { tipo: "PRODUCTO", nombreVisible: null, descripcion: "Descripción antigua", precioUnitario: "10", cantidad: "1", descuento: "0" },
        { tipo: "PRODUCTO", nombreVisible: null, descripcion: null, precioUnitario: "5", cantidad: "2", descuento: "0" },
        { tipo: "PRODUCTO", nombreVisible: "Con valores por defecto", precioUnitario: undefined, cantidad: undefined, descuento: undefined },
      ],
    } as unknown as Cotizacion;

    await documentoDeCotizacion(cotizacion);

    expect(mocks.documentoInterno).toHaveBeenCalledWith(expect.objectContaining({
      contraparte: "Ana",
      lineas: [
        expect.objectContaining({ descripcion: "Descripción antigua" }),
        expect.objectContaining({ descripcion: "Repuesto" }),
        expect.objectContaining({ descripcion: "Con valores por defecto", cantidad: 1, precioUnitario: 0, descuento: 0 }),
      ],
      importes: { total: 20 },
    }));
    expect(mocks.emisorParaImpresion).toHaveBeenCalledOnce();

    await documentoDeCotizacion(cotizacion, "  Cliente de la impresión  ");
    expect(mocks.documentoInterno).toHaveBeenLastCalledWith(expect.objectContaining({ contraparte: "Cliente de la impresión" }));
  });
});

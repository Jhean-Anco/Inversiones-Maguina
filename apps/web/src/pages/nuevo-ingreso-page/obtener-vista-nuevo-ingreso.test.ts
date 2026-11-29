import { describe, expect, it } from "vitest";
import { obtenerVistaNuevoIngreso } from "./obtener-vista-nuevo-ingreso";
import type { useNuevoIngreso } from "../../hooks/use-nuevo-ingreso";

const venta = (overrides: Record<string, unknown> = {}) => ({
  tipoComprobante: "BOLETA", estadoNubefact: { regimenTributario: "GENERAL" }, camposNubefact: {}, clienteSeleccionado: null,
  totales: { total: 701 }, lineas: [{ tipo: "SERVICIO", cantidad: "1" }, { tipo: "PRODUCTO", cantidad: "2" }], exito: null, busqueda: " ABCD ", resultados: Array.from({ length: 12 }, (_, i) => ({ id: i })),
  ...overrides,
}) as unknown as ReturnType<typeof useNuevoIngreso>;

describe("obtenerVistaNuevoIngreso", () => {
  it("ordena productos antes de servicios y marca identificación requerida en boletas de monto alto", () => {
    const resultado = obtenerVistaNuevoIngreso(venta(), null, null, null);
    expect(resultado.esBoleta).toBe(true);
    expect(resultado.mostrarAfectacionIgv).toBe(true);
    expect(resultado.identificacionBoletaPendiente).toBe(true);
    expect(resultado.identificacionComprobantePendiente).toBe(true);
    expect(resultado.cantidadTotal).toBe(3);
    expect(resultado.lineasOrdenadas.map((linea) => linea.tipo)).toEqual(["PRODUCTO", "SERVICIO"]);
    expect(resultado.consultaCatalogo).toBe("ABCD");
    expect(resultado.buscandoEnCatalogo).toBe(true);
    expect(resultado.productosResultados).toHaveLength(10);
  });

  it("valida datos fiscales de factura y obtiene el estado de cobro emitido", () => {
    const emitido = { id: "v1", codigo: "B1", nubefact: { estado: "EMITIDO", codigo: "F001-1" }, condicionPago: "CONTADO", archivos: { guardados: [] } };
    const factura = venta({ tipoComprobante: "FACTURA", clienteSeleccionado: { id: "c1" }, camposNubefact: {
      cliente_tipo_de_documento: "6", cliente_numero_de_documento: "20123456789", cliente_denominacion: "Empresa", cliente_direccion: "Lima",
    }, exito: emitido });
    const resultado = obtenerVistaNuevoIngreso(factura, { FACTURA: { codigo: "F001-9" } } as never, null, null);
    expect(resultado.presentacionComprobante).toEqual({ clase: "comprobante-factura", titulo: "FACTURA DE VENTA" });
    expect(resultado.identificacionFacturaPendiente).toBe(false);
    expect(resultado.numeracionActual).toBe("F001-1");
    expect(resultado.cpeEmitido).toBe(true);
    expect(resultado.contadoEmitido).toBe(true);
    expect(resultado.cobranzaContadoPendiente).toBe(true);
    expect(obtenerVistaNuevoIngreso(factura, null, null, "v1").cobranzaContadoPendiente).toBe(false);
  });

  it("presenta nota de venta y excluye IGV y cobranza al venir de una orden", () => {
    const nota = venta({ tipoComprobante: "NOTA_VENTA", estadoNubefact: { regimenTributario: "NRUS" }, exito: {
      id: "v2", codigo: "NV1", tipoComprobante: "NOTA_VENTA", archivos: { guardados: [{ tipo: "HTML", ruta: "/nota.html" }] },
    } });
    const orden = { id: "os1" } as never;
    const resultado = obtenerVistaNuevoIngreso(nota, { NOTA_VENTA: { codigo: "NV1" } } as never, orden, null);
    expect(resultado.esNotaVenta).toBe(true);
    expect(resultado.mostrarAfectacionIgv).toBe(false);
    expect(resultado.presentacionComprobante.titulo).toBe("NOTA DE VENTA");
    expect(resultado.numeracionActual).toBe("NV1");
    expect(resultado.enlaceNotaVenta).toBe("/nota.html");
    expect(resultado.cobranzaContadoPendiente).toBe(false);
  });
});

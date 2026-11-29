import assert from "node:assert/strict";
import { test } from "node:test";
import { ContextoPostgres } from "../../pruebas/contexto-postgres";
import { ServicioReportes } from "./reportes.service";

test("los reportes manejan rangos sin movimientos y filtran por permisos", async () => {
  const contexto = await ContextoPostgres.crear();
  try {
    const servicio = new ServicioReportes();
    const rango = { desde: "2098-01-01", hasta: "2098-01-31" };

    const resumenSinPermisos = await servicio.resumenGerencial([]);
    assert.equal("ventasHoy" in resumenSinPermisos, false);
    assert.equal("clientesActivos" in resumenSinPermisos, false);
    assert.equal("inventario" in resumenSinPermisos, false);
    assert.equal("inventarioMototaxis" in resumenSinPermisos, false);

    const resumenCompleto = await servicio.resumenGerencial([
      "INGRESOS.LEER", "PERSONAS.LEER", "INVENTARIO.LEER", "MOTOTAXIS.LEER",
    ]);
    assert.equal(typeof resumenCompleto.ventasHoy?.operaciones, "number");
    assert.equal(typeof resumenCompleto.ventasHoy?.total, "string");
    assert.equal(typeof resumenCompleto.clientesActivos, "number");
    assert.ok(resumenCompleto.inventario!.productosSinStock <= resumenCompleto.inventario!.productosActivos);
    assert.equal(resumenCompleto.ventasUltimosSieteDias?.length, 7);

    const reporteCompleto = await servicio.reporteIngresos(rango);
    const reporteFiltrado = await servicio.reporteIngresos(rango, "SERVICIO");
    assert.equal(reporteCompleto.resumen.ticketPromedio, "0.00");
    assert.equal(reporteCompleto.porMes.length, 1);
    assert.equal(reporteFiltrado.linea, "SERVICIO");
    assert.equal(reporteFiltrado.porDocumento.length, 5);

    const dashboard = await servicio.ingresosDashboard(rango, rango);
    assert.ok(Array.isArray(dashboard.mes.porMedioPago));
    assert.ok(Array.isArray(dashboard.anual.flujoPorComprobante));
    assert.ok(Array.isArray(dashboard.anual.flujoPorNotaDebito));
    assert.ok(Array.isArray(dashboard.anual.flujoPorAdelanto));

    assert.deepEqual((await servicio.ingresosComparativo(rango)).dias, []);
    assert.deepEqual((await servicio.rentabilidad(rango)).filas, []);

    const inventarioSinMototaxis = await servicio.inventario(rango);
    assert.equal(inventarioSinMototaxis.resumen.productos, inventarioSinMototaxis.items.length);
    assert.equal(inventarioSinMototaxis.resumen.productosConStock + inventarioSinMototaxis.resumen.sinStock, inventarioSinMototaxis.items.length);
    assert.equal("mototaxis" in inventarioSinMototaxis, false);
    const inventarioCompleto = await servicio.inventario(rango, ["MOTOTAXIS.LEER"]);
    assert.equal(inventarioCompleto.mototaxis?.resumen.modelos, inventarioCompleto.mototaxis?.items.length);
    assert.equal(inventarioCompleto.mototaxis!.resumen.modelosConStock + inventarioCompleto.mototaxis!.resumen.sinStock, inventarioCompleto.mototaxis?.items.length);
  } finally {
    await contexto.cerrar();
  }
});

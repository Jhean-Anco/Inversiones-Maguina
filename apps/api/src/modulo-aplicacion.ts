import { Controller, Get, Module } from "@nestjs/common";
import { ModuloAutenticacion } from "./modulos/autenticacion/autenticacion.module";
import { ModuloInventario } from "./modulos/inventario/inventario.module";
import { ModuloIngresos } from "./modulos/ingresos/ingresos.module";
import { ModuloReportes } from "./modulos/reportes/reportes.module";
import { ModuloEgresos } from "./modulos/egresos/egresos.module";
import { ModuloMototaxis } from "./modulos/mototaxis/mototaxis.module";
import { ModuloFinanzas } from "./modulos/finanzas/finanzas.module";
import { ModuloPersonas } from "./modulos/personas/personas.module";
import { ModuloAlmacenamiento } from "./modulos/almacenamiento/almacenamiento.module";
import { ModuloEmpresa } from "./modulos/empresa/empresa.module";
import { ModuloImpresion } from "./modulos/impresion/impresion.module";
import { ServiceUnavailableException } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { db } from "@magina/database";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { InterceptorMayusculas } from "./utilidades/mayusculas";

@Controller("health")
class ControladorSalud {
  @Get()
  async consultar() {
    try {
      await db.execute(sql`select 1`);
      return {
        estado: "ok",
        servicio: "api",
        baseDatos: "ok",
        buildSha: process.env.MAGINA_BUILD_SHA || "local",
      };
    } catch {
      throw new ServiceUnavailableException({
        estado: "no_disponible",
        servicio: "api",
        baseDatos: "no_disponible",
        buildSha: process.env.MAGINA_BUILD_SHA || "local",
      });
    }
  }
}

@Module({
  imports: [ModuloAutenticacion, ModuloPersonas, ModuloAlmacenamiento, ModuloInventario, ModuloIngresos, ModuloReportes, ModuloEgresos, ModuloMototaxis, ModuloFinanzas, ModuloEmpresa, ModuloImpresion],
  controllers: [ControladorSalud],
  providers: [{ provide: APP_INTERCEPTOR, useClass: InterceptorMayusculas }],
})
export class ModuloAplicacion {}

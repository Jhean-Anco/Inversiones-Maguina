import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { GuardiaSesion } from "../autenticacion/guardia-sesion";
import { GuardiaPermiso } from "../autenticacion/guardia-permiso";
import { RequiereCualquieraPermiso, RequierePermiso } from "../autenticacion/permisos";
import { ServicioServiciosCatalogo, type DatosServicioCatalogo } from "./servicios-catalogo.service";

@Controller("inventario/servicios")
@UseGuards(GuardiaSesion, GuardiaPermiso)
export class ControladorServiciosCatalogo {
  constructor(private readonly servicios: ServicioServiciosCatalogo) {}

  /** Lo usan también los formularios de venta, cotización y orden para buscar servicios. */
  @Get()
  @RequiereCualquieraPermiso("INVENTARIO.LEER", "INGRESOS.LEER")
  listar(@Query("busqueda") busqueda?: string, @Query("estado") estado?: string) { return this.servicios.listar({ busqueda, estado }); }

  /** Alta desde el catálogo o alta rápida desde un formulario de venta, cotización u orden. */
  @Post()
  @RequiereCualquieraPermiso("INVENTARIO.CREAR", "INGRESOS.CREAR")
  crear(@Body() datos: DatosServicioCatalogo) { return this.servicios.crear(datos); }

  @Patch(":id")
  @RequierePermiso("INVENTARIO.EDITAR")
  actualizar(@Param("id") id: string, @Body() datos: DatosServicioCatalogo) { return this.servicios.actualizar(id, datos); }
}

-- Regla de negocio: el texto libre de los datos maestros se guarda en MAYÚSCULAS.
-- Se excluyen códigos, correos, URLs, documentos y teléfonos. Los índices únicos usan lower(), así que no hay choques.
UPDATE "personas" SET "nombres" = upper("nombres"), "apellido_paterno" = upper("apellido_paterno"), "apellido_materno" = upper("apellido_materno"), "razon_social" = upper("razon_social");
--> statement-breakpoint
UPDATE "clientes" SET "nombre_comercial" = upper("nombre_comercial"), "contacto_nombre" = upper("contacto_nombre"), "direccion_fiscal" = upper("direccion_fiscal"), "direccion_entrega" = upper("direccion_entrega"), "observacion" = upper("observacion");
--> statement-breakpoint
UPDATE "proveedores" SET "nombre_comercial" = upper("nombre_comercial"), "observacion" = upper("observacion");
--> statement-breakpoint
UPDATE "personas_contactos" SET "etiqueta" = upper("etiqueta");
--> statement-breakpoint
UPDATE "cargos" SET "nombre" = upper("nombre"), "descripcion" = upper("descripcion");
--> statement-breakpoint
UPDATE "categorias_productos" SET "nombre" = upper("nombre"), "descripcion" = upper("descripcion");
--> statement-breakpoint
UPDATE "marcas_productos" SET "nombre" = upper("nombre"), "descripcion" = upper("descripcion");
--> statement-breakpoint
UPDATE "servicios_catalogo" SET "nombre" = upper("nombre"), "descripcion" = upper("descripcion");
--> statement-breakpoint
UPDATE "productos" SET "nombre" = upper("nombre"), "descripcion" = upper("descripcion");
--> statement-breakpoint
UPDATE "productos_presentaciones" SET "nombre" = upper("nombre");
--> statement-breakpoint
UPDATE "modelos_mototaxis" SET "nombre" = upper("nombre"), "version" = upper("version"), "fabricante" = upper("fabricante"), "pais_fabricacion" = upper("pais_fabricacion"), "marca_motor" = upper("marca_motor"), "modelo_motor" = upper("modelo_motor"), "combustible" = upper("combustible"), "transmision" = upper("transmision"), "carroceria" = upper("carroceria"), "especificaciones_adicionales" = upper("especificaciones_adicionales"), "colores_disponibles" = ARRAY(SELECT upper(c) FROM unnest("colores_disponibles") AS c)::varchar[];
--> statement-breakpoint
UPDATE "garantias_modelos_mototaxis" SET "alcance" = upper("alcance"), "exclusiones" = upper("exclusiones");
--> statement-breakpoint
UPDATE "unidades_mototaxis" SET "color" = upper("color");
--> statement-breakpoint
UPDATE "cuentas_financieras" SET "nombre" = upper("nombre"), "entidad" = upper("entidad"), "titular" = upper("titular"), "observacion" = upper("observacion");

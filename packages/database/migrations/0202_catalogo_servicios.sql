CREATE TABLE "servicios_catalogo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" varchar(20) NOT NULL,
	"nombre" varchar(240) NOT NULL,
	"descripcion" varchar(500),
	"precio" numeric(14, 2) NOT NULL,
	"afectacion_igv" varchar(12) DEFAULT 'GRAVADO' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "servicios_catalogo_codigo_unique" UNIQUE("codigo"),
	CONSTRAINT "servicios_catalogo_precio_ck" CHECK ("servicios_catalogo"."precio" >= 0),
	CONSTRAINT "servicios_catalogo_afectacion_ck" CHECK ("servicios_catalogo"."afectacion_igv" IN ('GRAVADO', 'EXONERADO', 'INAFECTO'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "servicios_catalogo_nombre_lower_unico" ON "servicios_catalogo" USING btree (lower("nombre"));
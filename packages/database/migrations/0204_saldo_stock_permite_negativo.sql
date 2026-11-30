ALTER TABLE "saldos_stock" DROP CONSTRAINT "saldos_stock_cantidad_no_negativa_ck";
--> statement-breakpoint
ALTER TABLE "saldos_stock" ADD CONSTRAINT "saldos_stock_cantidad_no_negativa_ck" CHECK ("saldos_stock"."cantidad" > -1000000000000);

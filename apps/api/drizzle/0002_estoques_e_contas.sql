CREATE TABLE "stocks" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(40) NOT NULL
);
--> statement-breakpoint
DROP INDEX "components_sku_unique";--> statement-breakpoint
-- Estoques iniciais; as peças que já existiam vão para "Eletrônica" (o capitão muda depois)
INSERT INTO "stocks" ("name") VALUES ('Eletrônica'), ('Seguidor de linha'), ('Combate'), ('Hockey'), ('Sumô'), ('Sumô Jr'), ('Gestão');--> statement-breakpoint
ALTER TABLE "components" ADD COLUMN "stock_id" integer;--> statement-breakpoint
UPDATE "components" SET "stock_id" = (SELECT "id" FROM "stocks" WHERE "name" = 'Eletrônica');--> statement-breakpoint
ALTER TABLE "components" ALTER COLUMN "stock_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "blocked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "stocks_name_unique" ON "stocks" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "components" ADD CONSTRAINT "components_stock_id_stocks_id_fk" FOREIGN KEY ("stock_id") REFERENCES "public"."stocks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "components_stock_sku_unique" ON "components" USING btree ("stock_id","sku");
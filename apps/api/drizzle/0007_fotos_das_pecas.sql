CREATE TABLE "component_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"component_id" integer NOT NULL,
	"size" integer NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "component_photos" ADD CONSTRAINT "component_photos_component_id_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."components"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "component_photos_component_unique" ON "component_photos" USING btree ("component_id");
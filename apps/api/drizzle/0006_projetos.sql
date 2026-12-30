CREATE TYPE "public"."file_kind" AS ENUM('image', 'file');--> statement-breakpoint
CREATE TABLE "file_chunks" (
	"file_id" integer NOT NULL,
	"position" integer NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "file_chunks_file_id_position_pk" PRIMARY KEY("file_id","position")
);
--> statement-breakpoint
CREATE TABLE "project_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"kind" "file_kind" NOT NULL,
	"name" varchar(150) NOT NULL,
	"size" integer NOT NULL,
	"uploaded_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"component_id" integer,
	"name" varchar(80),
	"weight_g" numeric(12, 2),
	"quantity" integer NOT NULL,
	CONSTRAINT "project_items_quantity_positive" CHECK ("project_items"."quantity" > 0),
	CONSTRAINT "project_items_one_kind" CHECK (("project_items"."component_id" is null) = ("project_items"."name" is not null and "project_items"."weight_g" is not null))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(60) NOT NULL,
	"description" varchar(1000) DEFAULT '' NOT NULL,
	"weight_limit_g" numeric(12, 2),
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "default_permissions" SET DEFAULT '{borrow,viewAllStocks,viewProjects}'::text[];--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "permissions" SET DEFAULT '{borrow,viewAllStocks,viewProjects}'::text[];--> statement-breakpoint
ALTER TABLE "file_chunks" ADD CONSTRAINT "file_chunks_file_id_project_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."project_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_files" ADD CONSTRAINT "project_files_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_files" ADD CONSTRAINT "project_files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_items" ADD CONSTRAINT "project_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_items" ADD CONSTRAINT "project_items_component_id_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."components"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_files_project_idx" ON "project_files" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_files_image_unique" ON "project_files" USING btree ("project_id") WHERE "project_files"."kind" = 'image';--> statement-breakpoint
CREATE UNIQUE INDEX "project_items_component_unique" ON "project_items" USING btree ("project_id","component_id");--> statement-breakpoint
CREATE INDEX "project_items_component_idx" ON "project_items" USING btree ("component_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_name_unique" ON "projects" USING btree (lower("name"));--> statement-breakpoint
-- Quem já tem conta também começa vendo os projetos; os capitães mudam em Permissões
UPDATE "users" SET "permissions" = array_append("permissions", 'viewProjects');--> statement-breakpoint
UPDATE "settings" SET "default_permissions" = array_append("default_permissions", 'viewProjects');

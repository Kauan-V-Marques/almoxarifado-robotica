CREATE TABLE "user_stocks" (
	"user_id" integer NOT NULL,
	"stock_id" integer NOT NULL,
	CONSTRAINT "user_stocks_user_id_stock_id_pk" PRIMARY KEY("user_id","stock_id")
);
--> statement-breakpoint
ALTER TABLE "user_stocks" ADD CONSTRAINT "user_stocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_stocks" ADD CONSTRAINT "user_stocks_stock_id_stocks_id_fk" FOREIGN KEY ("stock_id") REFERENCES "public"."stocks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_stocks_stock_idx" ON "user_stocks" USING btree ("stock_id");
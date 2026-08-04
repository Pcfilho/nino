ALTER TABLE "chat_messages" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "total_cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL;--> statement-breakpoint
CREATE INDEX "chat_messages_role_created_at_idx" ON "chat_messages" USING btree ("role","created_at");

ALTER TABLE "users" ADD COLUMN "signup_mini_set_evaluated_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "generation_jobs_created_at_idx" ON "generation_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "generation_jobs_requested_by_created_at_idx" ON "generation_jobs" USING btree ("requested_by","created_at");--> statement-breakpoint
CREATE INDEX "generation_jobs_pet_id_idx" ON "generation_jobs" USING btree ("pet_id");

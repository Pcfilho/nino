CREATE TABLE "generation_set_ratings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"job_id" uuid NOT NULL,
	"same_pet" boolean NOT NULL,
	"anon_session_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "mode" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "generation_units" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_set_ratings" ADD CONSTRAINT "generation_set_ratings_job_id_generation_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."generation_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "generation_set_ratings_job_idx" ON "generation_set_ratings" USING btree ("job_id");
CREATE TABLE "generation_jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"pet_id" uuid,
	"requested_by" uuid,
	"anon_session_id" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"style" text NOT NULL,
	"input_photo_ref" text NOT NULL,
	"result" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "generation_jobs_status_idx" ON "generation_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "generation_jobs_anon_session_idx" ON "generation_jobs" USING btree ("anon_session_id");
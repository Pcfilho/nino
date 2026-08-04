CREATE TABLE "generation_stage_metrics" (
	"id" uuid PRIMARY KEY NOT NULL,
	"job_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"model_id" text NOT NULL,
	"prompt_version" text NOT NULL,
	"cost_usd" numeric(12, 6) NOT NULL,
	"cost_kind" text NOT NULL,
	"pricing_version" text NOT NULL,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"provider_usage" jsonb,
	"latency_ms" integer NOT NULL,
	"status" text NOT NULL,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "total_cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_stage_metrics" ADD CONSTRAINT "generation_stage_metrics_job_id_generation_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."generation_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generation_stage_metrics_job_id_idx" ON "generation_stage_metrics" USING btree ("job_id");
CREATE TABLE "storage_deletions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ref" text NOT NULL,
	"reason" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_attempt_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "account_deletion_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"pets_deleted" integer DEFAULT 0 NOT NULL,
	"medical_records_deleted" integer DEFAULT 0 NOT NULL,
	"generation_jobs_deleted" integer DEFAULT 0 NOT NULL,
	"storage_objects_scheduled" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generation_ratings" DROP CONSTRAINT "generation_ratings_job_id_generation_jobs_id_fk";
--> statement-breakpoint
ALTER TABLE "immunizations" DROP CONSTRAINT "immunizations_created_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "medication_doses" DROP CONSTRAINT "medication_doses_confirmed_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "medications" DROP CONSTRAINT "medications_created_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "weight_entries" DROP CONSTRAINT "weight_entries_created_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "diet_plans" DROP CONSTRAINT "diet_plans_created_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "medical_records" DROP CONSTRAINT "medical_records_created_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "immunizations" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "medication_doses" ALTER COLUMN "confirmed_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "medications" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "weight_entries" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "diet_plans" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "medical_records" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "storage_deletions_created_at_idx" ON "storage_deletions" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "generation_ratings" ADD CONSTRAINT "generation_ratings_job_id_generation_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."generation_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "immunizations" ADD CONSTRAINT "immunizations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_doses" ADD CONSTRAINT "medication_doses_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medications" ADD CONSTRAINT "medications_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weight_entries" ADD CONSTRAINT "weight_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diet_plans" ADD CONSTRAINT "diet_plans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_records" ADD CONSTRAINT "medical_records_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
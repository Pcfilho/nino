CREATE TYPE "public"."prompt_key" AS ENUM('vision', 'portrait');--> statement-breakpoint
CREATE TABLE "system_prompts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"key" "prompt_key" NOT NULL,
	"version" text NOT NULL,
	"content" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "system_prompts_key_version_idx" ON "system_prompts" USING btree ("key","version");--> statement-breakpoint
CREATE UNIQUE INDEX "system_prompts_one_active_key_idx" ON "system_prompts" USING btree ("key") WHERE "system_prompts"."is_active" = true;
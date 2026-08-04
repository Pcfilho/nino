CREATE TABLE "generation_campaigns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"daily_global_limit" integer NOT NULL,
	"daily_regeneration_limit" integer,
	"hard_cap_usd" numeric(12, 6) NOT NULL,
	"counts_from" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"closed_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_campaigns_window_ck" CHECK ("generation_campaigns"."ends_at" > "generation_campaigns"."starts_at"),
	CONSTRAINT "generation_campaigns_hard_cap_ck" CHECK ("generation_campaigns"."hard_cap_usd" > 0),
	CONSTRAINT "generation_campaigns_global_limit_ck" CHECK ("generation_campaigns"."daily_global_limit" > 0),
	CONSTRAINT "generation_campaigns_regeneration_limit_ck" CHECK ("generation_campaigns"."daily_regeneration_limit" is null or "generation_campaigns"."daily_regeneration_limit" > 0),
	CONSTRAINT "generation_campaigns_counts_from_ck" CHECK ("generation_campaigns"."counts_from" is null or "generation_campaigns"."counts_from" <= "generation_campaigns"."starts_at")
);
--> statement-breakpoint
CREATE INDEX "generation_campaigns_window_idx" ON "generation_campaigns" USING btree ("starts_at","ends_at");
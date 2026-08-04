CREATE TABLE "revenuecat_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_entitlements" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"entitlement" text NOT NULL,
	"source" text NOT NULL,
	"status" text NOT NULL,
	"expires_at" timestamp with time zone,
	"rc_customer_id" text NOT NULL,
	"last_event_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_entitlements" ADD CONSTRAINT "user_entitlements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "revenuecat_events_event_id_unique" ON "revenuecat_events" USING btree ("event_id");

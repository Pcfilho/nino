CREATE TABLE "nino_bond_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"pet_id" uuid NOT NULL,
	"type" text NOT NULL,
	"source_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "nino_bond_events" ADD CONSTRAINT "nino_bond_events_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nino_bond_events_pet_occurred_idx" ON "nino_bond_events" USING btree ("pet_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "nino_bond_events_type_source_idx" ON "nino_bond_events" USING btree ("type","source_id");--> statement-breakpoint
INSERT INTO "nino_bond_events" ("id", "pet_id", "type", "source_id", "occurred_at")
SELECT "id", "pet_id", "type", "source_id", "occurred_at"
FROM "care_events"
WHERE "type" IN ('medication_dose_given', 'immunization_logged', 'weight_logged', 'diet_plan_saved');

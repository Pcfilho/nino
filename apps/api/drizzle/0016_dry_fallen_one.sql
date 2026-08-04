CREATE TABLE "pet_share_links" (
	"id" uuid PRIMARY KEY NOT NULL,
	"pet_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pet_share_links_token_hash_unique" UNIQUE("token_hash")
);
ALTER TABLE "pet_share_links" ADD CONSTRAINT "pet_share_links_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pet_share_links_pet_id_idx" ON "pet_share_links" USING btree ("pet_id");--> statement-breakpoint

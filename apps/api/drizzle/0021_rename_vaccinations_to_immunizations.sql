ALTER TABLE "vaccinations" RENAME TO "immunizations";--> statement-breakpoint
ALTER TABLE "immunizations" RENAME CONSTRAINT "vaccinations_pet_id_pets_id_fk" TO "immunizations_pet_id_pets_id_fk";--> statement-breakpoint
ALTER TABLE "immunizations" RENAME CONSTRAINT "vaccinations_created_by_users_id_fk" TO "immunizations_created_by_users_id_fk";--> statement-breakpoint
ALTER INDEX "vaccinations_pet_id_idx" RENAME TO "immunizations_pet_id_idx";--> statement-breakpoint
ALTER INDEX "vaccinations_next_due_at_idx" RENAME TO "immunizations_next_due_at_idx";

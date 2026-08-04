ALTER TABLE "generation_jobs" ADD COLUMN "input_discarded_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "generation_jobs_input_pending_idx" ON "generation_jobs" USING btree ("updated_at") WHERE input_discarded_at is null;--> statement-breakpoint
-- O outbox já recebe agendamento desde a parte 1 (#416), então pode haver ref duplicada gravada
-- antes desta unicidade existir. Sem esta limpeza o CREATE UNIQUE INDEX aborta a migration inteira
-- num ambiente que já rodou. Mantém a linha mais antiga: é ela que carrega o `reason` de quem
-- pediu primeiro, e o destino do objeto é o mesmo em qualquer uma.
DELETE FROM "storage_deletions" a
  USING "storage_deletions" b
  WHERE a."ref" = b."ref"
    AND (a."created_at", a."id") > (b."created_at", b."id");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_deletions_ref_key" ON "storage_deletions" USING btree ("ref");

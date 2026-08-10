-- Phase 20 — observability correlation for async document jobs
ALTER TABLE "document_generation_jobs"
  ADD COLUMN IF NOT EXISTS "correlation_id" text;

CREATE INDEX IF NOT EXISTS "document_generation_jobs_correlation_idx"
  ON "document_generation_jobs" ("tenant_id", "correlation_id");

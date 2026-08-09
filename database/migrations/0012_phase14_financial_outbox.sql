-- Phase 14: extend financial_events as durable transactional outbox
ALTER TABLE "financial_events"
  ADD COLUMN IF NOT EXISTS "attempt_count" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "available_at" timestamp with time zone DEFAULT now() NOT NULL,
  ADD COLUMN IF NOT EXISTS "locked_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "locked_by" text,
  ADD COLUMN IF NOT EXISTS "failed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "correlation_id" text,
  ADD COLUMN IF NOT EXISTS "aggregate_type" text,
  ADD COLUMN IF NOT EXISTS "aggregate_id" text,
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;

-- Normalize legacy FAILED into DEAD (no automatic retry without explicit replay)
UPDATE "financial_events"
SET "processing_status" = 'DEAD',
    "failed_at" = COALESCE("processed_at", now()),
    "updated_at" = now()
WHERE "processing_status" = 'FAILED';

-- Claim / poll index: pending & retry events ready to process
CREATE INDEX IF NOT EXISTS "financial_events_outbox_poll_idx"
  ON "financial_events" ("processing_status", "available_at", "created_at");

CREATE INDEX IF NOT EXISTS "financial_events_outbox_tenant_status_idx"
  ON "financial_events" ("tenant_id", "processing_status", "created_at");

CREATE INDEX IF NOT EXISTS "financial_events_correlation_idx"
  ON "financial_events" ("tenant_id", "correlation_id");

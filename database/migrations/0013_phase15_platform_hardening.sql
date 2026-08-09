-- Phase 15: producer FK/index integrity + outbox/list query indexes
-- Quotes / policies producer attribution → producers (SET NULL on delete to preserve historical rows)

-- Backfill orphan producer refs to NULL before adding FKs
UPDATE quotes q
SET producer_id = NULL
WHERE producer_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM producers p WHERE p.id = q.producer_id);

UPDATE quotes q
SET servicing_producer_id = NULL
WHERE servicing_producer_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM producers p WHERE p.id = q.servicing_producer_id);

UPDATE policies p
SET producer_id = NULL
WHERE producer_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM producers pr WHERE pr.id = p.producer_id);

UPDATE policies p
SET servicing_producer_id = NULL
WHERE servicing_producer_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM producers pr WHERE pr.id = p.servicing_producer_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quotes_producer_id_fk'
  ) THEN
    ALTER TABLE quotes
      ADD CONSTRAINT quotes_producer_id_fk
      FOREIGN KEY (producer_id) REFERENCES producers(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quotes_servicing_producer_id_fk'
  ) THEN
    ALTER TABLE quotes
      ADD CONSTRAINT quotes_servicing_producer_id_fk
      FOREIGN KEY (servicing_producer_id) REFERENCES producers(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'policies_producer_id_fk'
  ) THEN
    ALTER TABLE policies
      ADD CONSTRAINT policies_producer_id_fk
      FOREIGN KEY (producer_id) REFERENCES producers(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'policies_servicing_producer_id_fk'
  ) THEN
    ALTER TABLE policies
      ADD CONSTRAINT policies_servicing_producer_id_fk
      FOREIGN KEY (servicing_producer_id) REFERENCES producers(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS quotes_tenant_producer_idx ON quotes (tenant_id, producer_id);
CREATE INDEX IF NOT EXISTS policies_tenant_producer_idx ON policies (tenant_id, producer_id);

-- List / audit query helpers
CREATE INDEX IF NOT EXISTS audit_logs_tenant_action_idx ON audit_logs (tenant_id, action, created_at);
CREATE INDEX IF NOT EXISTS claims_tenant_created_idx ON claims (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS policies_tenant_created_idx ON policies (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS quotes_tenant_created_idx ON quotes (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS journals_tenant_created_idx ON journals (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS commission_transactions_tenant_created_idx ON commission_transactions (tenant_id, created_at);

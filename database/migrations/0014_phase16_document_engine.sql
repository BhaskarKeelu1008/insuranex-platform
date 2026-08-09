-- Phase 16: Production Document Engine + Template CMS
-- Generic documents + templates + durable generation jobs (separate from financial_events)

DO $$ BEGIN
  CREATE TYPE document_template_status AS ENUM (
    'DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE document_generation_job_status AS ENUM (
    'PENDING', 'PROCESSING', 'COMPLETED', 'RETRY', 'FAILED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE document_record_status AS ENUM (
    'PENDING', 'GENERATING', 'READY', 'FAILED', 'SUPERSEDED', 'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS document_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text,
  source_types jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_system boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS document_types_tenant_code_uidx ON document_types (tenant_id, code);
CREATE INDEX IF NOT EXISTS document_types_code_idx ON document_types (code);

CREATE TABLE IF NOT EXISTS document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  document_type_code text NOT NULL,
  description text,
  status document_template_status NOT NULL DEFAULT 'DRAFT',
  default_locale text NOT NULL DEFAULT 'en-US',
  current_version_number integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS document_templates_tenant_code_uidx ON document_templates (tenant_id, code);
CREATE INDEX IF NOT EXISTS document_templates_tenant_type_idx ON document_templates (tenant_id, document_type_code);
CREATE INDEX IF NOT EXISTS document_templates_tenant_status_idx ON document_templates (tenant_id, status);

CREATE TABLE IF NOT EXISTS document_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status document_template_status NOT NULL DEFAULT 'DRAFT',
  locale text NOT NULL DEFAULT 'en-US',
  body_html text NOT NULL DEFAULT '',
  header_html text,
  footer_html text,
  css text NOT NULL DEFAULT '',
  page_size text NOT NULL DEFAULT 'A4',
  orientation text NOT NULL DEFAULT 'portrait',
  margins jsonb NOT NULL DEFAULT '{"top":"20mm","right":"15mm","bottom":"20mm","left":"15mm"}'::jsonb,
  declared_variables jsonb NOT NULL DEFAULT '[]'::jsonb,
  checksum text,
  published_at timestamptz,
  published_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS document_template_versions_uidx ON document_template_versions (template_id, version_number);
CREATE INDEX IF NOT EXISTS document_template_versions_tenant_status_idx ON document_template_versions (tenant_id, status);
CREATE INDEX IF NOT EXISTS document_template_versions_template_idx ON document_template_versions (template_id);

CREATE TABLE IF NOT EXISTS document_template_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
  document_type_code text NOT NULL,
  product_id uuid REFERENCES insurance_products(id) ON DELETE CASCADE,
  lob_id uuid REFERENCES insurance_lobs(id) ON DELETE CASCADE,
  locale text,
  priority integer NOT NULL DEFAULT 100,
  effective_from timestamptz,
  effective_to timestamptz,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_template_assignments_tenant_type_idx ON document_template_assignments (tenant_id, document_type_code);
CREATE INDEX IF NOT EXISTS document_template_assignments_product_idx ON document_template_assignments (tenant_id, product_id);

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_type_code text NOT NULL,
  document_number text,
  source_type text NOT NULL,
  source_id text NOT NULL,
  source_version_id text,
  template_id uuid REFERENCES document_templates(id) ON DELETE SET NULL,
  template_version_id uuid REFERENCES document_template_versions(id) ON DELETE SET NULL,
  locale text NOT NULL DEFAULT 'en-US',
  file_name text NOT NULL,
  mime_type text NOT NULL DEFAULT 'application/pdf',
  storage_key text NOT NULL,
  checksum text NOT NULL,
  size_bytes integer NOT NULL DEFAULT 0,
  status document_record_status NOT NULL DEFAULT 'READY',
  generation_key text NOT NULL,
  superseded_by_document_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS documents_tenant_generation_key_uidx ON documents (tenant_id, generation_key);
CREATE INDEX IF NOT EXISTS documents_tenant_source_idx ON documents (tenant_id, source_type, source_id);
CREATE INDEX IF NOT EXISTS documents_tenant_type_idx ON documents (tenant_id, document_type_code);
CREATE INDEX IF NOT EXISTS documents_tenant_created_idx ON documents (tenant_id, created_at);

CREATE TABLE IF NOT EXISTS document_number_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_type_code text NOT NULL,
  prefix text NOT NULL DEFAULT 'DOC',
  include_year boolean NOT NULL DEFAULT true,
  padding integer NOT NULL DEFAULT 6,
  last_sequence integer NOT NULL DEFAULT 0,
  year_key integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS document_number_sequences_tenant_type_uidx ON document_number_sequences (tenant_id, document_type_code);

CREATE TABLE IF NOT EXISTS document_generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_type_code text NOT NULL,
  source_type text NOT NULL,
  source_id text NOT NULL,
  source_version_id text,
  locale text,
  regenerate_of_document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  template_version_id uuid REFERENCES document_template_versions(id) ON DELETE SET NULL,
  generation_key text NOT NULL,
  status document_generation_job_status NOT NULL DEFAULT 'PENDING',
  attempt_count integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  locked_by text,
  processed_at timestamptz,
  document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  error_code text,
  error_message text,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  context_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS document_generation_jobs_tenant_key_uidx ON document_generation_jobs (tenant_id, generation_key);
CREATE INDEX IF NOT EXISTS document_generation_jobs_poll_idx ON document_generation_jobs (status, available_at);
CREATE INDEX IF NOT EXISTS document_generation_jobs_tenant_status_idx ON document_generation_jobs (tenant_id, status);

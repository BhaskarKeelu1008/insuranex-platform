-- Phase 19 — Tenant Onboarding & SaaS Administration
-- Extends tenant lifecycle; orchestration tables only (no duplicate engines).

-- Extend tenant_status enum (idempotent ADD VALUE)
DO $$ BEGIN
  ALTER TYPE tenant_status ADD VALUE IF NOT EXISTS 'PROVISIONING';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE tenant_status ADD VALUE IF NOT EXISTS 'DEACTIVATED';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- PostgreSQL < 15 may not support IF NOT EXISTS on ADD VALUE — fallback:
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'tenant_status' AND e.enumlabel = 'PROVISIONING'
  ) THEN
    ALTER TYPE tenant_status ADD VALUE 'PROVISIONING';
  END IF;
EXCEPTION WHEN others THEN NULL;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'tenant_status' AND e.enumlabel = 'DEACTIVATED'
  ) THEN
    ALTER TYPE tenant_status ADD VALUE 'DEACTIVATED';
  END IF;
EXCEPTION WHEN others THEN NULL;
END $$;

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS display_name text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS legal_name text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS registration_number text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS contact_email text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS contact_phone text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS country_code text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS website text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS version_number integer NOT NULL DEFAULT 1;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS activated_at timestamptz;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;

CREATE INDEX IF NOT EXISTS tenants_status_idx ON tenants (status);

DO $$ BEGIN
  CREATE TYPE onboarding_config_status AS ENUM (
    'DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE onboarding_instance_status AS ENUM (
    'NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'READY', 'COMPLETED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE onboarding_step_status AS ENUM (
    'NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED', 'SKIPPED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE tenant_invitation_status AS ENUM (
    'PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS tenant_onboarding_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text,
  status onboarding_config_status NOT NULL DEFAULT 'DRAFT',
  is_system boolean NOT NULL DEFAULT false,
  current_version_number integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tenant_onboarding_templates_code_uidx
  ON tenant_onboarding_templates (code, tenant_id);
CREATE INDEX IF NOT EXISTS tenant_onboarding_templates_status_idx
  ON tenant_onboarding_templates (status);

CREATE TABLE IF NOT EXISTS tenant_onboarding_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES tenant_onboarding_templates(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status onboarding_config_status NOT NULL DEFAULT 'DRAFT',
  graph jsonb NOT NULL DEFAULT '{}'::jsonb,
  checksum text,
  published_at timestamptz,
  published_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tenant_onboarding_tmpl_ver_uidx
  ON tenant_onboarding_template_versions (template_id, version_number);

CREATE TABLE IF NOT EXISTS tenant_onboardings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_id uuid REFERENCES tenant_onboarding_templates(id) ON DELETE SET NULL,
  template_version_id uuid REFERENCES tenant_onboarding_template_versions(id) ON DELETE SET NULL,
  status onboarding_instance_status NOT NULL DEFAULT 'NOT_STARTED',
  current_step_code text,
  progress_percent integer NOT NULL DEFAULT 0,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  version_number integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tenant_onboardings_tenant_uidx ON tenant_onboardings (tenant_id);
CREATE INDEX IF NOT EXISTS tenant_onboardings_status_idx ON tenant_onboardings (status);

CREATE TABLE IF NOT EXISTS tenant_onboarding_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  onboarding_id uuid NOT NULL REFERENCES tenant_onboardings(id) ON DELETE CASCADE,
  step_code text NOT NULL,
  name text NOT NULL,
  description text,
  category text,
  sort_order integer NOT NULL DEFAULT 0,
  required boolean NOT NULL DEFAULT true,
  status onboarding_step_status NOT NULL DEFAULT 'NOT_STARTED',
  depends_on jsonb NOT NULL DEFAULT '[]'::jsonb,
  setup_route_key text,
  completed_at timestamptz,
  skipped_at timestamptz,
  skipped_by uuid REFERENCES users(id) ON DELETE SET NULL,
  skip_reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tenant_onboarding_steps_uidx
  ON tenant_onboarding_steps (onboarding_id, step_code);
CREATE INDEX IF NOT EXISTS tenant_onboarding_steps_tenant_idx
  ON tenant_onboarding_steps (tenant_id, status);

CREATE TABLE IF NOT EXISTS tenant_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  role_code text NOT NULL DEFAULT 'OPERATIONS_USER',
  status tenant_invitation_status NOT NULL DEFAULT 'PENDING',
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  invited_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenant_invitations_tenant_status_idx
  ON tenant_invitations (tenant_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS tenant_invitations_token_hash_uidx
  ON tenant_invitations (token_hash);

CREATE TABLE IF NOT EXISTS tenant_configuration_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  package_version text NOT NULL DEFAULT '1.0.0',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  checksum text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenant_configuration_packages_tenant_idx
  ON tenant_configuration_packages (tenant_id);

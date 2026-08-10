-- Phase 18 — Generic Notification & Communication Engine
-- Dedicated delivery jobs table (NOT financial_events). See ADR 014.

DO $$ BEGIN
  CREATE TYPE notification_config_status AS ENUM (
    'DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_priority AS ENUM (
    'LOW', 'NORMAL', 'HIGH', 'CRITICAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_channel AS ENUM (
    'IN_APP', 'EMAIL', 'SMS', 'WHATSAPP', 'PUSH'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_delivery_status AS ENUM (
    'PENDING', 'PROCESSING', 'SENT', 'DELIVERED', 'FAILED', 'RETRY', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS notification_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text,
  event_code text NOT NULL,
  status notification_config_status NOT NULL DEFAULT 'DRAFT',
  priority notification_priority NOT NULL DEFAULT 'NORMAL',
  is_system boolean NOT NULL DEFAULT false,
  is_mandatory boolean NOT NULL DEFAULT false,
  cloned_from_id uuid,
  current_version_number integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_definitions_tenant_code_uidx
  ON notification_definitions (tenant_id, code);
CREATE INDEX IF NOT EXISTS notification_definitions_tenant_event_idx
  ON notification_definitions (tenant_id, event_code);

CREATE TABLE IF NOT EXISTS notification_definition_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  definition_id uuid NOT NULL REFERENCES notification_definitions(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status notification_config_status NOT NULL DEFAULT 'DRAFT',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  checksum text,
  published_at timestamptz,
  published_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_def_versions_uidx
  ON notification_definition_versions (definition_id, version_number);
CREATE INDEX IF NOT EXISTS notification_def_versions_tenant_status_idx
  ON notification_definition_versions (tenant_id, status);

CREATE TABLE IF NOT EXISTS notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  channel notification_channel NOT NULL,
  description text,
  status notification_config_status NOT NULL DEFAULT 'DRAFT',
  is_system boolean NOT NULL DEFAULT false,
  current_version_number integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_templates_tenant_code_channel_uidx
  ON notification_templates (tenant_id, code, channel);
CREATE INDEX IF NOT EXISTS notification_templates_tenant_status_idx
  ON notification_templates (tenant_id, status);

CREATE TABLE IF NOT EXISTS notification_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES notification_templates(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status notification_config_status NOT NULL DEFAULT 'DRAFT',
  locale text NOT NULL DEFAULT 'en-US',
  subject text,
  body_text text,
  body_html text,
  title text,
  checksum text,
  published_at timestamptz,
  published_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_tmpl_versions_uidx
  ON notification_template_versions (template_id, version_number, locale);
CREATE INDEX IF NOT EXISTS notification_tmpl_versions_tenant_status_idx
  ON notification_template_versions (tenant_id, status);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  definition_id uuid REFERENCES notification_definitions(id) ON DELETE SET NULL,
  definition_version_id uuid REFERENCES notification_definition_versions(id) ON DELETE SET NULL,
  event_code text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid NOT NULL,
  priority notification_priority NOT NULL DEFAULT 'NORMAL',
  locale text NOT NULL DEFAULT 'en-US',
  context_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  brand_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'CREATED',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notifications_tenant_idempotency_uidx
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX IF NOT EXISTS notifications_tenant_event_idx
  ON notifications (tenant_id, event_code);
CREATE INDEX IF NOT EXISTS notifications_tenant_resource_idx
  ON notifications (tenant_id, resource_type, resource_id);
CREATE INDEX IF NOT EXISTS notifications_tenant_created_idx
  ON notifications (tenant_id, created_at);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  channel notification_channel NOT NULL,
  provider text NOT NULL DEFAULT 'console',
  recipient_type text NOT NULL,
  recipient_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  recipient_address text,
  template_id uuid REFERENCES notification_templates(id) ON DELETE SET NULL,
  template_version_id uuid REFERENCES notification_template_versions(id) ON DELETE SET NULL,
  locale text NOT NULL DEFAULT 'en-US',
  rendered_subject text,
  rendered_body text,
  status notification_delivery_status NOT NULL DEFAULT 'PENDING',
  attempt_count integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  scheduled_at timestamptz,
  locked_at timestamptz,
  locked_by text,
  sent_at timestamptz,
  failed_at timestamptz,
  last_error text,
  provider_message_id text,
  idempotency_key text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_deliveries_idempotency_uidx
  ON notification_deliveries (tenant_id, idempotency_key);
CREATE INDEX IF NOT EXISTS notification_deliveries_claim_idx
  ON notification_deliveries (status, available_at);
CREATE INDEX IF NOT EXISTS notification_deliveries_tenant_status_idx
  ON notification_deliveries (tenant_id, status);
CREATE INDEX IF NOT EXISTS notification_deliveries_notification_idx
  ON notification_deliveries (notification_id);
CREATE INDEX IF NOT EXISTS notification_deliveries_recipient_idx
  ON notification_deliveries (tenant_id, recipient_user_id);

CREATE TABLE IF NOT EXISTS notification_in_app (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  delivery_id uuid REFERENCES notification_deliveries(id) ON DELETE SET NULL,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  priority notification_priority NOT NULL DEFAULT 'NORMAL',
  event_code text NOT NULL,
  resource_type text,
  resource_id uuid,
  route_key text,
  route_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_in_app_recipient_idx
  ON notification_in_app (tenant_id, recipient_user_id, created_at);
CREATE INDEX IF NOT EXISTS notification_in_app_unread_idx
  ON notification_in_app (tenant_id, recipient_user_id, read_at);

CREATE TABLE IF NOT EXISTS notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_code text NOT NULL,
  channel notification_channel NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_preferences_uidx
  ON notification_preferences (tenant_id, user_id, event_code, channel);

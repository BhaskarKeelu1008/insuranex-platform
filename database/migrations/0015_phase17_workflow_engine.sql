-- Phase 17 — Generic configuration-driven Workflow Engine

DO $$ BEGIN
  CREATE TYPE workflow_config_status AS ENUM (
    'DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workflow_instance_status AS ENUM (
    'RUNNING', 'COMPLETED', 'CANCELLED', 'FAILED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workflow_task_status AS ENUM (
    'PENDING', 'CLAIMED', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'REWORK',
    'CANCELLED', 'COMPLETED', 'EXPIRED', 'ESCALATED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workflow_assignment_type AS ENUM (
    'USER', 'ROLE', 'GROUP', 'MANAGER', 'RESOURCE_OWNER', 'DYNAMIC'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workflow_approval_mode AS ENUM (
    'SINGLE', 'ALL', 'ANY', 'N_OF_M'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS workflow_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text,
  resource_type text NOT NULL,
  status workflow_config_status NOT NULL DEFAULT 'DRAFT',
  is_system boolean NOT NULL DEFAULT false,
  cloned_from_id uuid,
  current_version_number integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS workflow_definitions_tenant_code_uidx
  ON workflow_definitions (tenant_id, code);
CREATE INDEX IF NOT EXISTS workflow_definitions_tenant_resource_idx
  ON workflow_definitions (tenant_id, resource_type);
CREATE INDEX IF NOT EXISTS workflow_definitions_tenant_status_idx
  ON workflow_definitions (tenant_id, status);

CREATE TABLE IF NOT EXISTS workflow_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  definition_id uuid NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status workflow_config_status NOT NULL DEFAULT 'DRAFT',
  label text,
  graph jsonb NOT NULL DEFAULT '{}'::jsonb,
  checksum text,
  published_at timestamptz,
  published_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS workflow_versions_def_ver_uidx
  ON workflow_versions (definition_id, version_number);
CREATE INDEX IF NOT EXISTS workflow_versions_tenant_status_idx
  ON workflow_versions (tenant_id, status);

CREATE TABLE IF NOT EXISTS workflow_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  definition_id uuid NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
  resource_type text NOT NULL,
  product_id uuid REFERENCES insurance_products(id) ON DELETE CASCADE,
  lob_id uuid REFERENCES insurance_lobs(id) ON DELETE CASCADE,
  channel_code text,
  priority integer NOT NULL DEFAULT 100,
  effective_from timestamptz,
  effective_to timestamptz,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_assignments_tenant_resource_idx
  ON workflow_assignments (tenant_id, resource_type);
CREATE INDEX IF NOT EXISTS workflow_assignments_def_idx
  ON workflow_assignments (definition_id);

CREATE TABLE IF NOT EXISTS workflow_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  definition_id uuid NOT NULL REFERENCES workflow_definitions(id) ON DELETE RESTRICT,
  workflow_version_id uuid NOT NULL REFERENCES workflow_versions(id) ON DELETE RESTRICT,
  resource_type text NOT NULL,
  resource_id uuid NOT NULL,
  status workflow_instance_status NOT NULL DEFAULT 'RUNNING',
  current_state_code text NOT NULL,
  context_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  version_number integer NOT NULL DEFAULT 1,
  idempotency_key text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS workflow_instances_idempotency_uidx
  ON workflow_instances (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS workflow_instances_tenant_resource_idx
  ON workflow_instances (tenant_id, resource_type, resource_id);
CREATE INDEX IF NOT EXISTS workflow_instances_tenant_status_idx
  ON workflow_instances (tenant_id, status);
CREATE INDEX IF NOT EXISTS workflow_instances_version_idx
  ON workflow_instances (workflow_version_id);

CREATE TABLE IF NOT EXISTS workflow_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  workflow_instance_id uuid NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
  state_code text NOT NULL,
  task_type text NOT NULL DEFAULT 'APPROVAL',
  status workflow_task_status NOT NULL DEFAULT 'PENDING',
  priority integer NOT NULL DEFAULT 100,
  assignment_type workflow_assignment_type NOT NULL DEFAULT 'ROLE',
  assigned_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  assigned_role_id uuid REFERENCES roles(id) ON DELETE SET NULL,
  assigned_role_code text,
  assigned_group_id text,
  claimed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  claimed_at timestamptz,
  parallel_group_key text,
  approval_mode workflow_approval_mode NOT NULL DEFAULT 'SINGLE',
  required_approvals integer NOT NULL DEFAULT 1,
  received_approvals integer NOT NULL DEFAULT 0,
  due_at timestamptz,
  completed_at timestamptz,
  completed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  comment text,
  reason text,
  version_number integer NOT NULL DEFAULT 1,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_tasks_tenant_status_idx
  ON workflow_tasks (tenant_id, status);
CREATE INDEX IF NOT EXISTS workflow_tasks_instance_idx
  ON workflow_tasks (workflow_instance_id);
CREATE INDEX IF NOT EXISTS workflow_tasks_assignee_idx
  ON workflow_tasks (tenant_id, assigned_user_id);
CREATE INDEX IF NOT EXISTS workflow_tasks_role_idx
  ON workflow_tasks (tenant_id, assigned_role_code);
CREATE INDEX IF NOT EXISTS workflow_tasks_due_idx
  ON workflow_tasks (tenant_id, due_at);

CREATE TABLE IF NOT EXISTS workflow_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  workflow_instance_id uuid NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
  from_state text,
  to_state text,
  transition_code text,
  event_type text NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  comment text,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_history_instance_idx
  ON workflow_history (workflow_instance_id);
CREATE INDEX IF NOT EXISTS workflow_history_tenant_idx
  ON workflow_history (tenant_id, created_at);

CREATE TABLE IF NOT EXISTS workflow_task_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES workflow_tasks(id) ON DELETE CASCADE,
  workflow_instance_id uuid NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  from_status text,
  to_status text,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  comment text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_task_history_task_idx
  ON workflow_task_history (task_id);
CREATE INDEX IF NOT EXISTS workflow_task_history_instance_idx
  ON workflow_task_history (workflow_instance_id);

CREATE TABLE IF NOT EXISTS workflow_delegations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES workflow_tasks(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  to_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  reason text,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workflow_delegations_task_idx
  ON workflow_delegations (task_id);
CREATE INDEX IF NOT EXISTS workflow_delegations_to_user_idx
  ON workflow_delegations (tenant_id, to_user_id);

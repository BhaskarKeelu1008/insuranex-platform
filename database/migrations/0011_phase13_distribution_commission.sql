-- Phase 13 — Distribution, Producer & Commission Engine
-- Extension points only for renewal / portal / WhatsApp / bank commission payments.

CREATE TYPE "public"."producer_type" AS ENUM('INDIVIDUAL_AGENT', 'AGENCY', 'BROKER', 'CORPORATE_AGENT', 'PARTNER');--> statement-breakpoint
CREATE TYPE "public"."producer_status" AS ENUM('DRAFT', 'ACTIVE', 'SUSPENDED', 'TERMINATED');--> statement-breakpoint
CREATE TYPE "public"."producer_license_status" AS ENUM('ACTIVE', 'EXPIRED', 'REVOKED', 'PENDING');--> statement-breakpoint
CREATE TYPE "public"."appointment_status" AS ENUM('ACTIVE', 'EXPIRED', 'TERMINATED', 'PENDING');--> statement-breakpoint
CREATE TYPE "public"."eligibility_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."commission_rule_status" AS ENUM('DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED');--> statement-breakpoint
CREATE TYPE "public"."commission_basis" AS ENUM('GROSS_PREMIUM', 'NET_PREMIUM', 'PREMIUM_AFTER_DISCOUNT', 'PREMIUM_AFTER_TAX', 'FIXED_AMOUNT');--> statement-breakpoint
CREATE TYPE "public"."commission_transaction_type" AS ENUM('EARNED', 'ADJUSTMENT', 'REVERSAL', 'REFUND');--> statement-breakpoint
CREATE TYPE "public"."commission_payable_status" AS ENUM('CALCULATED', 'APPROVED', 'PAYABLE', 'PAID', 'REVERSED');--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "distribution_channels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_key" text,
  "status" text DEFAULT 'ACTIVE' NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "distribution_channels_tenant_code_uidx" ON "distribution_channels" ("tenant_id","code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "distribution_channels_tenant_status_idx" ON "distribution_channels" ("tenant_id","status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "producers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_code" text NOT NULL,
  "producer_type" "producer_type" NOT NULL,
  "name" text NOT NULL,
  "legal_name" text,
  "status" "producer_status" DEFAULT 'DRAFT' NOT NULL,
  "channel_id" uuid REFERENCES "distribution_channels"("id") ON DELETE set null,
  "parent_producer_id" uuid,
  "email" text,
  "phone" text,
  "external_reference" text,
  "effective_from" timestamp with time zone DEFAULT now() NOT NULL,
  "effective_to" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "producers" ADD CONSTRAINT "producers_parent_fk" FOREIGN KEY ("parent_producer_id") REFERENCES "producers"("id") ON DELETE set null;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "producers_tenant_code_uidx" ON "producers" ("tenant_id","producer_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producers_tenant_status_idx" ON "producers" ("tenant_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producers_tenant_parent_idx" ON "producers" ("tenant_id","parent_producer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producers_tenant_channel_idx" ON "producers" ("tenant_id","channel_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "producer_users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role_label" text,
  "status" text DEFAULT 'ACTIVE' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "producer_users_tenant_producer_user_uidx" ON "producer_users" ("tenant_id","producer_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producer_users_tenant_user_idx" ON "producer_users" ("tenant_id","user_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "producer_appointments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE cascade,
  "lob_id" uuid REFERENCES "insurance_lobs"("id") ON DELETE set null,
  "product_id" uuid REFERENCES "insurance_products"("id") ON DELETE set null,
  "status" "appointment_status" DEFAULT 'ACTIVE' NOT NULL,
  "effective_from" timestamp with time zone NOT NULL,
  "effective_to" timestamp with time zone,
  "reference" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producer_appointments_tenant_producer_idx" ON "producer_appointments" ("tenant_id","producer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producer_appointments_tenant_status_idx" ON "producer_appointments" ("tenant_id","status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "producer_licenses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE cascade,
  "license_number" text NOT NULL,
  "license_type" text NOT NULL,
  "issuing_authority" text,
  "issue_date" timestamp with time zone,
  "expiry_date" timestamp with time zone,
  "status" "producer_license_status" DEFAULT 'ACTIVE' NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producer_licenses_tenant_producer_idx" ON "producer_licenses" ("tenant_id","producer_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "producer_licenses_tenant_number_uidx" ON "producer_licenses" ("tenant_id","producer_id","license_number");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "producer_product_eligibility" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE cascade,
  "lob_id" uuid REFERENCES "insurance_lobs"("id") ON DELETE set null,
  "product_id" uuid REFERENCES "insurance_products"("id") ON DELETE set null,
  "channel_id" uuid REFERENCES "distribution_channels"("id") ON DELETE set null,
  "status" "eligibility_status" DEFAULT 'ACTIVE' NOT NULL,
  "effective_from" timestamp with time zone DEFAULT now() NOT NULL,
  "effective_to" timestamp with time zone,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producer_eligibility_tenant_producer_idx" ON "producer_product_eligibility" ("tenant_id","producer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "producer_eligibility_tenant_product_idx" ON "producer_product_eligibility" ("tenant_id","product_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "status" "commission_rule_status" DEFAULT 'DRAFT' NOT NULL,
  "current_version_number" integer DEFAULT 0 NOT NULL,
  "description" text,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commission_rules_tenant_code_uidx" ON "commission_rules" ("tenant_id","code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_rules_tenant_status_idx" ON "commission_rules" ("tenant_id","status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_rule_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "rule_id" uuid NOT NULL REFERENCES "commission_rules"("id") ON DELETE cascade,
  "version_number" integer NOT NULL,
  "status" "commission_rule_status" DEFAULT 'DRAFT' NOT NULL,
  "effective_from" timestamp with time zone NOT NULL,
  "effective_to" timestamp with time zone,
  "definition" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "checksum" text,
  "published_at" timestamp with time zone,
  "published_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commission_rule_versions_rule_version_uidx" ON "commission_rule_versions" ("rule_id","version_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_rule_versions_tenant_status_idx" ON "commission_rule_versions" ("tenant_id","status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_tiers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "rule_version_id" uuid NOT NULL REFERENCES "commission_rule_versions"("id") ON DELETE cascade,
  "sequence" integer DEFAULT 1 NOT NULL,
  "min_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
  "max_amount" numeric(20, 6),
  "rate" numeric(12, 8),
  "fixed_amount" numeric(20, 6)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_tiers_version_idx" ON "commission_tiers" ("rule_version_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_splits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "rule_version_id" uuid NOT NULL REFERENCES "commission_rule_versions"("id") ON DELETE cascade,
  "producer_role" text DEFAULT 'PRIMARY' NOT NULL,
  "share_rate" numeric(12, 8) NOT NULL,
  "sequence" integer DEFAULT 1 NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_splits_version_idx" ON "commission_splits" ("rule_version_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "transaction_type" "commission_transaction_type" NOT NULL,
  "policy_id" uuid NOT NULL REFERENCES "policies"("id") ON DELETE restrict,
  "policy_version_id" uuid REFERENCES "policy_versions"("id") ON DELETE set null,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE restrict,
  "commission_rule_version_id" uuid REFERENCES "commission_rule_versions"("id") ON DELETE set null,
  "currency_code" text NOT NULL,
  "basis" text NOT NULL,
  "basis_amount" numeric(20, 6) NOT NULL,
  "rate" numeric(12, 8),
  "commission_amount" numeric(20, 6) NOT NULL,
  "status" "commission_payable_status" DEFAULT 'CALCULATED' NOT NULL,
  "idempotency_key" text NOT NULL,
  "source_event" text NOT NULL,
  "calculation_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "producer_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "reversed_transaction_id" uuid,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commission_transactions_idempotency_uidx" ON "commission_transactions" ("tenant_id","idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_transactions_tenant_policy_idx" ON "commission_transactions" ("tenant_id","policy_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_transactions_tenant_producer_idx" ON "commission_transactions" ("tenant_id","producer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_transactions_tenant_status_idx" ON "commission_transactions" ("tenant_id","status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_transaction_components" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "transaction_id" uuid NOT NULL REFERENCES "commission_transactions"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE restrict,
  "component_type" text DEFAULT 'SHARE' NOT NULL,
  "share_rate" numeric(12, 8),
  "amount" numeric(20, 6) NOT NULL,
  "currency_code" text NOT NULL,
  "sequence" integer DEFAULT 1 NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_tx_components_tx_idx" ON "commission_transaction_components" ("transaction_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_tx_components_producer_idx" ON "commission_transaction_components" ("tenant_id","producer_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_statements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE restrict,
  "period_code" text NOT NULL,
  "period_start" timestamp with time zone NOT NULL,
  "period_end" timestamp with time zone NOT NULL,
  "currency_code" text NOT NULL,
  "total_earned" numeric(20, 6) DEFAULT '0' NOT NULL,
  "total_adjustments" numeric(20, 6) DEFAULT '0' NOT NULL,
  "total_reversals" numeric(20, 6) DEFAULT '0' NOT NULL,
  "net_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
  "status" text DEFAULT 'DRAFT' NOT NULL,
  "line_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commission_statements_tenant_producer_period_uidx" ON "commission_statements" ("tenant_id","producer_id","period_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_statements_tenant_period_idx" ON "commission_statements" ("tenant_id","period_code");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commission_payables" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "producer_id" uuid NOT NULL REFERENCES "producers"("id") ON DELETE restrict,
  "transaction_id" uuid NOT NULL REFERENCES "commission_transactions"("id") ON DELETE restrict,
  "currency_code" text NOT NULL,
  "amount" numeric(20, 6) NOT NULL,
  "paid_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
  "outstanding_amount" numeric(20, 6) NOT NULL,
  "status" "commission_payable_status" DEFAULT 'CALCULATED' NOT NULL,
  "due_date" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commission_payables_tenant_tx_uidx" ON "commission_payables" ("tenant_id","transaction_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_payables_tenant_producer_idx" ON "commission_payables" ("tenant_id","producer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_payables_tenant_status_idx" ON "commission_payables" ("tenant_id","status");--> statement-breakpoint

ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "producer_id" uuid;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "servicing_producer_id" uuid;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "distribution_channel_code" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "quotes_tenant_producer_idx" ON "quotes" ("tenant_id","producer_id");--> statement-breakpoint

ALTER TABLE "policies" ADD COLUMN IF NOT EXISTS "producer_id" uuid;--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN IF NOT EXISTS "servicing_producer_id" uuid;--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN IF NOT EXISTS "distribution_channel_code" text;--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN IF NOT EXISTS "producer_code" text;--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN IF NOT EXISTS "producer_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "policies_tenant_producer_idx" ON "policies" ("tenant_id","producer_id");

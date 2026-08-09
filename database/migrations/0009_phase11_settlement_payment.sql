-- Phase 11: Claims Settlement + Payment Engine (no GL)
ALTER TABLE "claims" ADD COLUMN "assessed_amount" numeric(20, 6);--> statement-breakpoint
ALTER TABLE "claims" ADD COLUMN "approved_settlement_amount" numeric(20, 6);--> statement-breakpoint
ALTER TABLE "claims" ADD COLUMN "paid_amount" numeric(20, 6) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "claim_assessments" ADD COLUMN "assessed_amount" numeric(20, 6);--> statement-breakpoint
ALTER TABLE "claim_assessments" ADD COLUMN "assessment_date" timestamp with time zone;--> statement-breakpoint
CREATE TYPE "public"."settlement_status" AS ENUM('DRAFT', 'CALCULATED', 'REVIEW', 'APPROVAL_PENDING', 'APPROVED', 'REJECTED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('REQUESTED', 'APPROVAL_PENDING', 'APPROVED', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."recovery_status" AS ENUM('EXPECTED', 'PARTIAL', 'RECOVERED', 'WRITTEN_OFF', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."salvage_status" AS ENUM('ESTIMATED', 'REALIZED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "payment_number_sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"prefix" text DEFAULT 'PAY' NOT NULL,
	"include_year" boolean DEFAULT true NOT NULL,
	"padding" integer DEFAULT 6 NOT NULL,
	"last_sequence" integer DEFAULT 0 NOT NULL,
	"year_key" integer,
	"channel_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "settlement_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "settlement_status" DEFAULT 'DRAFT' NOT NULL,
	"currency_code" text NOT NULL,
	"claimed_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"assessed_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"cover_limit" numeric(20, 6),
	"sublimit" numeric(20, 6),
	"sum_insured" numeric(20, 6),
	"deductible_amount" numeric(20, 6),
	"excess_amount" numeric(20, 6),
	"depreciation_amount" numeric(20, 6),
	"recovery_amount" numeric(20, 6),
	"salvage_amount" numeric(20, 6),
	"approved_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"paid_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"outstanding_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"payment_lock_version" integer DEFAULT 1 NOT NULL,
	"reason" text,
	"config_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"input_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"calculation_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reinsurance_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reinsurance_allocation_id" uuid,
	"gross_settlement" numeric(20, 6),
	"retention_share" numeric(20, 6),
	"ceded_share" numeric(20, 6),
	"created_by" uuid,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "settlement_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"settlement_version_id" uuid NOT NULL,
	"component_code" text NOT NULL,
	"sequence" integer DEFAULT 1 NOT NULL,
	"input_amount" numeric(20, 6),
	"output_amount" numeric(20, 6),
	"applied" boolean DEFAULT true NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "settlement_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"settlement_version_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "claim_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"settlement_version_id" uuid NOT NULL,
	"payment_number" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" "payment_status" DEFAULT 'REQUESTED' NOT NULL,
	"currency_code" text NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"payee_ref" text,
	"failure_reason" text,
	"requested_by" uuid,
	"approved_by" uuid,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"payment_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"message" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "claim_recoveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"recovery_type" text DEFAULT 'THIRD_PARTY' NOT NULL,
	"expected_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"recovered_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"currency_code" text NOT NULL,
	"status" "recovery_status" DEFAULT 'EXPECTED' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "claim_salvage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"estimated_value" numeric(20, 6) DEFAULT '0' NOT NULL,
	"realized_value" numeric(20, 6),
	"currency_code" text NOT NULL,
	"status" "salvage_status" DEFAULT 'ESTIMATED' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "claim_financial_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"settlement_version_id" uuid,
	"payment_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "payment_number_sequences" ADD CONSTRAINT "payment_number_sequences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_versions" ADD CONSTRAINT "settlement_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_versions" ADD CONSTRAINT "settlement_versions_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_versions" ADD CONSTRAINT "settlement_versions_reinsurance_allocation_id_reinsurance_allocations_id_fk" FOREIGN KEY ("reinsurance_allocation_id") REFERENCES "public"."reinsurance_allocations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_versions" ADD CONSTRAINT "settlement_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_versions" ADD CONSTRAINT "settlement_versions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_components" ADD CONSTRAINT "settlement_components_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_components" ADD CONSTRAINT "settlement_components_settlement_version_id_settlement_versions_id_fk" FOREIGN KEY ("settlement_version_id") REFERENCES "public"."settlement_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_approvals" ADD CONSTRAINT "settlement_approvals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_approvals" ADD CONSTRAINT "settlement_approvals_settlement_version_id_settlement_versions_id_fk" FOREIGN KEY ("settlement_version_id") REFERENCES "public"."settlement_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_approvals" ADD CONSTRAINT "settlement_approvals_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_approvals" ADD CONSTRAINT "settlement_approvals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_payments" ADD CONSTRAINT "claim_payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_payments" ADD CONSTRAINT "claim_payments_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_payments" ADD CONSTRAINT "claim_payments_settlement_version_id_settlement_versions_id_fk" FOREIGN KEY ("settlement_version_id") REFERENCES "public"."settlement_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_payments" ADD CONSTRAINT "claim_payments_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_payments" ADD CONSTRAINT "claim_payments_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_payment_id_claim_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."claim_payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_recoveries" ADD CONSTRAINT "claim_recoveries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_recoveries" ADD CONSTRAINT "claim_recoveries_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_recoveries" ADD CONSTRAINT "claim_recoveries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_salvage" ADD CONSTRAINT "claim_salvage_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_salvage" ADD CONSTRAINT "claim_salvage_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_salvage" ADD CONSTRAINT "claim_salvage_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_financial_events" ADD CONSTRAINT "claim_financial_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_financial_events" ADD CONSTRAINT "claim_financial_events_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_financial_events" ADD CONSTRAINT "claim_financial_events_settlement_version_id_settlement_versions_id_fk" FOREIGN KEY ("settlement_version_id") REFERENCES "public"."settlement_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_financial_events" ADD CONSTRAINT "claim_financial_events_payment_id_claim_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."claim_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_financial_events" ADD CONSTRAINT "claim_financial_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_number_sequences_tenant_uidx" ON "payment_number_sequences" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "settlement_versions_claim_ver_uidx" ON "settlement_versions" USING btree ("claim_id","version_number");--> statement-breakpoint
CREATE INDEX "settlement_versions_claim_idx" ON "settlement_versions" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "settlement_versions_tenant_status_idx" ON "settlement_versions" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "settlement_components_version_idx" ON "settlement_components" USING btree ("settlement_version_id");--> statement-breakpoint
CREATE INDEX "settlement_approvals_settlement_idx" ON "settlement_approvals" USING btree ("settlement_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "claim_payments_tenant_number_uidx" ON "claim_payments" USING btree ("tenant_id","payment_number");--> statement-breakpoint
CREATE UNIQUE INDEX "claim_payments_idempotency_uidx" ON "claim_payments" USING btree ("tenant_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "claim_payments_claim_idx" ON "claim_payments" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "claim_payments_settlement_idx" ON "claim_payments" USING btree ("settlement_version_id");--> statement-breakpoint
CREATE INDEX "payment_events_payment_idx" ON "payment_events" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "claim_recoveries_claim_idx" ON "claim_recoveries" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "claim_salvage_claim_idx" ON "claim_salvage" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "claim_financial_events_claim_idx" ON "claim_financial_events" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "claim_financial_events_type_idx" ON "claim_financial_events" USING btree ("tenant_id","event_type");

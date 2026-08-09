CREATE TYPE "public"."reinsurance_treaty_type" AS ENUM('QUOTA_SHARE', 'SURPLUS', 'EXCESS_OF_LOSS', 'FACULTATIVE');--> statement-breakpoint
CREATE TYPE "public"."reinsurance_transaction_type" AS ENUM('ALLOCATION', 'REALLOCATION', 'REVERSAL', 'ADJUSTMENT');--> statement-breakpoint
CREATE TYPE "public"."reinsurance_allocation_status" AS ENUM('CALCULATED', 'ACTIVE', 'SUPERSEDED', 'REVERSED');--> statement-breakpoint
CREATE TYPE "public"."reinsurance_participant_role" AS ENUM('COMPANY', 'REINSURER', 'BROKER');--> statement-breakpoint
CREATE TABLE "reinsurers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"legal_name" text,
	"country_code" text,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"contact_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_brokers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"underwriting_year" integer NOT NULL,
	"currency_code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_treaties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"treaty_type" "reinsurance_treaty_type" NOT NULL,
	"currency_code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"current_version_number" integer DEFAULT 0 NOT NULL,
	"applicable_lobs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"applicable_products" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"applicable_covers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_treaty_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"treaty_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "config_status" DEFAULT 'DRAFT' NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"company_retention_rate" numeric(20, 10),
	"ceded_rate" numeric(20, 10),
	"retention_amount" numeric(20, 6),
	"capacity_lines" numeric(20, 6),
	"layer_limit" numeric(20, 6),
	"attachment_point" numeric(20, 6),
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checksum" text,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_treaty_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"treaty_version_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"sequence" integer DEFAULT 0 NOT NULL,
	"attachment_point" numeric(20, 6),
	"layer_limit" numeric(20, 6),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"treaty_version_id" uuid NOT NULL,
	"role" "reinsurance_participant_role" NOT NULL,
	"reinsurer_id" uuid,
	"broker_id" uuid,
	"share_rate" numeric(20, 10) NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"transaction_type" "reinsurance_transaction_type" DEFAULT 'ALLOCATION' NOT NULL,
	"execution_key" text NOT NULL,
	"status" text DEFAULT 'EXECUTED' NOT NULL,
	"currency_code" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"policy_risk_id" uuid,
	"treaty_id" uuid,
	"treaty_version_id" uuid,
	"status" "reinsurance_allocation_status" DEFAULT 'ACTIVE' NOT NULL,
	"allocation_key" text NOT NULL,
	"currency_code" text NOT NULL,
	"gross_sum_insured" numeric(20, 6) NOT NULL,
	"gross_premium" numeric(20, 6) NOT NULL,
	"retention_sum_insured" numeric(20, 6) NOT NULL,
	"retention_premium" numeric(20, 6) NOT NULL,
	"ceded_sum_insured" numeric(20, 6) NOT NULL,
	"ceded_premium" numeric(20, 6) NOT NULL,
	"ceded_rate" numeric(20, 10),
	"retention_rate" numeric(20, 10),
	"cover_code" text,
	"snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"calculation_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_allocation_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"role" "reinsurance_participant_role" NOT NULL,
	"reinsurer_id" uuid,
	"broker_id" uuid,
	"participant_code" text NOT NULL,
	"share_rate" numeric(20, 10) NOT NULL,
	"sum_insured" numeric(20, 6) NOT NULL,
	"premium" numeric(20, 6) NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "reinsurance_fx_references" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"source_currency" text NOT NULL,
	"target_currency" text NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"rate_date" timestamp with time zone NOT NULL,
	"rounding_mode" text DEFAULT 'HALF_UP' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "reinsurers" ADD CONSTRAINT "reinsurers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_brokers" ADD CONSTRAINT "reinsurance_brokers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_programs" ADD CONSTRAINT "reinsurance_programs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_programs" ADD CONSTRAINT "reinsurance_programs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_programs" ADD CONSTRAINT "reinsurance_programs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaties" ADD CONSTRAINT "reinsurance_treaties_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaties" ADD CONSTRAINT "reinsurance_treaties_program_id_reinsurance_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."reinsurance_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaties" ADD CONSTRAINT "reinsurance_treaties_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaties" ADD CONSTRAINT "reinsurance_treaties_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_versions" ADD CONSTRAINT "reinsurance_treaty_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_versions" ADD CONSTRAINT "reinsurance_treaty_versions_treaty_id_reinsurance_treaties_id_fk" FOREIGN KEY ("treaty_id") REFERENCES "public"."reinsurance_treaties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_versions" ADD CONSTRAINT "reinsurance_treaty_versions_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_versions" ADD CONSTRAINT "reinsurance_treaty_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_versions" ADD CONSTRAINT "reinsurance_treaty_versions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_sections" ADD CONSTRAINT "reinsurance_treaty_sections_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_treaty_sections" ADD CONSTRAINT "reinsurance_treaty_sections_treaty_version_id_reinsurance_treaty_versions_id_fk" FOREIGN KEY ("treaty_version_id") REFERENCES "public"."reinsurance_treaty_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_participants" ADD CONSTRAINT "reinsurance_participants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_participants" ADD CONSTRAINT "reinsurance_participants_treaty_version_id_reinsurance_treaty_versions_id_fk" FOREIGN KEY ("treaty_version_id") REFERENCES "public"."reinsurance_treaty_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_participants" ADD CONSTRAINT "reinsurance_participants_reinsurer_id_reinsurers_id_fk" FOREIGN KEY ("reinsurer_id") REFERENCES "public"."reinsurers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_participants" ADD CONSTRAINT "reinsurance_participants_broker_id_reinsurance_brokers_id_fk" FOREIGN KEY ("broker_id") REFERENCES "public"."reinsurance_brokers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_transactions" ADD CONSTRAINT "reinsurance_transactions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_transactions" ADD CONSTRAINT "reinsurance_transactions_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_transactions" ADD CONSTRAINT "reinsurance_transactions_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_transactions" ADD CONSTRAINT "reinsurance_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_transaction_id_reinsurance_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."reinsurance_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_policy_risk_id_policy_risks_id_fk" FOREIGN KEY ("policy_risk_id") REFERENCES "public"."policy_risks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_treaty_id_reinsurance_treaties_id_fk" FOREIGN KEY ("treaty_id") REFERENCES "public"."reinsurance_treaties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocations" ADD CONSTRAINT "reinsurance_allocations_treaty_version_id_reinsurance_treaty_versions_id_fk" FOREIGN KEY ("treaty_version_id") REFERENCES "public"."reinsurance_treaty_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocation_components" ADD CONSTRAINT "reinsurance_allocation_components_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocation_components" ADD CONSTRAINT "reinsurance_allocation_components_allocation_id_reinsurance_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."reinsurance_allocations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocation_components" ADD CONSTRAINT "reinsurance_allocation_components_reinsurer_id_reinsurers_id_fk" FOREIGN KEY ("reinsurer_id") REFERENCES "public"."reinsurers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_allocation_components" ADD CONSTRAINT "reinsurance_allocation_components_broker_id_reinsurance_brokers_id_fk" FOREIGN KEY ("broker_id") REFERENCES "public"."reinsurance_brokers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reinsurance_fx_references" ADD CONSTRAINT "reinsurance_fx_references_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurers_tenant_code_uidx" ON "reinsurers" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "reinsurers_tenant_status_idx" ON "reinsurers" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurance_brokers_tenant_code_uidx" ON "reinsurance_brokers" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurance_programs_tenant_code_uidx" ON "reinsurance_programs" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "reinsurance_programs_year_idx" ON "reinsurance_programs" USING btree ("tenant_id","underwriting_year");--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurance_treaties_tenant_code_uidx" ON "reinsurance_treaties" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "reinsurance_treaties_program_idx" ON "reinsurance_treaties" USING btree ("program_id");--> statement-breakpoint
CREATE INDEX "reinsurance_treaties_type_idx" ON "reinsurance_treaties" USING btree ("treaty_type");--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurance_treaty_versions_uidx" ON "reinsurance_treaty_versions" USING btree ("treaty_id","version_number");--> statement-breakpoint
CREATE INDEX "reinsurance_treaty_versions_status_idx" ON "reinsurance_treaty_versions" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "reinsurance_treaty_versions_effective_idx" ON "reinsurance_treaty_versions" USING btree ("effective_from","effective_to");--> statement-breakpoint
CREATE INDEX "reinsurance_treaty_sections_version_idx" ON "reinsurance_treaty_sections" USING btree ("treaty_version_id");--> statement-breakpoint
CREATE INDEX "reinsurance_participants_version_idx" ON "reinsurance_participants" USING btree ("treaty_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurance_transactions_execution_uidx" ON "reinsurance_transactions" USING btree ("tenant_id","execution_key");--> statement-breakpoint
CREATE INDEX "reinsurance_transactions_policy_idx" ON "reinsurance_transactions" USING btree ("policy_id","policy_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reinsurance_allocations_key_uidx" ON "reinsurance_allocations" USING btree ("tenant_id","allocation_key");--> statement-breakpoint
CREATE INDEX "reinsurance_allocations_policy_idx" ON "reinsurance_allocations" USING btree ("policy_id","policy_version_id");--> statement-breakpoint
CREATE INDEX "reinsurance_allocation_components_alloc_idx" ON "reinsurance_allocation_components" USING btree ("allocation_id");--> statement-breakpoint
CREATE INDEX "reinsurance_fx_tenant_pair_idx" ON "reinsurance_fx_references" USING btree ("tenant_id","source_currency","target_currency");

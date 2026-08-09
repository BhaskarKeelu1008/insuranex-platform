-- Phase 12: Finance / Accounting / General Ledger (no bank / reconciliation / full tax)
CREATE TYPE "public"."account_type" AS ENUM('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');--> statement-breakpoint
CREATE TYPE "public"."accounting_period_status" AS ENUM('OPEN', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."journal_status" AS ENUM('DRAFT', 'VALIDATED', 'POSTED', 'REVERSED');--> statement-breakpoint
CREATE TYPE "public"."accounting_rule_status" AS ENUM('DRAFT', 'PUBLISHED', 'RETIRED');--> statement-breakpoint
CREATE TYPE "public"."receivable_status" AS ENUM('OPEN', 'PARTIAL', 'PAID', 'WRITTEN_OFF', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."payable_status" AS ENUM('OPEN', 'PARTIAL', 'PAID', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "journal_number_sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"prefix" text DEFAULT 'JRN' NOT NULL,
	"include_year" boolean DEFAULT true NOT NULL,
	"padding" integer DEFAULT 6 NOT NULL,
	"last_sequence" integer DEFAULT 0 NOT NULL,
	"year_key" integer,
	"channel_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "chart_of_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"account_code" text NOT NULL,
	"name_key" text NOT NULL,
	"name" text NOT NULL,
	"account_type" "account_type" NOT NULL,
	"parent_account_id" uuid,
	"currency_code" text,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" timestamp with time zone,
	"effective_to" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "accounting_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"period_code" text NOT NULL,
	"name" text NOT NULL,
	"starts_on" timestamp with time zone NOT NULL,
	"ends_on" timestamp with time zone NOT NULL,
	"status" "accounting_period_status" DEFAULT 'OPEN' NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "accounting_dimensions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "accounting_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"event_type" text NOT NULL,
	"status" "accounting_rule_status" DEFAULT 'DRAFT' NOT NULL,
	"current_version_number" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "accounting_rule_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "accounting_rule_status" DEFAULT 'DRAFT' NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"definition" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "financial_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"source_module" text NOT NULL,
	"source_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"transaction_date" timestamp with time zone NOT NULL,
	"currency_code" text NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"processing_status" text DEFAULT 'PENDING' NOT NULL,
	"journal_id" uuid,
	"error_code" text,
	"error_message" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);--> statement-breakpoint
CREATE TABLE "journals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"journal_number" text NOT NULL,
	"accounting_period_id" uuid NOT NULL,
	"financial_event_id" uuid,
	"accounting_rule_version_id" uuid,
	"journal_date" timestamp with time zone NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"currency_code" text NOT NULL,
	"status" "journal_status" DEFAULT 'DRAFT' NOT NULL,
	"description" text,
	"total_debit" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_credit" numeric(20, 6) DEFAULT '0' NOT NULL,
	"accounting_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"posted_at" timestamp with time zone,
	"posted_by" uuid,
	"reversed_by_journal_id" uuid,
	"reverses_journal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "journal_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"journal_id" uuid NOT NULL,
	"line_number" integer NOT NULL,
	"account_id" uuid NOT NULL,
	"account_code" text NOT NULL,
	"description" text,
	"debit_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"credit_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"currency_code" text NOT NULL,
	"dimensions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "journal_reversals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"original_journal_id" uuid NOT NULL,
	"reversal_journal_id" uuid NOT NULL,
	"reason" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "exchange_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"source_currency" text NOT NULL,
	"target_currency" text NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"rate_date" timestamp with time zone NOT NULL,
	"source" text DEFAULT 'MANUAL' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "tax_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"tax_account_code" text,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "fee_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"income_account_code" text,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "receivables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"counterparty_ref" text,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"currency_code" text NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"paid_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"outstanding_amount" numeric(20, 6) NOT NULL,
	"due_date" timestamp with time zone,
	"status" "receivable_status" DEFAULT 'OPEN' NOT NULL,
	"journal_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "payables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"counterparty_ref" text,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"currency_code" text NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"paid_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"outstanding_amount" numeric(20, 6) NOT NULL,
	"due_date" timestamp with time zone,
	"status" "payable_status" DEFAULT 'OPEN' NOT NULL,
	"journal_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "journal_number_sequences" ADD CONSTRAINT "journal_number_sequences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_periods" ADD CONSTRAINT "accounting_periods_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_periods" ADD CONSTRAINT "accounting_periods_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_dimensions" ADD CONSTRAINT "accounting_dimensions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_rules" ADD CONSTRAINT "accounting_rules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_rules" ADD CONSTRAINT "accounting_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_rule_versions" ADD CONSTRAINT "accounting_rule_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_rule_versions" ADD CONSTRAINT "accounting_rule_versions_rule_id_accounting_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."accounting_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_rule_versions" ADD CONSTRAINT "accounting_rule_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_events" ADD CONSTRAINT "financial_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_events" ADD CONSTRAINT "financial_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journals" ADD CONSTRAINT "journals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journals" ADD CONSTRAINT "journals_accounting_period_id_accounting_periods_id_fk" FOREIGN KEY ("accounting_period_id") REFERENCES "public"."accounting_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journals" ADD CONSTRAINT "journals_financial_event_id_financial_events_id_fk" FOREIGN KEY ("financial_event_id") REFERENCES "public"."financial_events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journals" ADD CONSTRAINT "journals_accounting_rule_version_id_accounting_rule_versions_id_fk" FOREIGN KEY ("accounting_rule_version_id") REFERENCES "public"."accounting_rule_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journals" ADD CONSTRAINT "journals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journals" ADD CONSTRAINT "journals_posted_by_users_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_reversals" ADD CONSTRAINT "journal_reversals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_reversals" ADD CONSTRAINT "journal_reversals_original_journal_id_journals_id_fk" FOREIGN KEY ("original_journal_id") REFERENCES "public"."journals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_reversals" ADD CONSTRAINT "journal_reversals_reversal_journal_id_journals_id_fk" FOREIGN KEY ("reversal_journal_id") REFERENCES "public"."journals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_reversals" ADD CONSTRAINT "journal_reversals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_codes" ADD CONSTRAINT "tax_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_codes" ADD CONSTRAINT "fee_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payables" ADD CONSTRAINT "payables_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payables" ADD CONSTRAINT "payables_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "journal_number_sequences_tenant_uidx" ON "journal_number_sequences" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chart_of_accounts_tenant_code_uidx" ON "chart_of_accounts" USING btree ("tenant_id","account_code");--> statement-breakpoint
CREATE INDEX "chart_of_accounts_tenant_type_idx" ON "chart_of_accounts" USING btree ("tenant_id","account_type");--> statement-breakpoint
CREATE UNIQUE INDEX "accounting_periods_tenant_code_uidx" ON "accounting_periods" USING btree ("tenant_id","period_code");--> statement-breakpoint
CREATE INDEX "accounting_periods_tenant_status_idx" ON "accounting_periods" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "accounting_dimensions_tenant_code_uidx" ON "accounting_dimensions" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "accounting_rules_tenant_code_uidx" ON "accounting_rules" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "accounting_rules_tenant_event_idx" ON "accounting_rules" USING btree ("tenant_id","event_type");--> statement-breakpoint
CREATE UNIQUE INDEX "accounting_rule_versions_rule_ver_uidx" ON "accounting_rule_versions" USING btree ("rule_id","version_number");--> statement-breakpoint
CREATE INDEX "accounting_rule_versions_tenant_idx" ON "accounting_rule_versions" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "financial_events_idempotency_uidx" ON "financial_events" USING btree ("tenant_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "financial_events_tenant_type_idx" ON "financial_events" USING btree ("tenant_id","event_type");--> statement-breakpoint
CREATE INDEX "financial_events_source_idx" ON "financial_events" USING btree ("tenant_id","source_module","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journals_tenant_number_uidx" ON "journals" USING btree ("tenant_id","journal_number");--> statement-breakpoint
CREATE INDEX "journals_tenant_status_idx" ON "journals" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "journals_period_idx" ON "journals" USING btree ("accounting_period_id");--> statement-breakpoint
CREATE INDEX "journals_source_idx" ON "journals" USING btree ("tenant_id","source_type","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journal_lines_journal_line_uidx" ON "journal_lines" USING btree ("journal_id","line_number");--> statement-breakpoint
CREATE INDEX "journal_lines_account_idx" ON "journal_lines" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journal_reversals_original_uidx" ON "journal_reversals" USING btree ("original_journal_id");--> statement-breakpoint
CREATE INDEX "journal_reversals_tenant_idx" ON "journal_reversals" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "exchange_rates_pair_date_idx" ON "exchange_rates" USING btree ("tenant_id","source_currency","target_currency","rate_date");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_codes_tenant_code_uidx" ON "tax_codes" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "fee_codes_tenant_code_uidx" ON "fee_codes" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "receivables_tenant_status_idx" ON "receivables" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "receivables_source_idx" ON "receivables" USING btree ("tenant_id","source_type","source_id");--> statement-breakpoint
CREATE INDEX "payables_tenant_status_idx" ON "payables" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "payables_source_idx" ON "payables" USING btree ("tenant_id","source_type","source_id");

CREATE TYPE "public"."policy_transaction_kind" AS ENUM('ENDORSEMENT', 'CANCELLATION', 'REINSTATEMENT', 'CORRECTION');--> statement-breakpoint
CREATE TYPE "public"."policy_transaction_status" AS ENUM('DRAFT', 'VALIDATED', 'SUBMITTED', 'APPROVAL_PENDING', 'APPROVED', 'REJECTED', 'EXECUTED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."policy_change_op" AS ENUM('ADD', 'REMOVE', 'REPLACE', 'UPDATE');--> statement-breakpoint
CREATE TABLE "policy_transaction_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"transaction_kind" "policy_transaction_kind" DEFAULT 'ENDORSEMENT' NOT NULL,
	"applicable_lobs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"applicable_products" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allowed_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allowed_sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"requires_approval" boolean DEFAULT false NOT NULL,
	"recalculation_required" boolean DEFAULT false NOT NULL,
	"document_generation_required" boolean DEFAULT true NOT NULL,
	"allow_backdating" boolean DEFAULT false NOT NULL,
	"effective_date_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" timestamp with time zone,
	"effective_to" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"transaction_type_id" uuid,
	"transaction_type_code" text NOT NULL,
	"transaction_kind" "policy_transaction_kind" NOT NULL,
	"status" "policy_transaction_status" DEFAULT 'DRAFT' NOT NULL,
	"base_policy_version_number" integer NOT NULL,
	"resulting_policy_version_id" uuid,
	"resulting_policy_version_number" integer,
	"execution_key" text NOT NULL,
	"effective_date" timestamp with time zone NOT NULL,
	"reason_code" text,
	"reason_text" text,
	"currency_code" text NOT NULL,
	"previous_total_payable" numeric(20, 6) DEFAULT '0' NOT NULL,
	"new_total_payable" numeric(20, 6) DEFAULT '0' NOT NULL,
	"premium_adjustment" numeric(20, 6) DEFAULT '0' NOT NULL,
	"change_set" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"proposed_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"calculation_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rule_result" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"requires_approval" boolean DEFAULT false NOT NULL,
	"executed_at" timestamp with time zone,
	"executed_by" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_transaction_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"field_key" text NOT NULL,
	"op" "policy_change_op" DEFAULT 'UPDATE' NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"section" text DEFAULT 'main' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_transaction_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "policy_transaction_types" ADD CONSTRAINT "policy_transaction_types_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_transaction_type_id_policy_transaction_types_id_fk" FOREIGN KEY ("transaction_type_id") REFERENCES "public"."policy_transaction_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_resulting_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("resulting_policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_executed_by_users_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transactions" ADD CONSTRAINT "policy_transactions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transaction_changes" ADD CONSTRAINT "policy_transaction_changes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transaction_changes" ADD CONSTRAINT "policy_transaction_changes_transaction_id_policy_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."policy_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transaction_approvals" ADD CONSTRAINT "policy_transaction_approvals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transaction_approvals" ADD CONSTRAINT "policy_transaction_approvals_transaction_id_policy_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."policy_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_transaction_approvals" ADD CONSTRAINT "policy_transaction_approvals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "policy_transaction_types_tenant_code_uidx" ON "policy_transaction_types" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "policy_transaction_types_kind_idx" ON "policy_transaction_types" USING btree ("transaction_kind");--> statement-breakpoint
CREATE UNIQUE INDEX "policy_transactions_tenant_execution_key_uidx" ON "policy_transactions" USING btree ("tenant_id","execution_key");--> statement-breakpoint
CREATE INDEX "policy_transactions_policy_idx" ON "policy_transactions" USING btree ("policy_id");--> statement-breakpoint
CREATE INDEX "policy_transactions_tenant_status_idx" ON "policy_transactions" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "policy_transaction_changes_tx_idx" ON "policy_transaction_changes" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "policy_transaction_approvals_tx_idx" ON "policy_transaction_approvals" USING btree ("transaction_id");

CREATE TYPE "public"."quote_status" AS ENUM('DRAFT', 'RATED', 'REFERRED', 'APPROVAL_PENDING', 'APPROVED', 'DECLINED', 'EXPIRED', 'CONVERTED');--> statement-breakpoint
CREATE TYPE "public"."customer_party_type" AS ENUM('INDIVIDUAL', 'ORGANIZATION');--> statement-breakpoint
CREATE TYPE "public"."quote_channel" AS ENUM('AGENT', 'BROKER', 'DIRECT', 'PARTNER');--> statement-breakpoint
CREATE TYPE "public"."quote_premium_component_type" AS ENUM('BASE', 'COVER', 'DISCOUNT', 'SURCHARGE', 'TAX', 'FEE', 'TOTAL');--> statement-breakpoint
CREATE TYPE "public"."business_rule_status" AS ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'RETIRED');--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"party_type" "customer_party_type" DEFAULT 'INDIVIDUAL' NOT NULL,
	"display_name" text NOT NULL,
	"external_ref" text,
	"email" text,
	"phone" text,
	"locale" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_number_sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"prefix" text DEFAULT 'Q' NOT NULL,
	"include_year" boolean DEFAULT true NOT NULL,
	"padding" integer DEFAULT 6 NOT NULL,
	"last_sequence" integer DEFAULT 0 NOT NULL,
	"year_key" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "business_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"scope" text DEFAULT 'QUOTE' NOT NULL,
	"product_code" text,
	"lob_code" text,
	"priority" integer DEFAULT 100 NOT NULL,
	"conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"actions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "business_rule_status" DEFAULT 'ACTIVE' NOT NULL,
	"effective_from" timestamp with time zone,
	"effective_to" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_number" text NOT NULL,
	"customer_id" uuid,
	"customer_display_name" text DEFAULT '' NOT NULL,
	"customer_party_type" "customer_party_type" DEFAULT 'INDIVIDUAL' NOT NULL,
	"lob_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"product_version_id" uuid NOT NULL,
	"sub_class_id" uuid,
	"currency_code" text NOT NULL,
	"status" "quote_status" DEFAULT 'DRAFT' NOT NULL,
	"channel" "quote_channel" DEFAULT 'DIRECT' NOT NULL,
	"quote_date" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_date" timestamp with time zone,
	"expiry_date" timestamp with time zone,
	"total_premium" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_tax" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_fees" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_payable" numeric(20, 6) DEFAULT '0' NOT NULL,
	"current_version_number" integer DEFAULT 1 NOT NULL,
	"config_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by_role" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "quote_status" DEFAULT 'DRAFT' NOT NULL,
	"product_version_id" uuid NOT NULL,
	"input_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"config_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"calculation_trace" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rule_result" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"total_premium" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_tax" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_fees" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_payable" numeric(20, 6) DEFAULT '0' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_risks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"risk_type_code" text NOT NULL,
	"sequence" integer DEFAULT 1 NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"field_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_covers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"cover_code" text NOT NULL,
	"assignment_kind" text DEFAULT 'OPTIONAL' NOT NULL,
	"selected" boolean DEFAULT false NOT NULL,
	"mandatory" boolean DEFAULT false NOT NULL,
	"limit_amount" numeric(20, 6),
	"deductible_amount" numeric(20, 6),
	"excess_amount" numeric(20, 6),
	"sublimit_amount" numeric(20, 6),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_field_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"quote_risk_id" uuid,
	"field_code" text NOT NULL,
	"section" text DEFAULT 'main' NOT NULL,
	"value" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_premium_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"component_type" "quote_premium_component_type" NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"currency_code" text NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_rule_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"rule_code" text NOT NULL,
	"outcome" text NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "quote_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"reason_key" text,
	"reason_text" text,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_number_sequences" ADD CONSTRAINT "quote_number_sequences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_lob_id_insurance_lobs_id_fk" FOREIGN KEY ("lob_id") REFERENCES "public"."insurance_lobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_product_id_insurance_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."insurance_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_product_version_id_configuration_versions_id_fk" FOREIGN KEY ("product_version_id") REFERENCES "public"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_sub_class_id_insurance_sub_classes_id_fk" FOREIGN KEY ("sub_class_id") REFERENCES "public"."insurance_sub_classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_versions" ADD CONSTRAINT "quote_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_versions" ADD CONSTRAINT "quote_versions_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_versions" ADD CONSTRAINT "quote_versions_product_version_id_configuration_versions_id_fk" FOREIGN KEY ("product_version_id") REFERENCES "public"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_versions" ADD CONSTRAINT "quote_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_risks" ADD CONSTRAINT "quote_risks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_risks" ADD CONSTRAINT "quote_risks_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_risks" ADD CONSTRAINT "quote_risks_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_covers" ADD CONSTRAINT "quote_covers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_covers" ADD CONSTRAINT "quote_covers_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_covers" ADD CONSTRAINT "quote_covers_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_field_values" ADD CONSTRAINT "quote_field_values_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_field_values" ADD CONSTRAINT "quote_field_values_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_field_values" ADD CONSTRAINT "quote_field_values_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_field_values" ADD CONSTRAINT "quote_field_values_quote_risk_id_quote_risks_id_fk" FOREIGN KEY ("quote_risk_id") REFERENCES "public"."quote_risks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_premium_components" ADD CONSTRAINT "quote_premium_components_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_premium_components" ADD CONSTRAINT "quote_premium_components_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_premium_components" ADD CONSTRAINT "quote_premium_components_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_rule_results" ADD CONSTRAINT "quote_rule_results_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_rule_results" ADD CONSTRAINT "quote_rule_results_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_rule_results" ADD CONSTRAINT "quote_rule_results_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_approvals" ADD CONSTRAINT "quote_approvals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_approvals" ADD CONSTRAINT "quote_approvals_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_approvals" ADD CONSTRAINT "quote_approvals_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_approvals" ADD CONSTRAINT "quote_approvals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_tenant_idx" ON "customers" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "customers_tenant_external_ref_uidx" ON "customers" USING btree ("tenant_id","external_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_number_sequences_tenant_uidx" ON "quote_number_sequences" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_rules_tenant_code_uidx" ON "business_rules" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "business_rules_tenant_product_idx" ON "business_rules" USING btree ("tenant_id","product_code");--> statement-breakpoint
CREATE UNIQUE INDEX "quotes_tenant_number_uidx" ON "quotes" USING btree ("tenant_id","quote_number");--> statement-breakpoint
CREATE INDEX "quotes_tenant_status_idx" ON "quotes" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "quotes_tenant_product_idx" ON "quotes" USING btree ("tenant_id","product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_versions_quote_number_uidx" ON "quote_versions" USING btree ("quote_id","version_number");--> statement-breakpoint
CREATE INDEX "quote_versions_tenant_idx" ON "quote_versions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "quote_risks_quote_version_idx" ON "quote_risks" USING btree ("quote_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_risks_version_seq_uidx" ON "quote_risks" USING btree ("quote_version_id","sequence");--> statement-breakpoint
CREATE INDEX "quote_covers_quote_version_idx" ON "quote_covers" USING btree ("quote_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_covers_version_code_uidx" ON "quote_covers" USING btree ("quote_version_id","cover_code");--> statement-breakpoint
CREATE INDEX "quote_field_values_version_idx" ON "quote_field_values" USING btree ("quote_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_field_values_version_field_risk_uidx" ON "quote_field_values" USING btree ("quote_version_id","field_code","quote_risk_id");--> statement-breakpoint
CREATE INDEX "quote_premium_components_version_idx" ON "quote_premium_components" USING btree ("quote_version_id");--> statement-breakpoint
CREATE INDEX "quote_rule_results_version_idx" ON "quote_rule_results" USING btree ("quote_version_id");--> statement-breakpoint
CREATE INDEX "quote_approvals_quote_idx" ON "quote_approvals" USING btree ("quote_id");

CREATE TYPE "public"."policy_status" AS ENUM('DRAFT', 'PENDING_ISSUANCE', 'ISSUED', 'ACTIVE', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."policy_party_role" AS ENUM('POLICYHOLDER', 'INSURED', 'BENEFICIARY');--> statement-breakpoint
CREATE TYPE "public"."policy_document_type" AS ENUM('POLICY_SCHEDULE', 'POLICY_CERTIFICATE');--> statement-breakpoint
CREATE TABLE "policy_number_sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"prefix" text DEFAULT 'POL' NOT NULL,
	"include_year" boolean DEFAULT true NOT NULL,
	"padding" integer DEFAULT 6 NOT NULL,
	"last_sequence" integer DEFAULT 0 NOT NULL,
	"year_key" integer,
	"channel_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_number" text NOT NULL,
	"current_version_number" integer DEFAULT 1 NOT NULL,
	"quote_id" uuid NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"issuance_key" text NOT NULL,
	"customer_id" uuid,
	"customer_display_name" text DEFAULT '' NOT NULL,
	"lob_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"product_version_id" uuid NOT NULL,
	"sub_class_id" uuid,
	"currency_code" text NOT NULL,
	"status" "policy_status" DEFAULT 'PENDING_ISSUANCE' NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"issued_at" timestamp with time zone,
	"issued_by" uuid,
	"cancellation_date" timestamp with time zone,
	"total_premium" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_tax" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_fees" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_payable" numeric(20, 6) DEFAULT '0' NOT NULL,
	"snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "policy_status" DEFAULT 'ISSUED' NOT NULL,
	"quote_version_id" uuid NOT NULL,
	"product_version_id" uuid NOT NULL,
	"snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"total_premium" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_tax" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_fees" numeric(20, 6) DEFAULT '0' NOT NULL,
	"total_payable" numeric(20, 6) DEFAULT '0' NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"issued_at" timestamp with time zone,
	"issued_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_parties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"customer_id" uuid,
	"role" "policy_party_role" DEFAULT 'POLICYHOLDER' NOT NULL,
	"display_name" text NOT NULL,
	"party_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_risks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"risk_type_code" text NOT NULL,
	"risk_reference" text DEFAULT '' NOT NULL,
	"sequence" integer DEFAULT 1 NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"field_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"risk_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_covers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"policy_risk_id" uuid,
	"cover_code" text NOT NULL,
	"assignment_kind" text DEFAULT 'OPTIONAL' NOT NULL,
	"selected" boolean DEFAULT true NOT NULL,
	"mandatory" boolean DEFAULT false NOT NULL,
	"limit_amount" numeric(20, 6),
	"deductible_amount" numeric(20, 6),
	"excess_amount" numeric(20, 6),
	"sublimit_amount" numeric(20, 6),
	"premium_amount" numeric(20, 6),
	"cover_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_premium_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"component_type" text NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"currency_code" text NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "policy_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"policy_id" uuid NOT NULL,
	"policy_version_id" uuid NOT NULL,
	"document_type" "policy_document_type" NOT NULL,
	"document_number" text,
	"storage_key" text NOT NULL,
	"content_type" text DEFAULT 'text/plain' NOT NULL,
	"checksum" text,
	"file_name" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"generated_by" uuid,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "policy_number_sequences" ADD CONSTRAINT "policy_number_sequences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_lob_id_insurance_lobs_id_fk" FOREIGN KEY ("lob_id") REFERENCES "public"."insurance_lobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_product_id_insurance_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."insurance_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_product_version_id_configuration_versions_id_fk" FOREIGN KEY ("product_version_id") REFERENCES "public"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_sub_class_id_insurance_sub_classes_id_fk" FOREIGN KEY ("sub_class_id") REFERENCES "public"."insurance_sub_classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policies" ADD CONSTRAINT "policies_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_quote_version_id_quote_versions_id_fk" FOREIGN KEY ("quote_version_id") REFERENCES "public"."quote_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_product_version_id_configuration_versions_id_fk" FOREIGN KEY ("product_version_id") REFERENCES "public"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_parties" ADD CONSTRAINT "policy_parties_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_parties" ADD CONSTRAINT "policy_parties_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_parties" ADD CONSTRAINT "policy_parties_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_parties" ADD CONSTRAINT "policy_parties_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_risks" ADD CONSTRAINT "policy_risks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_risks" ADD CONSTRAINT "policy_risks_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_risks" ADD CONSTRAINT "policy_risks_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_covers" ADD CONSTRAINT "policy_covers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_covers" ADD CONSTRAINT "policy_covers_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_covers" ADD CONSTRAINT "policy_covers_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_covers" ADD CONSTRAINT "policy_covers_policy_risk_id_policy_risks_id_fk" FOREIGN KEY ("policy_risk_id") REFERENCES "public"."policy_risks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_premium_components" ADD CONSTRAINT "policy_premium_components_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_premium_components" ADD CONSTRAINT "policy_premium_components_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_premium_components" ADD CONSTRAINT "policy_premium_components_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_documents" ADD CONSTRAINT "policy_documents_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_documents" ADD CONSTRAINT "policy_documents_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_documents" ADD CONSTRAINT "policy_documents_policy_version_id_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_documents" ADD CONSTRAINT "policy_documents_generated_by_users_id_fk" FOREIGN KEY ("generated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "policy_number_sequences_tenant_uidx" ON "policy_number_sequences" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "policies_tenant_number_uidx" ON "policies" USING btree ("tenant_id","policy_number");--> statement-breakpoint
CREATE UNIQUE INDEX "policies_tenant_issuance_key_uidx" ON "policies" USING btree ("tenant_id","issuance_key");--> statement-breakpoint
CREATE INDEX "policies_tenant_status_idx" ON "policies" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "policies_tenant_quote_idx" ON "policies" USING btree ("tenant_id","quote_id");--> statement-breakpoint
CREATE INDEX "policies_tenant_customer_idx" ON "policies" USING btree ("tenant_id","customer_display_name");--> statement-breakpoint
CREATE UNIQUE INDEX "policy_versions_policy_number_uidx" ON "policy_versions" USING btree ("policy_id","version_number");--> statement-breakpoint
CREATE INDEX "policy_versions_tenant_idx" ON "policy_versions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "policy_parties_version_idx" ON "policy_parties" USING btree ("policy_version_id");--> statement-breakpoint
CREATE INDEX "policy_risks_version_idx" ON "policy_risks" USING btree ("policy_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "policy_risks_version_seq_uidx" ON "policy_risks" USING btree ("policy_version_id","sequence");--> statement-breakpoint
CREATE INDEX "policy_covers_version_idx" ON "policy_covers" USING btree ("policy_version_id");--> statement-breakpoint
CREATE INDEX "policy_premium_components_version_idx" ON "policy_premium_components" USING btree ("policy_version_id");--> statement-breakpoint
CREATE INDEX "policy_documents_policy_idx" ON "policy_documents" USING btree ("policy_id");--> statement-breakpoint
CREATE INDEX "policy_documents_version_idx" ON "policy_documents" USING btree ("policy_version_id");

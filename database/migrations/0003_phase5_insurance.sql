CREATE TYPE "public"."insurance_master_status" AS ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'RETIRED');--> statement-breakpoint
CREATE TYPE "public"."insurance_business_status" AS ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'RETIRED');--> statement-breakpoint
CREATE TYPE "public"."insurance_cover_assignment_kind" AS ENUM('MANDATORY', 'OPTIONAL', 'EXTENSION');--> statement-breakpoint
CREATE TYPE "public"."insurance_field_target_type" AS ENUM('PRODUCT', 'SUB_CLASS', 'COVER', 'RISK_TYPE');--> statement-breakpoint
CREATE TABLE "insurance_lobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"status" "insurance_master_status" DEFAULT 'ACTIVE' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"icon_ref" text,
	"effective_from" timestamp with time zone,
	"effective_to" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_covers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"category" text DEFAULT 'GENERAL' NOT NULL,
	"status" "insurance_master_status" DEFAULT 'ACTIVE' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"effective_from" timestamp with time zone,
	"effective_to" timestamp with time zone,
	"limit_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_risk_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"status" "insurance_master_status" DEFAULT 'ACTIVE' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"lob_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"business_status" "insurance_business_status" DEFAULT 'DRAFT' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"supported_currencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"supported_locales" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"configuration_item_id" uuid NOT NULL,
	"template_code" text,
	"effective_from" timestamp with time zone,
	"effective_to" timestamp with time zone,
	"pricing_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_sub_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"status" "insurance_master_status" DEFAULT 'ACTIVE' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_cover_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"sub_class_id" uuid,
	"cover_id" uuid NOT NULL,
	"assignment_kind" "insurance_cover_assignment_kind" DEFAULT 'OPTIONAL' NOT NULL,
	"mandatory" boolean DEFAULT false NOT NULL,
	"default_selected" boolean DEFAULT false NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"eligibility" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dependencies" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"exclusions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"limit_overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_product_risks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"risk_type_id" uuid NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_field_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"target_type" "insurance_field_target_type" NOT NULL,
	"target_id" uuid NOT NULL,
	"field_item_id" uuid NOT NULL,
	"section" text DEFAULT 'main' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"required" boolean,
	"read_only" boolean,
	"visible" boolean,
	"default_value" text,
	"validation_override" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "insurance_product_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"code" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text DEFAULT '' NOT NULL,
	"lob_code" text NOT NULL,
	"status" "insurance_master_status" DEFAULT 'ACTIVE' NOT NULL,
	"source_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "insurance_lobs" ADD CONSTRAINT "insurance_lobs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_lobs" ADD CONSTRAINT "insurance_lobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_lobs" ADD CONSTRAINT "insurance_lobs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_covers" ADD CONSTRAINT "insurance_covers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_covers" ADD CONSTRAINT "insurance_covers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_covers" ADD CONSTRAINT "insurance_covers_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_risk_types" ADD CONSTRAINT "insurance_risk_types_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_risk_types" ADD CONSTRAINT "insurance_risk_types_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_risk_types" ADD CONSTRAINT "insurance_risk_types_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_products" ADD CONSTRAINT "insurance_products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_products" ADD CONSTRAINT "insurance_products_lob_id_insurance_lobs_id_fk" FOREIGN KEY ("lob_id") REFERENCES "public"."insurance_lobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_products" ADD CONSTRAINT "insurance_products_configuration_item_id_configuration_items_id_fk" FOREIGN KEY ("configuration_item_id") REFERENCES "public"."configuration_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_products" ADD CONSTRAINT "insurance_products_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_products" ADD CONSTRAINT "insurance_products_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_sub_classes" ADD CONSTRAINT "insurance_sub_classes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_sub_classes" ADD CONSTRAINT "insurance_sub_classes_product_id_insurance_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."insurance_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_cover_assignments" ADD CONSTRAINT "insurance_cover_assignments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_cover_assignments" ADD CONSTRAINT "insurance_cover_assignments_product_id_insurance_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."insurance_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_cover_assignments" ADD CONSTRAINT "insurance_cover_assignments_sub_class_id_insurance_sub_classes_id_fk" FOREIGN KEY ("sub_class_id") REFERENCES "public"."insurance_sub_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_cover_assignments" ADD CONSTRAINT "insurance_cover_assignments_cover_id_insurance_covers_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."insurance_covers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_product_risks" ADD CONSTRAINT "insurance_product_risks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_product_risks" ADD CONSTRAINT "insurance_product_risks_product_id_insurance_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."insurance_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_product_risks" ADD CONSTRAINT "insurance_product_risks_risk_type_id_insurance_risk_types_id_fk" FOREIGN KEY ("risk_type_id") REFERENCES "public"."insurance_risk_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_field_assignments" ADD CONSTRAINT "insurance_field_assignments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_field_assignments" ADD CONSTRAINT "insurance_field_assignments_field_item_id_configuration_items_id_fk" FOREIGN KEY ("field_item_id") REFERENCES "public"."configuration_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_product_templates" ADD CONSTRAINT "insurance_product_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insurance_product_templates" ADD CONSTRAINT "insurance_product_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_lobs_tenant_code_uidx" ON "insurance_lobs" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "insurance_lobs_tenant_idx" ON "insurance_lobs" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_covers_tenant_code_uidx" ON "insurance_covers" USING btree ("tenant_id","code") WHERE "insurance_covers"."tenant_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_covers_platform_code_uidx" ON "insurance_covers" USING btree ("code") WHERE "insurance_covers"."tenant_id" is null;--> statement-breakpoint
CREATE INDEX "insurance_covers_tenant_idx" ON "insurance_covers" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_risk_types_tenant_code_uidx" ON "insurance_risk_types" USING btree ("tenant_id","code") WHERE "insurance_risk_types"."tenant_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_risk_types_platform_code_uidx" ON "insurance_risk_types" USING btree ("code") WHERE "insurance_risk_types"."tenant_id" is null;--> statement-breakpoint
CREATE INDEX "insurance_risk_types_tenant_idx" ON "insurance_risk_types" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_products_tenant_code_uidx" ON "insurance_products" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_products_config_item_uidx" ON "insurance_products" USING btree ("configuration_item_id");--> statement-breakpoint
CREATE INDEX "insurance_products_tenant_lob_idx" ON "insurance_products" USING btree ("tenant_id","lob_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_sub_classes_product_code_uidx" ON "insurance_sub_classes" USING btree ("product_id","code");--> statement-breakpoint
CREATE INDEX "insurance_sub_classes_product_idx" ON "insurance_sub_classes" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "insurance_cover_assignments_product_idx" ON "insurance_cover_assignments" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "insurance_cover_assignments_tenant_idx" ON "insurance_cover_assignments" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_product_risks_product_risk_uidx" ON "insurance_product_risks" USING btree ("product_id","risk_type_id");--> statement-breakpoint
CREATE INDEX "insurance_product_risks_product_idx" ON "insurance_product_risks" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_field_assignments_target_field_uidx" ON "insurance_field_assignments" USING btree ("target_type","target_id","field_item_id");--> statement-breakpoint
CREATE INDEX "insurance_field_assignments_tenant_idx" ON "insurance_field_assignments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "insurance_field_assignments_target_idx" ON "insurance_field_assignments" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_product_templates_tenant_code_uidx" ON "insurance_product_templates" USING btree ("tenant_id","code") WHERE "insurance_product_templates"."tenant_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "insurance_product_templates_platform_code_uidx" ON "insurance_product_templates" USING btree ("code") WHERE "insurance_product_templates"."tenant_id" is null;

-- Phase 3 Configuration Engine foundation
CREATE TYPE "public"."config_scope" AS ENUM('PLATFORM', 'COUNTRY', 'TENANT', 'BUSINESS_UNIT', 'PRODUCT', 'PRODUCT_VERSION');
CREATE TYPE "public"."config_component_type" AS ENUM('GENERIC', 'MODULE', 'MENU', 'SCREEN', 'FIELD', 'FIELD_GROUP', 'FORM', 'FORM_VERSION', 'PRODUCT', 'PRODUCT_VERSION', 'RULE', 'RATING', 'WORKFLOW', 'DOCUMENT', 'NOTIFICATION');
CREATE TYPE "public"."config_status" AS ENUM('DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED');
CREATE TYPE "public"."field_technical_type" AS ENUM('TEXT', 'TEXTAREA', 'NUMBER', 'INTEGER', 'DECIMAL', 'BOOLEAN', 'DATE', 'DATETIME', 'CURRENCY', 'SELECT', 'MULTI_SELECT', 'FILE', 'REFERENCE', 'ADDRESS', 'TABLE');
CREATE TYPE "public"."field_library_tier" AS ENUM('SYSTEM', 'PLATFORM', 'TENANT', 'PRODUCT', 'CUSTOM');
CREATE TYPE "public"."field_options_source" AS ENUM('STATIC', 'REFERENCE', 'DYNAMIC');
CREATE TYPE "public"."config_dependency_type" AS ENUM('REQUIRES', 'REFERENCES', 'EXTENDS');

CREATE TABLE "configuration_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "scope" "public"."config_scope" DEFAULT 'TENANT' NOT NULL,
  "component_type" "public"."config_component_type" NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "inherits_from_item_id" uuid,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_tenant_id_tenants_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_inherits_from_item_id_fk"
  FOREIGN KEY ("inherits_from_item_id") REFERENCES "public"."configuration_items"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_created_by_users_id_fk"
  FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_updated_by_users_id_fk"
  FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;

CREATE UNIQUE INDEX "configuration_items_tenant_type_code_uidx" ON "configuration_items" USING btree ("tenant_id", "component_type", "code");
CREATE INDEX "configuration_items_tenant_scope_idx" ON "configuration_items" USING btree ("tenant_id", "scope");
CREATE INDEX "configuration_items_tenant_status_type_idx" ON "configuration_items" USING btree ("tenant_id", "component_type");

CREATE TABLE "configuration_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "configuration_item_id" uuid NOT NULL,
  "version_number" integer NOT NULL,
  "status" "public"."config_status" DEFAULT 'DRAFT' NOT NULL,
  "effective_from" timestamp with time zone,
  "effective_to" timestamp with time zone,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "checksum" text DEFAULT '' NOT NULL,
  "supersedes_version_id" uuid,
  "created_by" uuid,
  "validated_by" uuid,
  "approved_by" uuid,
  "published_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "validated_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_tenant_id_tenants_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_item_id_fk"
  FOREIGN KEY ("configuration_item_id") REFERENCES "public"."configuration_items"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_supersedes_fk"
  FOREIGN KEY ("supersedes_version_id") REFERENCES "public"."configuration_versions"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_created_by_fk"
  FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_validated_by_fk"
  FOREIGN KEY ("validated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_approved_by_fk"
  FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_published_by_fk"
  FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;

CREATE UNIQUE INDEX "configuration_versions_item_number_uidx" ON "configuration_versions" USING btree ("configuration_item_id", "version_number");
CREATE INDEX "configuration_versions_tenant_status_idx" ON "configuration_versions" USING btree ("tenant_id", "status");

CREATE TABLE "configuration_dependencies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "from_version_id" uuid NOT NULL,
  "to_item_id" uuid NOT NULL,
  "dependency_type" "public"."config_dependency_type" DEFAULT 'REFERENCES' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "configuration_dependencies" ADD CONSTRAINT "configuration_dependencies_tenant_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "configuration_dependencies" ADD CONSTRAINT "configuration_dependencies_from_version_fk"
  FOREIGN KEY ("from_version_id") REFERENCES "public"."configuration_versions"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "configuration_dependencies" ADD CONSTRAINT "configuration_dependencies_to_item_fk"
  FOREIGN KEY ("to_item_id") REFERENCES "public"."configuration_items"("id") ON DELETE restrict ON UPDATE no action;

CREATE UNIQUE INDEX "configuration_dependencies_unique_uidx" ON "configuration_dependencies" USING btree ("from_version_id", "to_item_id", "dependency_type");
CREATE INDEX "configuration_dependencies_tenant_idx" ON "configuration_dependencies" USING btree ("tenant_id");
CREATE INDEX "configuration_dependencies_to_item_idx" ON "configuration_dependencies" USING btree ("to_item_id");

CREATE TABLE "configuration_packages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "version_label" text NOT NULL,
  "source_environment" text DEFAULT 'DEV' NOT NULL,
  "target_environment" text,
  "checksum" text DEFAULT '' NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "configuration_packages" ADD CONSTRAINT "configuration_packages_tenant_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "configuration_packages" ADD CONSTRAINT "configuration_packages_created_by_fk"
  FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;

CREATE UNIQUE INDEX "configuration_packages_tenant_code_version_uidx" ON "configuration_packages" USING btree ("tenant_id", "code", "version_label");

CREATE TABLE "field_definitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "configuration_item_id" uuid NOT NULL,
  "technical_type" "public"."field_technical_type" NOT NULL,
  "semantic_type" text NOT NULL,
  "label" text NOT NULL,
  "translations" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "required" boolean DEFAULT false NOT NULL,
  "read_only" boolean DEFAULT false NOT NULL,
  "visible" boolean DEFAULT true NOT NULL,
  "default_value" text,
  "validation" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "options_source" "public"."field_options_source" DEFAULT 'STATIC' NOT NULL,
  "formatting" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "library_tier" "public"."field_library_tier" DEFAULT 'TENANT' NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "field_definitions" ADD CONSTRAINT "field_definitions_tenant_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "field_definitions" ADD CONSTRAINT "field_definitions_item_id_fk"
  FOREIGN KEY ("configuration_item_id") REFERENCES "public"."configuration_items"("id") ON DELETE cascade ON UPDATE no action;

CREATE UNIQUE INDEX "field_definitions_item_uidx" ON "field_definitions" USING btree ("configuration_item_id");
CREATE INDEX "field_definitions_tenant_semantic_idx" ON "field_definitions" USING btree ("tenant_id", "semantic_type");

CREATE TABLE "field_options" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "field_definition_id" uuid NOT NULL,
  "value" text NOT NULL,
  "label" text NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "field_options" ADD CONSTRAINT "field_options_tenant_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "field_options" ADD CONSTRAINT "field_options_field_definition_id_fk"
  FOREIGN KEY ("field_definition_id") REFERENCES "public"."field_definitions"("id") ON DELETE cascade ON UPDATE no action;

CREATE UNIQUE INDEX "field_options_field_value_uidx" ON "field_options" USING btree ("field_definition_id", "value");
CREATE INDEX "field_options_tenant_idx" ON "field_options" USING btree ("tenant_id");

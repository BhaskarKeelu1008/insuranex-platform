-- Phase 4 Experience Engine + Form Engine foundations

ALTER TABLE "users" ADD COLUMN "preferred_locale" text;
ALTER TABLE "users" ADD COLUMN "preferred_timezone" text;

ALTER TABLE "field_definitions" ADD COLUMN "label_key" text DEFAULT '' NOT NULL;
ALTER TABLE "field_definitions" ADD COLUMN "description_key" text DEFAULT '' NOT NULL;

CREATE TABLE "tenant_experience" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "default_locale" text DEFAULT 'en-US' NOT NULL,
  "timezone" text DEFAULT 'UTC' NOT NULL,
  "currency" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "number_format" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "date_format" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "theme" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "allow_accept_language" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "tenant_experience" ADD CONSTRAINT "tenant_experience_tenant_id_tenants_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "tenant_experience_tenant_uidx" ON "tenant_experience" USING btree ("tenant_id");

CREATE TABLE "tenant_locales" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "locale" text NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "tenant_locales" ADD CONSTRAINT "tenant_locales_tenant_id_tenants_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "tenant_locales_tenant_locale_uidx" ON "tenant_locales" USING btree ("tenant_id", "locale");
CREATE INDEX "tenant_locales_tenant_idx" ON "tenant_locales" USING btree ("tenant_id");

CREATE TABLE "translations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid,
  "locale" text NOT NULL,
  "key" text NOT NULL,
  "value" text NOT NULL,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "translations" ADD CONSTRAINT "translations_tenant_id_tenants_id_fk"
  FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "translations" ADD CONSTRAINT "translations_updated_by_users_id_fk"
  FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;

CREATE UNIQUE INDEX "translations_platform_locale_key_uidx"
  ON "translations" ("locale", "key") WHERE "tenant_id" IS NULL;
CREATE UNIQUE INDEX "translations_tenant_locale_key_uidx"
  ON "translations" ("tenant_id", "locale", "key") WHERE "tenant_id" IS NOT NULL;
CREATE INDEX "translations_locale_key_idx" ON "translations" USING btree ("locale", "key");
CREATE INDEX "translations_tenant_idx" ON "translations" USING btree ("tenant_id");

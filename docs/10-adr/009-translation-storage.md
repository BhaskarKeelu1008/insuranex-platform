# ADR-009: Translation Storage Strategy

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 4

## Context

InsuraNex needs i18n for system UI, API messages, field labels, and form copy. Options:

1. Source-code JSON only  
2. Database-only translations  
3. Hybrid

## Decision

**Hybrid:**

| Layer | Storage | Editable |
|-------|---------|----------|
| Platform/system message keys | Seeded `translations` rows (`tenant_id` null) + package defaults | Ops/seed; not arbitrary tenant overwrite of codes |
| Tenant overrides | `translations` with `tenant_id` | Tenant admins with `EXPERIENCE:EDIT` |
| Field/form labels | `field_definitions.translations` + form schema `labelKey` resolving via TranslationService | Via Field/Form configuration |

Resolution order for a key:

1. Tenant translation for resolved locale  
2. Platform translation for resolved locale  
3. Tenant default locale  
4. Platform default locale (`en-US`)  
5. Stable key as last-resort non-empty string  

## Consequences

- One `TranslationService` / Experience Engine for all modules  
- No per-module translation systems  
- No giant uncontrolled JSONB blob of the whole app  
- AI and engines consume keys, not hard-coded English strings  

## Alternatives Rejected

- Code-only i18n — blocks tenant customization and white-label messaging  
- Fully free-form JSONB dictionary — weak integrity and audit  

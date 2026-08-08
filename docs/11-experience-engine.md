# InsuraNex — Experience Engine & Localization

**Status:** Phase 4 foundation  
**Related:** [ADR-009](./10-adr/009-translation-storage.md), [02-configuration-engine.md](./02-configuration-engine.md)

## Experience Context

```text
ExperienceContext
├── tenant
├── locale
├── supportedLocales
├── timezone
├── currency
├── numberFormat
├── dateFormat
└── theme
```

Built by the API from authenticated tenant/user + `tenant_experience` / `tenant_locales` / `translations`. Clients must not invent this context.

## Locale resolution

Priority (default policy `allowAcceptLanguage = false`):

1. User preference (`users.preferred_locale`) if supported  
2. Tenant default locale  
3. Platform default (`en-US`)  
4. First supported locale  

When `allowAcceptLanguage = true`, `Accept-Language` is consulted **after** user preference and **before** tenant default. Headers never affect authorization or tenant selection.

Unsupported requested locales fall back to tenant default (then platform / first supported). Never return a locale outside the tenant supported list when that list is non-empty.

## Translation fallback

1. Requested locale  
2. Tenant default locale  
3. Platform default locale  
4. Stable key (never empty)

Hybrid storage: platform rows (`tenant_id` null) + tenant overrides + field `translations` / `labelKey` (ADR-009).

## Timezone rules

- Persist timestamps in UTC  
- Render with ExperienceContext timezone (tenant default; optional user preference)  
- Do not silently mix browser timezone unless a future preference enables it  

## Currency / number / date

Presentation only. Canonical values remain numeric / ISO. No FX conversion in Phase 4.

## Theme / white-label

Allowlisted schema validated by `validateTheme()` — hex colors, safe font names, http(s)/relative asset URLs only. No arbitrary CSS/JS/HTML.

# ADR-003: Frontend Stack (React, Vite, Tailwind, RHF, Zod)

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 0

## Context

InsuraNex Studio and other web apps need a modern TypeScript React stack with strong form/validation alignment to metadata-driven forms.

## Decision

- **React** + **TypeScript** + **Vite**
- **Tailwind CSS** for styling
- **React Hook Form** + **Zod** for forms/validation
- Shared UI in `packages/ui`; form rendering driven by `packages/form-engine` metadata

No LOB-specific page trees.

## Consequences

- Fast DX and shared schemas with backend where possible.
- Must invest in a high-quality generic form renderer early (Phase 4).

## Alternatives Considered

- Next.js — possible later for customer-web SEO; Vite SPA preferred initially for Studio/ops.
- Formik — RHF preferred for performance and Zod integration.

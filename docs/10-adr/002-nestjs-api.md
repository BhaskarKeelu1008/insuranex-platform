# ADR-002: NestJS for the API Application

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 0

## Context

The backend must be strongly modular TypeScript with clear DI, guards, and module boundaries aligned to engines (authz, product, rules, rating, etc.).

## Decision

Use **NestJS** for `apps/api` (and Nest-compatible patterns for `apps/worker` job processors).

Domain evaluation logic lives in `packages/*-engine` where practical; Nest modules orchestrate HTTP/queue adapters.

## Consequences

- Familiar module/guard/pipe patterns for authz and validation.
- Slight framework overhead vs bare Express/Fastify.
- Engines remain testable outside Nest.

## Alternatives Considered

- Express/Fastify hand-rolled modular structure — more boilerplate for guards/DI.
- Separate service per engine — rejected as premature microservices.

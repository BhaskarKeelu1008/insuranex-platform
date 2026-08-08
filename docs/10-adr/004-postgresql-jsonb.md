# ADR-004: PostgreSQL with Controlled JSONB

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 0

## Context

Configuration-driven insurance requires flexible structures (forms, rules, rating, dynamic risk attributes) while retaining relational integrity for tenancy, money, status, and FKs.

## Decision

- **PostgreSQL** as system of record.
- Use **JSONB** for controlled dynamic payloads with schema validation at write time.
- Keep tenant IDs, statuses, amounts, currencies, effective dates, and critical FKs as first-class columns.
- Pin configuration version IDs on transactions.

## Consequences

- Flexibility without schema explosion per LOB.
- Requires JSON schema discipline and selective indexing.
- ORM/migration tool to be locked in Phase 1.

## Alternatives Considered

- Document DB primary store — weaker relational integrity for financial/txn graphs.
- Purely relational EAV — cumbersome for nested form/rule graphs.

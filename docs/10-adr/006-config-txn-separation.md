# ADR-006: Configuration and Transaction Separation

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 0

## Context

Insurance platforms fail historically when “latest product config” mutates the meaning of old policies, or when transactional tables are overloaded with designer metadata.

## Decision

- **Configuration** defines behavior and is versioned/effective-dated/deployed DEV→UAT→PROD.
- **Transactions** record facts (quotes, policies, etc.) and **must pin** the configuration versions used.
- Never destructively overwrite published production configuration; supersede with new versions.
- Simulation and tests use sandbox paths that do not mutate production transactions.

## Consequences

- Reproducible history and safer releases.
- More version bookkeeping and dependency validation.
- Deployment packages must exclude secrets and PII transactions.

## Alternatives Considered

- Mutable in-place product rows — rejected.
- Full config snapshot blob only without version IDs — insufficient for selective impact analysis (may still store supplemental snapshots).

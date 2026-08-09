# 35 — Producer Lifecycle

## Purpose

This document describes the **producer lifecycle** from onboarding through active selling, suspension, and termination — and how distribution, commission, and finance modules interact at each stage.

Phase 13 implements master data, eligibility gates, commission calculation, and payable tracking. Full onboarding automation and payment execution are future phases.

## Lifecycle states

| Status | Meaning |
|--------|---------|
| `DRAFT` | Registered but not authorized to sell |
| `ACTIVE` | May be attributed on new quotes/policies (subject to appointments/licenses/eligibility) |
| `SUSPENDED` | Temporarily blocked from new business; existing policies retain historical attribution |
| `TERMINATED` | Closed; no new business; historical records preserved |

Status transitions are operator actions via `PATCH /distribution/producers/:id` with `DISTRIBUTION:EDIT`. Approval workflows (`DISTRIBUTION:APPROVE`) may gate activation in future releases.

## Onboarding flow (Phase 13 foundation)

```text
1. Create producer (DRAFT)          POST /distribution/producers
2. Assign channel + hierarchy     channelId, parentProducerId
3. Add licenses                   POST .../licenses
4. Create appointments            POST .../appointments (LOB/product scope)
5. Set product eligibility        POST .../eligibility
6. Activate producer              PATCH status → ACTIVE
```

Steps 3–5 are optional in the API but recommended before production selling. The platform does not yet enforce all gates automatically on quote bind — attribution validation hooks are extension points.

## Selling and attribution

When a policy is issued:

1. Quote/workspace selects producer and channel (or inherits defaults)
2. Policy record stores `producerId`, `producerCode`, `distributionChannelCode`
3. `buildProducerSnapshot` freezes producer identity on the policy
4. Commission engine calculates on `POLICY_ISSUED` (or manual trigger)
5. Finance receives `COMMISSION_EARNED` if auto-post enabled

Producer changes on existing policies require endorsement or manual correction — not automatic retroactive recalculation.

## Hierarchy and splits

Agency/sub-agent hierarchies use `parentProducerId`:

- Parent agency may receive an override share via commission rule splits
- Sub-agents receive primary share per rule definition
- Transaction components record per-producer amounts for statement roll-up

Hierarchy changes do not retroactively alter issued policy snapshots.

## Appointments and eligibility

Before selling a product, a producer typically needs:

- An **appointment** covering the LOB or product for the effective period
- **Product eligibility** row matching channel/product scope
- Valid **license** (regulatory compliance — enforcement configurable)

Expired appointments or licenses should block new quotes; Phase 13 stores the data and exposes UI — hard enforcement on quote engine is a follow-up.

## Commission accrual

| Event | Commission action |
|-------|-------------------|
| Policy issued | Earn commission on basis per matched rule |
| Endorsement (premium ↑/↓) | Adjustment transaction on delta |
| Cancellation | Reversal/refund of unearned or full commission |
| Statement period close | Aggregate transactions into statement |
| Payable approval | Move payable to PAYABLE status (manual) |

Payables track outstanding balances; **bank payment is not implemented** in Phase 13.

## Suspension and termination

- **Suspended** — producer remains in master data; new attribution should be rejected by policy hooks; existing commissions continue to accrue on in-force policies until cancelled
- **Terminated** — no new business; statements and payables for historical transactions remain queryable; finance reversals follow standard commission reversal paths

## Finance reconciliation

Commission payables mirror finance AP foundations:

- Earn → Dr Commission Expense (5200) / Cr Commission Payable (2400)
- Pay → Dr Commission Payable / Cr Bank Clearing (future bank integration)
- Reversal → inverse entries via `COMMISSION_REVERSED`

Bank reconciliation and payment file generation are explicitly out of scope.

## Studio operator views

| View | Purpose |
|------|---------|
| Producers list | Search and open producer records |
| Producer detail | Overview, appointments, licenses, eligibility tabs |
| Commission transactions | Audit trail per policy/producer |
| Statements | Period roll-ups for producer payment prep |
| Payables | Outstanding commission balances |
| Policy commission card | Compact summary on policy detail |

## AI advisory extension points

AI may recommend activation checklists, flag missing licenses, or summarize producer performance — **advisory only**. AI must not change producer status, appointments, or commission balances.

## Out of scope (Phase 13)

- **Renewal** producer re-validation and renewal commission schedules
- **Customer Portal** producer branding or self-service
- **WhatsApp** producer notifications and lead routing
- **Bank commission payments** and payment reconciliation
- Automated producer onboarding (KYC, contracts, e-signature)
- Producer user portal and SSO mapping (schema stub: `producer_users`)

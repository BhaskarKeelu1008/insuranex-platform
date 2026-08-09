# 33 — Distribution Domain

## Purpose

Phase 13 introduces a **tenant-scoped Distribution** domain for channels, producers, hierarchy, appointments, licenses, and product eligibility. Operational modules (quote, policy issuance) attribute sales to producers and channels; the commission engine consumes those attributes for calculation.

Distribution is configuration-driven: channels and producer master data are tenant artifacts — not hard-coded LOB logic.

## Core entities

| Entity | Role |
|--------|------|
| Distribution channel | Canonical route to market (Direct, Agent, Broker, Partner, Bancassurance, etc.) |
| Producer | Individual agent, agency, broker, corporate agent, or partner that sells policies |
| Producer hierarchy | Parent/child links (e.g. agency → sub-agents) for split and roll-up reporting |
| Appointment | Authorization for a producer to sell a LOB or product for a date range |
| License | Regulatory license record with expiry and status |
| Product eligibility | Scope of which LOB/product/channel combinations a producer may sell |

## Distribution channels

Each tenant maintains its own channel registry:

- Stable `code` (e.g. `AGENT`, `BROKER`, `DIRECT`)
- Localized `nameKey` (`distribution.channel.{code}`) resolved via Experience Engine
- Status (`ACTIVE` / inactive variants)

Seeded demo channels (see `distribution-seed.ts`): Direct, Agent, Broker, Corporate agent, Partner, Bancassurance.

## Producers

Producers carry:

- `producerCode` — tenant-unique identifier
- `producerType` — `INDIVIDUAL_AGENT | AGENCY | BROKER | CORPORATE_AGENT | PARTNER`
- `status` — `DRAFT | ACTIVE | SUSPENDED | TERMINATED`
- Optional `channelId`, `parentProducerId`, contact fields, effective dates
- Immutable **producer snapshot** captured on policy issuance for audit

Business engines stamp `producerId`, `producerCode`, and `distributionChannelCode` on policies at bind/issue time.

## Hierarchy

`parentProducerId` models agency/sub-agent or broker/sub-broker trees. Commission splits may allocate shares across hierarchy levels via rule definitions — the distribution domain stores relationships; the commission engine applies splits at calculation time.

## Appointments

Appointments authorize a producer for:

- A specific LOB, product, or both (nullable = broader scope)
- Effective date range
- Status lifecycle (`ACTIVE`, `EXPIRED`, `TERMINATED`, `PENDING`)

Appointments are advisory gates for eligibility checks — they do not calculate commission.

## Licenses

License records track:

- `licenseNumber`, `licenseType`, `issuingAuthority`
- Issue and expiry dates
- Status (`ACTIVE`, `EXPIRED`, `REVOKED`, `PENDING`)

Expired or revoked licenses may block new business depending on tenant policy rules (future enforcement hooks).

## Product eligibility

Eligibility rows scope which products/LOBs/channels a producer may sell:

- Optional `lobId`, `productId`, `channelId` filters
- Effective date range
- Status (`ACTIVE` / `INACTIVE`)

Used by quote/policy attribution validation and commission rule matching.

## API surface

| Method | Path | Permission |
|--------|------|------------|
| GET/POST | `/distribution/channels` | `DISTRIBUTION:VIEW` / `CREATE` |
| GET/POST | `/distribution/producers` | `DISTRIBUTION:VIEW` / `CREATE` |
| GET/PATCH | `/distribution/producers/:id` | `DISTRIBUTION:VIEW` / `EDIT` |
| GET/POST | `/distribution/producers/:id/appointments` | `DISTRIBUTION:VIEW` / `CREATE` |
| GET/POST | `/distribution/producers/:id/licenses` | `DISTRIBUTION:VIEW` / `CREATE` |
| GET/POST | `/distribution/producers/:id/eligibility` | `DISTRIBUTION:VIEW` / `CREATE` |

## Studio UI

Admin Studio exposes Distribution navigation: channels list, producers list, producer detail with tabs (overview, appointments, licenses, eligibility). Labels resolve through `platform-messages` (`distribution.*` keys).

## AI advisory extension points

AI may suggest channel assignments, flag expired licenses, or summarize producer portfolios — **advisory only**. AI must not activate producers, override appointments, or change hierarchy without human authorization and audit.

## Out of scope (Phase 13)

- **Renewal** workflows and renewal producer re-attribution
- **Customer Portal** self-service producer lookup
- **WhatsApp** or messaging-channel distribution
- Bank-assurance payment rails and bancassurance settlement files
- Full producer onboarding workflow (KYC, document upload, e-signature)

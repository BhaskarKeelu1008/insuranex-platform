# InsuraNex — AI Agent Architecture

**Status:** Phase 0 Architecture  
**Last Updated:** 2026-08-08  
**Packages:** `packages/ai-engine`, `packages/agent-sdk`, `packages/conversation-engine`  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [03-authorization.md](./03-authorization.md), [04-product-factory.md](./04-product-factory.md)

---

## 1. Purpose

Provide a **model-agnostic AI gateway** and **tool-constrained agents** that accelerate configuration and operations **without** becoming the system of record for:

- Premium calculation
- Permissions
- Regulatory decisions
- Financial calculations
- Deterministic business rules

AI **understands, recommends, drafts, explains, and orchestrates**. Deterministic engines **decide**.

---

## 2. Non-Negotiable AI Boundaries

| Rule | Detail |
|------|--------|
| No unrestricted DB access | Agents cannot run arbitrary SQL or ORM queries |
| Tools only | All side effects and reads go through declared tools |
| AuthZ on every tool call | Same authorization engine as humans/APIs |
| Audit every tool call | Tenant, user/agent, tool, input/output hash, result, correlation ID |
| No silent activation | Draft rules/products/rating never auto-publish |
| No authoritative pricing | `calculatePremium` tool calls **rating-engine**, returns engine trace |
| Channel independence | Conversation logic does not embed WhatsApp-specific business rules |

---

## 3. Components & Responsibilities

### 3.1 `ai-engine`

- Model provider abstraction (chat/completions/tool-calling)
- Prompt registry & versioning
- Guardrails (PII redaction policies, topic limits, jailbreak defenses — defense-in-depth)
- Agent runtime (plan → tool calls → observe → respond)
- Policy hooks (which agent/model in which tenant/environment)

### 3.2 `agent-sdk`

- Tool interface: name, description, Zod/JSON Schema input/output
- Permission requirement metadata
- Approval requirement metadata
- Audit requirement
- Tenant scope requirement
- Tool registry used by gateway

### 3.3 `conversation-engine`

- Channel-agnostic session & turn storage
- Dialogue state for multi-step journeys (e.g., quote intake)
- Handoff to human ops
- Emits intents; **does not** calculate premium itself

### 3.4 Domain tool adapters

Thin adapters that call product/rule/rating/workflow/document/notification services — never duplicate engine logic.

---

## 4. Agents (Initial Catalog)

| Agent | Primary job | Example tools |
|-------|-------------|---------------|
| Product Agent | Configure/import products, map fields | `searchFieldLibrary`, `createProductDraft`, `mapImportConcepts` |
| Underwriting Agent | Explain eligibility, assist UW | `checkCoverage`, `evaluateRules`, `calculatePremium`, `submitApproval` |
| Customer Agent | Self-service Q&A and guided quote | `getCustomer`, `createQuote`, `getPolicy`, `sendQuoteSummary` |
| Claims Agent | FNOL assistance, status | `getPolicy`, `createClaimNotification`, `getClaimStatus` |
| Document Agent | Template drafting, generation triggers | `generateDocument`, `listDocumentTypes` |
| Operations Agent | Ops workflows, queues | `listApprovals`, `delegateTask`, `getAuditTrail` |
| Reporting Agent | Narrative over authorized metrics | `runAuthorizedReport` (read-only scoped) |

Agents are configuration (prompts, tool allowlists, guardrails) — versioned via config-engine.

---

## 5. Tool Contract (Mandatory)

Every tool MUST define:

```ts
{
  name: "calculatePremium"
  description: "Calculate premium using the deterministic rating engine"
  inputSchema: ZodObject
  outputSchema: ZodObject
  requiredPermissions: ["rating.calculate"]
  approvalRequirement: "none" | "required"
  auditRequirement: "always"
  tenantScope: "required"
}
```

### 5.1 Illustrative tool set

| Tool | Authoritative backend |
|------|----------------------|
| `getCustomer` | Customer service |
| `getPolicy` | Policy service |
| `calculatePremium` | `rating-engine` |
| `checkCoverage` | `product-engine` + rules |
| `createQuote` | Quote service (validates forms/rules/rating) |
| `submitApproval` | `workflow-engine` |
| `generateDocument` | `document-engine` |
| `sendWhatsApp` | `notification-engine` / channel adapter |

---

## 6. Runtime Flow

```
User / Channel message
  → AuthN + Tenant
  → conversation-engine (session)
  → ai-engine selects Agent (policy)
  → Model proposes tool calls
  → For each tool:
        authorize(principal, tool.permissions, resource)
        if approval required → workflow
        execute adapter
        audit
  → Engines return deterministic results
  → Model narrates explanation (non-authoritative)
  → Response via channel abstraction
```

If authorization fails, the tool is not executed; the user receives a safe denial explanation.

---

## 7. Product Import AI (Agent Specialty)

Owned jointly by Product Agent + import pipeline:

1. Ingest file to object storage
2. Extract structured candidates
3. Map to canonical field library with confidence
4. Propose covers/rules/rating drafts
5. Human review in Studio
6. Save as DRAFT config only

See [04-product-factory.md](./04-product-factory.md) §10.

---

## 8. WhatsApp & Omnichannel

Channels: Web, WhatsApp, Email, SMS, API.

```
Channel Adapter → conversation-engine → agents/tools → engines
                      ↓
              notification-engine (outbound)
```

Business logic remains in engines/services. Example journey (“I need car insurance”) uses tools to collect → validate → rate → quote → confirm → pay → issue → deliver document — each step authorized.

---

## 9. Data Ownership

| Data | Owner |
|------|-------|
| Provider credentials | Secret store (not config packages) |
| Prompts, agent defs, guardrail policies | Config (versioned) |
| Tool registry | `agent-sdk` + DB registry |
| Conversation sessions/messages | `conversation-engine` |
| Tool call audit | Audit module |
| Generated drafts | Config drafts in domain engines |

---

## 10. Security Boundaries

- Tenant isolation on all tools
- Principal = end user or explicit service account; agent cannot forge higher privileges
- Output filtering for sensitive fields per field-level authz
- Rate limits / cost controls per tenant
- Human approval gates for high-risk tools (publish, payment capture, production deploy)
- Model providers receive minimized prompts (no raw secrets)

---

## 11. API Contracts (High Level)

| Endpoint | Intent |
|----------|--------|
| `GET /ai/agents` | List configured agents |
| `POST /ai/chat` | Synchronously chat with agent |
| `POST /ai/chat/stream` | Streaming responses |
| `GET /ai/tools` | List tools principal may invoke |
| `POST /ai/tools/{name}/invoke` | Direct tool invoke (ops/debug; still authz) |
| `GET /ai/prompts` | Prompt versions (authorized) |
| `POST /channels/whatsapp/webhook` | Inbound channel events |

---

## 12. Dependencies

```
ai-engine → agent-sdk
ai-engine → authorization (decide)
ai-engine → conversation-engine (optional session)
tool adapters → domain engines / API services
notification-engine ← send* tools
config-engine ← agent/prompt versioning

FORBIDDEN: rule-engine/rating-engine depending on ai-engine for decisions
```

---

## 13. Testing Strategy

- Unit: tool schema validation, guardrail filters
- Integration: tool invoke → rating-engine returns trace; authz denial path
- Contract: model provider mock; assert no DB access outside tools
- E2E: import draft created, not published
- Security tests: cross-tenant tool call attempts fail

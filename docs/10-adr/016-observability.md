# ADR 016 — Observability Package (Structured JSON Logs)

## Status

Accepted (Phase 20)

## Context

Phase 20 requires production-oriented visibility: correlation across API and workers, safe structured logs, env fail-fast, and operator health probes. Options included adopting OpenTelemetry SDKs immediately, shipping logs only via Nest’s default logger, or adding a thin shared package.

## Decision

1. Introduce **`@insuranex/observability`** as a workspace package shared by API and worker.
2. Emit **structured JSON logs** (one object per line) with redaction helpers — no OpenTelemetry exporters yet.
3. Provide **correlation / request id sanitization** and standard header names (`X-Correlation-ID`, `X-Request-ID`).
4. Provide **`validateProductionEnv` / `assertProductionEnv`** for fail-fast configuration checks (never echo secrets).
5. Wire Nest middleware/interceptors and worker bootstrap to this package; keep APM/OTel as a future ADR when exporters and sampling policy are chosen.

## Consequences

- Operators can grep/ship JSON logs without scraping Nest text format.
- Correlation IDs stitch HTTP → audit metadata → async document jobs.
- Production misconfiguration fails at process start rather than silently.
- No vendor lock-in to a specific APM until OTel is explicitly adopted.
- Teams must still configure log shipping (CloudWatch, Datadog, ELK, etc.) outside the app.

## Alternatives rejected

| Alternative | Why rejected |
|-------------|--------------|
| OpenTelemetry now | Extra deps and exporter ops without Phase 20 requirement for traces/metrics backends |
| Nest default logger only | Unstructured; hard to correlate across worker processes |
| Per-app copy-paste helpers | Drift between API and worker field names / redaction |
| Mandatory SaaS APM SDK | Violates model-agnostic / infra-agnostic posture |

## Related

- `docs/49-observability.md`
- ADR 011 — Platform hardening (error safety, CORS)
- Migration `0018_phase20_observability.sql`

# InsuraNex — Authorization Architecture

**Status:** Phase 2 Implementation  
**Last Updated:** 2026-08-08  
**Package:** `packages/authorization` + `apps/api` identity modules  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [08-tenant-isolation.md](./10-adr/008-tenant-isolation.md), [05-ai-agent-architecture.md](./05-ai-agent-architecture.md)

---

## 1. Purpose

Provide a single, deterministic **authorization engine** for humans, service accounts, APIs, and (later) AI tools.

**Forbidden pattern:**

```ts
if (role === "admin") { ... }
```

Access decisions go through permission evaluation (`can` / `AuthorizationService.assert`).

---

## 2. Authentication flow (Phase 2)

```
POST /auth/login { tenantCode, email, password }
  → resolve ACTIVE tenant by code
  → resolve user by (tenantId, email)
  → verify bcrypt password hash
  → issue JWT (sub, tenantId, email, jti) signed with JWT_SECRET
  → audit LOGIN_SUCCESS | LOGIN_FAILURE

Authorization: Bearer <accessToken>

GET /auth/me → profile + role codes + permission codes (from DB)

POST /auth/logout → persist jti in revoked_tokens + audit LOGOUT
```

Design notes:

- Tenant context comes from the **token**, never from a client-supplied authoritative `tenantId`.
- Login requires `tenantCode` because emails are unique **per tenant**.
- Stateless JWT + optional revocation table enables logout without a full session store.
- OIDC/SAML/MFA can replace credential verification later without changing RBAC.

---

## 3. Tenant context

`RequestContext` (AsyncLocalStorage) holds:

- `principal.userId`
- `principal.tenantId`
- `principal.roles`
- `principal.permissions`
- correlation / IP / user-agent for audit

Pipeline:

```
RequestContextMiddleware
  → AuthGuard (JWT → principal)
  → PermissionsGuard (permission codes)
  → Controller / Service
```

Services call `RequestContext.requirePrincipal()` instead of threading IDs manually.

---

## 4. RBAC model

```
Permission (global catalog)
Role (tenant-scoped)
RolePermission (tenantId + roleId + permissionId)
User (tenant-scoped)
UserRole (tenantId + userId + roleId)
```

Permission identity is `resource` + `action` → code `RESOURCE:ACTION` (e.g. `USER:VIEW`).

Roles are **tenant-configurable**. Bootstrap may create a development `TENANT_ADMIN` role via seed — application code never branches on that name.

Multiple roles → **union** of permissions.

---

## 5. Authorization engine

`packages/authorization`:

```ts
can(subject, resource, action, context?) → { decision: 'ALLOW' | 'DENY', permission, reasons }
```

`AuthorizationService` (API):

- `evaluate` / `assert` using the request principal
- audits `AUTHORIZATION_DENIED`
- reusable for workers/AI tools later via `canFor(subject, …)`

HTTP mapping:

- missing/invalid auth → **401**
- authenticated but lacking permission → **403**

---

## 6. Tenant isolation (Phase 2)

See [ADR-008](./10-adr/008-tenant-isolation.md).

- Application-level `tenant_id` on tenant-owned tables
- Tenant-scoped queries: `findUserById(tenantId, userId)`
- Cross-tenant reads return **404** (no existence leak)
- Role assignment validates roles belong to the same tenant
- PostgreSQL RLS deferred to Phase 16 (defense-in-depth)

---

## 7. Data scope — future extension

Phase 2 permissions store `metadata` JSONB for future use.

Planned evolution (not implemented yet):

```
resource + action + scope + conditions
scopes: GLOBAL | COUNTRY | REGION | BRANCH | TEAM | SELF | CUSTOM
```

`AuthzContext.scope` / `attributes` are reserved on `can()` for ABAC without changing call sites.

---

## 8. Field-level authorization — future

Form engine (Phase 4+) will consult authorization for:

- `FIELD:VIEW`
- `FIELD:EDIT`
- `FIELD:MASK`

Phase 2 establishes the permission catalog pattern and engine; field policies are not seeded yet.

---

## 9. Audit

Table `audit_logs` records security events without passwords/tokens/secrets.

Examples: `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `LOGOUT`, `AUTHORIZATION_DENIED`, `ROLE_ASSIGNED`, `PERMISSION_CHANGED`, `USER_SUSPENDED`.

---

## 10. AI authorization — future integration

AI tools (Phase 13) must declare `requiredPermissions` and call the same `AuthorizationService` / `can()` before execution. Agents inherit the acting principal’s tenant + permissions and cannot escalate.

---

## 11. Bootstrap (development only)

```bash
pnpm db:migrate
pnpm --filter @insuranex/api seed
```

Uses `SEED_*` and `JWT_SECRET` from `.env`. Refuse production seed unless `ALLOW_PROD_SEED=true`.

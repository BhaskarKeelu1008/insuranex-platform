import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestPrincipal = {
  userId: string;
  tenantId: string;
  email: string;
  roles: string[];
  permissions: string[];
  jti: string;
};

export type RequestContextStore = {
  principal?: RequestPrincipal;
  correlationId: string;
  /** Per-hop request identifier — not a database entity id. */
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
  /** Presentation only — never used for tenant/auth decisions. */
  acceptLanguage?: string;
};

const storage = new AsyncLocalStorage<RequestContextStore>();

export const RequestContext = {
  run<T>(store: RequestContextStore, fn: () => T): T {
    return storage.run(store, fn);
  },
  get(): RequestContextStore {
    const store = storage.getStore();
    if (!store) {
      throw new Error('Request context is not available');
    }
    return store;
  },
  tryGet(): RequestContextStore | undefined {
    return storage.getStore();
  },
  requirePrincipal(): RequestPrincipal {
    const principal = this.get().principal;
    if (!principal) {
      throw new Error('Authenticated principal is required');
    }
    return principal;
  },
};

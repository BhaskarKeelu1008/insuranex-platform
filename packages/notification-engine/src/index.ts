/**
 * @insuranex/notification-engine — Phase 18
 *
 * Event → Definition → Template → Locale → Recipient → Channel → Provider → Delivery
 *
 * External delivery is at-most-once claim + idempotent provider keys.
 * Do NOT claim exactly-once provider delivery (timeouts may duplicate at the edge).
 */

export * from './variables';
export * from './template';
export * from './locale';
export * from './mask';
export * from './providers';
export * from './recipients';
export * from './publish';
export * from './deliveries';
export * from './routes';
export * from './errors';

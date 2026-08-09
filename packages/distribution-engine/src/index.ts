/**
 * Phase 13 — Distribution engine: hierarchy, eligibility, appointments (no product-specific code).
 */

export type ProducerType =
  | 'INDIVIDUAL_AGENT'
  | 'AGENCY'
  | 'BROKER'
  | 'CORPORATE_AGENT'
  | 'PARTNER';

export type ProducerStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'TERMINATED';

export function assertNoCircularParent(args: {
  producerId: string;
  parentProducerId: string | null | undefined;
  /** Map of producerId → parentProducerId for the tenant */
  parentsById: Map<string, string | null>;
}): void {
  if (!args.parentProducerId) return;
  if (args.parentProducerId === args.producerId) {
    throw new Error('PRODUCER_HIERARCHY_CYCLE');
  }
  let current: string | null | undefined = args.parentProducerId;
  const seen = new Set<string>([args.producerId]);
  while (current) {
    if (seen.has(current)) throw new Error('PRODUCER_HIERARCHY_CYCLE');
    seen.add(current);
    current = args.parentsById.get(current) ?? null;
  }
}

export function isAppointmentActive(args: {
  status: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  asOf: Date;
}): boolean {
  if (args.status !== 'ACTIVE') return false;
  if (args.effectiveFrom > args.asOf) return false;
  if (args.effectiveTo && args.effectiveTo < args.asOf) return false;
  return true;
}

export function isLicenseValid(args: {
  status: string;
  expiryDate: Date | null;
  asOf: Date;
}): boolean {
  if (args.status !== 'ACTIVE') return false;
  if (args.expiryDate && args.expiryDate < args.asOf) return false;
  return true;
}

export function isEligibilityActive(args: {
  status: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  asOf: Date;
  lobId?: string | null;
  productId?: string | null;
  rowLobId?: string | null;
  rowProductId?: string | null;
}): boolean {
  if (args.status !== 'ACTIVE') return false;
  if (args.effectiveFrom > args.asOf) return false;
  if (args.effectiveTo && args.effectiveTo < args.asOf) return false;
  if (args.rowLobId && args.lobId && args.rowLobId !== args.lobId) return false;
  if (args.rowProductId && args.productId && args.rowProductId !== args.productId) return false;
  return true;
}

export function buildProducerSnapshot(producer: {
  id: string;
  producerCode: string;
  producerType: string;
  name: string;
  legalName?: string | null;
  channelCode?: string | null;
}): Record<string, unknown> {
  return {
    producerId: producer.id,
    producerCode: producer.producerCode,
    producerType: producer.producerType,
    name: producer.name,
    legalName: producer.legalName ?? null,
    channelCode: producer.channelCode ?? null,
    capturedAt: new Date().toISOString(),
  };
}

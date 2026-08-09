/**
 * Phase 13 — seed distribution channels, demo producers, commission rules.
 */
import {
  commissionRules,
  commissionRuleVersions,
  distributionChannels,
  insuranceLobs,
  insuranceProducts,
  producerAppointments,
  producerLicenses,
  producerProductEligibility,
  producers,
  type Database,
} from '@insuranex/database';
import { and, eq } from 'drizzle-orm';

const CHANNELS = [
  { code: 'DIRECT', name: 'Direct' },
  { code: 'AGENT', name: 'Agent' },
  { code: 'BROKER', name: 'Broker' },
  { code: 'CORPORATE_AGENT', name: 'Corporate agent' },
  { code: 'PARTNER', name: 'Partner' },
  { code: 'BANK_ASSURANCE', name: 'Bancassurance' },
];

export async function seedTenantDistribution(
  db: Database,
  opts: { tenantId: string; userId?: string },
): Promise<void> {
  const channelIds = new Map<string, string>();
  for (const ch of CHANNELS) {
    const [existing] = await db
      .select()
      .from(distributionChannels)
      .where(
        and(eq(distributionChannels.tenantId, opts.tenantId), eq(distributionChannels.code, ch.code)),
      )
      .limit(1);
    if (existing) {
      channelIds.set(ch.code, existing.id);
      continue;
    }
    const [row] = await db
      .insert(distributionChannels)
      .values({
        tenantId: opts.tenantId,
        code: ch.code,
        name: ch.name,
        nameKey: `distribution.channel.${ch.code}`,
        status: 'ACTIVE',
        createdBy: opts.userId,
        updatedBy: opts.userId,
      })
      .returning();
    channelIds.set(ch.code, row!.id);
  }

  const lobs = await db
    .select()
    .from(insuranceLobs)
    .where(eq(insuranceLobs.tenantId, opts.tenantId));
  const products = await db
    .select()
    .from(insuranceProducts)
    .where(eq(insuranceProducts.tenantId, opts.tenantId));
  const lobByCode = new Map(lobs.map((l) => [l.code, l]));
  const productByCode = new Map(products.map((p) => [p.code, p]));

  async function ensureProducer(args: {
    code: string;
    type: 'INDIVIDUAL_AGENT' | 'AGENCY' | 'BROKER' | 'CORPORATE_AGENT' | 'PARTNER';
    name: string;
    channel: string;
    parentCode?: string;
  }) {
    const [existing] = await db
      .select()
      .from(producers)
      .where(and(eq(producers.tenantId, opts.tenantId), eq(producers.producerCode, args.code)))
      .limit(1);
    if (existing) return existing;
    let parentId: string | null = null;
    if (args.parentCode) {
      const [parent] = await db
        .select()
        .from(producers)
        .where(
          and(eq(producers.tenantId, opts.tenantId), eq(producers.producerCode, args.parentCode)),
        )
        .limit(1);
      parentId = parent?.id ?? null;
    }
    const [row] = await db
      .insert(producers)
      .values({
        tenantId: opts.tenantId,
        producerCode: args.code,
        producerType: args.type,
        name: args.name,
        legalName: args.name,
        status: 'ACTIVE',
        channelId: channelIds.get(args.channel) ?? null,
        parentProducerId: parentId,
        effectiveFrom: new Date(`${new Date().getFullYear()}-01-01T00:00:00.000Z`),
        createdBy: opts.userId,
        updatedBy: opts.userId,
      })
      .returning();
    return row!;
  }

  const agency = await ensureProducer({
    code: 'AGENCY-ABC',
    type: 'AGENCY',
    name: 'ABC Insurance Agency',
    channel: 'AGENT',
  });
  const agentA = await ensureProducer({
    code: 'AGT-A',
    type: 'INDIVIDUAL_AGENT',
    name: 'Agent A',
    channel: 'AGENT',
    parentCode: 'AGENCY-ABC',
  });
  const brokerA = await ensureProducer({
    code: 'BRK-A',
    type: 'BROKER',
    name: 'Broker A',
    channel: 'BROKER',
  });
  const brokerB = await ensureProducer({
    code: 'BRK-B',
    type: 'BROKER',
    name: 'Broker B',
    channel: 'BROKER',
  });

  const yearStart = new Date(`${new Date().getFullYear()}-01-01T00:00:00.000Z`);
  const yearEnd = new Date(`${new Date().getFullYear()}-12-31T23:59:59.000Z`);

  for (const producer of [agentA, brokerA, brokerB, agency]) {
    const [lic] = await db
      .select()
      .from(producerLicenses)
      .where(
        and(
          eq(producerLicenses.tenantId, opts.tenantId),
          eq(producerLicenses.producerId, producer.id),
        ),
      )
      .limit(1);
    if (!lic) {
      await db.insert(producerLicenses).values({
        tenantId: opts.tenantId,
        producerId: producer.id,
        licenseNumber: `LIC-${producer.producerCode}`,
        licenseType: 'GENERAL',
        issuingAuthority: 'Demo Authority',
        issueDate: yearStart,
        expiryDate: yearEnd,
        status: 'ACTIVE',
        createdBy: opts.userId,
      });
    }
  }

  const motorLob = lobByCode.get('MOTOR');
  const propertyLob = lobByCode.get('PROPERTY');
  const motorProduct = [...productByCode.values()].find((p) => p.code.includes('MOTOR') || p.code.includes('PRIVATE'));
  const propertyProduct = [...productByCode.values()].find((p) => p.code.includes('PROPERTY'));
  const droneProduct = [...productByCode.values()].find((p) => p.code.includes('DRONE'));

  async function ensureAppointment(producerId: string, lobId: string | null, productId: string | null) {
    const rows = await db
      .select()
      .from(producerAppointments)
      .where(
        and(
          eq(producerAppointments.tenantId, opts.tenantId),
          eq(producerAppointments.producerId, producerId),
        ),
      );
    const exists = rows.some(
      (r) => (r.lobId ?? null) === lobId && (r.productId ?? null) === productId,
    );
    if (exists) return;
    await db.insert(producerAppointments).values({
      tenantId: opts.tenantId,
      producerId,
      lobId,
      productId,
      status: 'ACTIVE',
      effectiveFrom: yearStart,
      effectiveTo: yearEnd,
      reference: `APT-${producerId.slice(0, 8)}`,
      createdBy: opts.userId,
    });
  }

  async function ensureEligibility(producerId: string, lobId: string | null, productId: string | null) {
    const rows = await db
      .select()
      .from(producerProductEligibility)
      .where(
        and(
          eq(producerProductEligibility.tenantId, opts.tenantId),
          eq(producerProductEligibility.producerId, producerId),
        ),
      );
    const exists = rows.some(
      (r) => (r.lobId ?? null) === lobId && (r.productId ?? null) === productId,
    );
    if (exists) return;
    await db.insert(producerProductEligibility).values({
      tenantId: opts.tenantId,
      producerId,
      lobId,
      productId,
      status: 'ACTIVE',
      effectiveFrom: yearStart,
      effectiveTo: yearEnd,
      createdBy: opts.userId,
    });
  }

  if (motorLob) {
    await ensureAppointment(agentA.id, motorLob.id, motorProduct?.id ?? null);
    await ensureEligibility(agentA.id, motorLob.id, motorProduct?.id ?? null);
  }
  if (propertyLob) {
    await ensureAppointment(brokerA.id, propertyLob.id, propertyProduct?.id ?? null);
    await ensureEligibility(brokerA.id, propertyLob.id, propertyProduct?.id ?? null);
  }
  if (droneProduct) {
    await ensureAppointment(brokerA.id, droneProduct.lobId, droneProduct.id);
    await ensureAppointment(brokerB.id, droneProduct.lobId, droneProduct.id);
    await ensureEligibility(brokerA.id, droneProduct.lobId, droneProduct.id);
    await ensureEligibility(brokerB.id, droneProduct.lobId, droneProduct.id);
  }

  const rules: Array<{
    code: string;
    name: string;
    definition: Record<string, unknown>;
  }> = [
    {
      code: 'MOTOR_AGENT_NB',
      name: 'Motor agent new business 10%',
      definition: {
        match: { channel: 'AGENT', lob: 'MOTOR' },
        basis: 'GROSS_PREMIUM',
        rate: '0.10',
      },
    },
    {
      code: 'PROPERTY_BROKER_NB',
      name: 'Property broker new business 12%',
      definition: {
        match: { channel: 'BROKER', lob: 'PROPERTY' },
        basis: 'GROSS_PREMIUM',
        rate: '0.12',
      },
    },
    {
      code: 'DEFAULT_GROSS_10',
      name: 'Default gross premium 10%',
      definition: {
        basis: 'GROSS_PREMIUM',
        rate: '0.10',
      },
    },
  ];

  for (const rule of rules) {
    const [existing] = await db
      .select()
      .from(commissionRules)
      .where(and(eq(commissionRules.tenantId, opts.tenantId), eq(commissionRules.code, rule.code)))
      .limit(1);
    if (existing) continue;
    const [created] = await db
      .insert(commissionRules)
      .values({
        tenantId: opts.tenantId,
        code: rule.code,
        name: rule.name,
        status: 'PUBLISHED',
        currentVersionNumber: 1,
        createdBy: opts.userId,
        updatedBy: opts.userId,
      })
      .returning();
    await db.insert(commissionRuleVersions).values({
      tenantId: opts.tenantId,
      ruleId: created!.id,
      versionNumber: 1,
      status: 'PUBLISHED',
      effectiveFrom: yearStart,
      effectiveTo: null,
      definition: rule.definition,
      publishedAt: new Date(),
      publishedBy: opts.userId,
      createdBy: opts.userId,
    });
  }
}

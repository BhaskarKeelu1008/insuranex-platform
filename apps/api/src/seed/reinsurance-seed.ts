/**
 * Phase 9 — tenant reinsurance demo configuration.
 * Motor QS, Property Surplus + XOL foundation, Commercial Drone Facultative.
 */
import {
  reinsuranceBrokers,
  reinsuranceParticipants,
  reinsurancePrograms,
  reinsuranceTreaties,
  reinsuranceTreatyVersions,
  reinsurers,
  type Database,
} from '@insuranex/database';
import { checksumPayload } from '@insuranex/config-engine';
import { and, eq } from 'drizzle-orm';

type Db = Database;

async function ensureReinsurer(
  db: Db,
  tenantId: string,
  row: { code: string; name: string; countryCode?: string },
) {
  const existing = await db
    .select()
    .from(reinsurers)
    .where(and(eq(reinsurers.tenantId, tenantId), eq(reinsurers.code, row.code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [created] = await db
    .insert(reinsurers)
    .values({
      tenantId,
      code: row.code,
      name: row.name,
      legalName: row.name,
      countryCode: row.countryCode ?? null,
      status: 'ACTIVE',
    })
    .returning();
  return created!;
}

async function ensureBroker(db: Db, tenantId: string, row: { code: string; name: string }) {
  const existing = await db
    .select()
    .from(reinsuranceBrokers)
    .where(and(eq(reinsuranceBrokers.tenantId, tenantId), eq(reinsuranceBrokers.code, row.code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [created] = await db
    .insert(reinsuranceBrokers)
    .values({ tenantId, code: row.code, name: row.name, status: 'ACTIVE' })
    .returning();
  return created!;
}

async function ensureProgram(
  db: Db,
  tenantId: string,
  userId: string,
  row: {
    code: string;
    nameKey: string;
    year: number;
    currencyCode: string;
    priority: number;
  },
) {
  const existing = await db
    .select()
    .from(reinsurancePrograms)
    .where(and(eq(reinsurancePrograms.tenantId, tenantId), eq(reinsurancePrograms.code, row.code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [created] = await db
    .insert(reinsurancePrograms)
    .values({
      tenantId,
      code: row.code,
      nameKey: row.nameKey,
      descriptionKey: `${row.nameKey}.description`,
      underwritingYear: row.year,
      currencyCode: row.currencyCode,
      priority: row.priority,
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      effectiveTo: new Date('2026-12-31T23:59:59.000Z'),
      status: 'ACTIVE',
      createdBy: userId,
      updatedBy: userId,
    })
    .returning();
  return created!;
}

async function ensurePublishedTreaty(
  db: Db,
  args: {
    tenantId: string;
    userId: string;
    programId: string;
    code: string;
    nameKey: string;
    treatyType: 'QUOTA_SHARE' | 'SURPLUS' | 'EXCESS_OF_LOSS' | 'FACULTATIVE';
    currencyCode: string;
    priority: number;
    applicableLobs?: string[];
    applicableProducts?: string[];
    companyRetentionRate?: string;
    cededRate?: string;
    retentionAmount?: string;
    capacityLines?: string;
    attachmentPoint?: string;
    layerLimit?: string;
    participants?: Array<{
      role: 'COMPANY' | 'REINSURER' | 'BROKER';
      code: string;
      shareRate: string;
      reinsurerId?: string | null;
    }>;
    /** Historical V1 effective window for demo (Jan–Jun). */
    splitHistoricalVersions?: boolean;
  },
) {
  const existing = await db
    .select()
    .from(reinsuranceTreaties)
    .where(and(eq(reinsuranceTreaties.tenantId, args.tenantId), eq(reinsuranceTreaties.code, args.code)))
    .limit(1);
  if (existing[0]) return existing[0];

  const [treaty] = await db
    .insert(reinsuranceTreaties)
    .values({
      tenantId: args.tenantId,
      programId: args.programId,
      code: args.code,
      nameKey: args.nameKey,
      descriptionKey: `${args.nameKey}.description`,
      treatyType: args.treatyType,
      currencyCode: args.currencyCode,
      priority: args.priority,
      currentVersionNumber: args.splitHistoricalVersions ? 2 : 1,
      applicableLobs: args.applicableLobs ?? [],
      applicableProducts: args.applicableProducts ?? [],
      applicableCovers: [],
      status: 'ACTIVE',
      createdBy: args.userId,
      updatedBy: args.userId,
    })
    .returning();
  if (!treaty) throw new Error('Failed to seed treaty');

  const participants = args.participants ?? [];
  const payload = { participants, seeded: true };

  if (args.splitHistoricalVersions) {
    const [v1] = await db
      .insert(reinsuranceTreatyVersions)
      .values({
        tenantId: args.tenantId,
        treatyId: treaty.id,
        versionNumber: 1,
        status: 'SUPERSEDED',
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: new Date('2026-06-30T23:59:59.000Z'),
        companyRetentionRate: args.companyRetentionRate ?? null,
        cededRate: args.cededRate ?? null,
        retentionAmount: args.retentionAmount ?? null,
        capacityLines: args.capacityLines ?? null,
        attachmentPoint: args.attachmentPoint ?? null,
        layerLimit: args.layerLimit ?? null,
        payload,
        checksum: checksumPayload(payload),
        publishedAt: new Date('2026-01-01T00:00:00.000Z'),
        publishedBy: args.userId,
        createdBy: args.userId,
        updatedBy: args.userId,
      })
      .returning();
    if (v1 && participants.length) {
      await db.insert(reinsuranceParticipants).values(
        participants.map((p, i) => ({
          tenantId: args.tenantId,
          treatyVersionId: v1.id,
          role: p.role,
          reinsurerId: p.reinsurerId ?? null,
          shareRate: p.shareRate,
          displayOrder: i,
          metadata: { code: p.code },
        })),
      );
    }

    const [v2] = await db
      .insert(reinsuranceTreatyVersions)
      .values({
        tenantId: args.tenantId,
        treatyId: treaty.id,
        versionNumber: 2,
        status: 'PUBLISHED',
        effectiveFrom: new Date('2026-07-01T00:00:00.000Z'),
        effectiveTo: new Date('2026-12-31T23:59:59.000Z'),
        companyRetentionRate: args.companyRetentionRate ?? null,
        cededRate: args.cededRate ?? null,
        retentionAmount: args.retentionAmount ?? null,
        capacityLines: args.capacityLines ?? null,
        attachmentPoint: args.attachmentPoint ?? null,
        layerLimit: args.layerLimit ?? null,
        payload,
        checksum: checksumPayload(payload),
        publishedAt: new Date('2026-07-01T00:00:00.000Z'),
        publishedBy: args.userId,
        createdBy: args.userId,
        updatedBy: args.userId,
      })
      .returning();
    if (v2 && participants.length) {
      await db.insert(reinsuranceParticipants).values(
        participants.map((p, i) => ({
          tenantId: args.tenantId,
          treatyVersionId: v2.id,
          role: p.role,
          reinsurerId: p.reinsurerId ?? null,
          shareRate: p.shareRate,
          displayOrder: i,
          metadata: { code: p.code },
        })),
      );
    }
  } else {
    const [version] = await db
      .insert(reinsuranceTreatyVersions)
      .values({
        tenantId: args.tenantId,
        treatyId: treaty.id,
        versionNumber: 1,
        status: 'PUBLISHED',
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: new Date('2026-12-31T23:59:59.000Z'),
        companyRetentionRate: args.companyRetentionRate ?? null,
        cededRate: args.cededRate ?? null,
        retentionAmount: args.retentionAmount ?? null,
        capacityLines: args.capacityLines ?? null,
        attachmentPoint: args.attachmentPoint ?? null,
        layerLimit: args.layerLimit ?? null,
        payload,
        checksum: checksumPayload(payload),
        publishedAt: new Date('2026-01-01T00:00:00.000Z'),
        publishedBy: args.userId,
        createdBy: args.userId,
        updatedBy: args.userId,
      })
      .returning();
    if (version && participants.length) {
      await db.insert(reinsuranceParticipants).values(
        participants.map((p, i) => ({
          tenantId: args.tenantId,
          treatyVersionId: version.id,
          role: p.role,
          reinsurerId: p.reinsurerId ?? null,
          shareRate: p.shareRate,
          displayOrder: i,
          metadata: { code: p.code },
        })),
      );
    }
  }

  return treaty;
}

export async function seedTenantReinsurance(
  db: Db,
  opts: { tenantId: string; userId: string; includeDrone: boolean; currencyCode: string },
): Promise<void> {
  const reA = await ensureReinsurer(db, opts.tenantId, {
    code: 'RE_ALPHA',
    name: 'Alpha Re',
    countryCode: 'SG',
  });
  const reB = await ensureReinsurer(db, opts.tenantId, {
    code: 'RE_BETA',
    name: 'Beta Re',
    countryCode: 'GB',
  });
  await ensureBroker(db, opts.tenantId, { code: 'BRK_GLOBAL', name: 'Global Re Broker' });

  const motorProgram = await ensureProgram(db, opts.tenantId, opts.userId, {
    code: 'MOTOR_2026',
    nameKey: 'ri.program.MOTOR_2026',
    year: 2026,
    currencyCode: opts.currencyCode,
    priority: 100,
  });
  const propertyProgram = await ensureProgram(db, opts.tenantId, opts.userId, {
    code: 'PROPERTY_2026',
    nameKey: 'ri.program.PROPERTY_2026',
    year: 2026,
    currencyCode: opts.currencyCode === 'USD' ? 'INR' : opts.currencyCode,
    priority: 100,
  });

  await ensurePublishedTreaty(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    programId: motorProgram.id,
    code: 'MOTOR_QS_60',
    nameKey: 'ri.treaty.MOTOR_QS_60',
    treatyType: 'QUOTA_SHARE',
    currencyCode: opts.currencyCode,
    priority: 100,
    applicableLobs: ['MOTOR'],
    applicableProducts: ['MOTOR_PRIVATE_CAR', '*'],
    companyRetentionRate: '0.40',
    cededRate: '0.60',
    participants: [
      { role: 'COMPANY', code: 'COMPANY', shareRate: '0.40' },
      { role: 'REINSURER', code: 'RE_ALPHA', shareRate: '0.60', reinsurerId: reA.id },
    ],
    splitHistoricalVersions: true,
  });

  await ensurePublishedTreaty(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    programId: propertyProgram.id,
    code: 'PROPERTY_SURPLUS_2026',
    nameKey: 'ri.treaty.PROPERTY_SURPLUS_2026',
    treatyType: 'SURPLUS',
    currencyCode: propertyProgram.currencyCode,
    priority: 50,
    applicableLobs: ['PROPERTY'],
    applicableProducts: ['STANDARD_PROPERTY', '*'],
    retentionAmount: '1000000',
    capacityLines: '5',
  });

  await ensurePublishedTreaty(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    programId: propertyProgram.id,
    code: 'PROPERTY_XOL_2026',
    nameKey: 'ri.treaty.PROPERTY_XOL_2026',
    treatyType: 'EXCESS_OF_LOSS',
    currencyCode: propertyProgram.currencyCode,
    priority: 80,
    applicableLobs: ['PROPERTY'],
    applicableProducts: [],
    attachmentPoint: '1000000',
    layerLimit: '2000000',
  });

  if (opts.includeDrone) {
    const droneProgram = await ensureProgram(db, opts.tenantId, opts.userId, {
      code: 'DRONE_2026',
      nameKey: 'ri.program.DRONE_2026',
      year: 2026,
      currencyCode: opts.currencyCode,
      priority: 10,
    });
    await ensurePublishedTreaty(db, {
      tenantId: opts.tenantId,
      userId: opts.userId,
      programId: droneProgram.id,
      code: 'DRONE_FAC_2026',
      nameKey: 'ri.treaty.DRONE_FAC_2026',
      treatyType: 'FACULTATIVE',
      currencyCode: opts.currencyCode,
      priority: 10,
      applicableProducts: ['COMMERCIAL_DRONE'],
      participants: [
        { role: 'COMPANY', code: 'COMPANY', shareRate: '0.50' },
        { role: 'REINSURER', code: 'RE_ALPHA', shareRate: '0.30', reinsurerId: reA.id },
        { role: 'REINSURER', code: 'RE_BETA', shareRate: '0.20', reinsurerId: reB.id },
      ],
    });
  }
}

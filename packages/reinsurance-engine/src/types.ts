import {
  moneyFromDecimal,
  moneyMulRate,
  moneySub,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';
import { assertConfigStatusTransition, type ConfigStatus } from '@insuranex/config-engine';

export type ReinsuranceTreatyType = 'QUOTA_SHARE' | 'SURPLUS' | 'EXCESS_OF_LOSS' | 'FACULTATIVE';

export type ReinsuranceParticipantRole = 'COMPANY' | 'REINSURER' | 'BROKER';

export type ReinsuranceParticipantInput = {
  role: ReinsuranceParticipantRole;
  code: string;
  shareRate: string;
  reinsurerId?: string | null;
  brokerId?: string | null;
};

export type TreatyVersionConfig = {
  id: string;
  treatyId: string;
  treatyCode: string;
  treatyType: ReinsuranceTreatyType;
  versionNumber: number;
  priority: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  currencyCode: string;
  companyRetentionRate?: string | null;
  cededRate?: string | null;
  retentionAmount?: string | null;
  capacityLines?: string | null;
  layerLimit?: string | null;
  attachmentPoint?: string | null;
  applicableLobs: string[];
  applicableProducts: string[];
  applicableCovers: string[];
  participants: ReinsuranceParticipantInput[];
  /** Optional min SI eligibility as decimal string. */
  minSumInsured?: string | null;
};

export type AllocationRiskInput = {
  riskId: string;
  riskReference?: string | null;
  fieldValues: Record<string, unknown>;
  coverCodes: string[];
  sumInsured: string;
  premium: string;
  lobCode?: string;
  productCode?: string;
};

export type AllocationComponentResult = {
  role: ReinsuranceParticipantRole;
  participantCode: string;
  shareRate: string;
  sumInsured: string;
  premium: string;
  reinsurerId?: string | null;
  brokerId?: string | null;
  displayOrder: number;
};

export type AllocationResult = {
  treatyId: string;
  treatyCode: string;
  treatyVersionId: string;
  treatyVersionNumber: number;
  treatyType: ReinsuranceTreatyType;
  riskId: string;
  currencyCode: string;
  grossSumInsured: string;
  grossPremium: string;
  retentionSumInsured: string;
  retentionPremium: string;
  cededSumInsured: string;
  cededPremium: string;
  retentionRate: string;
  cededRate: string;
  coverCode?: string | null;
  components: AllocationComponentResult[];
  snapshot: Record<string, unknown>;
  calculationTrace: Record<string, unknown>;
};

export type FxReferenceStub = {
  sourceCurrency: string;
  targetCurrency: string;
  rate: string;
  rateDate: string;
  roundingMode: string;
};

/** AI advisory extension points only — never authoritative for allocation. */
export type ReinsuranceAiExtensionPoint = {
  explainTreaty?: unknown;
  recommendTreaty?: unknown;
  detectException?: unknown;
};

export const reinsuranceAiExtensionPoint: ReinsuranceAiExtensionPoint = {};

export function scaleForCurrency(currencyCode: string): number {
  const zeroDecimal = new Set(['VND', 'JPY', 'KRW']);
  return zeroDecimal.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function resolveSumInsuredFromFields(fieldValues: Record<string, unknown>): string {
  const keys = [
    'risk.sumInsured',
    'vehicle.value',
    'property.buildingValue',
    'drone.value',
    'marine.cargoValue',
  ];
  for (const key of keys) {
    const v = fieldValues[key];
    if (v !== undefined && v !== null && String(v) !== '') return String(v);
  }
  return '0';
}

export function buildAllocationKey(parts: {
  policyVersionId: string;
  riskId: string;
  treatyVersionId: string;
  coverCode?: string | null;
}): string {
  return [parts.policyVersionId, parts.riskId, parts.treatyVersionId, parts.coverCode ?? '*'].join(':');
}

export function buildReinsuranceExecutionKey(parts: {
  policyId: string;
  policyVersionId: string;
  configFingerprint: string;
}): string {
  return `${parts.policyId}:${parts.policyVersionId}:${parts.configFingerprint}`;
}

export function assertTreatyVersionTransition(from: ConfigStatus, to: ConfigStatus): void {
  assertConfigStatusTransition(from, to);
}

export function validateParticipantShares(participants: ReinsuranceParticipantInput[]): {
  valid: boolean;
  totalShare: string;
  issues: string[];
} {
  const issues: string[] = [];
  let totalMinor = 0n;
  const scale = 10;
  for (const p of participants) {
    const rate = moneyFromDecimal(p.shareRate, 'RATE', scale);
    if (rate.minor < 0n) issues.push(`Negative share for ${p.code}`);
    totalMinor += rate.minor;
  }
  const expected = moneyFromDecimal('1', 'RATE', scale).minor;
  // Allow company + reinsurers to sum to 1.0
  if (totalMinor !== expected && participants.length > 0) {
    issues.push('PARTICIPANT_SHARES_INVALID');
  }
  const total = moneyToDecimalString({ minor: totalMinor, scale, currencyCode: 'RATE' });
  return { valid: issues.length === 0, totalShare: total, issues };
}

function isEffectiveOn(asOf: Date, from: Date, to: Date | null): boolean {
  if (asOf < from) return false;
  if (to && asOf > to) return false;
  return true;
}

export function selectHistoricalTreatyVersion<T extends { effectiveFrom: Date; effectiveTo: Date | null; versionNumber: number; status: string }>(
  versions: T[],
  asOf: Date,
): T | null {
  const published = versions
    .filter((v) => v.status === 'PUBLISHED' || v.status === 'SUPERSEDED')
    .filter((v) => isEffectiveOn(asOf, v.effectiveFrom, v.effectiveTo))
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return published[0] ?? null;
}

export function isTreatyEligible(
  treaty: TreatyVersionConfig,
  input: {
    lobCode?: string;
    productCode?: string;
    coverCodes: string[];
    sumInsured: string;
    asOf: Date;
  },
): boolean {
  if (!isEffectiveOn(input.asOf, treaty.effectiveFrom, treaty.effectiveTo)) return false;
  if (treaty.applicableLobs.length && input.lobCode && !treaty.applicableLobs.includes(input.lobCode) && !treaty.applicableLobs.includes('*')) {
    return false;
  }
  if (
    treaty.applicableProducts.length &&
    input.productCode &&
    !treaty.applicableProducts.includes(input.productCode) &&
    !treaty.applicableProducts.includes('*')
  ) {
    return false;
  }
  if (treaty.applicableCovers.length) {
    const hit = input.coverCodes.some((c) => treaty.applicableCovers.includes(c) || treaty.applicableCovers.includes('*'));
    if (!hit) return false;
  }
  if (treaty.minSumInsured) {
    const scale = 6;
    const si = moneyFromDecimal(input.sumInsured, 'SI', scale);
    const min = moneyFromDecimal(treaty.minSumInsured, 'SI', scale);
    if (si.minor < min.minor) return false;
  }
  return true;
}

/**
 * Deterministic treaty selection.
 * Lower priority number wins. Facultative typically seeded with priority 10, QS with 100.
 * Ambiguous same-priority conflicts raise CONFIGURATION_CONFLICT.
 */
export function selectTreatyForRisk(
  treaties: TreatyVersionConfig[],
  risk: AllocationRiskInput,
  asOf: Date,
): { treaty: TreatyVersionConfig | null; conflict?: string } {
  const eligible = treaties
    .filter((t) =>
      isTreatyEligible(t, {
        lobCode: risk.lobCode,
        productCode: risk.productCode,
        coverCodes: risk.coverCodes,
        sumInsured: risk.sumInsured,
        asOf,
      }),
    )
    .sort((a, b) => a.priority - b.priority || a.treatyCode.localeCompare(b.treatyCode));

  if (!eligible.length) return { treaty: null };
  const top = eligible[0]!;
  const same = eligible.filter((t) => t.priority === top.priority);
  if (same.length > 1) {
    return {
      treaty: null,
      conflict: `CONFIGURATION_CONFLICT: multiple treaties at priority ${top.priority}: ${same.map((t) => t.treatyCode).join(', ')}`,
    };
  }
  return { treaty: top };
}

function allocateByShares(args: {
  currencyCode: string;
  grossSi: string;
  grossPremium: string;
  participants: ReinsuranceParticipantInput[];
}): {
  retentionSi: string;
  retentionPremium: string;
  cededSi: string;
  cededPremium: string;
  retentionRate: string;
  cededRate: string;
  components: AllocationComponentResult[];
} {
  const scale = scaleForCurrency(args.currencyCode);
  const grossSi = moneyFromDecimal(args.grossSi, args.currencyCode, scale);
  const grossPrem = moneyFromDecimal(args.grossPremium, args.currencyCode, scale);

  const company = args.participants.find((p) => p.role === 'COMPANY');
  const retentionRate = company?.shareRate ?? '0';
  const retentionSiM = moneyMulRate(grossSi, retentionRate);
  const retentionPremM = moneyMulRate(grossPrem, retentionRate);
  const cededSiM = moneySub(grossSi, retentionSiM);
  const cededPremM = moneySub(grossPrem, retentionPremM);

  const components: AllocationComponentResult[] = args.participants.map((p, i) => ({
    role: p.role,
    participantCode: p.code,
    shareRate: p.shareRate,
    sumInsured: moneyToDecimalString(moneyMulRate(grossSi, p.shareRate)),
    premium: moneyToDecimalString(moneyMulRate(grossPrem, p.shareRate)),
    reinsurerId: p.reinsurerId ?? null,
    brokerId: p.brokerId ?? null,
    displayOrder: i,
  }));

  const cededRate = moneyToDecimalString(
    moneySub(moneyFromDecimal('1', 'RATE', 10), moneyFromDecimal(retentionRate, 'RATE', 10)),
  );

  return {
    retentionSi: moneyToDecimalString(retentionSiM),
    retentionPremium: moneyToDecimalString(retentionPremM),
    cededSi: moneyToDecimalString(cededSiM),
    cededPremium: moneyToDecimalString(cededPremM),
    retentionRate,
    cededRate,
    components,
  };
}

export function allocateQuotaShare(args: {
  currencyCode: string;
  grossSumInsured: string;
  grossPremium: string;
  companyRetentionRate: string;
  cededRate: string;
  participants?: ReinsuranceParticipantInput[];
}): ReturnType<typeof allocateByShares> & { trace: Record<string, unknown> } {
  const participants =
    args.participants && args.participants.length
      ? args.participants
      : [
          { role: 'COMPANY' as const, code: 'COMPANY', shareRate: args.companyRetentionRate },
          { role: 'REINSURER' as const, code: 'TREATY_POOL', shareRate: args.cededRate },
        ];
  const shareCheck = validateParticipantShares(participants);
  if (!shareCheck.valid) {
    throw new Error(`Invalid quota share participants: ${shareCheck.issues.join(', ')}`);
  }
  const allocated = allocateByShares({
    currencyCode: args.currencyCode,
    grossSi: args.grossSumInsured,
    grossPremium: args.grossPremium,
    participants,
  });
  return {
    ...allocated,
    trace: {
      method: 'QUOTA_SHARE',
      companyRetentionRate: args.companyRetentionRate,
      cededRate: args.cededRate,
      grossSumInsured: args.grossSumInsured,
      grossPremium: args.grossPremium,
      result: {
        retentionSumInsured: allocated.retentionSi,
        cededSumInsured: allocated.cededSi,
        retentionPremium: allocated.retentionPremium,
        cededPremium: allocated.cededPremium,
      },
    },
  };
}

export function allocateSurplus(args: {
  currencyCode: string;
  grossSumInsured: string;
  grossPremium: string;
  retentionAmount: string;
  capacityLines: string;
}): {
  retentionSi: string;
  retentionPremium: string;
  cededSi: string;
  cededPremium: string;
  retentionRate: string;
  cededRate: string;
  components: AllocationComponentResult[];
  trace: Record<string, unknown>;
} {
  const scale = scaleForCurrency(args.currencyCode);
  const grossSi = moneyFromDecimal(args.grossSumInsured, args.currencyCode, scale);
  const grossPrem = moneyFromDecimal(args.grossPremium, args.currencyCode, scale);
  const retention = moneyFromDecimal(args.retentionAmount, args.currencyCode, scale);
  const lines = Number(args.capacityLines);
  if (!(lines > 0)) throw new Error('Invalid surplus capacity lines');

  const capacity = moneyMulRate(retention, String(lines));
  const maxCeded = capacity; // retention is 1 line; capacity is N lines surplus
  // Surplus ceded = min(max(SI - retention, 0), capacity)
  let cededSiM = moneyZero(args.currencyCode, scale);
  if (grossSi.minor > retention.minor) {
    const excess = moneySub(grossSi, retention);
    cededSiM = excess.minor > maxCeded.minor ? maxCeded : excess;
  }
  const retentionSiM = moneySub(grossSi, cededSiM);

  // Pro-rate premium by SI shares (deterministic)
  const retentionRate =
    grossSi.minor === 0n
      ? '1'
      : moneyToDecimalString({
          minor: (retentionSiM.minor * 10n ** 10n) / grossSi.minor,
          scale: 10,
          currencyCode: 'RATE',
        });
  const cededRate =
    grossSi.minor === 0n
      ? '0'
      : moneyToDecimalString({
          minor: (cededSiM.minor * 10n ** 10n) / grossSi.minor,
          scale: 10,
          currencyCode: 'RATE',
        });

  const retentionPremM = moneyMulRate(grossPrem, retentionRate);
  const cededPremM = moneySub(grossPrem, retentionPremM);

  const components: AllocationComponentResult[] = [
    {
      role: 'COMPANY',
      participantCode: 'COMPANY',
      shareRate: retentionRate,
      sumInsured: moneyToDecimalString(retentionSiM),
      premium: moneyToDecimalString(retentionPremM),
      displayOrder: 0,
    },
    {
      role: 'REINSURER',
      participantCode: 'SURPLUS_POOL',
      shareRate: cededRate,
      sumInsured: moneyToDecimalString(cededSiM),
      premium: moneyToDecimalString(cededPremM),
      displayOrder: 1,
    },
  ];

  return {
    retentionSi: moneyToDecimalString(retentionSiM),
    retentionPremium: moneyToDecimalString(retentionPremM),
    cededSi: moneyToDecimalString(cededSiM),
    cededPremium: moneyToDecimalString(cededPremM),
    retentionRate,
    cededRate,
    components,
    trace: {
      method: 'SURPLUS',
      retentionAmount: args.retentionAmount,
      capacityLines: args.capacityLines,
      capacity: moneyToDecimalString(capacity),
      grossSumInsured: args.grossSumInsured,
      result: {
        retentionSumInsured: moneyToDecimalString(retentionSiM),
        cededSumInsured: moneyToDecimalString(cededSiM),
      },
    },
  };
}

/** XOL foundation — represents attachment + limit; no event aggregation. */
export function allocateExcessOfLoss(args: {
  currencyCode: string;
  grossSumInsured: string;
  grossPremium: string;
  attachmentPoint: string;
  layerLimit: string;
}): {
  retentionSi: string;
  retentionPremium: string;
  cededSi: string;
  cededPremium: string;
  retentionRate: string;
  cededRate: string;
  components: AllocationComponentResult[];
  trace: Record<string, unknown>;
  extensionPoint: { eventAggregation: null; catastropheModeling: null };
} {
  const scale = scaleForCurrency(args.currencyCode);
  const grossSi = moneyFromDecimal(args.grossSumInsured, args.currencyCode, scale);
  const attachment = moneyFromDecimal(args.attachmentPoint, args.currencyCode, scale);
  const limit = moneyFromDecimal(args.layerLimit, args.currencyCode, scale);

  // Foundation: layer exposure = min(max(SI - attachment, 0), limit)
  let layerExposure = moneyZero(args.currencyCode, scale);
  if (grossSi.minor > attachment.minor) {
    const above = moneySub(grossSi, attachment);
    layerExposure = above.minor > limit.minor ? limit : above;
  }
  const retentionSiM = moneySub(grossSi, layerExposure);
  const grossPrem = moneyFromDecimal(args.grossPremium, args.currencyCode, scale);
  const retentionRate =
    grossSi.minor === 0n
      ? '1'
      : moneyToDecimalString({
          minor: (retentionSiM.minor * 10n ** 10n) / grossSi.minor,
          scale: 10,
          currencyCode: 'RATE',
        });
  const cededRate =
    grossSi.minor === 0n
      ? '0'
      : moneyToDecimalString({
          minor: (layerExposure.minor * 10n ** 10n) / grossSi.minor,
          scale: 10,
          currencyCode: 'RATE',
        });
  const retentionPremM = moneyMulRate(grossPrem, retentionRate);
  const cededPremM = moneySub(grossPrem, retentionPremM);

  return {
    retentionSi: moneyToDecimalString(retentionSiM),
    retentionPremium: moneyToDecimalString(retentionPremM),
    cededSi: moneyToDecimalString(layerExposure),
    cededPremium: moneyToDecimalString(cededPremM),
    retentionRate,
    cededRate,
    components: [
      {
        role: 'COMPANY',
        participantCode: 'COMPANY',
        shareRate: retentionRate,
        sumInsured: moneyToDecimalString(retentionSiM),
        premium: moneyToDecimalString(retentionPremM),
        displayOrder: 0,
      },
      {
        role: 'REINSURER',
        participantCode: 'XOL_LAYER',
        shareRate: cededRate,
        sumInsured: moneyToDecimalString(layerExposure),
        premium: moneyToDecimalString(cededPremM),
        displayOrder: 1,
      },
    ],
    trace: {
      method: 'EXCESS_OF_LOSS',
      attachmentPoint: args.attachmentPoint,
      layerLimit: args.layerLimit,
      layerExposure: moneyToDecimalString(layerExposure),
      note: 'Foundation only — no event aggregation or catastrophe modeling',
    },
    extensionPoint: { eventAggregation: null, catastropheModeling: null },
  };
}

export function allocateFacultative(args: {
  currencyCode: string;
  grossSumInsured: string;
  grossPremium: string;
  participants: ReinsuranceParticipantInput[];
}): ReturnType<typeof allocateByShares> & { trace: Record<string, unknown> } {
  const shareCheck = validateParticipantShares(args.participants);
  if (!shareCheck.valid) {
    throw new Error(`Invalid facultative participants: ${shareCheck.issues.join(', ')}`);
  }
  const allocated = allocateByShares({
    currencyCode: args.currencyCode,
    grossSi: args.grossSumInsured,
    grossPremium: args.grossPremium,
    participants: args.participants,
  });
  return {
    ...allocated,
    trace: {
      method: 'FACULTATIVE',
      participants: args.participants,
      result: {
        retentionSumInsured: allocated.retentionSi,
        cededSumInsured: allocated.cededSi,
      },
    },
  };
}

export function allocateRiskAgainstTreaty(args: {
  treaty: TreatyVersionConfig;
  risk: AllocationRiskInput;
  currencyCode: string;
}): AllocationResult {
  const { treaty, risk } = args;
  const currencyCode = args.currencyCode;

  let allocated: ReturnType<typeof allocateByShares> & { trace: Record<string, unknown> };

  switch (treaty.treatyType) {
    case 'QUOTA_SHARE':
      allocated = allocateQuotaShare({
        currencyCode,
        grossSumInsured: risk.sumInsured,
        grossPremium: risk.premium,
        companyRetentionRate: treaty.companyRetentionRate ?? '0.40',
        cededRate: treaty.cededRate ?? '0.60',
        participants: treaty.participants,
      });
      break;
    case 'SURPLUS': {
      const surplus = allocateSurplus({
        currencyCode,
        grossSumInsured: risk.sumInsured,
        grossPremium: risk.premium,
        retentionAmount: treaty.retentionAmount ?? '0',
        capacityLines: treaty.capacityLines ?? '1',
      });
      allocated = surplus;
      break;
    }
    case 'EXCESS_OF_LOSS': {
      const xol = allocateExcessOfLoss({
        currencyCode,
        grossSumInsured: risk.sumInsured,
        grossPremium: risk.premium,
        attachmentPoint: treaty.attachmentPoint ?? '0',
        layerLimit: treaty.layerLimit ?? '0',
      });
      allocated = xol;
      break;
    }
    case 'FACULTATIVE':
      allocated = allocateFacultative({
        currencyCode,
        grossSumInsured: risk.sumInsured,
        grossPremium: risk.premium,
        participants: treaty.participants,
      });
      break;
    default:
      throw new Error(`Unsupported treaty type: ${treaty.treatyType}`);
  }

  return {
    treatyId: treaty.treatyId,
    treatyCode: treaty.treatyCode,
    treatyVersionId: treaty.id,
    treatyVersionNumber: treaty.versionNumber,
    treatyType: treaty.treatyType,
    riskId: risk.riskId,
    currencyCode,
    grossSumInsured: risk.sumInsured,
    grossPremium: risk.premium,
    retentionSumInsured: allocated.retentionSi,
    retentionPremium: allocated.retentionPremium,
    cededSumInsured: allocated.cededSi,
    cededPremium: allocated.cededPremium,
    retentionRate: allocated.retentionRate,
    cededRate: allocated.cededRate,
    components: allocated.components,
    snapshot: {
      treaty: {
        id: treaty.treatyId,
        code: treaty.treatyCode,
        type: treaty.treatyType,
        versionId: treaty.id,
        versionNumber: treaty.versionNumber,
        companyRetentionRate: treaty.companyRetentionRate,
        cededRate: treaty.cededRate,
        retentionAmount: treaty.retentionAmount,
        capacityLines: treaty.capacityLines,
        attachmentPoint: treaty.attachmentPoint,
        layerLimit: treaty.layerLimit,
        participants: treaty.participants,
      },
      risk: {
        id: risk.riskId,
        sumInsured: risk.sumInsured,
        premium: risk.premium,
        lobCode: risk.lobCode,
        productCode: risk.productCode,
        coverCodes: risk.coverCodes,
      },
      currencyCode,
      calculatedAt: new Date().toISOString(),
    },
    calculationTrace: allocated.trace,
  };
}

export function allocatePolicyRisks(args: {
  treaties: TreatyVersionConfig[];
  risks: AllocationRiskInput[];
  currencyCode: string;
  asOf: Date;
}): { allocations: AllocationResult[]; conflicts: string[] } {
  const allocations: AllocationResult[] = [];
  const conflicts: string[] = [];
  for (const risk of args.risks) {
    const selected = selectTreatyForRisk(args.treaties, risk, args.asOf);
    if (selected.conflict) {
      conflicts.push(selected.conflict);
      continue;
    }
    if (!selected.treaty) continue;
    allocations.push(
      allocateRiskAgainstTreaty({
        treaty: selected.treaty,
        risk,
        currencyCode: args.currencyCode,
      }),
    );
  }
  return { allocations, conflicts };
}

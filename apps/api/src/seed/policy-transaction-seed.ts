/**
 * Phase 8 — platform policy transaction / endorsement type catalog.
 * Tenant-null rows are shared; products filter via applicableProducts (empty = all).
 */
import { policyTransactionTypes, type Database } from '@insuranex/database';
import { and, eq, isNull } from 'drizzle-orm';

type Db = Database;

type TxTypeSeed = {
  code: string;
  nameKey: string;
  descriptionKey: string;
  transactionKind: 'ENDORSEMENT' | 'CANCELLATION' | 'REINSTATEMENT' | 'CORRECTION';
  applicableLobs?: string[];
  applicableProducts?: string[];
  allowedFields?: string[];
  allowedSections?: string[];
  requiresApproval?: boolean;
  recalculationRequired?: boolean;
  documentGenerationRequired?: boolean;
  allowBackdating?: boolean;
};

const PLATFORM_TYPES: TxTypeSeed[] = [
  {
    code: 'ADDRESS_CHANGE',
    nameKey: 'txn.type.ADDRESS_CHANGE',
    descriptionKey: 'txn.type.ADDRESS_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: ['property.address', 'customer.address', 'customer.addressLine1'],
    allowedSections: ['customer', 'risk'],
    recalculationRequired: false,
  },
  {
    code: 'CUSTOMER_CHANGE',
    nameKey: 'txn.type.CUSTOMER_CHANGE',
    descriptionKey: 'txn.type.CUSTOMER_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: ['customer.name', 'customer.fullName', 'party.name'],
    allowedSections: ['customer'],
    requiresApproval: true,
  },
  {
    code: 'VEHICLE_CHANGE',
    nameKey: 'txn.type.VEHICLE_CHANGE',
    descriptionKey: 'txn.type.VEHICLE_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    applicableLobs: ['MOTOR'],
    allowedFields: [
      'vehicle.registrationNumber',
      'vehicle.make',
      'vehicle.model',
      'vehicle.year',
      'vehicle.value',
    ],
    allowedSections: ['risk'],
    recalculationRequired: true,
  },
  {
    code: 'RISK_CHANGE',
    nameKey: 'txn.type.RISK_CHANGE',
    descriptionKey: 'txn.type.RISK_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: [],
    allowedSections: ['risk'],
    recalculationRequired: true,
  },
  {
    code: 'COVER_ADD',
    nameKey: 'txn.type.COVER_ADD',
    descriptionKey: 'txn.type.COVER_ADD.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: [],
    allowedSections: ['covers'],
    recalculationRequired: true,
    requiresApproval: false,
  },
  {
    code: 'COVER_REMOVE',
    nameKey: 'txn.type.COVER_REMOVE',
    descriptionKey: 'txn.type.COVER_REMOVE.description',
    transactionKind: 'ENDORSEMENT',
    allowedSections: ['covers'],
    recalculationRequired: true,
    requiresApproval: true,
  },
  {
    code: 'SUM_INSURED_CHANGE',
    nameKey: 'txn.type.SUM_INSURED_CHANGE',
    descriptionKey: 'txn.type.SUM_INSURED_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: ['risk.sumInsured', 'vehicle.value', 'property.buildingValue', 'drone.value'],
    allowedSections: ['risk'],
    recalculationRequired: true,
    requiresApproval: true,
  },
  {
    code: 'DEDUCTIBLE_CHANGE',
    nameKey: 'txn.type.DEDUCTIBLE_CHANGE',
    descriptionKey: 'txn.type.DEDUCTIBLE_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedSections: ['covers'],
    recalculationRequired: true,
  },
  {
    code: 'POLICY_PERIOD_CHANGE',
    nameKey: 'txn.type.POLICY_PERIOD_CHANGE',
    descriptionKey: 'txn.type.POLICY_PERIOD_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: ['policy.startDate', 'policy.endDate'],
    allowedSections: ['policy'],
    recalculationRequired: true,
    requiresApproval: true,
  },
  {
    code: 'CONTACT_CHANGE',
    nameKey: 'txn.type.CONTACT_CHANGE',
    descriptionKey: 'txn.type.CONTACT_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    allowedFields: ['customer.email', 'customer.phone', 'party.email', 'party.phone'],
    allowedSections: ['customer'],
    recalculationRequired: false,
    documentGenerationRequired: false,
  },
  {
    code: 'GENERAL_CORRECTION',
    nameKey: 'txn.type.GENERAL_CORRECTION',
    descriptionKey: 'txn.type.GENERAL_CORRECTION.description',
    transactionKind: 'CORRECTION',
    allowedSections: ['risk', 'customer'],
    recalculationRequired: false,
    requiresApproval: true,
  },
  {
    code: 'CANCELLATION',
    nameKey: 'txn.type.CANCELLATION',
    descriptionKey: 'txn.type.CANCELLATION.description',
    transactionKind: 'CANCELLATION',
    requiresApproval: true,
    recalculationRequired: false,
    documentGenerationRequired: true,
  },
  {
    code: 'REINSTATEMENT',
    nameKey: 'txn.type.REINSTATEMENT',
    descriptionKey: 'txn.type.REINSTATEMENT.description',
    transactionKind: 'REINSTATEMENT',
    requiresApproval: true,
    recalculationRequired: false,
    documentGenerationRequired: true,
  },
  {
    code: 'DRONE_CHANGE',
    nameKey: 'txn.type.DRONE_CHANGE',
    descriptionKey: 'txn.type.DRONE_CHANGE.description',
    transactionKind: 'ENDORSEMENT',
    applicableLobs: ['COMMERCIAL', 'SPECIALTY'],
    applicableProducts: ['COMMERCIAL_DRONE', '*'],
    allowedFields: ['drone.serialNumber', 'drone.model', 'drone.value', 'drone.usage'],
    allowedSections: ['risk'],
    recalculationRequired: true,
  },
];

export async function seedPlatformPolicyTransactionTypes(db: Db): Promise<void> {
  for (const row of PLATFORM_TYPES) {
    const existing = await db
      .select({ id: policyTransactionTypes.id })
      .from(policyTransactionTypes)
      .where(and(isNull(policyTransactionTypes.tenantId), eq(policyTransactionTypes.code, row.code)))
      .limit(1);
    if (existing[0]) continue;

    await db.insert(policyTransactionTypes).values({
      tenantId: null,
      code: row.code,
      nameKey: row.nameKey,
      descriptionKey: row.descriptionKey,
      transactionKind: row.transactionKind,
      applicableLobs: row.applicableLobs ?? [],
      applicableProducts: row.applicableProducts ?? [],
      allowedFields: row.allowedFields ?? [],
      allowedSections: row.allowedSections ?? [],
      requiresApproval: row.requiresApproval ?? false,
      recalculationRequired: row.recalculationRequired ?? false,
      documentGenerationRequired: row.documentGenerationRequired ?? true,
      allowBackdating: row.allowBackdating ?? false,
      status: 'ACTIVE',
      metadata: { phase: 8 },
    });
  }
}

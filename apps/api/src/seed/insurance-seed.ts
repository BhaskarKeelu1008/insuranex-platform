/**
 * Phase 5 GI domain seed — platform covers/risk types/templates + per-tenant LOBs/products.
 */
import { checksumPayload } from '@insuranex/config-engine';
import {
  configurationItems,
  configurationVersions,
  createDb,
  fieldDefinitions,
  insuranceCoverAssignments,
  insuranceCovers,
  insuranceFieldAssignments,
  insuranceLobs,
  insuranceProductRisks,
  insuranceProducts,
  insuranceProductTemplates,
  insuranceRiskTypes,
  insuranceSubClasses,
} from '@insuranex/database';
import { and, eq, isNull } from 'drizzle-orm';

type Db = ReturnType<typeof createDb>;

const PLATFORM_COVERS: Array<{
  code: string;
  nameKey: string;
  category: string;
  limitConfig?: Record<string, unknown>;
}> = [
  { code: 'OWN_DAMAGE', nameKey: 'cover.own_damage', category: 'MOTOR' },
  { code: 'THIRD_PARTY_LIABILITY', nameKey: 'cover.third_party_liability', category: 'LIABILITY' },
  { code: 'THEFT', nameKey: 'cover.theft', category: 'PROPERTY' },
  { code: 'FLOOD', nameKey: 'cover.flood', category: 'CATASTROPHE' },
  { code: 'EARTHQUAKE', nameKey: 'cover.earthquake', category: 'CATASTROPHE' },
  { code: 'PERSONAL_ACCIDENT', nameKey: 'cover.personal_accident', category: 'PA' },
  { code: 'BUILDING', nameKey: 'cover.building', category: 'PROPERTY' },
  { code: 'CONTENTS', nameKey: 'cover.contents', category: 'PROPERTY' },
  { code: 'CARGO', nameKey: 'cover.cargo', category: 'MARINE' },
  { code: 'TRANSIT', nameKey: 'cover.transit', category: 'MARINE' },
  { code: 'BAGGAGE', nameKey: 'cover.baggage', category: 'TRAVEL' },
  { code: 'TRIP_CANCELLATION', nameKey: 'cover.trip_cancellation', category: 'TRAVEL' },
  { code: 'ACCIDENTAL_DAMAGE', nameKey: 'cover.accidental_damage', category: 'GENERAL' },
  { code: 'MATERNITY', nameKey: 'cover.maternity', category: 'HEALTH' },
  { code: 'ROADSIDE_ASSISTANCE', nameKey: 'cover.roadside_assistance', category: 'EXTENSION' },
  { code: 'ZERO_DEPRECIATION', nameKey: 'cover.zero_depreciation', category: 'EXTENSION' },
];

const PLATFORM_RISKS = [
  { code: 'VEHICLE', nameKey: 'risk.vehicle' },
  { code: 'BUILDING', nameKey: 'risk.building' },
  { code: 'CARGO', nameKey: 'risk.cargo' },
  { code: 'TRAVELLER', nameKey: 'risk.traveller' },
  { code: 'PERSON', nameKey: 'risk.person' },
  { code: 'DRONE', nameKey: 'risk.drone' },
];

const LOBS = [
  { code: 'MOTOR', nameKey: 'lob.motor', order: 1 },
  { code: 'PROPERTY', nameKey: 'lob.property', order: 2 },
  { code: 'MARINE', nameKey: 'lob.marine', order: 3 },
  { code: 'TRAVEL', nameKey: 'lob.travel', order: 4 },
  { code: 'PERSONAL_ACCIDENT', nameKey: 'lob.personal_accident', order: 5 },
  { code: 'HEALTH', nameKey: 'lob.health', order: 6 },
  { code: 'ENGINEERING', nameKey: 'lob.engineering', order: 7 },
  { code: 'LIABILITY', nameKey: 'lob.liability', order: 8 },
];

async function ensurePlatformCover(db: Db, cover: (typeof PLATFORM_COVERS)[number]) {
  const existing = await db
    .select()
    .from(insuranceCovers)
    .where(and(isNull(insuranceCovers.tenantId), eq(insuranceCovers.code, cover.code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceCovers)
    .values({
      tenantId: null,
      code: cover.code,
      nameKey: cover.nameKey,
      descriptionKey: `${cover.nameKey}.description`,
      category: cover.category,
      status: 'ACTIVE',
      limitConfig: cover.limitConfig ?? {
        sumInsured: true,
        minLimit: null,
        maxLimit: null,
        deductible: null,
        excess: null,
        sublimit: null,
      },
    })
    .returning();
  if (!row) throw new Error(`Failed to create cover ${cover.code}`);
  return row;
}

async function ensurePlatformRisk(db: Db, risk: (typeof PLATFORM_RISKS)[number]) {
  const existing = await db
    .select()
    .from(insuranceRiskTypes)
    .where(and(isNull(insuranceRiskTypes.tenantId), eq(insuranceRiskTypes.code, risk.code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceRiskTypes)
    .values({
      tenantId: null,
      code: risk.code,
      nameKey: risk.nameKey,
      descriptionKey: `${risk.nameKey}.description`,
      status: 'ACTIVE',
    })
    .returning();
  if (!row) throw new Error(`Failed to create risk ${risk.code}`);
  return row;
}

async function ensureLob(db: Db, tenantId: string, userId: string, lob: (typeof LOBS)[number]) {
  const existing = await db
    .select()
    .from(insuranceLobs)
    .where(and(eq(insuranceLobs.tenantId, tenantId), eq(insuranceLobs.code, lob.code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceLobs)
    .values({
      tenantId,
      code: lob.code,
      nameKey: lob.nameKey,
      descriptionKey: `${lob.nameKey}.description`,
      status: 'ACTIVE',
      displayOrder: lob.order,
      createdBy: userId,
      updatedBy: userId,
    })
    .returning();
  if (!row) throw new Error(`Failed to create LOB ${lob.code}`);
  return row;
}

async function ensureGiField(
  db: Db,
  tenantId: string,
  userId: string,
  field: {
    code: string;
    name: string;
    label: string;
    technicalType: 'TEXT' | 'INTEGER' | 'CURRENCY' | 'DATE' | 'SELECT';
    semanticType: string;
  },
) {
  const existing = await db
    .select()
    .from(configurationItems)
    .where(
      and(
        eq(configurationItems.tenantId, tenantId),
        eq(configurationItems.componentType, 'FIELD'),
        eq(configurationItems.code, field.code),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  const labelKey = `field.${field.code}.label`;
  const [item] = await db
    .insert(configurationItems)
    .values({
      tenantId,
      scope: 'TENANT',
      componentType: 'FIELD',
      code: field.code,
      name: field.name,
      description: 'Phase 5 GI field',
      createdBy: userId,
      updatedBy: userId,
    })
    .returning();
  if (!item) throw new Error('field item missing');

  const payload = {
    technicalType: field.technicalType,
    semanticType: field.semanticType,
    label: field.label,
    labelKey,
  };
  await db.insert(configurationVersions).values({
    tenantId,
    configurationItemId: item.id,
    versionNumber: 1,
    status: 'PUBLISHED',
    payload,
    checksum: checksumPayload(payload),
    createdBy: userId,
    publishedBy: userId,
    publishedAt: new Date(),
  });
  await db.insert(fieldDefinitions).values({
    tenantId,
    configurationItemId: item.id,
    technicalType: field.technicalType,
    semanticType: field.semanticType,
    label: field.label,
    labelKey,
    descriptionKey: `field.${field.code}.description`,
    libraryTier: 'TENANT',
  });
  return item;
}

async function ensureProduct(
  db: Db,
  opts: {
    tenantId: string;
    userId: string;
    lobId: string;
    code: string;
    nameKey: string;
    currencies: string[];
    locales: string[];
    businessStatus?: 'DRAFT' | 'ACTIVE';
  },
) {
  const existing = await db
    .select()
    .from(insuranceProducts)
    .where(and(eq(insuranceProducts.tenantId, opts.tenantId), eq(insuranceProducts.code, opts.code)))
    .limit(1);
  if (existing[0]) return existing[0];

  const [item] = await db
    .insert(configurationItems)
    .values({
      tenantId: opts.tenantId,
      scope: 'PRODUCT',
      componentType: 'PRODUCT',
      code: opts.code,
      name: opts.nameKey,
      description: 'Phase 5 insurance product',
      createdBy: opts.userId,
      updatedBy: opts.userId,
    })
    .returning();
  if (!item) throw new Error('product config item missing');

  const snapshot = {
    schemaVersion: 1,
    product: { code: opts.code, nameKey: opts.nameKey },
  };
  await db.insert(configurationVersions).values({
    tenantId: opts.tenantId,
    configurationItemId: item.id,
    versionNumber: 1,
    status: 'PUBLISHED',
    payload: snapshot,
    checksum: checksumPayload(snapshot),
    createdBy: opts.userId,
    publishedBy: opts.userId,
    publishedAt: new Date(),
  });
  await db.insert(configurationVersions).values({
    tenantId: opts.tenantId,
    configurationItemId: item.id,
    versionNumber: 2,
    status: 'DRAFT',
    payload: snapshot,
    checksum: checksumPayload(snapshot),
    createdBy: opts.userId,
  });

  const [product] = await db
    .insert(insuranceProducts)
    .values({
      tenantId: opts.tenantId,
      lobId: opts.lobId,
      code: opts.code,
      nameKey: opts.nameKey,
      descriptionKey: `${opts.nameKey}.description`,
      businessStatus: opts.businessStatus ?? 'ACTIVE',
      supportedCurrencies: opts.currencies,
      supportedLocales: opts.locales,
      configurationItemId: item.id,
      pricingConfig: {
        strategy: 'BASE_RATE_V1',
        baseRate: '0.012',
        coverRates: {},
        discountRate: '0.05',
        taxRate: '0.1',
        feeAmount: '50',
        sumInsuredField: 'risk.sumInsured',
        roundingMode: 'HALF_UP',
      },
      createdBy: opts.userId,
      updatedBy: opts.userId,
    })
    .returning();
  if (!product) throw new Error(`Failed to create product ${opts.code}`);
  return product;
}

export async function seedPlatformInsuranceCatalog(db: Db): Promise<{
  covers: Record<string, { id: string; code: string }>;
  risks: Record<string, { id: string; code: string }>;
}> {
  const covers: Record<string, { id: string; code: string }> = {};
  for (const c of PLATFORM_COVERS) {
    const row = await ensurePlatformCover(db, c);
    covers[c.code] = { id: row.id, code: row.code };
  }
  const risks: Record<string, { id: string; code: string }> = {};
  for (const r of PLATFORM_RISKS) {
    const row = await ensurePlatformRisk(db, r);
    risks[r.code] = { id: row.id, code: row.code };
  }

  const templateExisting = await db
    .select()
    .from(insuranceProductTemplates)
    .where(and(isNull(insuranceProductTemplates.tenantId), eq(insuranceProductTemplates.code, 'MOTOR_PRIVATE_CAR')))
    .limit(1);
  if (!templateExisting[0]) {
    await db.insert(insuranceProductTemplates).values({
      tenantId: null,
      code: 'MOTOR_PRIVATE_CAR',
      nameKey: 'template.motor_private_car',
      descriptionKey: 'template.motor_private_car.description',
      lobCode: 'MOTOR',
      status: 'ACTIVE',
      sourceSnapshot: {
        schemaVersion: 1,
        product: {
          code: 'PRIVATE_CAR',
          nameKey: 'product.private_car',
          lobCode: 'MOTOR',
          businessStatus: 'DRAFT',
          supportedCurrencies: ['USD', 'VND'],
          supportedLocales: ['en-US', 'vi-VN', 'zh-CN', 'hi-IN'],
          pricingConfig: {},
          effectiveFrom: null,
          effectiveTo: null,
          id: '',
          descriptionKey: '',
        },
        subClasses: [{ id: '', code: 'COMPREHENSIVE', nameKey: 'subclass.comprehensive', descriptionKey: '', displayOrder: 1 }],
        covers: [
          {
            assignmentId: '',
            coverCode: 'OWN_DAMAGE',
            coverId: covers.OWN_DAMAGE!.id,
            subClassCode: 'COMPREHENSIVE',
            assignmentKind: 'MANDATORY',
            mandatory: true,
            defaultSelected: true,
            displayOrder: 1,
            limitOverrides: {},
          },
        ],
        risks: [
          {
            riskTypeCode: 'VEHICLE',
            riskTypeId: risks.VEHICLE!.id,
            isPrimary: true,
            displayOrder: 1,
            config: {},
          },
        ],
        fieldAssignments: [],
      },
    });
  }

  return { covers, risks };
}

export async function seedTenantInsurance(
  db: Db,
  opts: {
    tenantId: string;
    userId: string;
    currencies: string[];
    locales: string[];
    includeDrone: boolean;
  },
  platform: Awaited<ReturnType<typeof seedPlatformInsuranceCatalog>>,
): Promise<void> {
  const lobRows: Record<string, { id: string }> = {};
  for (const lob of LOBS) {
    lobRows[lob.code] = await ensureLob(db, opts.tenantId, opts.userId, lob);
  }

  const fields = [
    { code: 'vehicle.registrationNumber', name: 'Registration Number', label: 'Registration Number', technicalType: 'TEXT' as const, semanticType: 'VEHICLE_REG' },
    { code: 'vehicle.make', name: 'Make', label: 'Make', technicalType: 'TEXT' as const, semanticType: 'VEHICLE_MAKE' },
    { code: 'vehicle.model', name: 'Model', label: 'Model', technicalType: 'TEXT' as const, semanticType: 'VEHICLE_MODEL' },
    { code: 'vehicle.manufactureYear', name: 'Manufacture Year', label: 'Manufacture Year', technicalType: 'INTEGER' as const, semanticType: 'YEAR' },
    { code: 'vehicle.engineNumber', name: 'Engine Number', label: 'Engine Number', technicalType: 'TEXT' as const, semanticType: 'ENGINE_NO' },
    { code: 'vehicle.chassisNumber', name: 'Chassis Number', label: 'Chassis Number', technicalType: 'TEXT' as const, semanticType: 'CHASSIS_NO' },
    { code: 'vehicle.vehicleValue', name: 'Vehicle Value', label: 'Vehicle Value', technicalType: 'CURRENCY' as const, semanticType: 'MONEY_AMOUNT' },
    { code: 'risk.sumInsured', name: 'Sum Insured', label: 'Sum Insured', technicalType: 'CURRENCY' as const, semanticType: 'MONEY_AMOUNT' },
    { code: 'policy.startDate', name: 'Policy Start Date', label: 'Policy Start Date', technicalType: 'DATE' as const, semanticType: 'EFFECTIVE_DATE' },
    { code: 'policy.endDate', name: 'Policy End Date', label: 'Policy End Date', technicalType: 'DATE' as const, semanticType: 'EXPIRY_DATE' },
    { code: 'property.address', name: 'Property Address', label: 'Property Address', technicalType: 'TEXT' as const, semanticType: 'ADDRESS' },
    { code: 'property.buildingValue', name: 'Building Value', label: 'Building Value', technicalType: 'CURRENCY' as const, semanticType: 'MONEY_AMOUNT' },
    { code: 'property.contentsValue', name: 'Contents Value', label: 'Contents Value', technicalType: 'CURRENCY' as const, semanticType: 'MONEY_AMOUNT' },
    { code: 'marine.voyage', name: 'Voyage', label: 'Voyage', technicalType: 'TEXT' as const, semanticType: 'VOYAGE' },
    { code: 'marine.origin', name: 'Origin', label: 'Origin', technicalType: 'TEXT' as const, semanticType: 'PORT' },
    { code: 'marine.destination', name: 'Destination', label: 'Destination', technicalType: 'TEXT' as const, semanticType: 'PORT' },
    { code: 'marine.cargoValue', name: 'Cargo Value', label: 'Cargo Value', technicalType: 'CURRENCY' as const, semanticType: 'MONEY_AMOUNT' },
    { code: 'drone.serialNumber', name: 'Drone Serial', label: 'Drone Serial Number', technicalType: 'TEXT' as const, semanticType: 'SERIAL_NO' },
    { code: 'drone.model', name: 'Drone Model', label: 'Drone Model', technicalType: 'TEXT' as const, semanticType: 'MODEL' },
    { code: 'drone.value', name: 'Drone Value', label: 'Drone Value', technicalType: 'CURRENCY' as const, semanticType: 'MONEY_AMOUNT' },
    { code: 'drone.usage', name: 'Drone Usage', label: 'Drone Usage', technicalType: 'SELECT' as const, semanticType: 'USAGE_CODE' },
    { code: 'person.fullName', name: 'Full Name', label: 'Full Name', technicalType: 'TEXT' as const, semanticType: 'PERSON_NAME' },
    { code: 'person.relationship', name: 'Relationship', label: 'Relationship', technicalType: 'TEXT' as const, semanticType: 'RELATIONSHIP' },
    { code: 'person.dateOfBirth', name: 'Date of Birth', label: 'Date of Birth', technicalType: 'DATE' as const, semanticType: 'DATE_OF_BIRTH' },
    { code: 'person.gender', name: 'Gender', label: 'Gender', technicalType: 'SELECT' as const, semanticType: 'GENDER' },
  ];

  const fieldItems: Record<string, { id: string }> = {};
  for (const f of fields) {
    fieldItems[f.code] = await ensureGiField(db, opts.tenantId, opts.userId, f);
  }

  const privateCar = await ensureProduct(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    lobId: lobRows.MOTOR!.id,
    code: 'PRIVATE_CAR',
    nameKey: 'product.private_car',
    currencies: opts.currencies,
    locales: opts.locales,
  });
  if (privateCar) {
    await seedMotorStructure(db, opts, privateCar.id, platform, fieldItems);
  }

  await ensureProduct(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    lobId: lobRows.PROPERTY!.id,
    code: 'STANDARD_PROPERTY',
    nameKey: 'product.standard_property',
    currencies: opts.currencies,
    locales: opts.locales,
  }).then(async (p) => {
    if (!p) return;
    await ensureSubClass(db, opts.tenantId, p.id, 'STANDARD_FIRE', 'subclass.standard_fire', 1);
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.BUILDING!.id, 'MANDATORY', true, 1);
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.CONTENTS!.id, 'OPTIONAL', false, 2);
    await assignRisk(db, opts.tenantId, p.id, platform.risks.BUILDING!.id, true, 1);
    await assignField(db, opts.tenantId, 'PRODUCT', p.id, fieldItems['property.address']!.id, 'main', 1, true);
    await assignField(db, opts.tenantId, 'PRODUCT', p.id, fieldItems['risk.sumInsured']!.id, 'main', 2, true);
  });

  await ensureProduct(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    lobId: lobRows.MARINE!.id,
    code: 'MARINE_CARGO',
    nameKey: 'product.marine_cargo',
    currencies: opts.currencies,
    locales: opts.locales,
  }).then(async (p) => {
    if (!p) return;
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.CARGO!.id, 'MANDATORY', true, 1);
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.TRANSIT!.id, 'MANDATORY', true, 2);
    await assignRisk(db, opts.tenantId, p.id, platform.risks.CARGO!.id, true, 1);
    await assignField(db, opts.tenantId, 'PRODUCT', p.id, fieldItems['marine.voyage']!.id, 'main', 1, true);
  });

  await ensureProduct(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    lobId: lobRows.TRAVEL!.id,
    code: 'TRAVEL_INSURANCE',
    nameKey: 'product.travel_insurance',
    currencies: opts.currencies,
    locales: opts.locales,
  }).then(async (p) => {
    if (!p) return;
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.BAGGAGE!.id, 'OPTIONAL', false, 1);
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.TRIP_CANCELLATION!.id, 'OPTIONAL', false, 2);
    await assignRisk(db, opts.tenantId, p.id, platform.risks.TRAVELLER!.id, true, 1);
  });

  await ensureProduct(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    lobId: lobRows.PERSONAL_ACCIDENT!.id,
    code: 'PERSONAL_ACCIDENT',
    nameKey: 'product.personal_accident',
    currencies: opts.currencies,
    locales: opts.locales,
  }).then(async (p) => {
    if (!p) return;
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.PERSONAL_ACCIDENT!.id, 'MANDATORY', true, 1);
    await assignRisk(db, opts.tenantId, p.id, platform.risks.PERSON!.id, true, 1);
    await assignPersonRiskFields(db, opts.tenantId, platform.risks.PERSON!.id, fieldItems);
  });

  await ensureProduct(db, {
    tenantId: opts.tenantId,
    userId: opts.userId,
    lobId: lobRows.HEALTH!.id,
    code: 'GROUP_MEDICAL',
    nameKey: 'product.group_medical',
    currencies: opts.currencies,
    locales: opts.locales,
  }).then(async (p) => {
    if (!p) return;
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.MATERNITY!.id, 'EXTENSION', false, 1);
    await assignCover(db, opts.tenantId, p.id, null, platform.covers.PERSONAL_ACCIDENT!.id, 'MANDATORY', true, 2);
    await assignRisk(db, opts.tenantId, p.id, platform.risks.PERSON!.id, true, 1);
    await assignPersonRiskFields(db, opts.tenantId, platform.risks.PERSON!.id, fieldItems);
  });

  if (opts.includeDrone) {
    const drone = await ensureProduct(db, {
      tenantId: opts.tenantId,
      userId: opts.userId,
      lobId: lobRows.PROPERTY!.id,
      code: 'COMMERCIAL_DRONE',
      nameKey: 'product.commercial_drone',
      currencies: opts.currencies,
      locales: opts.locales,
    });
    if (drone) {
      await ensureSubClass(db, opts.tenantId, drone.id, 'STANDARD', 'subclass.standard', 1);
      await assignCover(db, opts.tenantId, drone.id, null, platform.covers.ACCIDENTAL_DAMAGE!.id, 'MANDATORY', true, 1);
      await assignCover(db, opts.tenantId, drone.id, null, platform.covers.THEFT!.id, 'OPTIONAL', false, 2);
      await assignCover(db, opts.tenantId, drone.id, null, platform.covers.THIRD_PARTY_LIABILITY!.id, 'MANDATORY', true, 3);
      await assignRisk(db, opts.tenantId, drone.id, platform.risks.DRONE!.id, true, 1);
      let order = 1;
      for (const code of ['drone.serialNumber', 'drone.model', 'drone.value', 'drone.usage', 'risk.sumInsured']) {
        await assignField(db, opts.tenantId, 'PRODUCT', drone.id, fieldItems[code]!.id, 'main', order++, true);
      }
    }
  }
}

async function assignPersonRiskFields(
  db: Db,
  tenantId: string,
  personRiskTypeId: string,
  fieldItems: Record<string, { id: string }>,
) {
  const codes = [
    'person.fullName',
    'person.relationship',
    'person.dateOfBirth',
    'person.gender',
    'risk.sumInsured',
  ];
  let order = 1;
  for (const code of codes) {
    const item = fieldItems[code];
    if (!item) continue;
    await assignField(db, tenantId, 'RISK_TYPE', personRiskTypeId, item.id, 'person', order++, true);
  }
}

async function seedMotorStructure(
  db: Db,
  opts: { tenantId: string },
  productId: string,
  platform: Awaited<ReturnType<typeof seedPlatformInsuranceCatalog>>,
  fieldItems: Record<string, { id: string }>,
) {
  const comprehensive = await ensureSubClass(db, opts.tenantId, productId, 'COMPREHENSIVE', 'subclass.comprehensive', 1);
  await ensureSubClass(db, opts.tenantId, productId, 'THIRD_PARTY', 'subclass.third_party', 2);
  await ensureSubClass(db, opts.tenantId, productId, 'OWN_DAMAGE', 'subclass.own_damage', 3);

  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.OWN_DAMAGE!.id, 'MANDATORY', true, 1);
  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.THIRD_PARTY_LIABILITY!.id, 'MANDATORY', true, 2);
  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.THEFT!.id, 'OPTIONAL', false, 3);
  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.FLOOD!.id, 'OPTIONAL', false, 4);
  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.PERSONAL_ACCIDENT!.id, 'OPTIONAL', false, 5);
  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.ROADSIDE_ASSISTANCE!.id, 'EXTENSION', false, 6);
  await assignCover(db, opts.tenantId, productId, comprehensive?.id ?? null, platform.covers.ZERO_DEPRECIATION!.id, 'EXTENSION', false, 7);

  await assignRisk(db, opts.tenantId, productId, platform.risks.VEHICLE!.id, true, 1);

  const vehicleFields = [
    'vehicle.registrationNumber',
    'vehicle.make',
    'vehicle.model',
    'vehicle.manufactureYear',
    'vehicle.engineNumber',
    'vehicle.chassisNumber',
    'vehicle.vehicleValue',
    'risk.sumInsured',
  ];
  let order = 1;
  for (const code of vehicleFields) {
    await assignField(db, opts.tenantId, 'RISK_TYPE', platform.risks.VEHICLE!.id, fieldItems[code]!.id, 'vehicle', order++, true);
  }
  await assignField(db, opts.tenantId, 'PRODUCT', productId, fieldItems['policy.startDate']!.id, 'policy', 1, true);
  await assignField(db, opts.tenantId, 'PRODUCT', productId, fieldItems['policy.endDate']!.id, 'policy', 2, true);
}

async function ensureSubClass(
  db: Db,
  tenantId: string,
  productId: string,
  code: string,
  nameKey: string,
  displayOrder: number,
) {
  const existing = await db
    .select()
    .from(insuranceSubClasses)
    .where(and(eq(insuranceSubClasses.productId, productId), eq(insuranceSubClasses.code, code)))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceSubClasses)
    .values({
      tenantId,
      productId,
      code,
      nameKey,
      descriptionKey: `${nameKey}.description`,
      displayOrder,
      status: 'ACTIVE',
    })
    .returning();
  return row;
}

async function assignCover(
  db: Db,
  tenantId: string,
  productId: string,
  subClassId: string | null,
  coverId: string,
  kind: 'MANDATORY' | 'OPTIONAL' | 'EXTENSION',
  defaultSelected: boolean,
  displayOrder: number,
) {
  const existing = await db
    .select()
    .from(insuranceCoverAssignments)
    .where(
      and(
        eq(insuranceCoverAssignments.productId, productId),
        eq(insuranceCoverAssignments.coverId, coverId),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceCoverAssignments)
    .values({
      tenantId,
      productId,
      subClassId,
      coverId,
      assignmentKind: kind,
      mandatory: kind === 'MANDATORY',
      defaultSelected,
      displayOrder,
    })
    .returning();
  return row;
}

async function assignRisk(
  db: Db,
  tenantId: string,
  productId: string,
  riskTypeId: string,
  isPrimary: boolean,
  displayOrder: number,
) {
  const existing = await db
    .select()
    .from(insuranceProductRisks)
    .where(
      and(eq(insuranceProductRisks.productId, productId), eq(insuranceProductRisks.riskTypeId, riskTypeId)),
    )
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceProductRisks)
    .values({ tenantId, productId, riskTypeId, isPrimary, displayOrder })
    .returning();
  return row;
}

async function assignField(
  db: Db,
  tenantId: string,
  targetType: 'PRODUCT' | 'SUB_CLASS' | 'COVER' | 'RISK_TYPE',
  targetId: string,
  fieldItemId: string,
  section: string,
  displayOrder: number,
  required: boolean,
) {
  const existing = await db
    .select()
    .from(insuranceFieldAssignments)
    .where(
      and(
        eq(insuranceFieldAssignments.targetType, targetType),
        eq(insuranceFieldAssignments.targetId, targetId),
        eq(insuranceFieldAssignments.fieldItemId, fieldItemId),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(insuranceFieldAssignments)
    .values({
      tenantId,
      targetType,
      targetId,
      fieldItemId,
      section,
      displayOrder,
      required,
      visible: true,
    })
    .returning();
  return row;
}

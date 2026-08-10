/**
 * Configuration-driven onboarding template graph.
 * Steps are NOT hard-coded in React — template version is authoritative.
 */

export type OnboardingStepDef = {
  code: string;
  name: string;
  description?: string;
  order: number;
  required: boolean;
  dependsOn: string[];
  category: string;
  /** Safe internal Studio route key — never arbitrary URLs. */
  setupRouteKey?: string;
  readinessCheck?: string;
};

export type OnboardingTemplateGraph = {
  code: string;
  name: string;
  steps: OnboardingStepDef[];
};

export const STANDARD_INSURANCE_TENANT_GRAPH: OnboardingTemplateGraph = {
  code: 'STANDARD_INSURANCE_TENANT',
  name: 'Standard Insurance Tenant',
  steps: [
    {
      code: 'TENANT_PROFILE',
      name: 'Tenant Profile',
      order: 1,
      required: true,
      dependsOn: [],
      category: 'Identity',
      setupRouteKey: 'tenant.profile',
      readinessCheck: 'TENANT_PROFILE',
    },
    {
      code: 'BRANDING',
      name: 'Branding',
      order: 2,
      required: true,
      dependsOn: ['TENANT_PROFILE'],
      category: 'Experience',
      setupRouteKey: 'tenant.branding',
      readinessCheck: 'BRANDING',
    },
    {
      code: 'LOCALIZATION',
      name: 'Localization',
      order: 3,
      required: true,
      dependsOn: ['TENANT_PROFILE'],
      category: 'Experience',
      setupRouteKey: 'tenant.localization',
      readinessCheck: 'LOCALIZATION',
    },
    {
      code: 'CURRENCY',
      name: 'Currency',
      order: 4,
      required: true,
      dependsOn: ['TENANT_PROFILE'],
      category: 'Experience',
      setupRouteKey: 'tenant.currency',
      readinessCheck: 'CURRENCY',
    },
    {
      code: 'USERS',
      name: 'Users',
      order: 5,
      required: true,
      dependsOn: ['TENANT_PROFILE'],
      category: 'Identity',
      setupRouteKey: 'tenant.users',
      readinessCheck: 'ADMIN_USER',
    },
    {
      code: 'ROLES',
      name: 'Roles / Permissions',
      order: 6,
      required: true,
      dependsOn: ['USERS'],
      category: 'Identity',
      setupRouteKey: 'tenant.roles',
      readinessCheck: 'ROLES',
    },
    {
      code: 'LOB',
      name: 'Line of Business',
      order: 7,
      required: true,
      dependsOn: ['TENANT_PROFILE'],
      category: 'Insurance',
      setupRouteKey: 'insurance.lobs',
      readinessCheck: 'LOB',
    },
    {
      code: 'PRODUCT',
      name: 'Product',
      order: 8,
      required: true,
      dependsOn: ['LOB'],
      category: 'Insurance',
      setupRouteKey: 'insurance.products',
      readinessCheck: 'PRODUCT',
    },
    {
      code: 'FIELDS',
      name: 'Fields',
      order: 9,
      required: false,
      dependsOn: ['PRODUCT'],
      category: 'Insurance',
      setupRouteKey: 'configuration.fields',
      readinessCheck: 'FIELDS',
    },
    {
      code: 'FORMS',
      name: 'Forms',
      order: 10,
      required: true,
      dependsOn: ['PRODUCT'],
      category: 'Insurance',
      setupRouteKey: 'forms',
      readinessCheck: 'FORMS',
    },
    {
      code: 'RULES',
      name: 'Business Rules',
      order: 11,
      required: false,
      dependsOn: ['PRODUCT'],
      category: 'Insurance',
      setupRouteKey: 'configuration.items',
      readinessCheck: 'RULES',
    },
    {
      code: 'WORKFLOW',
      name: 'Workflow',
      order: 12,
      required: true,
      dependsOn: ['PRODUCT'],
      category: 'Operations',
      setupRouteKey: 'workflows.definitions',
      readinessCheck: 'WORKFLOW',
    },
    {
      code: 'DOCUMENTS',
      name: 'Documents',
      order: 13,
      required: true,
      dependsOn: ['PRODUCT'],
      category: 'Operations',
      setupRouteKey: 'documents.templates',
      readinessCheck: 'DOCUMENTS',
    },
    {
      code: 'NOTIFICATIONS',
      name: 'Notifications',
      order: 14,
      required: true,
      dependsOn: ['PRODUCT'],
      category: 'Operations',
      setupRouteKey: 'notifications.definitions',
      readinessCheck: 'NOTIFICATIONS',
    },
    {
      code: 'DISTRIBUTION',
      name: 'Distribution',
      order: 15,
      required: false,
      dependsOn: ['PRODUCT'],
      category: 'Distribution',
      setupRouteKey: 'distribution.channels',
      readinessCheck: 'DISTRIBUTION',
    },
    {
      code: 'REINSURANCE',
      name: 'Reinsurance',
      order: 16,
      required: false,
      dependsOn: ['PRODUCT'],
      category: 'Reinsurance',
      setupRouteKey: 'reinsurance.programs',
      readinessCheck: 'REINSURANCE',
    },
    {
      code: 'FINANCE',
      name: 'Finance',
      order: 17,
      required: true,
      dependsOn: ['TENANT_PROFILE'],
      category: 'Finance',
      setupRouteKey: 'finance.coa',
      readinessCheck: 'FINANCE',
    },
    {
      code: 'VALIDATION',
      name: 'Validation',
      order: 18,
      required: true,
      dependsOn: ['TENANT_PROFILE', 'BRANDING', 'LOCALIZATION', 'CURRENCY', 'USERS', 'LOB', 'PRODUCT'],
      category: 'Activation',
      setupRouteKey: 'tenant.readiness',
      readinessCheck: 'VALIDATION',
    },
    {
      code: 'ACTIVATE',
      name: 'Activate',
      order: 19,
      required: true,
      dependsOn: ['VALIDATION'],
      category: 'Activation',
      setupRouteKey: 'tenant.activate',
      readinessCheck: 'ACTIVATE',
    },
  ],
};

/** Lean template — optional distribution / reinsurance / finance can be skipped with override. */
export const SMALL_INSURER_GRAPH: OnboardingTemplateGraph = {
  code: 'SMALL_INSURER',
  name: 'Small Insurer',
  steps: STANDARD_INSURANCE_TENANT_GRAPH.steps.map((s) => {
    if (s.code === 'DISTRIBUTION' || s.code === 'REINSURANCE') {
      return { ...s, required: false };
    }
    if (s.code === 'FINANCE') {
      return { ...s, required: false };
    }
    return { ...s };
  }),
};

export const BROKER_GRAPH: OnboardingTemplateGraph = {
  code: 'BROKER',
  name: 'Broker',
  steps: STANDARD_INSURANCE_TENANT_GRAPH.steps.map((s) => {
    if (s.code === 'REINSURANCE' || s.code === 'FINANCE') {
      return { ...s, required: false };
    }
    if (s.code === 'DISTRIBUTION') {
      return { ...s, required: true };
    }
    return { ...s };
  }),
};

export const MGA_GRAPH: OnboardingTemplateGraph = {
  code: 'MGA',
  name: 'MGA',
  steps: STANDARD_INSURANCE_TENANT_GRAPH.steps.map((s) => ({ ...s })),
};

export function validateOnboardingGraph(graph: OnboardingTemplateGraph): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const codes = new Set(graph.steps.map((s) => s.code));
  if (!graph.steps.length) errors.push('STEPS_REQUIRED');
  for (const step of graph.steps) {
    if (!step.code) errors.push('STEP_CODE_REQUIRED');
    for (const dep of step.dependsOn) {
      if (!codes.has(dep)) errors.push(`UNKNOWN_DEPENDENCY:${step.code}:${dep}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function computeProgressPercent(
  steps: Array<{ required: boolean; status: string }>,
): number {
  const relevant = steps.filter((s) => s.required);
  if (!relevant.length) return 100;
  const done = relevant.filter((s) => s.status === 'COMPLETED' || s.status === 'SKIPPED').length;
  return Math.min(100, Math.round((done / relevant.length) * 100));
}

export function areDependenciesMet(
  step: { dependsOn: string[] },
  byCode: Map<string, { status: string }>,
): boolean {
  return step.dependsOn.every((dep) => {
    const s = byCode.get(dep);
    return s && (s.status === 'COMPLETED' || s.status === 'SKIPPED');
  });
}

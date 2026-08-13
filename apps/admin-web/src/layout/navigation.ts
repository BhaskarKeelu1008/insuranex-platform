/**
 * Centralized Studio navigation configuration.
 * StudioLayout renders from this single source — do not duplicate per page.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Book,
  BookOpen,
  BookText,
  Boxes,
  Braces,
  Building2,
  Calculator,
  Calendar,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  FileText,
  Files,
  FormInput,
  GitBranch,
  Globe2,
  Inbox,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Layers,
  ListChecks,
  Network,
  Package,
  Palette,
  Percent,
  Receipt,
  Scale,
  Settings2,
  Shield,
  ShieldCheck,
  Tags,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';

export type NavItem = {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  permission?: string;
  permissionsAny?: string[];
};

export type NavGroup = {
  /** Stable id used for accordion state / localStorage */
  id: string;
  labelKey: string;
  icon: LucideIcon;
  items: NavItem[];
};

export const STUDIO_NAV: NavGroup[] = [
  {
    id: 'platform',
    labelKey: 'nav.platform',
    icon: LayoutDashboard,
    items: [{ to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard }],
  },
  {
    id: 'configuration',
    labelKey: 'nav.configuration',
    icon: Settings2,
    items: [
      { to: '/configuration/items', labelKey: 'nav.items', icon: Boxes, permission: 'CONFIGURATION:VIEW' },
      { to: '/configuration/fields', labelKey: 'nav.fields', icon: ClipboardList, permission: 'FIELD:VIEW' },
      { to: '/forms', labelKey: 'nav.forms', icon: FormInput, permission: 'FORM:VIEW' },
    ],
  },
  {
    id: 'insurance',
    labelKey: 'nav.insurance',
    icon: Shield,
    items: [
      { to: '/insurance/lobs', labelKey: 'nav.lobs', icon: Shield, permission: 'INSURANCE_LOB:VIEW' },
      { to: '/insurance/products', labelKey: 'nav.products', icon: Package, permission: 'INSURANCE_PRODUCT:VIEW' },
      { to: '/insurance/covers', labelKey: 'nav.covers', icon: ShieldCheck, permission: 'INSURANCE_COVER:VIEW' },
      { to: '/insurance/risks', labelKey: 'nav.risks', icon: AlertTriangle, permission: 'INSURANCE_RISK:VIEW' },
      { to: '/insurance/templates', labelKey: 'nav.templates', icon: Copy, permission: 'INSURANCE_TEMPLATE:VIEW' },
    ],
  },
  {
    id: 'reinsurance',
    labelKey: 'nav.reinsurance',
    icon: Layers,
    items: [
      { to: '/reinsurance/programs', labelKey: 'nav.riPrograms', icon: Boxes, permission: 'REINSURANCE:VIEW' },
      { to: '/reinsurance/treaties', labelKey: 'nav.riTreaties', icon: ClipboardList, permission: 'REINSURANCE:VIEW' },
      { to: '/reinsurance/reinsurers', labelKey: 'nav.riReinsurers', icon: Users, permission: 'REINSURANCE:VIEW' },
      { to: '/reinsurance/brokers', labelKey: 'nav.riBrokers', icon: Globe2, permission: 'REINSURANCE:VIEW' },
    ],
  },
  {
    id: 'quotes',
    labelKey: 'nav.quotes',
    icon: Calculator,
    items: [
      { to: '/quotes', labelKey: 'nav.quotes', icon: FileText, permission: 'QUOTE:VIEW' },
      { to: '/policies', labelKey: 'nav.policies', icon: ShieldCheck, permission: 'POLICY:VIEW' },
      { to: '/claims', labelKey: 'nav.claims', icon: ClipboardList, permission: 'CLAIM:VIEW' },
    ],
  },
  {
    id: 'finance',
    labelKey: 'nav.finance',
    icon: Wallet,
    items: [
      { to: '/finance/dashboard', labelKey: 'finance.dashboard.title', icon: Wallet, permission: 'FINANCE:REPORT_VIEW' },
      { to: '/finance/accounts', labelKey: 'finance.accounts.title', icon: BookOpen, permission: 'FINANCE:VIEW' },
      { to: '/finance/periods', labelKey: 'finance.periods.title', icon: Calendar, permission: 'FINANCE:VIEW' },
      { to: '/finance/accounting-rules', labelKey: 'finance.rules.title', icon: Scale, permission: 'FINANCE:VIEW' },
      { to: '/finance/events', labelKey: 'finance.events.title', icon: Activity, permission: 'FINANCE:VIEW' },
      { to: '/finance/journals', labelKey: 'finance.journals.title', icon: BookText, permission: 'FINANCE:VIEW' },
      { to: '/finance/general-ledger', labelKey: 'finance.gl.title', icon: Book, permission: 'FINANCE:REPORT_VIEW' },
      { to: '/finance/trial-balance', labelKey: 'finance.trialBalance.title', icon: Landmark, permission: 'FINANCE:REPORT_VIEW' },
      { to: '/finance/receivables', labelKey: 'finance.receivables.title', icon: ArrowDownLeft, permission: 'FINANCE:VIEW' },
      { to: '/finance/payables', labelKey: 'finance.payables.title', icon: ArrowUpRight, permission: 'FINANCE:VIEW' },
    ],
  },
  {
    id: 'distribution',
    labelKey: 'nav.distribution',
    icon: Network,
    items: [
      { to: '/distribution/channels', labelKey: 'distribution.channels.title', icon: Network, permission: 'DISTRIBUTION:VIEW' },
      { to: '/distribution/producers', labelKey: 'distribution.producers.title', icon: Users, permission: 'DISTRIBUTION:VIEW' },
    ],
  },
  {
    id: 'commission',
    labelKey: 'nav.commission',
    icon: Percent,
    items: [
      { to: '/commission/rules', labelKey: 'commission.rules.title', icon: Percent, permission: 'COMMISSION:VIEW' },
      { to: '/commission/transactions', labelKey: 'commission.transactions.title', icon: Receipt, permission: 'COMMISSION:VIEW' },
      { to: '/commission/statements', labelKey: 'commission.statements.title', icon: FileSpreadsheet, permission: 'COMMISSION:REPORT_VIEW' },
      { to: '/commission/payables', labelKey: 'commission.payables.title', icon: Wallet, permission: 'COMMISSION:VIEW' },
    ],
  },
  {
    id: 'documents',
    labelKey: 'nav.documents',
    icon: FileText,
    items: [
      { to: '/documents/types', labelKey: 'documents.types.title', icon: Tags, permission: 'DOCUMENT:VIEW' },
      { to: '/documents/templates', labelKey: 'documents.templates.title', icon: FileText, permission: 'DOCUMENT:VIEW' },
      { to: '/documents/generated', labelKey: 'documents.generated.title', icon: Files, permission: 'DOCUMENT:VIEW' },
      { to: '/documents/variables', labelKey: 'documents.variables.title', icon: Braces, permission: 'DOCUMENT:VIEW' },
    ],
  },
  {
    id: 'workflow',
    labelKey: 'nav.workflow',
    icon: Workflow,
    items: [
      { to: '/workflows', labelKey: 'workflow.dashboard.title', icon: Workflow, permission: 'WORKFLOW:TASK_VIEW' },
      { to: '/workflows/definitions', labelKey: 'workflow.definitions.title', icon: GitBranch, permission: 'WORKFLOW:VIEW' },
      { to: '/workflows/tasks', labelKey: 'workflow.tasks.title', icon: Inbox, permission: 'WORKFLOW:TASK_VIEW' },
      { to: '/workflows/instances', labelKey: 'workflow.instances.title', icon: ListChecks, permission: 'WORKFLOW:VIEW' },
    ],
  },
  {
    id: 'notifications',
    labelKey: 'nav.notifications',
    icon: Bell,
    items: [
      { to: '/notifications', labelKey: 'notifications.dashboard.title', icon: Bell, permission: 'NOTIFICATION:DELIVERY_VIEW' },
      { to: '/notifications/definitions', labelKey: 'notifications.definitions.title', icon: ListChecks, permission: 'NOTIFICATION:VIEW' },
      { to: '/notifications/templates', labelKey: 'notifications.templates.title', icon: FileText, permission: 'NOTIFICATION:TEMPLATE_VIEW' },
      { to: '/notifications/deliveries', labelKey: 'notifications.deliveries.title', icon: Activity, permission: 'NOTIFICATION:DELIVERY_VIEW' },
      { to: '/notifications/center', labelKey: 'notifications.center.title', icon: Inbox },
    ],
  },
  {
    id: 'experience',
    labelKey: 'nav.experience',
    icon: Palette,
    items: [{ to: '/experience', labelKey: 'nav.experience', icon: Palette, permission: 'EXPERIENCE:VIEW' }],
  },
  {
    id: 'saas',
    labelKey: 'nav.saas',
    icon: Building2,
    items: [
      {
        to: '/platform/tenants',
        labelKey: 'nav.platformTenants',
        icon: Building2,
        permissionsAny: ['TENANT:CREATE', 'TENANT:VIEW'],
      },
      { to: '/tenants/onboarding', labelKey: 'nav.onboarding', icon: ListChecks, permission: 'ONBOARDING:VIEW' },
      { to: '/tenants/readiness', labelKey: 'nav.readiness', icon: ShieldCheck, permission: 'TENANT:VIEW' },
      { to: '/operations/status', labelKey: 'nav.operations', icon: Activity, permission: 'OUTBOX:VIEW' },
    ],
  },
  {
    id: 'security',
    labelKey: 'nav.security',
    icon: KeyRound,
    items: [
      { to: '/security/users', labelKey: 'nav.users', icon: Users, permission: 'USER:VIEW' },
      { to: '/security/roles', labelKey: 'nav.roles', icon: Shield, permission: 'ROLE:VIEW' },
      { to: '/security/permissions', labelKey: 'nav.permissions', icon: KeyRound, permission: 'PERMISSION:VIEW' },
    ],
  },
];

/** All route targets that match the current pathname (exact or nested under a boundary). */
function matchingTargets(pathname: string, targets: string[]): string[] {
  return targets.filter((to) => pathname === to || pathname.startsWith(`${to}/`));
}

/**
 * True when this nav item is the best (longest) match for the pathname among `allTargets`.
 * Prevents `/workflows` from staying active on `/workflows/definitions`.
 */
export function isNavItemActive(pathname: string, to: string, allTargets: string[]): boolean {
  const matches = matchingTargets(pathname, allTargets);
  if (matches.length === 0) return false;
  const best = matches.reduce((a, b) => (a.length >= b.length ? a : b));
  return best === to;
}

export function findActiveGroupId(pathname: string, groups: NavGroup[]): string | null {
  const allTargets = groups.flatMap((g) => g.items.map((i) => i.to));
  const matches = matchingTargets(pathname, allTargets);
  if (matches.length === 0) return null;
  const bestTo = matches.reduce((a, b) => (a.length >= b.length ? a : b));
  return groups.find((g) => g.items.some((i) => i.to === bestTo))?.id ?? null;
}

const SECTIONS_KEY = 'insuranex.sidebar.sections';
const COLLAPSED_KEY = 'insuranex.sidebar.collapsed';

export function readExpandedSections(fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(SECTIONS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    return parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    return fallback;
  }
}

export function writeExpandedSections(ids: string[]): void {
  try {
    localStorage.setItem(SECTIONS_KEY, JSON.stringify(ids));
  } catch {
    // ignore quota / private mode
  }
}

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore
  }
}

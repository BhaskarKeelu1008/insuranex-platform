/**
 * Build approved document context from authoritative snapshots (never live masters).
 */
import type { DocumentContext } from './template';

export type BrandingSnapshot = {
  companyName?: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  address?: string;
  contact?: string;
  footer?: string;
};

export type LocalizedLabels = {
  title?: string;
  schedule?: string;
  certificate?: string;
  premium?: string;
  risks?: string;
  covers?: string;
};

const LABEL_PACKS: Record<string, LocalizedLabels> = {
  'en-US': {
    title: 'Insurance Document',
    schedule: 'Policy Schedule',
    certificate: 'Policy Certificate',
    premium: 'Premium',
    risks: 'Risks',
    covers: 'Covers',
  },
  'vi-VN': {
    title: 'Tài liệu bảo hiểm',
    schedule: 'Bảng lịch trình hợp đồng',
    certificate: 'Giấy chứng nhận bảo hiểm',
    premium: 'Phí bảo hiểm',
    risks: 'Rủi ro',
    covers: 'Quyền lợi',
  },
  'zh-CN': {
    title: '保险文件',
    schedule: '保单明细',
    certificate: '保险凭证',
    premium: '保费',
    risks: '风险标的',
    covers: '保障责任',
  },
  'hi-IN': {
    title: 'बीमा दस्तावेज़',
    schedule: 'पॉलिसी अनुसूची',
    certificate: 'पॉलिसी प्रमाणपत्र',
    premium: 'प्रीमियम',
    risks: 'जोखिम',
    covers: 'कवर',
  },
};

export function resolveDocumentLocale(requested?: string | null, tenantDefault?: string | null): string {
  const candidates = [requested, tenantDefault, 'en-US'].filter(Boolean) as string[];
  for (const c of candidates) {
    if (LABEL_PACKS[c]) return c;
    const base = c.split('-')[0];
    const match = Object.keys(LABEL_PACKS).find((k) => k.startsWith(`${base}-`));
    if (match) return match;
  }
  return 'en-US';
}

export function buildDocumentContext(args: {
  tenant: { id?: string; code?: string; name?: string };
  brand: BrandingSnapshot;
  locale: string;
  document: {
    number?: string;
    type: string;
    generatedAt: string;
    pageLabel?: string;
  };
  policy?: {
    policyNumber?: string;
    productName?: string;
    productCode?: string;
    effectiveFrom?: string;
    effectiveTo?: string | null;
    status?: string;
    currencyCode?: string;
  };
  customer?: { name?: string; address?: string; phone?: string };
  producer?: { name?: string; code?: string };
  premium?: { base?: string; tax?: string; fees?: string; total?: string };
  risksSummary?: string;
  coversSummary?: string;
  claim?: { claimNumber?: string; status?: string; lossDate?: string };
  settlement?: { amount?: string; status?: string };
  commission?: { total?: string };
  labelsOverride?: LocalizedLabels;
}): DocumentContext {
  const locale = resolveDocumentLocale(args.locale);
  const labels = { ...LABEL_PACKS[locale], ...args.labelsOverride };
  return {
    tenant: {
      name: args.tenant.name ?? '',
      code: args.tenant.code ?? '',
    },
    brand: {
      companyName: args.brand.companyName ?? args.tenant.name ?? '',
      logoUrl: args.brand.logoUrl ?? '',
      primaryColor: args.brand.primaryColor ?? '#0f766e',
      secondaryColor: args.brand.secondaryColor ?? '#134e4a',
      address: args.brand.address ?? '',
      contact: args.brand.contact ?? '',
      footer: args.brand.footer ?? '',
    },
    document: {
      number: args.document.number ?? '',
      type: args.document.type,
      locale,
      generatedAt: args.document.generatedAt,
      pageLabel: args.document.pageLabel ?? '',
    },
    policy: {
      policyNumber: args.policy?.policyNumber ?? '',
      productName: args.policy?.productName ?? '',
      productCode: args.policy?.productCode ?? '',
      effectiveFrom: args.policy?.effectiveFrom ?? '',
      effectiveTo: args.policy?.effectiveTo ?? '',
      status: args.policy?.status ?? '',
      currencyCode: args.policy?.currencyCode ?? '',
    },
    customer: {
      name: args.customer?.name ?? '',
      address: args.customer?.address ?? '',
      phone: args.customer?.phone ?? '',
    },
    producer: {
      name: args.producer?.name ?? '',
      code: args.producer?.code ?? '',
    },
    premium: {
      base: args.premium?.base ?? '0',
      tax: args.premium?.tax ?? '0',
      fees: args.premium?.fees ?? '0',
      total: args.premium?.total ?? '0',
    },
    risks: { summary: args.risksSummary ?? '' },
    covers: { summary: args.coversSummary ?? '' },
    claim: {
      claimNumber: args.claim?.claimNumber ?? '',
      status: args.claim?.status ?? '',
      lossDate: args.claim?.lossDate ?? '',
    },
    settlement: {
      amount: args.settlement?.amount ?? '',
      status: args.settlement?.status ?? '',
    },
    commission: {
      total: args.commission?.total ?? '',
    },
    labels,
  };
}

export function buildDemoContext(locale = 'en-US'): DocumentContext {
  return buildDocumentContext({
    tenant: { code: 'demo', name: 'Demo Insurer' },
    brand: {
      companyName: 'Demo Insurer',
      primaryColor: '#0f766e',
      secondaryColor: '#134e4a',
      address: '1 Demo Street',
      contact: 'docs@demo.local',
      footer: 'Confidential — Demo Tenant',
    },
    locale,
    document: {
      number: 'DOC-DEMO-000001',
      type: 'POLICY_SCHEDULE',
      generatedAt: new Date().toISOString(),
    },
    policy: {
      policyNumber: 'POL-2026-000001',
      productName: 'Demo Motor',
      productCode: 'MOTOR',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
      status: 'ISSUED',
      currencyCode: 'USD',
    },
    customer: { name: 'Alex Customer', address: '42 Sample Ave', phone: '+1-555-0100' },
    producer: { name: 'Demo Agency', code: 'AG-001' },
    premium: { base: '1000.00', tax: '100.00', fees: '25.00', total: '1125.00' },
    risksSummary: '1. Private Car — ABC1234',
    coversSummary: 'OD, TP',
  });
}

import { describe, expect, it } from 'vitest';
import {
  assertSafeTemplateMarkup,
  buildDemoContext,
  buildGenerationKey,
  DocumentRendererUnavailableError,
  extractTemplateVariables,
  HtmlFallbackRenderer,
  interpolateTemplate,
  isAllowedVariableKey,
  isChromeUnavailableFailure,
  toDocumentRendererUnavailable,
  validateTemplateContent,
} from './index';

describe('Phase 16 document-engine', () => {
  it('rejects unsafe script tags', () => {
    expect(() => assertSafeTemplateMarkup('<script>alert(1)</script>')).toThrow(/UNSAFE/);
  });

  it('interpolates only allowlisted variables', () => {
    const html = interpolateTemplate(
      '<h1>{{policy.policyNumber}}</h1><p>{{unknown.field}}</p>',
      buildDemoContext('en-US'),
    );
    expect(html).toContain('POL-2026-000001');
    expect(html).toContain('[UNKNOWN:unknown.field]');
  });

  it('validates unknown variables', () => {
    const result = validateTemplateContent({ bodyHtml: 'Hello {{evil.path}}' });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('UNKNOWN_VARIABLE'))).toBe(true);
  });

  it('extracts template variables', () => {
    expect(extractTemplateVariables('{{a.b}} and {{c.d}}')).toEqual(['a.b', 'c.d']);
  });

  it('knows registry keys', () => {
    expect(isAllowedVariableKey('premium.total')).toBe(true);
    expect(isAllowedVariableKey('os.exec')).toBe(false);
  });

  it('builds deterministic generation keys', () => {
    expect(
      buildGenerationKey({
        sourceType: 'POLICY',
        sourceId: 'p1',
        sourceVersionId: 'v1',
        documentTypeCode: 'POLICY_SCHEDULE',
        templateVersionId: 'tv1',
      }),
    ).toBe('POLICY_SCHEDULE:POLICY:p1:v1:tv1');
  });

  it('renders HTML fallback without Chromium', async () => {
    const renderer = new HtmlFallbackRenderer();
    const out = await renderer.render({
      bodyHtml: '<h1>{{labels.schedule}}</h1><p>{{policy.policyNumber}}</p>',
      context: buildDemoContext('vi-VN'),
      page: {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
      },
      fileName: 'demo.pdf',
    });
    expect(out.contentType).toContain('text/html');
    expect(out.body.toString('utf8')).toContain('Bảng lịch trình');
    expect(out.body.toString('utf8')).toContain('POL-2026-000001');
  });

  it('localizes demo labels across EN/VI/ZH/HI', () => {
    expect(String((buildDemoContext('en-US').labels as { schedule: string }).schedule)).toMatch(/Schedule/);
    expect(String((buildDemoContext('zh-CN').labels as { schedule: string }).schedule)).toContain('保单');
    expect(String((buildDemoContext('hi-IN').labels as { schedule: string }).schedule)).toContain('अनुसूची');
  });

  it('uses tenant branding from context snapshot', async () => {
    const renderer = new HtmlFallbackRenderer();
    const body = '<div class="brand">{{brand.companyName}}</div><style>h1{color:{{brand.primaryColor}}}</style>';
    const a = await renderer.render({
      bodyHtml: body,
      context: {
        ...buildDemoContext('en-US'),
        brand: {
          companyName: 'Tenant A Co',
          logoUrl: '',
          primaryColor: '#aa0000',
          secondaryColor: '#00aa00',
          address: 'A St',
          contact: 'a@example.com',
          footer: 'Footer A',
        },
      },
      page: {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
      },
      fileName: 'a.pdf',
    });
    const b = await renderer.render({
      bodyHtml: body,
      context: {
        ...buildDemoContext('en-US'),
        brand: {
          companyName: 'Tenant B Co',
          logoUrl: '',
          primaryColor: '#0000aa',
          secondaryColor: '#aaaa00',
          address: 'B St',
          contact: 'b@example.com',
          footer: 'Footer B',
        },
      },
      page: {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
      },
      fileName: 'b.pdf',
    });
    expect(a.body.toString('utf8')).toContain('Tenant A Co');
    expect(a.body.toString('utf8')).toContain('#aa0000');
    expect(b.body.toString('utf8')).toContain('Tenant B Co');
    expect(b.body.toString('utf8')).not.toContain('Tenant A Co');
  });

  it('maps Chrome launch failures to DOCUMENT_RENDERER_UNAVAILABLE without paths', () => {
    expect(
      isChromeUnavailableFailure(
        new Error(
          "Could not find Chrome (ver. 148). cache path is: C:\\Users\\Admin\\.cache\\puppeteer",
        ),
      ),
    ).toBe(true);
    const mapped = toDocumentRendererUnavailable(
      new Error('Could not find Chrome at C:\\Users\\Admin\\.cache\\puppeteer\\chrome.exe'),
    );
    expect(mapped).toBeInstanceOf(DocumentRendererUnavailableError);
    expect(mapped.code).toBe('DOCUMENT_RENDERER_UNAVAILABLE');
    expect(mapped.message).toBe('PDF renderer is unavailable');
    expect(mapped.message).not.toMatch(/Users|cache|chrome\.exe/i);
  });

  it('renders Motor / Property / Drone schedules with the same engine', async () => {
    const renderer = new HtmlFallbackRenderer();
    const products = [
      { code: 'MOTOR', name: 'Private Car' },
      { code: 'PROPERTY', name: 'Property' },
      { code: 'DRONE', name: 'Commercial Drone' },
    ];
    for (const product of products) {
      const out = await renderer.render({
        bodyHtml: '<h1>{{labels.schedule}}</h1><p>{{policy.productName}} ({{policy.productCode}})</p>',
        context: {
          ...buildDemoContext('en-US'),
          policy: {
            ...(buildDemoContext('en-US').policy as Record<string, string>),
            productCode: product.code,
            productName: product.name,
          },
        },
        page: {
          pageSize: 'A4',
          orientation: 'portrait',
          margins: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
        },
        fileName: `${product.code}.pdf`,
      });
      const html = out.body.toString('utf8');
      expect(html).toContain(product.name);
      expect(html).toContain(product.code);
      expect(out.body.byteLength).toBeGreaterThan(0);
    }
  });
});

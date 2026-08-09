/**
 * PDF renderer abstraction.
 * HtmlPdfRenderer uses Puppeteer/Chromium; HtmlFallbackRenderer writes HTML for tests without Chromium.
 */
import { interpolateTemplate, type DocumentContext } from './template';

export type PageSettings = {
  pageSize: 'A4' | string;
  orientation: 'portrait' | 'landscape' | string;
  margins: { top: string; right: string; bottom: string; left: string };
};

export type RenderTemplateInput = {
  bodyHtml: string;
  headerHtml?: string | null;
  footerHtml?: string | null;
  css?: string | null;
  context: DocumentContext;
  page: PageSettings;
  fileName: string;
};

export type RenderedDocument = {
  body: Buffer;
  contentType: string;
  fileName: string;
};

export type PdfRenderer = {
  render(input: RenderTemplateInput): Promise<RenderedDocument>;
};

function buildFullHtml(input: RenderTemplateInput): string {
  const body = interpolateTemplate(input.bodyHtml, input.context);
  const header = input.headerHtml ? interpolateTemplate(input.headerHtml, input.context) : '';
  const footer = input.footerHtml ? interpolateTemplate(input.footerHtml, input.context) : '';
  const css = input.css ?? '';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${input.page.pageSize} ${input.page.orientation}; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #111; margin: 0; padding: 0; }
  .doc-header { margin-bottom: 16px; border-bottom: 2px solid ${String(input.context.brand && (input.context.brand as { primaryColor?: string }).primaryColor) || '#0f766e'}; padding-bottom: 8px; }
  .doc-footer { margin-top: 24px; border-top: 1px solid #ccc; padding-top: 8px; font-size: 11px; color: #555; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e5e7eb; }
  ${css}
</style>
</head>
<body>
  ${header ? `<header class="doc-header">${header}</header>` : ''}
  <main>${body}</main>
  ${footer ? `<footer class="doc-footer">${footer}</footer>` : ''}
</body>
</html>`;
}

/** Test/dev fallback — stores HTML, not PDF (no Chromium required). */
export class HtmlFallbackRenderer implements PdfRenderer {
  async render(input: RenderTemplateInput): Promise<RenderedDocument> {
    const html = buildFullHtml(input);
    return {
      body: Buffer.from(html, 'utf8'),
      contentType: 'text/html; charset=utf-8',
      fileName: input.fileName.replace(/\.pdf$/i, '.html'),
    };
  }
}

/**
 * Production Chromium PDF renderer via Puppeteer.
 * Lazy-loads puppeteer so unit tests can use HtmlFallbackRenderer without Chromium.
 */
export class HtmlPdfRenderer implements PdfRenderer {
  async render(input: RenderTemplateInput): Promise<RenderedDocument> {
    const html = buildFullHtml(input);
    const puppeteer = await import('puppeteer');
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'],
    });
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: input.page.pageSize === 'A4' ? 'A4' : 'A4',
        landscape: input.page.orientation === 'landscape',
        printBackground: true,
        margin: {
          top: input.page.margins.top,
          right: input.page.margins.right,
          bottom: input.page.margins.bottom,
          left: input.page.margins.left,
        },
        displayHeaderFooter: Boolean(input.footerHtml || input.headerHtml),
        headerTemplate: input.headerHtml
          ? `<div style="font-size:9px;width:100%;padding:0 15mm;">${interpolateTemplate(input.headerHtml, input.context)}</div>`
          : '<span></span>',
        footerTemplate: `<div style="font-size:9px;width:100%;padding:0 15mm;color:#555;">
          <span>${interpolateTemplate(input.footerHtml ?? '', input.context)}</span>
          <span style="float:right;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
        </div>`,
      });
      return {
        body: Buffer.from(pdf),
        contentType: 'application/pdf',
        fileName: input.fileName.endsWith('.pdf') ? input.fileName : `${input.fileName}.pdf`,
      };
    } finally {
      await browser.close();
    }
  }
}

export function createPdfRendererFromEnv(env: NodeJS.ProcessEnv = process.env): PdfRenderer {
  const mode = (env.DOCUMENT_PDF_RENDERER ?? 'puppeteer').toLowerCase();
  if (mode === 'html' || mode === 'fallback') return new HtmlFallbackRenderer();
  return new HtmlPdfRenderer();
}

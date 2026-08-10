import { describe, expect, it } from 'vitest';

import {
  assertSafeNotificationMarkup,
  interpolateNotificationTemplate,
  validateNotificationTemplateContent,
} from './template';
import { resolveNotificationLocale, pickLocaleVariant } from './locale';
import { maskEmail, sanitizeLogMeta } from './mask';
import { isAllowedNotificationVariable } from './variables';
import { mapWorkflowNotificationEventCode } from './publish';
import { resolveSafeNotificationRoute } from './routes';

describe('notification template safety', () => {
  it('rejects unsafe HTML', () => {
    expect(() => assertSafeNotificationMarkup('<script>alert(1)</script>')).toThrow();
    expect(() => assertSafeNotificationMarkup('<a href="javascript:alert(1)">x</a>')).toThrow();
  });

  it('interpolates allowlisted variables only', () => {
    const out = interpolateNotificationTemplate(
      'Hello {{customer.firstName}} {{evil.payload}}',
      { customer: { firstName: 'Ada' } },
      { html: false },
    );
    expect(out).toContain('Ada');
    expect(out).toContain('[UNKNOWN:evil.payload]');
  });

  it('validates email subject/body', () => {
    const bad = validateNotificationTemplateContent({
      channel: 'EMAIL',
      subject: '',
      bodyHtml: '',
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors).toContain('SUBJECT_REQUIRED');
  });

  it('rejects unknown variables on validate', () => {
    const res = validateNotificationTemplateContent({
      channel: 'IN_APP',
      title: 'Hi',
      bodyText: 'Hello {{not.allowed}}',
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('NOTIFICATION_VARIABLE_NOT_ALLOWED'))).toBe(true);
  });
});

describe('locale', () => {
  it('falls back to en-US', () => {
    expect(resolveNotificationLocale({})).toBe('en-US');
    expect(resolveNotificationLocale({ requested: 'vi' })).toBe('vi-VN');
  });

  it('picks locale variant', () => {
    const rows = [
      { locale: 'en-US', id: 1 },
      { locale: 'vi-VN', id: 2 },
    ];
    expect(pickLocaleVariant(rows, 'vi-VN')?.id).toBe(2);
    expect(pickLocaleVariant(rows, 'fr-FR')?.id).toBe(1);
  });
});

describe('pii', () => {
  it('masks email', () => {
    expect(maskEmail('alice@example.com')).toBe('a*****@example.com');
  });

  it('redacts secrets in log meta', () => {
    const cleaned = sanitizeLogMeta({ apiToken: 'secret', email: 'a@b.com', channel: 'EMAIL' });
    expect(cleaned.apiToken).toBe('[REDACTED]');
    expect(String(cleaned.email)).toContain('*****');
  });
});

describe('routes + workflow mapping', () => {
  it('maps workflow events', () => {
    expect(mapWorkflowNotificationEventCode('WorkflowTaskCreated')).toBe('WORKFLOW_TASK_CREATED');
    expect(mapWorkflowNotificationEventCode('WorkflowCompleted')).toBe('WORKFLOW_APPROVED');
  });

  it('resolves only allowlisted routes', () => {
    expect(resolveSafeNotificationRoute('quote.detail', { resourceId: 'abc' })).toBe('/quotes/abc');
    expect(resolveSafeNotificationRoute('evil.external')).toBeNull();
  });

  it('allowlists variables', () => {
    expect(isAllowedNotificationVariable('policy.policyNumber')).toBe(true);
    expect(isAllowedNotificationVariable('foo.bar')).toBe(false);
  });
});

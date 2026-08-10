/** PII masking for logs — never log secrets or full emails/phones in clear. */

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  const head = user.slice(0, 1);
  return `${head}*****@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `***${digits.slice(-4)}`;
}

export function sanitizeLogMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    const key = k.toLowerCase();
    if (
      key.includes('password') ||
      key.includes('secret') ||
      key.includes('token') ||
      key.includes('apikey') ||
      key.includes('api_key')
    ) {
      out[k] = '[REDACTED]';
      continue;
    }
    if (typeof v === 'string' && (key.includes('email') || key === 'recipientaddress' || key === 'to')) {
      out[k] = maskEmail(v);
      continue;
    }
    if (typeof v === 'string' && key.includes('phone')) {
      out[k] = maskPhone(v);
      continue;
    }
    out[k] = v;
  }
  return out;
}

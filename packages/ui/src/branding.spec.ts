import { describe, expect, it } from 'vitest';

import { PLATFORM_BRANDING, resolveBrandLogoUrl } from './branding';

describe('resolveBrandLogoUrl', () => {
  it('uses tenant logo when present', () => {
    expect(resolveBrandLogoUrl('/branding/demo/tenant-a-logo.svg')).toBe(
      '/branding/demo/tenant-a-logo.svg',
    );
  });

  it('falls back to platform mark when tenant logo missing', () => {
    expect(resolveBrandLogoUrl(null)).toBe(PLATFORM_BRANDING.mark);
    expect(resolveBrandLogoUrl('')).toBe(PLATFORM_BRANDING.mark);
    expect(resolveBrandLogoUrl(undefined, 'full')).toBe(PLATFORM_BRANDING.full);
  });
});

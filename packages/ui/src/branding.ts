/** Platform default branding asset paths (served by admin-web /public). */
export const PLATFORM_BRANDING = {
  mark: '/branding/platform/insuranex-mark.svg',
  full: '/branding/platform/insuranex-full.svg',
  fullDark: '/branding/platform/insuranex-full-dark.svg',
  favicon: '/branding/platform/favicon.svg',
} as const;

export type BrandLogoVariant = 'mark' | 'full' | 'fullDark';

export function resolveBrandLogoUrl(
  tenantLogoUrl: string | null | undefined,
  variant: BrandLogoVariant = 'mark',
): string {
  if (tenantLogoUrl && tenantLogoUrl.trim().length > 0) {
    return tenantLogoUrl;
  }
  return PLATFORM_BRANDING[variant];
}

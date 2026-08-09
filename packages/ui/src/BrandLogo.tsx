import { useState, type CSSProperties } from 'react';
import { PLATFORM_BRANDING, resolveBrandLogoUrl, type BrandLogoVariant } from './branding';

export function BrandLogo({
  logoUrl,
  variant = 'mark',
  alt = 'Brand',
  className,
  style,
  height = 32,
}: {
  logoUrl?: string | null;
  variant?: BrandLogoVariant;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  height?: number;
}) {
  const [failed, setFailed] = useState(false);
  const primary = resolveBrandLogoUrl(logoUrl, variant);
  const fallback = PLATFORM_BRANDING[variant];
  const src = failed && primary !== fallback ? fallback : primary;

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={{ height, width: 'auto', objectFit: 'contain', display: 'block', ...style }}
      onError={() => setFailed(true)}
    />
  );
}

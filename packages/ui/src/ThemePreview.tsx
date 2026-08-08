export function ThemePreview({
  logoUrl,
  productName = 'Studio',
}: {
  logoUrl?: string | null;
  productName?: string;
}) {
  return (
    <div className="inx-theme-preview" aria-hidden>
      <div className="inx-theme-preview__bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {logoUrl ? (
            <img src={logoUrl} alt="" style={{ width: 24, height: 24, objectFit: 'contain' }} />
          ) : (
            <div className="inx-sidebar__logo-fallback" style={{ width: 24, height: 24, fontSize: 9 }}>
              IN
            </div>
          )}
          <strong style={{ fontSize: '0.85rem' }}>{productName}</strong>
        </div>
        <span className="inx-caption">Profile</span>
      </div>
      <div className="inx-theme-preview__body">
        <p className="inx-section-title" style={{ marginBottom: '0.75rem' }}>
          Welcome back
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.85rem' }}>
          <button type="button" className="inx-btn inx-btn--primary inx-btn--sm">
            Primary Button
          </button>
          <button type="button" className="inx-btn inx-btn--secondary inx-btn--sm">
            Secondary Button
          </button>
        </div>
        <span className="inx-badge inx-badge--success">PUBLISHED</span>
      </div>
    </div>
  );
}

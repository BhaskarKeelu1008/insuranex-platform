import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, TextInput, TextSelect } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type ProductRow = {
  id: string;
  code: string;
  nameKey: string;
  businessStatus: string;
  supportedCurrencies: string[];
};

export function QuoteNewPage() {
  const { t } = useExperience();
  const navigate = useNavigate();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [productId, setProductId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [partyType, setPartyType] = useState<'INDIVIDUAL' | 'ORGANIZATION'>('INDIVIDUAL');
  const [currencyCode, setCurrencyCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: ProductRow[] }>('/insurance/products');
      const active = res.items.filter((p) => p.businessStatus === 'ACTIVE' || p.businessStatus === 'DRAFT');
      setProducts(active);
      if (active[0]) {
        setProductId(active[0].id);
        setCurrencyCode(active[0].supportedCurrencies?.[0] ?? 'USD');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const product = products.find((p) => p.id === productId);
    if (product?.supportedCurrencies?.[0]) {
      setCurrencyCode(product.supportedCurrencies[0]!);
    }
  }, [productId, products]);

  async function onCreate() {
    if (!productId || !customerName.trim()) {
      setError(t('quotes.validation.failed'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await apiFetch<{ quote: { id: string } }>('/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          currencyCode,
          customer: {
            partyType,
            displayName: customerName.trim(),
            email: customerEmail.trim() || null,
            phone: customerPhone.trim() || null,
          },
        }),
      });
      navigate(`/quotes/${created.quote.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setSaving(false);
    }
  }

  const selected = products.find((p) => p.id === productId);

  return (
    <div className="inx-workspace">
      <StudioPageHeader
        title={t('quotes.new.title')}
        description={t('quotes.new.description')}
        breadcrumbs={[
          { label: t('nav.quotes'), to: '/quotes' },
          { label: t('quotes.create') },
        ]}
      />

      {error ? (
        <div className="inx-workspace__alert">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <Card header={<h2 className="inx-card-title">{t('quotes.policyholder')}</h2>}>
        <div className="inx-workspace__grid" style={{ maxWidth: 720 }}>
          <TextSelect
            id="new-quote-product"
            label={t('quotes.selectProduct')}
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {t(p.nameKey)} ({p.code})
              </option>
            ))}
          </TextSelect>

          <TextInput
            id="new-quote-customer"
            label={t('quotes.customerName')}
            value={customerName}
            required
            onChange={(e) => setCustomerName(e.target.value)}
          />

          <TextSelect
            id="new-quote-party"
            label={t('quotes.customerType')}
            value={partyType}
            onChange={(e) => setPartyType(e.target.value as 'INDIVIDUAL' | 'ORGANIZATION')}
          >
            <option value="INDIVIDUAL">{t('quotes.party.INDIVIDUAL')}</option>
            <option value="ORGANIZATION">{t('quotes.party.ORGANIZATION')}</option>
          </TextSelect>

          <TextInput
            id="new-quote-email"
            label={t('quotes.customerEmail')}
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
          />

          <TextInput
            id="new-quote-phone"
            label={t('quotes.customerPhone')}
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
          />

          <TextSelect
            id="new-quote-currency"
            label={t('quotes.currency')}
            value={currencyCode}
            onChange={(e) => setCurrencyCode(e.target.value)}
          >
            {(selected?.supportedCurrencies ?? [currencyCode || 'USD']).map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </TextSelect>

          <div>
            <Button onClick={() => void onCreate()} disabled={saving}>
              {t('quotes.create')}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

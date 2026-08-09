import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, TextInput, TextSelect } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type PolicyRow = {
  id: string;
  policyNumber: string;
  customerDisplayName: string;
  currencyCode: string;
  status: string;
};

type PolicyDetail = {
  policy: PolicyRow & { id: string };
  risks: Array<{ id: string; displayName: string; riskTypeCode: string }>;
  covers: Array<{ coverCode: string; selected: boolean }>;
};

export function ClaimFnolPage() {
  const { t } = useExperience();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [policyId, setPolicyId] = useState('');
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [riskId, setRiskId] = useState('');
  const [coverCode, setCoverCode] = useState('');
  const [lossDate, setLossDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lossType, setLossType] = useState('ACCIDENT');
  const [lossLocation, setLossLocation] = useState('');
  const [lossDescription, setLossDescription] = useState('');
  const [estimatedLoss, setEstimatedLoss] = useState('10000');
  const [docBody, setDocBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadPolicies = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: PolicyRow[] }>('/policies');
      setPolicies(res.items.filter((p) => ['ISSUED', 'ACTIVE'].includes(p.status)));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  useEffect(() => {
    if (!policyId) {
      setDetail(null);
      return;
    }
    void (async () => {
      try {
        const res = await apiFetch<PolicyDetail>(`/policies/${policyId}`);
        setDetail(res);
        setRiskId(res.risks[0]?.id ?? '');
        setCoverCode(res.covers.find((c) => c.selected)?.coverCode ?? '');
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      }
    })();
  }, [policyId, t]);

  const steps = [
    t('claims.step.policy'),
    t('claims.step.loss'),
    t('claims.step.risk'),
    t('claims.step.cover'),
    t('claims.step.amount'),
    t('claims.step.documents'),
    t('claims.step.review'),
  ];

  async function submit() {
    if (!policyId || !coverCode) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ claim: { id: string } }>('/claims/fnol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policyId,
          lossDate: new Date(`${lossDate}T12:00:00.000Z`).toISOString(),
          lossType,
          lossLocation: lossLocation || null,
          lossDescription: lossDescription || null,
          estimatedLoss,
          policyRiskIds: riskId ? [riskId] : [],
          coverCodes: [coverCode],
          fieldValues: {},
          register: true,
        }),
      });
      if (docBody.trim()) {
        await apiFetch(`/claims/${res.claim.id}/documents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documentType: 'ACCIDENT_REPORT',
            fileName: 'fnol-note.txt',
            contentType: 'text/plain',
            body: docBody,
          }),
        });
      }
      navigate(`/claims/${res.claim.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('claims.fnol')}
        description={t('claims.description')}
        breadcrumbs={[
          { label: t('nav.claims'), to: '/claims' },
          { label: t('claims.new') },
        ]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <Card style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {steps.map((label, i) => (
            <Button key={label} size="sm" variant={i === step ? 'primary' : 'secondary'} onClick={() => setStep(i)}>
              {i + 1}. {label}
            </Button>
          ))}
        </div>
      </Card>

      <Card>
        {step === 0 ? (
          <TextSelect label={t('claims.selectPolicy')} value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
            <option value="">{t('claims.selectPolicy')}</option>
            {policies.map((p) => (
              <option key={p.id} value={p.id}>
                {p.policyNumber} — {p.customerDisplayName}
              </option>
            ))}
          </TextSelect>
        ) : null}

        {step === 1 ? (
          <div style={{ display: 'grid', gap: 12, maxWidth: 480 }}>
            <TextInput label={t('claims.lossDate')} type="date" value={lossDate} onChange={(e) => setLossDate(e.target.value)} />
            <TextInput label={t('claims.lossType')} value={lossType} onChange={(e) => setLossType(e.target.value)} />
            <TextInput
              label={t('claims.lossLocation')}
              value={lossLocation}
              onChange={(e) => setLossLocation(e.target.value)}
            />
            <TextInput
              label={t('claims.lossDescription')}
              value={lossDescription}
              onChange={(e) => setLossDescription(e.target.value)}
            />
          </div>
        ) : null}

        {step === 2 ? (
          <TextSelect label={t('claims.selectRisk')} value={riskId} onChange={(e) => setRiskId(e.target.value)}>
            {(detail?.risks ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.displayName} ({r.riskTypeCode})
              </option>
            ))}
          </TextSelect>
        ) : null}

        {step === 3 ? (
          <TextSelect label={t('claims.selectCover')} value={coverCode} onChange={(e) => setCoverCode(e.target.value)}>
            {(detail?.covers ?? [])
              .filter((c) => c.selected)
              .map((c) => (
                <option key={c.coverCode} value={c.coverCode}>
                  {c.coverCode}
                </option>
              ))}
          </TextSelect>
        ) : null}

        {step === 4 ? (
          <TextInput
            label={t('claims.estimatedLoss')}
            value={estimatedLoss}
            onChange={(e) => setEstimatedLoss(e.target.value)}
          />
        ) : null}

        {step === 5 ? (
          <TextInput
            label={t('claims.documents')}
            value={docBody}
            onChange={(e) => setDocBody(e.target.value)}
            description={t('claims.doc.ACCIDENT_REPORT')}
          />
        ) : null}

        {step === 6 ? (
          <div>
            <p>
              <strong>{t('claims.selectPolicy')}:</strong> {detail?.policy.policyNumber}
            </p>
            <p>
              <strong>{t('claims.lossDate')}:</strong> {lossDate}
            </p>
            <p>
              <strong>{t('claims.selectCover')}:</strong> {coverCode}
            </p>
            <p>
              <strong>{t('claims.estimatedLoss')}:</strong> {estimatedLoss} {detail?.policy.currencyCode}
            </p>
            <Button disabled={busy || !policyId || !coverCode} onClick={() => void submit()}>
              {t('claims.step.submit')}
            </Button>
          </div>
        ) : null}

        <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
          <Button variant="secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            {t('common.back')}
          </Button>
          {step < 6 ? (
            <Button onClick={() => setStep((s) => Math.min(6, s + 1))}>{t('common.confirm')}</Button>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

export const defaultTemplateCss = `
  h1 { font-size: 20px; margin: 0 0 12px; color: #0f766e; }
  h2 { font-size: 14px; margin: 16px 0 8px; }
  .meta { font-size: 12px; color: #334155; }
  .brand { font-weight: 700; font-size: 18px; }
`;

export const DEFAULT_SCHEDULE_BODY = `
<div class="brand">{{brand.companyName}}</div>
<p class="meta">{{brand.address}} · {{brand.contact}}</p>
<h1>{{labels.schedule}}</h1>
<p class="meta">{{document.number}} · {{document.locale}} · {{document.generatedAt}}</p>
<table>
  <tr><th>Policy</th><td>{{policy.policyNumber}}</td></tr>
  <tr><th>Product</th><td>{{policy.productName}} ({{policy.productCode}})</td></tr>
  <tr><th>Customer</th><td>{{customer.name}}</td></tr>
  <tr><th>Producer</th><td>{{producer.name}} ({{producer.code}})</td></tr>
  <tr><th>Effective</th><td>{{policy.effectiveFrom}} → {{policy.effectiveTo}}</td></tr>
  <tr><th>Currency</th><td>{{policy.currencyCode}}</td></tr>
</table>
<h2>{{labels.risks}}</h2>
<pre>{{risks.summary}}</pre>
<h2>{{labels.covers}}</h2>
<pre>{{covers.summary}}</pre>
<h2>{{labels.premium}}</h2>
<table>
  <tr><th>Base</th><td>{{premium.base}}</td></tr>
  <tr><th>Tax</th><td>{{premium.tax}}</td></tr>
  <tr><th>Fees</th><td>{{premium.fees}}</td></tr>
  <tr><th>Total</th><td><strong>{{premium.total}}</strong></td></tr>
</table>
`;

export const DEFAULT_CERTIFICATE_BODY = `
<div class="brand">{{brand.companyName}}</div>
<h1>{{labels.certificate}}</h1>
<p>This certifies that <strong>{{customer.name}}</strong> is insured under policy
<strong>{{policy.policyNumber}}</strong> ({{policy.productName}}) effective
{{policy.effectiveFrom}} to {{policy.effectiveTo}}.</p>
<p>Total payable: <strong>{{premium.total}} {{policy.currencyCode}}</strong></p>
<p class="meta">{{document.number}} · {{brand.footer}}</p>
`;

export const DEFAULT_CLAIM_ACK_BODY = `
<div class="brand">{{brand.companyName}}</div>
<h1>Claim Acknowledgement</h1>
<p class="meta">{{document.number}} · {{document.generatedAt}}</p>
<table>
  <tr><th>Claim</th><td>{{claim.claimNumber}}</td></tr>
  <tr><th>Status</th><td>{{claim.status}}</td></tr>
  <tr><th>Loss date</th><td>{{claim.lossDate}}</td></tr>
  <tr><th>Claimant</th><td>{{customer.name}}</td></tr>
</table>
<p>{{brand.footer}}</p>
`;

export const DEFAULT_CLAIM_SETTLEMENT_BODY = `
<div class="brand">{{brand.companyName}}</div>
<h1>Claim Settlement</h1>
<p class="meta">{{document.number}} · {{document.generatedAt}}</p>
<table>
  <tr><th>Claim</th><td>{{claim.claimNumber}}</td></tr>
  <tr><th>Settlement status</th><td>{{settlement.status}}</td></tr>
  <tr><th>Approved amount</th><td>{{settlement.amount}}</td></tr>
  <tr><th>Claimant</th><td>{{customer.name}}</td></tr>
</table>
<p>{{brand.footer}}</p>
`;

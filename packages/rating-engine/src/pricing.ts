import {
  moneyAdd,
  moneyFromDecimal,
  moneyMulRate,
  moneySub,
  moneyToDecimalString,
  moneyZero,
  type Money,
  type RoundingMode,
} from './money';

export type PricingComponentType = 'BASE' | 'COVER' | 'DISCOUNT' | 'SURCHARGE' | 'TAX' | 'FEE' | 'TOTAL';

export type PricingComponent = {
  componentType: PricingComponentType;
  code: string;
  nameKey: string;
  amount: string;
  currencyCode: string;
  displayOrder: number;
  metadata?: Record<string, unknown>;
};

export type PricingConfig = {
  strategy?: string;
  currencyScale?: number;
  roundingMode?: RoundingMode;
  baseRate?: string;
  coverRates?: Record<string, string>;
  discountRate?: string;
  surchargeRate?: string;
  taxRate?: string;
  feeAmount?: string;
  sumInsuredField?: string;
};

export type PricingInput = {
  currencyCode: string;
  sumInsured: string | number;
  selectedCoverCodes: string[];
  pricingConfig: PricingConfig;
  tariffCode?: string;
};

export type CalculationTraceStep = {
  step: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
};

export type PricingResult = {
  components: PricingComponent[];
  totalPremium: string;
  totalTax: string;
  totalFees: string;
  totalPayable: string;
  trace: {
    strategy: string;
    currencyCode: string;
    scale: number;
    roundingMode: RoundingMode;
    steps: CalculationTraceStep[];
  };
};

function scaleForCurrency(currencyCode: string, override?: number): number {
  if (typeof override === 'number') return override;
  if (currencyCode === 'VND' || currencyCode === 'JPY' || currencyCode === 'KRW') return 0;
  return 2;
}

/**
 * Pluggable foundation pricing strategy:
 * Base (sumInsured * baseRate) → cover premiums → discount → surcharge → tax → fee → total.
 */
export function calculatePremium(input: PricingInput): PricingResult {
  const cfg = input.pricingConfig ?? {};
  const strategy = cfg.strategy ?? 'BASE_RATE_V1';
  const scale = scaleForCurrency(input.currencyCode, cfg.currencyScale);
  const rounding: RoundingMode = cfg.roundingMode ?? 'HALF_UP';
  const currencyCode = input.currencyCode;
  const steps: CalculationTraceStep[] = [];

  const sumInsured = moneyFromDecimal(input.sumInsured, currencyCode, scale, rounding);
  const baseRate = cfg.baseRate ?? '0.01';
  const base = moneyMulRate(sumInsured, baseRate, rounding);
  steps.push({
    step: 'BASE',
    input: { sumInsured: moneyToDecimalString(sumInsured), baseRate, tariffCode: input.tariffCode },
    output: { basePremium: moneyToDecimalString(base) },
  });

  const components: PricingComponent[] = [
    {
      componentType: 'BASE',
      code: 'BASE',
      nameKey: 'quote.premium.base',
      amount: moneyToDecimalString(base),
      currencyCode,
      displayOrder: 10,
    },
  ];

  let coverTotal = moneyZero(currencyCode, scale);
  const coverRates = cfg.coverRates ?? {};
  let order = 20;
  for (const code of input.selectedCoverCodes) {
    const rate = coverRates[code] ?? '0';
    if (rate === '0' || rate === '0.0' || rate === '0.00') continue;
    const coverAmt = moneyMulRate(sumInsured, rate, rounding);
    coverTotal = moneyAdd(coverTotal, coverAmt);
    components.push({
      componentType: 'COVER',
      code,
      nameKey: `cover.${code.toLowerCase()}`,
      amount: moneyToDecimalString(coverAmt),
      currencyCode,
      displayOrder: order++,
      metadata: { rate },
    });
  }
  steps.push({
    step: 'COVERS',
    input: { selectedCoverCodes: input.selectedCoverCodes, coverRates },
    output: { coverPremium: moneyToDecimalString(coverTotal) },
  });

  let working: Money = moneyAdd(base, coverTotal);

  const discountRate = cfg.discountRate ?? '0';
  let discount = moneyZero(currencyCode, scale);
  if (discountRate !== '0') {
    discount = moneyMulRate(working, discountRate, rounding);
    working = moneySub(working, discount);
    components.push({
      componentType: 'DISCOUNT',
      code: 'DISCOUNT',
      nameKey: 'quote.premium.discount',
      amount: moneyToDecimalString({ ...discount, minor: -discount.minor }),
      currencyCode,
      displayOrder: 80,
    });
  }
  steps.push({
    step: 'DISCOUNT',
    input: { discountRate },
    output: { discount: moneyToDecimalString(discount), afterDiscount: moneyToDecimalString(working) },
  });

  const surchargeRate = cfg.surchargeRate ?? '0';
  let surcharge = moneyZero(currencyCode, scale);
  if (surchargeRate !== '0') {
    surcharge = moneyMulRate(working, surchargeRate, rounding);
    working = moneyAdd(working, surcharge);
    components.push({
      componentType: 'SURCHARGE',
      code: 'SURCHARGE',
      nameKey: 'quote.premium.surcharge',
      amount: moneyToDecimalString(surcharge),
      currencyCode,
      displayOrder: 85,
    });
  }
  steps.push({
    step: 'SURCHARGE',
    input: { surchargeRate },
    output: { surcharge: moneyToDecimalString(surcharge), afterSurcharge: moneyToDecimalString(working) },
  });

  const totalPremium = working;
  const taxRate = cfg.taxRate ?? '0';
  let tax = moneyZero(currencyCode, scale);
  if (taxRate !== '0') {
    tax = moneyMulRate(totalPremium, taxRate, rounding);
    components.push({
      componentType: 'TAX',
      code: 'TAX',
      nameKey: 'quote.premium.tax',
      amount: moneyToDecimalString(tax),
      currencyCode,
      displayOrder: 90,
    });
  }
  steps.push({
    step: 'TAX',
    input: { taxRate },
    output: { tax: moneyToDecimalString(tax) },
  });

  let fee = moneyZero(currencyCode, scale);
  if (cfg.feeAmount && cfg.feeAmount !== '0') {
    fee = moneyFromDecimal(cfg.feeAmount, currencyCode, scale, rounding);
    components.push({
      componentType: 'FEE',
      code: 'FEE',
      nameKey: 'quote.premium.fee',
      amount: moneyToDecimalString(fee),
      currencyCode,
      displayOrder: 95,
    });
  }
  steps.push({
    step: 'FEE',
    input: { feeAmount: cfg.feeAmount ?? '0' },
    output: { fee: moneyToDecimalString(fee) },
  });

  const totalPayable = moneyAdd(moneyAdd(totalPremium, tax), fee);
  components.push({
    componentType: 'TOTAL',
    code: 'TOTAL_PAYABLE',
    nameKey: 'quote.premium.total_payable',
    amount: moneyToDecimalString(totalPayable),
    currencyCode,
    displayOrder: 100,
  });
  steps.push({
    step: 'TOTAL',
    output: {
      totalPremium: moneyToDecimalString(totalPremium),
      totalTax: moneyToDecimalString(tax),
      totalFees: moneyToDecimalString(fee),
      totalPayable: moneyToDecimalString(totalPayable),
    },
  });

  return {
    components,
    totalPremium: moneyToDecimalString(totalPremium),
    totalTax: moneyToDecimalString(tax),
    totalFees: moneyToDecimalString(fee),
    totalPayable: moneyToDecimalString(totalPayable),
    trace: {
      strategy,
      currencyCode,
      scale,
      roundingMode: rounding,
      steps,
    },
  };
}

export const DEFAULT_TAX_CONFIG = {
  pricesIncludeIva: true,
  ivaRate: 16,
  isSpecialTaxpayer: false,
  igtfRate: 3,
};

/**
 * Formatea un monto en dólares estadounidenses ($12.50).
 */
export function formatUsd(amount) {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `$${safe.toFixed(2)}`;
}

/**
 * Convierte USD a Bolívares usando la tasa BCV y formatea al estilo venezolano (Bs. 1.234,56).
 */
export function formatBs(amountUsd, bcvRate) {
  const usd = Number.isFinite(Number(amountUsd)) ? Number(amountUsd) : 0;
  const rate = Number.isFinite(Number(bcvRate)) && Number(bcvRate) > 0 ? Number(bcvRate) : 1;
  const totalBs = usd * rate;

  const formattedNumber = new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(totalBs);

  return `Bs. ${formattedNumber}`;
}

/**
 * Formatea únicamente la tasa BCV para badges e inputs.
 */
export function formatRate(bcvRate) {
  const rate = Number.isFinite(Number(bcvRate)) && Number(bcvRate) > 0 ? Number(bcvRate) : 0;
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rate);
}

/**
 * Formatea fecha corta (ej. 22/12) para exhibir junto a la tasa oficial BCV.
 */
export function formatShortDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

/**
 * Calcula el desglose de un Pago Mixto (Efectivo USD + Restante en Pago Móvil Bs).
 */
export function calcMixedPayment(totalUsd, cashUsd, bcvRate) {
  const total = Math.max(0, Number(totalUsd) || 0);
  const cash = Math.max(0, Number(cashUsd) || 0);
  const rate = Number.isFinite(Number(bcvRate)) && Number(bcvRate) > 0 ? Number(bcvRate) : 1;

  if (cash >= total) {
    const changeUsd = Number((cash - total).toFixed(2));
    return {
      remainingUsd: 0,
      remainingBs: 0,
      changeUsd,
    };
  }

  const remainingUsd = Number((total - cash).toFixed(2));
  const remainingBs = Number((remainingUsd * rate).toFixed(2));
  return {
    remainingUsd,
    remainingBs,
    changeUsd: 0,
  };
}

/**
 * Calcula desglose fiscal referencial venezolano: Base imponible + IVA (16%)
 * + IGTF (3%) exclusivamente sobre la porción pagada en divisas cuando el local
 * está calificado como Sujeto Pasivo Especial (Contribuyente Especial).
 */
export function calcFiscalBreakdown({
  amountUsd,
  paymentMethod = 'pago_movil',
  mixedCashUsd = 0,
  taxConfig = {},
  bcvRate = 1,
}) {
  const cfg = { ...DEFAULT_TAX_CONFIG, ...(taxConfig || {}) };
  const raw = Math.max(0, Number(amountUsd) || 0);
  const rate = Number.isFinite(Number(bcvRate)) && Number(bcvRate) > 0 ? Number(bcvRate) : 1;
  const ivaRate = Math.max(0, Number(cfg.ivaRate) || 0);
  const igtfRate = Math.max(0, Number(cfg.igtfRate) || 0);

  let baseUsd = raw;
  let ivaUsd = 0;
  let subtotalWithIvaUsd = raw;

  if (ivaRate > 0) {
    if (cfg.pricesIncludeIva) {
      baseUsd = Number((raw / (1 + ivaRate / 100)).toFixed(2));
      ivaUsd = Number((raw - baseUsd).toFixed(2));
      subtotalWithIvaUsd = Number(raw.toFixed(2));
    } else {
      baseUsd = Number(raw.toFixed(2));
      ivaUsd = Number((baseUsd * (ivaRate / 100)).toFixed(2));
      subtotalWithIvaUsd = Number((baseUsd + ivaUsd).toFixed(2));
    }
  }

  const cashEntered = Math.max(0, Number(mixedCashUsd) || 0);
  let foreignPaidUsd = 0;
  if (paymentMethod === 'efectivo_usd' || paymentMethod === 'zelle' || paymentMethod === 'usdt') {
    foreignPaidUsd = subtotalWithIvaUsd;
  } else if (paymentMethod === 'mixto') {
    foreignPaidUsd = Math.min(subtotalWithIvaUsd, cashEntered);
  }

  const igtfUsd =
    cfg.isSpecialTaxpayer && foreignPaidUsd > 0 && igtfRate > 0
      ? Number((foreignPaidUsd * (igtfRate / 100)).toFixed(2))
      : 0;

  const grandTotalUsd = Number((subtotalWithIvaUsd + igtfUsd).toFixed(2));
  const grandTotalBs = Number((grandTotalUsd * rate).toFixed(2));

  const remainingUsd =
    paymentMethod === 'mixto'
      ? Math.max(0, Number((subtotalWithIvaUsd - foreignPaidUsd).toFixed(2)))
      : 0;
  const remainingBs = Number((remainingUsd * rate).toFixed(2));
  const changeUsd =
    paymentMethod === 'mixto'
      ? Math.max(0, Number((cashEntered - subtotalWithIvaUsd).toFixed(2)))
      : 0;
  const cashWithIgtfUsd = Number((foreignPaidUsd + igtfUsd).toFixed(2));

  return {
    pricesIncludeIva: Boolean(cfg.pricesIncludeIva),
    isSpecialTaxpayer: Boolean(cfg.isSpecialTaxpayer),
    ivaRate,
    igtfRate,
    baseUsd,
    ivaUsd,
    subtotalWithIvaUsd,
    foreignPaidUsd,
    igtfUsd,
    cashWithIgtfUsd,
    grandTotalUsd,
    grandTotalBs,
    remainingUsd,
    remainingBs,
    changeUsd,
  };
}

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

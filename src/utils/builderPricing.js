/**
 * Calcula el precio de 1 o 2 opciones combinadas (rellenos de empanada o frutas de jugo),
 * aplicando el descuento porcentual configurado en Caja/Gerente cuando hay 2 elegidos.
 */
export function calcCombinationPrice(selectedItems = [], comboRule = {}) {
  const rawSumUsd = Number(
    selectedItems
      .reduce((sum, item) => sum + (Number(item?.priceUsd) || 0), 0)
      .toFixed(2)
  );

  if (selectedItems.length < 2) {
    return {
      rawSumUsd,
      finalUsd: rawSumUsd,
      discountUsd: 0,
      discountPercentApplied: 0,
    };
  }

  const pct = Math.min(80, Math.max(0, Number(comboRule?.discountPercent) || 0));
  const applyDiscount = Boolean(comboRule?.enabled) && pct > 0;

  if (!applyDiscount) {
    return {
      rawSumUsd,
      finalUsd: rawSumUsd,
      discountUsd: 0,
      discountPercentApplied: 0,
    };
  }

  const finalUsd = Number((rawSumUsd * (1 - pct / 100)).toFixed(2));
  const discountUsd = Number((rawSumUsd - finalUsd).toFixed(2));
  return {
    rawSumUsd,
    finalUsd,
    discountUsd,
    discountPercentApplied: pct,
  };
}

/**
 * Calcula el precio de un jugo natural considerando 1 o 2 sabores + extra por tamaño.
 */
export function calcJuicePrice(selectedFlavors = [], selectedSize = null, comboRule = {}) {
  const base = calcCombinationPrice(selectedFlavors, comboRule);
  const sizeExtraUsd = Number(selectedSize?.extraUsd) || 0;
  return {
    ...base,
    sizeExtraUsd,
    rawTotalUsd: Number((base.rawSumUsd + sizeExtraUsd).toFixed(2)),
    finalUsd: Number((base.finalUsd + sizeExtraUsd).toFixed(2)),
  };
}

import { calcMixedPayment, formatBs, formatRate, formatUsd } from './currency';

const ORDER_TYPE_LABELS = {
  mesa: 'En Mesa',
  retiro: 'Retiro en Local',
  delivery: 'Delivery',
};

const PAYMENT_LABELS = {
  pago_movil: 'Pago Móvil (Bs)',
  efectivo_usd: 'Efectivo USD',
  zelle: 'Zelle',
  usdt: 'USDT',
  mixto: 'Pago Mixto (USD + Pago Móvil)',
};

export function getItemUnitPriceUsd(cartItem) {
  const extrasSum = (cartItem.selectedExtras || []).reduce(
    (sum, extra) => sum + (Number(extra.priceUsd) || 0),
    0
  );
  return (Number(cartItem.priceUsd) || 0) + extrasSum;
}

export function buildOrderMessage({
  business,
  cart,
  orderType,
  tableNumber,
  deliveryZone,
  customerName,
  paymentMethod,
  mixedCashUsd,
  splitCount,
  bcvRate,
  notes,
}) {
  const subtotalUsd = cart.reduce(
    (sum, item) => sum + getItemUnitPriceUsd(item) * item.quantity,
    0
  );
  const deliveryFeeUsd =
    orderType === 'delivery' && deliveryZone ? Number(deliveryZone.feeUsd) || 0 : 0;
  const totalUsd = subtotalUsd + deliveryFeeUsd;

  const lines = [
    `🌴 *NUEVO PEDIDO — ${business.name}*`,
    `📍 ${business.subtitle}`,
    '',
    `*Modalidad:* ${ORDER_TYPE_LABELS[orderType] || 'En Mesa'}`,
  ];

  if (orderType === 'mesa') {
    lines.push(`*Mesa:* #${tableNumber || 'Sin especificar'}`);
  }
  if (orderType === 'delivery' && deliveryZone) {
    lines.push(`*Zona Delivery:* ${deliveryZone.name} (${formatUsd(deliveryFeeUsd)})`);
  }
  if (customerName && customerName.trim()) {
    lines.push(`*Cliente:* ${customerName.trim()}`);
  }

  lines.push('', '*Detalle del pedido:*');

  cart.forEach((item) => {
    const unitUsd = getItemUnitPriceUsd(item);
    const lineTotalUsd = unitUsd * item.quantity;
    lines.push(
      `• ${item.quantity}x ${item.name} — ${formatUsd(lineTotalUsd)} (${formatBs(
        lineTotalUsd,
        bcvRate
      )})`
    );

    if (item.selectedExtras && item.selectedExtras.length > 0) {
      const extrasNames = item.selectedExtras
        .map((e) => `${e.name}${e.priceUsd > 0 ? ` (+${formatUsd(e.priceUsd)})` : ''}`)
        .join(', ');
      lines.push(`   ↳ Extras: ${extrasNames}`);
    }

    if (item.note && item.note.trim()) {
      lines.push(`   ↳ Nota: ${item.note.trim()}`);
    }
  });

  if (notes && notes.trim()) {
    lines.push('', `*Observaciones generales:* ${notes.trim()}`);
  }

  lines.push(
    '',
    `*Subtotal:* ${formatUsd(subtotalUsd)} (${formatBs(subtotalUsd, bcvRate)})`
  );

  if (deliveryFeeUsd > 0) {
    lines.push(
      `*Delivery (${deliveryZone.name}):* ${formatUsd(deliveryFeeUsd)} (${formatBs(
        deliveryFeeUsd,
        bcvRate
      )})`
    );
  }

  lines.push(
    `*TOTAL A PAGAR:* *${formatUsd(totalUsd)}* / *${formatBs(totalUsd, bcvRate)}*`,
    `_(Tasa BCV aplicada: Bs. ${formatRate(bcvRate)})_`,
    '',
    `*Método de pago:* ${PAYMENT_LABELS[paymentMethod] || paymentMethod}`
  );

  if (paymentMethod === 'mixto') {
    const cash = Math.max(0, Number(mixedCashUsd) || 0);
    const mixed = calcMixedPayment(totalUsd, cash, bcvRate);
    lines.push(`   ↳ Efectivo USD: ${formatUsd(cash)}`);
    if (mixed.remainingUsd > 0) {
      lines.push(
        `   ↳ Restante Pago Móvil: ${formatUsd(mixed.remainingUsd)} (*${formatBs(
          mixed.remainingUsd,
          bcvRate
        )}*)`
      );
    } else if (mixed.changeUsd > 0) {
      lines.push(`   ↳ Vuelto en efectivo USD: ${formatUsd(mixed.changeUsd)}`);
    } else {
      lines.push('   ↳ Cubre el total exacto en efectivo USD.');
    }
  }

  if (splitCount > 1) {
    const perPersonUsd = totalUsd / splitCount;
    lines.push(
      `*Cuenta dividida (${splitCount} personas):* ${formatUsd(
        perPersonUsd
      )} / ${formatBs(perPersonUsd, bcvRate)} c/u`
    );
  }

  lines.push('', '_Enviado desde Menú Digital QR_');

  return lines.join('\n');
}

export function getWhatsAppUrl(phone, message) {
  const cleanPhone = String(phone || '').replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encoded}`;
}

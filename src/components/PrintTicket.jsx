import { DEFAULT_BUSINESS } from '../data/menuData';
import { formatBs, formatRate, formatUsd } from '../utils/currency';

const PAYMENT_LABELS = {
  pago_movil: 'Pago Móvil (Bs)',
  efectivo_usd: 'Efectivo USD',
  zelle: 'Zelle',
  usdt: 'USDT',
  mixto: 'Pago Mixto (USD + Pago Móvil)',
};

/**
 * Componente oculto en pantalla que solo se renderiza al imprimir (@media print)
 * con formato de ticket térmico 80mm para Cocina o Pre-Cuenta de Caja.
 * Conforme a la Providencia SENIAT 0071, todo tiraje térmico no fiscal debe
 * identificar claramente "DOCUMENTO NO FISCAL / NO VÁLIDO COMO FACTURA".
 */
export function PrintTicket({ ticket }) {
  if (!ticket) return null;

  if (ticket.mode === 'kitchen') {
    const order = ticket.order;
    return (
      <div className="thermal-ticket" aria-hidden="true">
        <div className="ticket-center">
          <div className="ticket-brand">{DEFAULT_BUSINESS.name}</div>
          <div className="ticket-sub">COMANDA INTERNA DE COCINA</div>
          <div className="ticket-sub">DOCUMENTO NO FISCAL</div>
        </div>
        <div className="ticket-divider" />
        <div className="ticket-mesa-big">MESA #{order.tableNumber}</div>
        <div className="ticket-meta-row">
          <span>Comanda #{order.orderNumber}</span>
          <span>
            {new Intl.DateTimeFormat('es-VE', {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(order.createdAt))}
          </span>
        </div>
        {(order.accountName || order.customerName) && (
          <div className="ticket-meta-line">
            Cuenta: {order.accountName || order.customerName}
          </div>
        )}
        <div className="ticket-divider" />

        <div className="ticket-items">
          {order.items.map((item, idx) => (
            <div key={idx} className="ticket-item-block">
              <div className="ticket-item-qty">
                {item.quantity}x {item.name}
              </div>
              {item.selectedExtras?.length > 0 && (
                <div className="ticket-item-sub">
                  + {item.selectedExtras.map((e) => e.name).join(', ')}
                </div>
              )}
              {item.note && <div className="ticket-item-note">NOTA: {item.note}</div>}
            </div>
          ))}
        </div>

        {order.notes && (
          <>
            <div className="ticket-divider" />
            <div className="ticket-item-note">OBS: {order.notes}</div>
          </>
        )}
        <div className="ticket-divider" />
        <div className="ticket-center ticket-sub">Uso interno de cocina</div>
      </div>
    );
  }

  // Pre-cuenta no fiscal para Caja
  const {
    tableNumber,
    accountName,
    orders,
    baseUsd,
    ivaUsd = 0,
    ivaRate = 16,
    igtfUsd = 0,
    igtfRate = 3,
    totalUsd,
    bcvRate,
    paymentMethod,
    mixedCashUsd,
    remainingBs,
  } = ticket;
  const resolvedBase = Number.isFinite(Number(baseUsd)) ? Number(baseUsd) : totalUsd;

  return (
    <div className="thermal-ticket" aria-hidden="true">
      <div className="ticket-center">
        <div className="ticket-brand">{DEFAULT_BUSINESS.name}</div>
        <div className="ticket-sub">{DEFAULT_BUSINESS.subtitle}</div>
        <div className="ticket-divider" />
        <div className="ticket-legal-banner">DOCUMENTO NO FISCAL</div>
        <div className="ticket-sub">PRE-CUENTA DE CONSUMO</div>
        <div className="ticket-sub">NO VÁLIDO COMO FACTURA</div>
      </div>
      <div className="ticket-divider" />
      <div className="ticket-mesa-big">MESA #{tableNumber}</div>
      {accountName && <div className="ticket-center ticket-sub">Cuenta: {accountName}</div>}
      <div className="ticket-meta-row">
        <span>{new Intl.DateTimeFormat('es-VE').format(new Date())}</span>
        <span>
          {new Intl.DateTimeFormat('es-VE', {
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date())}
        </span>
      </div>
      <div className="ticket-divider" />

      <div className="ticket-items">
        {orders.flatMap((o) =>
          o.items.map((item, idx) => (
            <div key={`${o.id}-${idx}`} className="ticket-item-block">
              <div className="ticket-meta-row">
                <span>
                  {item.quantity}x {item.name}
                </span>
                <span>{formatUsd(item.lineTotalUsd)}</span>
              </div>
              {item.selectedExtras?.length > 0 && (
                <div className="ticket-item-sub">
                  + {item.selectedExtras.map((e) => e.name).join(', ')}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="ticket-divider" />
      <div className="ticket-meta-row">
        <span>Base imponible:</span>
        <span>{formatUsd(resolvedBase)}</span>
      </div>
      {ivaUsd > 0 && (
        <div className="ticket-meta-row">
          <span>IVA ({ivaRate}%):</span>
          <span>{formatUsd(ivaUsd)}</span>
        </div>
      )}
      {igtfUsd > 0 && (
        <div className="ticket-meta-row">
          <span>IGTF ({igtfRate}% divisas):</span>
          <span>{formatUsd(igtfUsd)}</span>
        </div>
      )}
      <div className="ticket-meta-row ticket-total-row">
        <span>TOTAL USD:</span>
        <span>{formatUsd(totalUsd)}</span>
      </div>
      <div className="ticket-meta-row ticket-total-row">
        <span>TOTAL BS:</span>
        <span>{formatBs(totalUsd, bcvRate)}</span>
      </div>
      <div className="ticket-meta-line">Tasa oficial BCV: Bs. {formatRate(bcvRate)}</div>

      {paymentMethod && (
        <>
          <div className="ticket-divider" />
          <div className="ticket-meta-line">
            Pago: {PAYMENT_LABELS[paymentMethod] || paymentMethod}
          </div>
          {paymentMethod === 'mixto' && (
            <>
              <div className="ticket-meta-line">Efectivo: {formatUsd(mixedCashUsd)}</div>
              <div className="ticket-meta-line">
                Restante Bs: Bs.{' '}
                {new Intl.NumberFormat('es-VE', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }).format(remainingBs || 0)}
              </div>
            </>
          )}
        </>
      )}

      <div className="ticket-divider" />
      <div className="ticket-center ticket-sub">*** DOCUMENTO NO FISCAL ***</div>
      <div className="ticket-center ticket-sub">
        Exija su factura fiscal en Caja al cancelar.
      </div>
    </div>
  );
}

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
 * con formato de ticket térmico 80mm para Cocina o Caja.
 */
export function PrintTicket({ ticket }) {
  if (!ticket) return null;

  if (ticket.mode === 'kitchen') {
    const order = ticket.order;
    return (
      <div className="thermal-ticket" aria-hidden="true">
        <div className="ticket-center">
          <div className="ticket-brand">{DEFAULT_BUSINESS.name}</div>
          <div className="ticket-sub">COMANDA DE COCINA</div>
        </div>
        <div className="ticket-divider" />
        <div className="ticket-mesa-big">MESA #{order.tableNumber}</div>
        <div className="ticket-meta-row">
          <span>Comanda #{order.orderNumber}</span>
          <span>
            {new Date(order.createdAt).toLocaleTimeString('es-VE', {
              hour: '2-digit',
              minute: '2-digit',
            })}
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
        <div className="ticket-center ticket-sub">¡Buen servicio!</div>
      </div>
    );
  }

  // Ticket de cuenta para Caja
  const {
    tableNumber,
    accountName,
    orders,
    totalUsd,
    bcvRate,
    paymentMethod,
    mixedCashUsd,
    remainingBs,
  } = ticket;
  return (
    <div className="thermal-ticket" aria-hidden="true">
      <div className="ticket-center">
        <div className="ticket-brand">{DEFAULT_BUSINESS.name}</div>
        <div className="ticket-sub">{DEFAULT_BUSINESS.subtitle}</div>
        <div className="ticket-sub">PRE-CUENTA / RECIBO</div>
      </div>
      <div className="ticket-divider" />
      <div className="ticket-mesa-big">MESA #{tableNumber}</div>
      {accountName && <div className="ticket-center ticket-sub">Cuenta: {accountName}</div>}
      <div className="ticket-meta-row">
        <span>{new Date().toLocaleDateString('es-VE')}</span>
        <span>
          {new Date().toLocaleTimeString('es-VE', {
            hour: '2-digit',
            minute: '2-digit',
          })}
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
      <div className="ticket-meta-row ticket-total-row">
        <span>TOTAL USD:</span>
        <span>{formatUsd(totalUsd)}</span>
      </div>
      <div className="ticket-meta-row ticket-total-row">
        <span>TOTAL BS:</span>
        <span>{formatBs(totalUsd, bcvRate)}</span>
      </div>
      <div className="ticket-meta-line">Tasa BCV: Bs. {formatRate(bcvRate)}</div>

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
      <div className="ticket-center ticket-sub">¡Gracias por visitarnos en Margarita!</div>
    </div>
  );
}

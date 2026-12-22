import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Lock,
  Minus,
  Plus,
  Receipt,
  Send,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatBs, formatRate, formatUsd } from '../utils/currency';
import { getItemUnitPriceUsd } from '../utils/whatsapp';

const ORDER_STEPS = [
  { key: 'pendiente', short: 'Recibido', label: 'Recibido en cocina' },
  { key: 'preparando', short: 'Preparando', label: 'Preparando tu comida' },
  { key: 'listo', short: 'En camino', label: 'Listo, va en camino' },
  { key: 'entregado', short: 'Servido', label: 'Servido en tu mesa' },
];

const STEP_INDEX = {
  pendiente: 0,
  preparando: 1,
  listo: 2,
  entregado: 3,
};

function renderStatusIcon(status) {
  if (status === 'preparando') return <ChefHat size={14} aria-hidden="true" />;
  if (status === 'listo') return <UtensilsCrossed size={14} aria-hidden="true" />;
  if (status === 'entregado') return <CheckCircle2 size={14} aria-hidden="true" />;
  return <Clock size={14} aria-hidden="true" />;
}

export function CartDrawer({
  isOpen,
  onClose,
  cart,
  accountOrders = [],
  accountTotalUsd = 0,
  billRequest = null,
  tableNumber,
  accountName,
  bcvRate,
  isSubmitting,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onSubmitOrder,
  onOpenBill,
}) {
  const [notes, setNotes] = useState('');
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!confirmingClear) return;
    const timer = window.setTimeout(() => setConfirmingClear(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmingClear]);

  if (!isOpen) return null;

  const totalUsd = cart.reduce(
    (sum, item) => sum + getItemUnitPriceUsd(item) * item.quantity,
    0
  );
  const hasDraft = cart.length > 0;
  const hasLiveOrders = accountOrders.length > 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (cart.length === 0 || isSubmitting) return;
    onSubmitOrder({
      notes: notes.trim(),
    });
    setNotes('');
  };

  const handleClearClick = () => {
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    setConfirmingClear(false);
    onClearCart();
  };

  return (
    <div className="drawer-overlay" role="dialog" aria-modal="true" aria-label="Tu Pedido">
      <form className="drawer-panel" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2>Tu Pedido</h2>
            <div className="drawer-meta-chips">
              <span className="drawer-meta-chip">
                <Lock size={11} aria-hidden="true" />
                <span>Mesa #{tableNumber}</span>
              </span>
              <span className="drawer-meta-chip">
                <User size={11} aria-hidden="true" />
                <span>{accountName}</span>
              </span>
            </div>
          </div>
          <button
            type="button"
            className="close-icon-btn"
            onClick={onClose}
            aria-label="Cerrar Tu Pedido"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          {!hasDraft && !hasLiveOrders ? (
            <div className="empty-state">
              <p>Aún no has agregado platos ni bebidas a la cuenta de {accountName}.</p>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Explorar el menú
              </button>
            </div>
          ) : (
            <>
              {hasDraft && (
                <>
                  <div className="field-group">
                    <div className="summary-row">
                      <span className="field-label">Por enviar a cocina</span>
                      <button
                        type="button"
                        className={`inline-danger-btn ${confirmingClear ? 'confirm' : ''}`}
                        onClick={handleClearClick}
                      >
                        {confirmingClear ? '¿Confirmar vaciar?' : 'Vaciar'}
                      </button>
                    </div>

                    {cart.map((item) => {
                      const unitUsd = getItemUnitPriceUsd(item);
                      const lineTotal = unitUsd * item.quantity;
                      return (
                        <div key={item.cartItemId} className="cart-item-row">
                          <div className="cart-item-top">
                            <div className="min-w-0">
                              <strong className="cart-item-name">{item.name}</strong>
                              {item.selectedExtras?.length > 0 && (
                                <div className="cart-item-sub">
                                  + {item.selectedExtras.map((e) => e.name).join(', ')}
                                </div>
                              )}
                              {item.note && (
                                <div className="cart-item-note">Nota: {item.note}</div>
                              )}
                            </div>
                            <div className="cart-item-price">
                              <strong>{formatUsd(lineTotal)}</strong>
                              <small>{formatBs(lineTotal, bcvRate)}</small>
                            </div>
                          </div>

                          <div className="cart-item-actions">
                            <div className="qty-stepper">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartItemId, item.quantity - 1)}
                                aria-label={`Restar unidad de ${item.name}`}
                              >
                                <Minus size={14} aria-hidden="true" />
                              </button>
                              <span>{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartItemId, item.quantity + 1)}
                                aria-label={`Sumar unidad de ${item.name}`}
                              >
                                <Plus size={14} aria-hidden="true" />
                              </button>
                            </div>

                            <button
                              type="button"
                              className="icon-trash-btn"
                              onClick={() => onRemoveItem(item.cartItemId)}
                              aria-label={`Eliminar ${item.name}`}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="field-group">
                    <label htmlFor="general-notes" className="field-label">
                      Observación para cocina (opcional)
                    </label>
                    <input
                      id="general-notes"
                      name="orderNotes"
                      type="text"
                      autoComplete="off"
                      className="text-input"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej: traer entradas primero…"
                    />
                  </div>

                  <div className="summary-box">
                    <div className="summary-row summary-total flat">
                      <span>Subtotal por enviar</span>
                      <span className="tabular">
                        {formatUsd(totalUsd)} / {formatBs(totalUsd, bcvRate)}
                      </span>
                    </div>
                    <small className="summary-hint">
                      Tasa BCV: Bs. {formatRate(bcvRate)}. Se suma a la cuenta de{' '}
                      <strong>{accountName}</strong>.
                    </small>
                  </div>
                </>
              )}

              {hasLiveOrders && (
                <section className="field-group" aria-label="Estado de tu comida en vivo">
                  <div className="summary-row">
                    <span className="field-label">Estado de tu comida</span>
                    <small className="live-label">En vivo</small>
                  </div>

                  {accountOrders.map((order) => {
                    const currentStep = STEP_INDEX[order.status] ?? 0;
                    const stepMeta = ORDER_STEPS[currentStep] || ORDER_STEPS[0];
                    const orderTime = new Intl.DateTimeFormat('es-VE', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(order.createdAt));

                    return (
                      <article key={order.id} className="order-tracker-card">
                        <div className="order-tracker-head">
                          <div>
                            <strong className="tabular">Pedido #{order.orderNumber}</strong>
                            <div className="order-tracker-time">Enviado {orderTime}</div>
                          </div>
                          <span className={`tracker-badge status-${order.status}`}>
                            {renderStatusIcon(order.status)}
                            <span>{stepMeta.label}</span>
                          </span>
                        </div>

                        <div className="tracker-steps" role="list" aria-label="Progreso del pedido">
                          {ORDER_STEPS.map((step, idx) => {
                            const isDone = idx < currentStep;
                            const isActive = idx === currentStep;
                            return (
                              <div
                                key={step.key}
                                role="listitem"
                                className={`tracker-step ${isDone ? 'done' : ''} ${
                                  isActive ? 'active' : ''
                                }`}
                              >
                                <span className="tracker-dot" />
                                <span className="tracker-step-label">{step.short}</span>
                              </div>
                            );
                          })}
                        </div>

                        <ul className="tracker-items-list">
                          {order.items.map((item, idx) => (
                            <li key={idx} className="tracker-item-line">
                              <span>
                                <strong className="tabular">{item.quantity}x</strong> {item.name}
                                {item.selectedExtras?.length > 0 && (
                                  <small className="tracker-item-extra">
                                    + {item.selectedExtras.map((e) => e.name).join(', ')}
                                  </small>
                                )}
                                {item.note && (
                                  <small className="tracker-item-note">Nota: {item.note}</small>
                                )}
                              </span>
                              <span className="tabular">{formatUsd(item.lineTotalUsd)}</span>
                            </li>
                          ))}
                        </ul>
                      </article>
                    );
                  })}

                  <div className="summary-box">
                    <div className="summary-row summary-total flat">
                      <span>Total cuenta de {accountName}</span>
                      <span className="tabular">
                        {formatUsd(accountTotalUsd)}
                      </span>
                    </div>
                    <small className="summary-hint tabular">
                      Equivalente: {formatBs(accountTotalUsd, bcvRate)}
                    </small>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {(hasDraft || hasLiveOrders) && (
          <div className="modal-footer">
            {hasDraft && (
              <button type="submit" className="btn-primary-cta" disabled={isSubmitting}>
                <Send size={17} aria-hidden="true" />
                <span>{isSubmitting ? 'Enviando a cocina…' : 'Enviar pedido a cocina'}</span>
              </button>
            )}

            {hasLiveOrders && (
              <button
                type="button"
                className={hasDraft ? 'btn-secondary' : 'btn-primary-cta'}
                onClick={() => {
                  onClose();
                  onOpenBill();
                }}
              >
                <Receipt size={17} aria-hidden="true" />
                <span>{billRequest ? 'Ver cuenta solicitada' : 'Pedir mi cuenta'}</span>
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

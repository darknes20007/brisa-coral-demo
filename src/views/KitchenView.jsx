import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChefHat,
  Clock,
  Flame,
  Printer,
  Receipt,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { updateOrderStatus, updateSettings } from '../services/posClient';

function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.28);
    });
  } catch {
    // Algunos navegadores bloquean audio sin interacción previa
  }
}

function getElapsedMinutes(isoDate, nowMs) {
  const diff = Math.max(0, nowMs - new Date(isoDate).getTime());
  return Math.floor(diff / 60000);
}

export function KitchenView({
  posState,
  isConnected,
  latestIncomingOrder,
  onNavigate,
  onPrintTicket,
  onNotify,
}) {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastHandledOrderIdRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!latestIncomingOrder) return;
    if (lastHandledOrderIdRef.current === latestIncomingOrder.id) return;
    lastHandledOrderIdRef.current = latestIncomingOrder.id;

    if (soundEnabled) {
      playKitchenChime();
    }
    onNotify(`Nueva comanda #${latestIncomingOrder.orderNumber} — Mesa #${latestIncomingOrder.tableNumber}`);

    if (posState.autoPrintKitchen) {
      onPrintTicket({ mode: 'kitchen', order: latestIncomingOrder });
    }
  }, [latestIncomingOrder, soundEnabled, posState.autoPrintKitchen, onPrintTicket, onNotify]);

  const activeOrders = useMemo(
    () =>
      (posState.orders || []).filter(
        (o) => !o.paid && o.status !== 'entregado' && o.status !== 'cancelado'
      ),
    [posState.orders]
  );

  const pendingOrders = useMemo(
    () => activeOrders.filter((o) => o.status === 'pendiente').reverse(),
    [activeOrders]
  );
  const preparingOrders = useMemo(
    () => activeOrders.filter((o) => o.status === 'preparando').reverse(),
    [activeOrders]
  );
  const readyOrders = useMemo(
    () => activeOrders.filter((o) => o.status === 'listo').reverse(),
    [activeOrders]
  );

  const handleStatusChange = async (orderId, nextStatus) => {
    try {
      await updateOrderStatus(orderId, nextStatus);
    } catch (err) {
      onNotify(err.message || 'No se pudo actualizar la comanda');
    }
  };

  const handleToggleAutoPrint = async () => {
    try {
      await updateSettings({ autoPrintKitchen: !posState.autoPrintKitchen });
      onNotify(
        !posState.autoPrintKitchen
          ? 'Auto-impresión activada al llegar comanda'
          : 'Auto-impresión desactivada'
      );
    } catch (err) {
      onNotify(err.message || 'Error cambiando configuración');
    }
  };

  const renderOrderCard = (order, toneClass, actionLabel, nextStatus, ActionIcon) => {
    const mins = getElapsedMinutes(order.createdAt, nowMs);
    return (
      <article key={order.id} className={`kds-card ${toneClass}`}>
        <div className="kds-card-head">
          <div>
            <span className="kds-mesa-badge">MESA #{order.tableNumber}</span>
            <div className="kds-order-sub">
              Comanda #{order.orderNumber}
              {order.accountName || order.customerName
                ? ` · Cuenta: ${order.accountName || order.customerName}`
                : ''}
            </div>
          </div>
          <span className={`kds-timer tabular ${mins >= 12 ? 'late' : ''}`}>
            <Clock size={13} aria-hidden="true" />
            <span>{mins === 0 ? 'Ahora' : `${mins} min`}</span>
          </span>
        </div>

        <ul className="kds-items-list">
          {order.items.map((item, idx) => (
            <li key={idx} className="kds-item-row">
              <div className="kds-item-title">
                <span className="kds-qty-pill">{item.quantity}x</span>
                <span>{item.name}</span>
              </div>
              {item.selectedExtras?.length > 0 && (
                <div className="kds-item-extras">
                  + {item.selectedExtras.map((e) => e.name).join(', ')}
                </div>
              )}
              {item.note && <div className="kds-item-note">Nota: {item.note}</div>}
            </li>
          ))}
        </ul>

        {order.notes && <div className="kds-general-note">Obs: {order.notes}</div>}

        <div className="kds-card-actions">
          <button
            type="button"
            className="kds-print-btn"
            onClick={() => onPrintTicket({ mode: 'kitchen', order })}
            aria-label={`Imprimir comanda #${order.orderNumber}`}
          >
            <Printer size={16} aria-hidden="true" />
            <span>Imprimir</span>
          </button>

          <button
            type="button"
            className="kds-advance-btn"
            onClick={() => handleStatusChange(order.id, nextStatus)}
          >
            <ActionIcon size={16} aria-hidden="true" />
            <span>{actionLabel}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="staff-shell">
      <header className="staff-header">
        <div className="staff-container staff-header-inner">
          <div className="staff-brand">
            <ChefHat size={24} aria-hidden="true" />
            <div>
              <h1>Cocina KDS</h1>
              <span className="conn-indicator">
                <span className={`conn-dot ${isConnected ? 'live' : 'off'}`} />
                {isConnected ? 'Conectado en tiempo real' : 'Reconectando…'}
              </span>
            </div>
          </div>

          <div className="staff-toolbar">
            <button
              type="button"
              className={`staff-chip ${soundEnabled ? 'active' : ''}`}
              onClick={() => setSoundEnabled((s) => !s)}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span>{soundEnabled ? 'Sonido ON' : 'Silencio'}</span>
            </button>

            <button
              type="button"
              className={`staff-chip ${posState.autoPrintKitchen ? 'active' : ''}`}
              onClick={handleToggleAutoPrint}
              title="Abre el diálogo de impresión apenas llega una comanda nueva"
            >
              <Printer size={15} />
              <span>Auto-imprimir: {posState.autoPrintKitchen ? 'ON' : 'OFF'}</span>
            </button>

            <button type="button" className="staff-nav-btn" onClick={() => onNavigate('/caja')}>
              <Receipt size={15} />
              <span>Ir a Caja</span>
            </button>

            <button
              type="button"
              className="staff-nav-btn"
              onClick={() => onNavigate('/?mesa=4')}
            >
              <UtensilsCrossed size={15} />
              <span>Ver Menú Mesa 4</span>
            </button>
          </div>
        </div>
      </header>

      <main className="staff-container kds-board">
        <section className="kds-column">
          <div className="kds-col-header col-new">
            <span>
              <Bell size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Nuevas ({pendingOrders.length})
            </span>
          </div>
          <div className="kds-col-list">
            {pendingOrders.length === 0 ? (
              <div className="kds-empty">Sin comandas nuevas por ahora</div>
            ) : (
              pendingOrders.map((o) =>
                renderOrderCard(o, 'tone-new', 'Empezar', 'preparando', Flame)
              )
            )}
          </div>
        </section>

        <section className="kds-column">
          <div className="kds-col-header col-prep">
            <span>
              <Flame size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              En Preparación ({preparingOrders.length})
            </span>
          </div>
          <div className="kds-col-list">
            {preparingOrders.length === 0 ? (
              <div className="kds-empty">Nada en fogones ahora</div>
            ) : (
              preparingOrders.map((o) =>
                renderOrderCard(o, 'tone-prep', '¡Listo!', 'listo', Check)
              )
            )}
          </div>
        </section>

        <section className="kds-column">
          <div className="kds-col-header col-ready">
            <span>
              <Check size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Listas para Servir ({readyOrders.length})
            </span>
          </div>
          <div className="kds-col-list">
            {readyOrders.length === 0 ? (
              <div className="kds-empty">Sin platos esperando mesonero</div>
            ) : (
              readyOrders.map((o) =>
                renderOrderCard(
                  o,
                  'tone-ready',
                  'Entregada a mesa',
                  'entregado',
                  UtensilsCrossed
                )
              )
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

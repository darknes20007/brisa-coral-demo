import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, RotateCcw, X } from 'lucide-react';
import { formatBs, formatRate, formatUsd } from '../utils/currency';

const NEXT_STATUS = {
  Pendiente: 'Preparando',
  Preparando: 'Listo',
  Listo: 'Pendiente',
};

export function AdminModal({
  isOpen,
  onClose,
  bcvRate,
  onUpdateBcvRate,
  menuItems,
  onToggleAvailability,
  orders,
  onCycleOrderStatus,
  onResetDemo,
}) {
  const [activeTab, setActiveTab] = useState('rate');
  const [rateInput, setRateInput] = useState(String(bcvRate));
  const [qrTable, setQrTable] = useState('4');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    setRateInput(String(bcvRate));
  }, [bcvRate]);

  const tableUrl = `${window.location.origin}${window.location.pathname}?mesa=${encodeURIComponent(
    qrTable.trim() || '1'
  )}`;

  useEffect(() => {
    if (!isOpen || activeTab !== 'qr') return;
    let cancelled = false;
    QRCode.toDataURL(tableUrl, {
      width: 420,
      margin: 2,
      color: {
        dark: '#0F4C5C',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, tableUrl]);

  if (!isOpen) return null;

  const handleSaveRate = (e) => {
    e.preventDefault();
    const numeric = Number(String(rateInput).replace(',', '.'));
    if (Number.isFinite(numeric) && numeric > 0) {
      onUpdateBcvRate(Number(numeric.toFixed(2)));
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Panel del Dueño">
      <div className="sheet-modal">
        <div className="modal-header">
          <div>
            <h2>Panel del Dueño</h2>
            <small style={{ color: 'var(--muted)' }}>
              Control rápido de tasa BCV, stock y QR de mesas
            </small>
          </div>
          <button
            type="button"
            className="close-icon-btn"
            onClick={onClose}
            aria-label="Cerrar panel del dueño"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '12px 18px 0' }}>
          <div className="segmented-tabs">
            <button
              type="button"
              className={activeTab === 'rate' ? 'active' : ''}
              onClick={() => setActiveTab('rate')}
            >
              Tasa y Menú
            </button>
            <button
              type="button"
              className={activeTab === 'orders' ? 'active' : ''}
              onClick={() => setActiveTab('orders')}
            >
              Pedidos ({orders.length})
            </button>
            <button
              type="button"
              className={activeTab === 'qr' ? 'active' : ''}
              onClick={() => setActiveTab('qr')}
            >
              QR Mesas
            </button>
          </div>
        </div>

        <div className="modal-body">
          {activeTab === 'rate' && (
            <>
              <form onSubmit={handleSaveRate} className="mixed-box">
                <label htmlFor="bcv-rate-input" className="field-label">
                  Tasa BCV del día (Bs. por 1 USD)
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="bcv-rate-input"
                    type="number"
                    step="0.01"
                    min="1"
                    className="text-input"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="add-btn"
                    style={{ flexShrink: 0, padding: '0 16px' }}
                  >
                    Aplicar
                  </button>
                </div>
                <small style={{ color: 'var(--muted)' }}>
                  Actual: Bs. {formatRate(bcvRate)} · Ejemplo: $10.00 = {formatBs(10, bcvRate)}
                </small>
              </form>

              <div className="field-group">
                <span className="field-label">Disponibilidad rápida de platos</span>
                {menuItems.map((item) => (
                  <div key={item.id} className="admin-dish-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.name}</div>
                      <small style={{ color: 'var(--muted)' }}>
                        {item.category} · {formatUsd(item.priceUsd)}
                      </small>
                    </div>
                    <button
                      type="button"
                      className={`status-toggle ${item.available ? 'on' : 'off'}`}
                      onClick={() => onToggleAvailability(item.id)}
                    >
                      {item.available ? 'Disponible' : 'Agotado'}
                    </button>
                  </div>
                ))}
              </div>

              <button type="button" className="btn-secondary" onClick={onResetDemo}>
                <RotateCcw size={15} />
                <span>Restaurar datos demo</span>
              </button>
            </>
          )}

          {activeTab === 'orders' && (
            <>
              {orders.length === 0 ? (
                <div className="empty-state">
                  <p>Todavía no hay pedidos registrados en esta sesión.</p>
                  <small>Cuando envíes un pedido por WhatsApp aparecerá aquí para control.</small>
                </div>
              ) : (
                orders.map((order) => (
                  <div key={order.id} className="order-history-card">
                    <div className="summary-row">
                      <strong>
                        {order.id} · {order.customerName}
                      </strong>
                      <small style={{ color: 'var(--muted)' }}>{order.createdAt}</small>
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                      {order.orderType === 'mesa'
                        ? `Mesa #${order.tableNumber}`
                        : order.orderType === 'delivery'
                        ? `Delivery: ${order.deliveryZoneName}`
                        : 'Retiro en local'}{' '}
                      · {order.itemsCount} prod. · {order.paymentMethod}
                    </div>
                    <div className="summary-row">
                      <strong>
                        {formatUsd(order.totalUsd)} / {formatBs(order.totalUsd, bcvRate)}
                      </strong>
                      <button
                        type="button"
                        className={`status-toggle ${order.status === 'Listo' ? 'on' : 'off'}`}
                        style={
                          order.status === 'Preparando'
                            ? { background: '#FEF3C7', color: '#B45309' }
                            : undefined
                        }
                        onClick={() => onCycleOrderStatus(order.id, NEXT_STATUS[order.status])}
                      >
                        {order.status}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {activeTab === 'qr' && (
            <>
              <div className="field-group">
                <label htmlFor="qr-table-input" className="field-label">
                  Número o nombre de mesa
                </label>
                <input
                  id="qr-table-input"
                  type="text"
                  className="text-input"
                  value={qrTable}
                  onChange={(e) => setQrTable(e.target.value)}
                  placeholder="Ej: 4"
                />
              </div>

              <div className="qr-preview-card">
                {qrDataUrl && <img src={qrDataUrl} alt={`Código QR para Mesa ${qrTable}`} />}
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)', wordBreak: 'break-all' }}>
                  {tableUrl}
                </div>
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`qr-mesa-${qrTable.trim() || '1'}.png`}
                    className="btn-primary-cta"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={17} />
                    <span>Descargar PNG para imprimir</span>
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

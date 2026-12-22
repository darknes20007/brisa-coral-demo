import { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { formatBs, formatUsd } from '../utils/currency';
import { assetUrl } from '../utils/assets';

export function DishModal({ item, bcvRate, currencyMode, onClose, onConfirmAdd }) {
  const [selectedExtraIds, setSelectedExtraIds] = useState([]);
  const [note, setNote] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!item) return null;

  const toggleExtra = (extraId) => {
    setSelectedExtraIds((prev) =>
      prev.includes(extraId) ? prev.filter((id) => id !== extraId) : [...prev, extraId]
    );
  };

  const selectedExtras = (item.extras || []).filter((e) => selectedExtraIds.includes(e.id));
  const extrasTotal = selectedExtras.reduce((sum, e) => sum + e.priceUsd, 0);
  const unitPriceUsd = item.priceUsd + extrasTotal;
  const lineTotalUsd = unitPriceUsd * quantity;

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirmAdd({
      item,
      selectedExtras,
      note: note.trim(),
      quantity,
    });
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={item.name}>
      <form className="sheet-modal" onSubmit={handleSubmit}>
        <div className="dish-modal-hero">
          <img
            src={assetUrl(item.image)}
            alt={item.name}
            width="420"
            height="164"
            className="dish-modal-img"
          />
          <button
            type="button"
            className="dish-modal-close"
            onClick={onClose}
            aria-label="Cerrar detalle del plato"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div>
            <span className="dish-modal-cat">{item.category}</span>
            <h2 className="dish-modal-title">{item.name}</h2>
            <p className="dish-modal-desc">{item.description}</p>
          </div>

          {item.extras && item.extras.length > 0 && (
            <div className="field-group">
              <span className="field-label">Extras opcionales</span>
              {item.extras.map((extra) => (
                <label key={extra.id} className="extra-option">
                  <span className="extra-option-left">
                    <input
                      type="checkbox"
                      checked={selectedExtraIds.includes(extra.id)}
                      onChange={() => toggleExtra(extra.id)}
                    />
                    <span>{extra.name}</span>
                  </span>
                  <span className="extra-price-tag">
                    {extra.priceUsd > 0
                      ? `+${formatUsd(extra.priceUsd)}`
                      : 'Gratis'}
                  </span>
                </label>
              ))}
            </div>
          )}

          <div className="field-group">
            <label htmlFor="dish-note" className="field-label">
              Nota para cocina (opcional)
            </label>
            <input
              id="dish-note"
              name="dishNote"
              type="text"
              autoComplete="off"
              className="text-input"
              placeholder="Ej: sin cebolla, bien cocido, poco hielo…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="summary-row">
            <span className="field-label">Cantidad</span>
            <div className="qty-stepper">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Disminuir cantidad"
              >
                <Minus size={15} aria-hidden="true" />
              </button>
              <span>{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Aumentar cantidad"
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="submit" className="btn-primary-cta cta-split">
            <span>Agregar al pedido</span>
            <span className="cta-price-group">
              {currencyMode !== 'bs' && <strong>{formatUsd(lineTotalUsd)}</strong>}
              {currencyMode !== 'usd' && <small>{formatBs(lineTotalUsd, bcvRate)}</small>}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

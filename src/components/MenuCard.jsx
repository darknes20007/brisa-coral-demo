import { memo } from 'react';
import { Plus } from 'lucide-react';
import { formatBs, formatUsd } from '../utils/currency';
import { assetUrl } from '../utils/assets';

export const MenuCard = memo(function MenuCard({
  item,
  bcvRate,
  currencyMode,
  quantityInCart,
  onOpenDish,
  onQuickAdd,
  onDecrementSimple,
}) {
  const hasExtras = Array.isArray(item.extras) && item.extras.length > 0;
  const primaryTag = !item.available ? 'Agotado' : item.tags?.[0] || '';

  return (
    <article className={`menu-row ${!item.available ? 'sold-out' : ''}`}>
      <div className="dish-thumb-wrap">
        <img
          src={assetUrl(item.image)}
          alt={item.name}
          width="84"
          height="84"
          className="dish-thumb"
          loading="lazy"
        />
      </div>

      <div className="dish-compact-content">
        <div className="dish-compact-top">
          <div className="menu-row-title-line">
            <h3 className="dish-compact-title">{item.name}</h3>
            {primaryTag && (
              <span className={`inline-tag ${!item.available ? 'sold-out' : ''}`}>
                {primaryTag}
              </span>
            )}
          </div>
          <p className="dish-compact-desc">{item.description}</p>
        </div>

        <div className="dish-compact-bottom">
          <div className="price-block">
            {currencyMode !== 'bs' && (
              <span className="price-usd">{formatUsd(item.priceUsd)}</span>
            )}
            {currencyMode !== 'usd' && (
              <span className={currencyMode === 'bs' ? 'price-usd' : 'price-bs'}>
                {formatBs(item.priceUsd, bcvRate)}
              </span>
            )}
          </div>

          {!item.available ? (
            <span className="sold-out-pill">Agotado</span>
          ) : quantityInCart > 0 && !hasExtras ? (
            <div className="qty-stepper">
              <button
                type="button"
                onClick={() => onDecrementSimple(item.id)}
                aria-label={`Quitar uno de ${item.name}`}
              >
                −
              </button>
              <span>{quantityInCart}</span>
              <button
                type="button"
                onClick={() => onQuickAdd(item)}
                aria-label={`Agregar otro ${item.name}`}
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="add-circle-btn"
              onClick={() => (hasExtras ? onOpenDish(item) : onQuickAdd(item))}
              aria-label={`Agregar ${item.name}`}
            >
              <Plus size={18} aria-hidden="true" />
              {quantityInCart > 0 && (
                <span className="add-circle-count">{quantityInCart}</span>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

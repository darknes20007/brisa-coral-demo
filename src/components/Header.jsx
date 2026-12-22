import { MapPin, Settings, ShoppingBag, TrendingUp } from 'lucide-react';
import { formatBs, formatRate, formatUsd } from '../utils/currency';

export function Header({
  business,
  bcvRate,
  currencyMode,
  onChangeCurrencyMode,
  onOpenAdmin,
  cartCount,
  cartSubtotalUsd,
  onOpenCart,
}) {
  return (
    <header className="site-header">
      <div className="container">
        <div className="header-top">
          <div className="brand-block">
            <div className="brand-title-row">
              <h1 className="brand-title">{business.name}</h1>
              {business.isDemoMode && <span className="demo-pill">Demo v0.1</span>}
            </div>
            <p className="brand-subtitle">
              <MapPin size={14} aria-hidden="true" />
              <span>{business.subtitle}</span>
            </p>
          </div>

          <div className="header-actions">
            <div className="bcv-badge" title="Tasa oficial configurable desde Panel Dueño">
              <TrendingUp size={15} aria-hidden="true" />
              <span>Tasa BCV: Bs. {formatRate(bcvRate)}</span>
            </div>

            <button
              type="button"
              className="admin-btn"
              onClick={onOpenAdmin}
              aria-label="Abrir panel del dueño"
            >
              <Settings size={16} aria-hidden="true" />
              <span>Panel Dueño</span>
            </button>
          </div>
        </div>

        <div className="header-controls">
          <div className="currency-switch" role="group" aria-label="Formato de moneda">
            <button
              type="button"
              className={currencyMode === 'both' ? 'active' : ''}
              onClick={() => onChangeCurrencyMode('both')}
            >
              USD + Bs
            </button>
            <button
              type="button"
              className={currencyMode === 'usd' ? 'active' : ''}
              onClick={() => onChangeCurrencyMode('usd')}
            >
              Solo USD
            </button>
            <button
              type="button"
              className={currencyMode === 'bs' ? 'active' : ''}
              onClick={() => onChangeCurrencyMode('bs')}
            >
              Solo Bs
            </button>
          </div>

          <button type="button" className="desktop-cart-btn" onClick={onOpenCart}>
            <ShoppingBag size={17} aria-hidden="true" />
            <span>
              Pedido ({cartCount}) ·{' '}
              {currencyMode === 'bs'
                ? formatBs(cartSubtotalUsd, bcvRate)
                : formatUsd(cartSubtotalUsd)}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

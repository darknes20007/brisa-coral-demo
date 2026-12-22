import { ChefHat, QrCode, Receipt, Smartphone } from 'lucide-react';

export function PhoneViewportShell({
  mesa,
  onNavigate,
  children,
}) {
  return (
    <div className="desktop-phone-stage">
      <div className="desktop-companion-bar">
        <div className="companion-label">
          <Smartphone size={15} aria-hidden="true" />
          <span>{mesa ? `Vista móvil · Mesa #${mesa}` : 'Vista móvil cliente'}</span>
        </div>

        <div className="companion-actions">
          <button type="button" onClick={() => onNavigate('/cocina')}>
            <ChefHat size={14} aria-hidden="true" />
            <span>Cocina</span>
          </button>
          <button type="button" onClick={() => onNavigate('/caja')}>
            <Receipt size={14} aria-hidden="true" />
            <span>Caja</span>
          </button>
          {mesa && (
            <button type="button" onClick={() => onNavigate('/')}>
              <QrCode size={14} aria-hidden="true" />
              <span>Cambiar mesa</span>
            </button>
          )}
        </div>
      </div>

      <div className="phone-device-frame">
        <div className="phone-status-strip" aria-hidden="true">
          <div className="phone-notch" />
        </div>
        <div className="phone-screen-scroll">{children}</div>
      </div>
    </div>
  );
}

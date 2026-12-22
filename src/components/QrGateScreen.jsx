import { Monitor, QrCode, Receipt, UtensilsCrossed } from 'lucide-react';
import { assetUrl } from '../utils/assets';

export function QrGateScreen({ business, onSelectMesa, onNavigate }) {
  const demoTables = ['1', '4', '7'];

  return (
    <div className="qr-gate-page">
      <div
        className="qr-gate-backdrop"
        style={{ backgroundImage: `url(${assetUrl('images/hero-beach-club.jpg')})` }}
      />
      <div className="qr-gate-scrim" />

      <main className="qr-gate-card">
        <div className="qr-gate-icon">
          <QrCode size={28} aria-hidden="true" />
        </div>

        <span className="qr-gate-location">{business.subtitle}</span>
        <h1 className="qr-gate-title" translate="no">
          {business.name}
        </h1>
        <p className="qr-gate-copy">
          Escanea el código QR de tu mesa para abrir tu cuenta y enviar pedidos directo a
          cocina.
        </p>

        <div className="qr-gate-demo-box">
          <span className="qr-gate-demo-label">Simular escaneo de mesa</span>
          <div className="qr-gate-demo-buttons">
            {demoTables.map((mesa) => (
              <button
                key={mesa}
                type="button"
                className="btn-primary-cta"
                onClick={() => onSelectMesa(mesa)}
              >
                <UtensilsCrossed size={16} aria-hidden="true" />
                <span>Abrir Mesa #{mesa}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="qr-gate-staff">
          <span className="qr-gate-staff-label">Pantallas del local</span>
          <div className="qr-gate-staff-links">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onNavigate('/cocina')}
            >
              <Monitor size={16} aria-hidden="true" />
              <span>Cocina</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onNavigate('/caja')}
            >
              <Receipt size={16} aria-hidden="true" />
              <span>Caja</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

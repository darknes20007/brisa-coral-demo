import { useState } from 'react';
import { ArrowRight, Plus, UserCheck, Users, X } from 'lucide-react';
import { formatBs, formatUsd } from '../utils/currency';
import { assetUrl } from '../utils/assets';

export function AccountSetupScreen({
  mesa,
  businessName,
  existingAccounts = [],
  activeAccount = null,
  bcvRate,
  onCreateOrSelectAccount,
  onCancel,
}) {
  const [nameInput, setNameInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) {
      setErrorMsg('Escribe un nombre para identificar tu cuenta.');
      return;
    }
    if (isSaving) return;
    setErrorMsg('');
    setIsSaving(true);
    try {
      await onCreateOrSelectAccount({ mode: 'create', name: clean });
      setNameInput('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="account-setup-view">
      <header className="account-setup-hero">
        <div
          className="beach-hero-bg"
          style={{ backgroundImage: `url(${assetUrl('images/hero-beach-club.jpg')})` }}
        />
        <div className="beach-hero-scrim" />

        <div className="account-setup-hero-inner">
          <div className="hero-top-row">
            <span className="mesa-lock-pill tabular">Mesa #{mesa}</span>
            {activeAccount && onCancel && (
              <button
                type="button"
                className="account-back-btn"
                onClick={onCancel}
                aria-label="Volver al menú"
              >
                <X size={16} aria-hidden="true" />
                <span>Volver</span>
              </button>
            )}
          </div>
          <h1 className="brand-title" translate="no">
            {businessName}
          </h1>
        </div>
      </header>

      <div className="account-setup-body">
        <form className="account-card" onSubmit={handleSubmit} noValidate>
          <div className="account-card-icon">
            <Users size={22} aria-hidden="true" />
          </div>
          <h2>¿A nombre de quién va tu cuenta?</h2>
          <p>
            Si vienen en grupo y pagan por separado, cada persona puede abrir su propia
            cuenta en esta mesa.
          </p>

          <label htmlFor="account-name-input" className="field-label">
            Nombre para la cuenta
          </label>
          <input
            id="account-name-input"
            name="accountName"
            type="text"
            autoComplete="name"
            className={`text-input ${errorMsg ? 'has-error' : ''}`}
            placeholder="Ej: Andrea, Carlos…"
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={errorMsg ? 'account-name-error' : undefined}
          />
          {errorMsg && (
            <small id="account-name-error" className="field-error" role="alert">
              {errorMsg}
            </small>
          )}

          <button type="submit" className="btn-primary-cta" disabled={isSaving}>
            {activeAccount ? (
              <Plus size={17} aria-hidden="true" />
            ) : (
              <ArrowRight size={17} aria-hidden="true" />
            )}
            <span>
              {isSaving
                ? 'Abriendo cuenta…'
                : activeAccount
                ? 'Abrir otra cuenta en esta mesa'
                : 'Abrir mi cuenta y ver menú'}
            </span>
          </button>
        </form>

        {existingAccounts.length > 0 && (
          <section className="account-existing-box" aria-label="Cuentas abiertas en la mesa">
            <span className="field-label">
              Cuentas abiertas en Mesa #{mesa}
            </span>
            <div className="account-chip-list">
              {existingAccounts.map((acc) => {
                const isCurrent = activeAccount?.id === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    className={`account-chip-btn ${isCurrent ? 'current' : ''}`}
                    onClick={() => onCreateOrSelectAccount({ mode: 'select', account: acc })}
                  >
                    <span className="account-chip-left">
                      <UserCheck size={15} aria-hidden="true" />
                      <strong>{acc.name}</strong>
                      {isCurrent && <small>(Activa)</small>}
                    </span>
                    <span className="account-chip-right tabular">
                      <strong>{formatUsd(acc.totalUsd || 0)}</strong>
                      <small>{formatBs(acc.totalUsd || 0, bcvRate)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

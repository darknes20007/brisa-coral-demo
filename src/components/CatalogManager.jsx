import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

function slugifyId(text) {
  return `${text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Date.now().toString().slice(-3)}`;
}

export function CatalogManager({ catalogConfig, onSaveCatalogConfig }) {
  const [newFillingName, setNewFillingName] = useState('');
  const [newFillingPrice, setNewFillingPrice] = useState('2.00');

  const [newFlavorName, setNewFlavorName] = useState('');
  const [newFlavorPrice, setNewFlavorPrice] = useState('2.50');

  const [newSodaName, setNewSodaName] = useState('');
  const [newSodaSizeName, setNewSodaSizeName] = useState('');
  const [newSodaSizePrice, setNewSodaSizePrice] = useState('2.00');

  const empanadas = catalogConfig.empanadas;
  const jugos = catalogConfig.jugos;
  const refrescos = catalogConfig.refrescos;

  const commit = (next) => {
    onSaveCatalogConfig(next);
  };

  // Empanadas handlers
  const updateEmpanadaRule = (patch) => {
    commit({
      ...catalogConfig,
      empanadas: {
        ...empanadas,
        comboRule: { ...empanadas.comboRule, ...patch },
      },
    });
  };

  const updateFilling = (id, patch) => {
    commit({
      ...catalogConfig,
      empanadas: {
        ...empanadas,
        fillings: empanadas.fillings.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      },
    });
  };

  const removeFilling = (id) => {
    commit({
      ...catalogConfig,
      empanadas: {
        ...empanadas,
        fillings: empanadas.fillings.filter((f) => f.id !== id),
      },
    });
  };

  const addFilling = (e) => {
    e.preventDefault();
    const name = newFillingName.trim();
    const priceUsd = Number(newFillingPrice);
    if (!name || !Number.isFinite(priceUsd) || priceUsd < 0) return;
    commit({
      ...catalogConfig,
      empanadas: {
        ...empanadas,
        fillings: [
          ...empanadas.fillings,
          { id: slugifyId(name), name, priceUsd: Number(priceUsd.toFixed(2)), available: true },
        ],
      },
    });
    setNewFillingName('');
  };

  // Jugos handlers
  const updateJuiceRule = (patch) => {
    commit({
      ...catalogConfig,
      jugos: {
        ...jugos,
        comboRule: { ...jugos.comboRule, ...patch },
      },
    });
  };

  const updateFlavor = (id, patch) => {
    commit({
      ...catalogConfig,
      jugos: {
        ...jugos,
        flavors: jugos.flavors.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      },
    });
  };

  const removeFlavor = (id) => {
    commit({
      ...catalogConfig,
      jugos: {
        ...jugos,
        flavors: jugos.flavors.filter((f) => f.id !== id),
      },
    });
  };

  const addFlavor = (e) => {
    e.preventDefault();
    const name = newFlavorName.trim();
    const priceUsd = Number(newFlavorPrice);
    if (!name || !Number.isFinite(priceUsd) || priceUsd < 0) return;
    commit({
      ...catalogConfig,
      jugos: {
        ...jugos,
        flavors: [
          ...jugos.flavors,
          { id: slugifyId(name), name, priceUsd: Number(priceUsd.toFixed(2)), available: true },
        ],
      },
    });
    setNewFlavorName('');
  };

  const updateJuiceSize = (id, patch) => {
    commit({
      ...catalogConfig,
      jugos: {
        ...jugos,
        sizes: jugos.sizes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      },
    });
  };

  // Refrescos handlers
  const updateSodaType = (id, patch) => {
    commit({
      ...catalogConfig,
      refrescos: {
        ...refrescos,
        types: refrescos.types.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      },
    });
  };

  const removeSodaType = (id) => {
    commit({
      ...catalogConfig,
      refrescos: {
        ...refrescos,
        types: refrescos.types.filter((t) => t.id !== id),
      },
    });
  };

  const addSodaType = (e) => {
    e.preventDefault();
    const name = newSodaName.trim();
    if (!name) return;
    commit({
      ...catalogConfig,
      refrescos: {
        ...refrescos,
        types: [...refrescos.types, { id: slugifyId(name), name, available: true }],
      },
    });
    setNewSodaName('');
  };

  const updateSodaSize = (id, patch) => {
    commit({
      ...catalogConfig,
      refrescos: {
        ...refrescos,
        sizes: refrescos.sizes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      },
    });
  };

  const addSodaSize = (e) => {
    e.preventDefault();
    const name = newSodaSizeName.trim();
    const priceUsd = Number(newSodaSizePrice);
    if (!name || !Number.isFinite(priceUsd) || priceUsd < 0) return;
    commit({
      ...catalogConfig,
      refrescos: {
        ...refrescos,
        sizes: [
          ...refrescos.sizes,
          { id: slugifyId(name), name, priceUsd: Number(priceUsd.toFixed(2)), available: true },
        ],
      },
    });
    setNewSodaSizeName('');
  };

  return (
    <div className="manager-stack">
      {/* EMPANADAS */}
      <section className="cashier-panel-box">
        <div className="manager-header">
          <div>
            <h3 style={{ margin: 0 }}>Empanadas · Rellenos y Descuento</h3>
            <small style={{ color: 'var(--muted)' }}>
              Cambia precios, disponibilidad o el descuento al combinar 2 rellenos.
            </small>
          </div>
        </div>

        <div className="manager-rule-bar">
          <label className="manager-checkbox">
            <input
              type="checkbox"
              checked={Boolean(empanadas.comboRule?.enabled)}
              onChange={(e) => updateEmpanadaRule({ enabled: e.target.checked })}
            />
            <span>Aplicar descuento al combinar 2 rellenos</span>
          </label>

          <div className="manager-pct-wrap">
            <span>Descuento %:</span>
            <input
              type="number"
              min="0"
              max="80"
              className="text-input manager-num-input"
              value={empanadas.comboRule?.discountPercent ?? 0}
              onChange={(e) =>
                updateEmpanadaRule({
                  discountPercent: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                })
              }
              aria-label="Porcentaje de descuento empanadas"
            />
          </div>
        </div>

        <div className="manager-list">
          {empanadas.fillings.map((f) => (
            <div key={f.id} className="manager-row">
              <strong className="manager-row-name">{f.name}</strong>
              <div className="manager-row-controls">
                <label className="manager-price-field">
                  <span>$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={f.priceUsd}
                    onChange={(e) =>
                      updateFilling(f.id, { priceUsd: Math.max(0, Number(e.target.value) || 0) })
                    }
                    aria-label={`Precio ${f.name}`}
                  />
                </label>
                <button
                  type="button"
                  className={`status-toggle ${f.available ? 'on' : 'off'}`}
                  onClick={() => updateFilling(f.id, { available: !f.available })}
                >
                  {f.available ? 'Disponible' : 'Agotado'}
                </button>
                <button
                  type="button"
                  className="icon-trash-btn"
                  onClick={() => removeFilling(f.id)}
                  aria-label={`Eliminar relleno ${f.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addFilling} className="manager-add-form">
          <input
            type="text"
            className="text-input"
            placeholder="Nuevo relleno (ej: Pernil)"
            value={newFillingName}
            onChange={(e) => setNewFillingName(e.target.value)}
          />
          <input
            type="number"
            min="0"
            step="0.1"
            className="text-input manager-num-input"
            value={newFillingPrice}
            onChange={(e) => setNewFillingPrice(e.target.value)}
            aria-label="Precio nuevo relleno"
          />
          <button type="submit" className="btn-secondary manager-add-btn">
            <Plus size={15} />
            <span>Agregar</span>
          </button>
        </form>
      </section>

      {/* JUGOS NATURALES */}
      <section className="cashier-panel-box">
        <div className="manager-header">
          <div>
            <h3 style={{ margin: 0 }}>Jugos Naturales · Sabores, Combinaciones y Tamaños</h3>
            <small style={{ color: 'var(--muted)' }}>
              Activa o agota frutas y ajusta precios por sabor o tamaño.
            </small>
          </div>
        </div>

        <div className="manager-rule-bar">
          <label className="manager-checkbox">
            <input
              type="checkbox"
              checked={Boolean(jugos.comboRule?.enabled)}
              onChange={(e) => updateJuiceRule({ enabled: e.target.checked })}
            />
            <span>Aplicar descuento al combinar 2 frutas</span>
          </label>

          <div className="manager-pct-wrap">
            <span>Descuento %:</span>
            <input
              type="number"
              min="0"
              max="80"
              className="text-input manager-num-input"
              value={jugos.comboRule?.discountPercent ?? 0}
              onChange={(e) =>
                updateJuiceRule({
                  discountPercent: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                })
              }
              aria-label="Porcentaje de descuento jugos"
            />
          </div>
        </div>

        <div className="manager-list">
          {jugos.flavors.map((f) => (
            <div key={f.id} className="manager-row">
              <strong className="manager-row-name">{f.name}</strong>
              <div className="manager-row-controls">
                <label className="manager-price-field">
                  <span>$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={f.priceUsd}
                    onChange={(e) =>
                      updateFlavor(f.id, { priceUsd: Math.max(0, Number(e.target.value) || 0) })
                    }
                    aria-label={`Precio sabor ${f.name}`}
                  />
                </label>
                <button
                  type="button"
                  className={`status-toggle ${f.available ? 'on' : 'off'}`}
                  onClick={() => updateFlavor(f.id, { available: !f.available })}
                >
                  {f.available ? 'Disponible' : 'Agotado'}
                </button>
                <button
                  type="button"
                  className="icon-trash-btn"
                  onClick={() => removeFlavor(f.id)}
                  aria-label={`Eliminar sabor ${f.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addFlavor} className="manager-add-form">
          <input
            type="text"
            className="text-input"
            placeholder="Nuevo sabor (ej: Melón)"
            value={newFlavorName}
            onChange={(e) => setNewFlavorName(e.target.value)}
          />
          <input
            type="number"
            min="0"
            step="0.1"
            className="text-input manager-num-input"
            value={newFlavorPrice}
            onChange={(e) => setNewFlavorPrice(e.target.value)}
            aria-label="Precio nuevo sabor"
          />
          <button type="submit" className="btn-secondary manager-add-btn">
            <Plus size={15} />
            <span>Agregar</span>
          </button>
        </form>

        <div style={{ marginTop: 12 }}>
          <span className="field-label">Tamaños de jugo (extra sobre el sabor)</span>
          <div className="manager-list" style={{ marginTop: 6 }}>
            {jugos.sizes.map((sz) => (
              <div key={sz.id} className="manager-row">
                <strong className="manager-row-name">{sz.name}</strong>
                <div className="manager-row-controls">
                  <label className="manager-price-field">
                    <span>+$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={sz.extraUsd}
                      onChange={(e) =>
                        updateJuiceSize(sz.id, {
                          extraUsd: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      aria-label={`Extra ${sz.name}`}
                    />
                  </label>
                  <button
                    type="button"
                    className={`status-toggle ${sz.available ? 'on' : 'off'}`}
                    onClick={() => updateJuiceSize(sz.id, { available: !sz.available })}
                  >
                    {sz.available ? 'Disponible' : 'Agotado'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* REFRESCOS Y BEBIDAS */}
      <section className="cashier-panel-box">
        <div className="manager-header">
          <div>
            <h3 style={{ margin: 0 }}>Refrescos y Bebidas · Marcas y Tamaños</h3>
            <small style={{ color: 'var(--muted)' }}>
              Marca qué refrescos y tamaños hay disponibles hoy.
            </small>
          </div>
        </div>

        <span className="field-label">Tipos de refresco / bebida</span>
        <div className="manager-list" style={{ marginTop: 6 }}>
          {refrescos.types.map((t) => (
            <div key={t.id} className="manager-row">
              <strong className="manager-row-name">{t.name}</strong>
              <div className="manager-row-controls">
                <button
                  type="button"
                  className={`status-toggle ${t.available ? 'on' : 'off'}`}
                  onClick={() => updateSodaType(t.id, { available: !t.available })}
                >
                  {t.available ? 'Disponible' : 'Agotado'}
                </button>
                <button
                  type="button"
                  className="icon-trash-btn"
                  onClick={() => removeSodaType(t.id)}
                  aria-label={`Eliminar bebida ${t.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addSodaType} className="manager-add-form">
          <input
            type="text"
            className="text-input"
            placeholder="Nueva bebida (ej: Hit Naranja)"
            value={newSodaName}
            onChange={(e) => setNewSodaName(e.target.value)}
          />
          <button type="submit" className="btn-secondary manager-add-btn">
            <Plus size={15} />
            <span>Agregar</span>
          </button>
        </form>

        <div style={{ marginTop: 14 }}>
          <span className="field-label">Tamaños y precios de refresco</span>
          <div className="manager-list" style={{ marginTop: 6 }}>
            {refrescos.sizes.map((sz) => (
              <div key={sz.id} className="manager-row">
                <strong className="manager-row-name">{sz.name}</strong>
                <div className="manager-row-controls">
                  <label className="manager-price-field">
                    <span>$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={sz.priceUsd}
                      onChange={(e) =>
                        updateSodaSize(sz.id, {
                          priceUsd: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      aria-label={`Precio tamaño ${sz.name}`}
                    />
                  </label>
                  <button
                    type="button"
                    className={`status-toggle ${sz.available ? 'on' : 'off'}`}
                    onClick={() => updateSodaSize(sz.id, { available: !sz.available })}
                  >
                    {sz.available ? 'Disponible' : 'Agotado'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={addSodaSize} className="manager-add-form">
            <input
              type="text"
              className="text-input"
              placeholder="Nuevo tamaño (ej: 1 Litro)"
              value={newSodaSizeName}
              onChange={(e) => setNewSodaSizeName(e.target.value)}
            />
            <input
              type="number"
              min="0"
              step="0.1"
              className="text-input manager-num-input"
              value={newSodaSizePrice}
              onChange={(e) => setNewSodaSizePrice(e.target.value)}
              aria-label="Precio nuevo tamaño"
            />
            <button type="submit" className="btn-secondary manager-add-btn">
              <Plus size={15} />
              <span>Agregar</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

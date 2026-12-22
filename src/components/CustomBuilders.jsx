import { useEffect, useState } from 'react';
import { Check, Minus, Plus, Sparkles } from 'lucide-react';
import { calcCombinationPrice, calcJuicePrice } from '../utils/builderPricing';
import { formatBs, formatUsd } from '../utils/currency';

function formatCompactPrice(usd, bcvRate, currencyMode) {
  if (currencyMode === 'usd') return { main: formatUsd(usd), sub: '' };
  if (currencyMode === 'bs') return { main: formatBs(usd, bcvRate), sub: '' };
  return { main: formatUsd(usd), sub: formatBs(usd, bcvRate) };
}

function toggleUpToTwo(prevIds, clickedId) {
  if (prevIds.includes(clickedId)) {
    return prevIds.filter((id) => id !== clickedId);
  }
  if (prevIds.length < 2) {
    return [...prevIds, clickedId];
  }
  return [prevIds[1], clickedId];
}

export function BuilderQuickCards({ catalogConfig, bcvRate, currencyMode, onSelectCategory }) {
  const minEmpanada = Math.min(
    ...(catalogConfig.empanadas?.fillings || [])
      .filter((f) => f.available)
      .map((f) => Number(f.priceUsd) || 0),
    1.5
  );
  const minJuice = Math.min(
    ...(catalogConfig.jugos?.flavors || [])
      .filter((f) => f.available)
      .map((f) => Number(f.priceUsd) || 0),
    2.0
  );
  const minSoda = Math.min(
    ...(catalogConfig.refrescos?.sizes || [])
      .filter((s) => s.available)
      .map((s) => Number(s.priceUsd) || 0),
    1.5
  );

  const cards = [
    {
      cat: 'Empanadas',
      title: catalogConfig.empanadas?.title || 'Empanadas',
      desc: catalogConfig.empanadas?.subtitle || 'Elige 1 relleno o combina 2',
      fromUsd: minEmpanada,
      badge: catalogConfig.empanadas?.comboRule?.enabled
        ? `-${catalogConfig.empanadas.comboRule.discountPercent}% al combinar 2`
        : 'Armar al gusto',
    },
    {
      cat: 'Jugos',
      title: catalogConfig.jugos?.title || 'Jugos Naturales',
      desc: catalogConfig.jugos?.subtitle || '1 fruta o combina 2 sabores',
      fromUsd: minJuice,
      badge: catalogConfig.jugos?.comboRule?.enabled
        ? `-${catalogConfig.jugos.comboRule.discountPercent}% combinados`
        : '1 o 2 sabores',
    },
    {
      cat: 'Refrescos',
      title: catalogConfig.refrescos?.title || 'Refrescos y Bebidas',
      desc: catalogConfig.refrescos?.subtitle || 'Elige marca y tamaño',
      fromUsd: minSoda,
      badge: 'Fríos al momento',
    },
  ];

  return (
    <section className="quick-builders-section" aria-label="Elige lo que te gusta">
      <div className="section-meta">
        <strong>Elige a tu gusto</strong>
        <span>Toca para armar</span>
      </div>
      <div className="quick-builders-list">
        {cards.map((card) => {
          const price = formatCompactPrice(card.fromUsd, bcvRate, currencyMode);
          return (
            <button
              key={card.cat}
              type="button"
              className="quick-builder-row"
              onClick={() => onSelectCategory(card.cat)}
            >
              <div className="quick-builder-left">
                <div className="quick-builder-title-line">
                  <strong>{card.title}</strong>
                  <span className="inline-tag accent">{card.badge}</span>
                </div>
                <small>{card.desc}</small>
              </div>
              <div className="quick-builder-right tabular">
                <span className="quick-builder-from">Desde {price.main}</span>
                {price.sub && <small>{price.sub}</small>}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function EmpanadaBuilder({ config, bcvRate, currencyMode, onAddBuiltItem }) {
  const fillings = config?.fillings || [];
  const comboRule = config?.comboRule || { enabled: false, discountPercent: 0 };

  const [selectedIds, setSelectedIds] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    setSelectedIds((prev) =>
      prev.filter((id) => fillings.some((f) => f.id === id && f.available))
    );
  }, [fillings]);

  const selectedFillings = selectedIds
    .map((id) => fillings.find((f) => f.id === id && f.available))
    .filter(Boolean);

  const pricing = calcCombinationPrice(selectedFillings, comboRule);
  const lineTotalUsd = Number((pricing.finalUsd * quantity).toFixed(2));
  const ctaPrice = formatCompactPrice(lineTotalUsd, bcvRate, currencyMode);

  const handleAdd = () => {
    if (selectedFillings.length === 0) return;
    const names = selectedFillings.map((f) => f.name);
    const label =
      names.length === 1
        ? `Empanada de ${names[0]}`
        : `Empanada Combinada (${names.join(' + ')})`;

    onAddBuiltItem({
      id: `emp-${selectedFillings.map((f) => f.id).sort().join('-')}`,
      name: label,
      priceUsd: pricing.finalUsd,
      selectedExtras: [],
      note: note.trim(),
      quantity,
    });
    setQuantity(1);
    setNote('');
  };

  return (
    <section className="builder-card" aria-label="Armador de Empanadas">
      <div className="builder-head">
        <div>
          <h2>{config?.title || 'Empanadas'}</h2>
          <p>{config?.subtitle || 'Elige 1 relleno o combina 2'}</p>
        </div>
        {comboRule.enabled && Number(comboRule.discountPercent) > 0 && (
          <span className="builder-discount-pill tabular">
            <Sparkles size={13} aria-hidden="true" />
            <span>2 rellenos: -{comboRule.discountPercent}%</span>
          </span>
        )}
      </div>

      <div className="builder-option-grid">
        {fillings.map((filling) => {
          const isSelected = selectedIds.includes(filling.id);
          const optPrice = formatCompactPrice(filling.priceUsd, bcvRate, currencyMode);
          return (
            <button
              key={filling.id}
              type="button"
              disabled={!filling.available}
              aria-pressed={isSelected}
              className={`builder-option-btn ${isSelected ? 'selected' : ''} ${
                !filling.available ? 'disabled' : ''
              }`}
              onClick={() => setSelectedIds((prev) => toggleUpToTwo(prev, filling.id))}
            >
              <div className="builder-opt-top">
                <span className="builder-opt-name">{filling.name}</span>
                {isSelected && <Check size={15} className="builder-check" aria-hidden="true" />}
              </div>
              <div className="builder-opt-price tabular">
                {!filling.available ? 'Agotado' : optPrice.main}
              </div>
            </button>
          );
        })}
      </div>

      <div className="builder-controls-row">
        <input
          type="text"
          name="empanadaNote"
          autoComplete="off"
          className="text-input"
          placeholder="Nota opcional (ej: bien dorada, con guasacaca)…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-label="Nota para empanadas"
        />
      </div>

      <div className="builder-footer">
        <div className="qty-stepper">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Menos empanadas"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <span>{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Más empanadas"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          className="btn-primary-cta cta-split"
          disabled={selectedFillings.length === 0}
          onClick={handleAdd}
        >
          {selectedFillings.length === 0 ? (
            <span>Elige al menos 1 relleno</span>
          ) : (
            <>
              <span>Agregar</span>
              <span className="cta-price-group">
                <strong>
                  {pricing.discountPercentApplied > 0 && (
                    <s className="builder-price-strike">
                      {formatUsd(pricing.rawSumUsd * quantity)}
                    </s>
                  )}
                  {ctaPrice.main}
                </strong>
                {ctaPrice.sub && <small>{ctaPrice.sub}</small>}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}

export function JuiceBuilder({ config, bcvRate, currencyMode, onAddBuiltItem }) {
  const flavors = config?.flavors || [];
  const sizes = config?.sizes || [];
  const comboRule = config?.comboRule || { enabled: false, discountPercent: 0 };

  const [selectedFlavorIds, setSelectedFlavorIds] = useState([]);
  const [selectedSizeId, setSelectedSizeId] = useState(
    () => sizes.find((s) => s.available)?.id || sizes[0]?.id || ''
  );
  const [sweetMode, setSweetMode] = useState('Con azúcar');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedFlavorIds((prev) =>
      prev.filter((id) => flavors.some((f) => f.id === id && f.available))
    );
  }, [flavors]);

  useEffect(() => {
    const stillValid = sizes.some((s) => s.id === selectedSizeId && s.available);
    if (!stillValid) {
      const firstAvail = sizes.find((s) => s.available);
      if (firstAvail) setSelectedSizeId(firstAvail.id);
    }
  }, [sizes, selectedSizeId]);

  const selectedFlavors = selectedFlavorIds
    .map((id) => flavors.find((f) => f.id === id && f.available))
    .filter(Boolean);
  const selectedSize = sizes.find((s) => s.id === selectedSizeId && s.available) || null;

  const pricing = calcJuicePrice(selectedFlavors, selectedSize, comboRule);
  const lineTotalUsd = Number((pricing.finalUsd * quantity).toFixed(2));
  const ctaPrice = formatCompactPrice(lineTotalUsd, bcvRate, currencyMode);

  const handleAdd = () => {
    if (selectedFlavors.length === 0 || !selectedSize) return;
    const names = selectedFlavors.map((f) => f.name);
    const label =
      names.length === 1
        ? `Jugo de ${names[0]} (${selectedSize.name})`
        : `Jugo Combinado: ${names.join(' + ')} (${selectedSize.name})`;

    onAddBuiltItem({
      id: `jugo-${selectedFlavors.map((f) => f.id).sort().join('-')}-${selectedSize.id}`,
      name: label,
      priceUsd: pricing.finalUsd,
      selectedExtras: [],
      note: sweetMode,
      quantity,
    });
    setQuantity(1);
  };

  return (
    <section className="builder-card" aria-label="Armador de Jugos Naturales">
      <div className="builder-head">
        <div>
          <h2>{config?.title || 'Jugos Naturales'}</h2>
          <p>{config?.subtitle || 'Elige 1 fruta o combina 2 sabores'}</p>
        </div>
        {comboRule.enabled && Number(comboRule.discountPercent) > 0 && (
          <span className="builder-discount-pill tabular">
            <Sparkles size={13} aria-hidden="true" />
            <span>2 sabores: -{comboRule.discountPercent}%</span>
          </span>
        )}
      </div>

      <span className="builder-step-label">Sabores (1 o 2 frutas)</span>
      <div className="builder-option-grid">
        {flavors.map((flavor) => {
          const isSelected = selectedFlavorIds.includes(flavor.id);
          const optPrice = formatCompactPrice(flavor.priceUsd, bcvRate, currencyMode);
          return (
            <button
              key={flavor.id}
              type="button"
              disabled={!flavor.available}
              aria-pressed={isSelected}
              className={`builder-option-btn ${isSelected ? 'selected' : ''} ${
                !flavor.available ? 'disabled' : ''
              }`}
              onClick={() => setSelectedFlavorIds((prev) => toggleUpToTwo(prev, flavor.id))}
            >
              <div className="builder-opt-top">
                <span className="builder-opt-name">{flavor.name}</span>
                {isSelected && <Check size={15} className="builder-check" aria-hidden="true" />}
              </div>
              <div className="builder-opt-price tabular">
                {!flavor.available ? 'Agotado' : optPrice.main}
              </div>
            </button>
          );
        })}
      </div>

      <span className="builder-step-label">Tamaño</span>
      <div className="builder-size-row">
        {sizes.map((sz) => (
          <button
            key={sz.id}
            type="button"
            disabled={!sz.available}
            aria-pressed={selectedSize?.id === sz.id}
            className={`builder-size-pill ${selectedSize?.id === sz.id ? 'selected' : ''}`}
            onClick={() => setSelectedSizeId(sz.id)}
          >
            <strong>{sz.name}</strong>
            <small className="tabular">
              {!sz.available
                ? 'Agotado'
                : sz.extraUsd > 0
                ? `+${formatUsd(sz.extraUsd)}`
                : 'Base'}
            </small>
          </button>
        ))}
      </div>

      <div className="builder-size-row">
        {['Con azúcar', 'Sin azúcar', 'Poco hielo'].map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={sweetMode === opt}
            className={`builder-chip-opt ${sweetMode === opt ? 'selected' : ''}`}
            onClick={() => setSweetMode(opt)}
          >
            {opt}
          </button>
        ))}
      </div>

      <div className="builder-footer">
        <div className="qty-stepper">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Menos jugos"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <span>{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Más jugos"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          className="btn-primary-cta cta-split"
          disabled={selectedFlavors.length === 0 || !selectedSize}
          onClick={handleAdd}
        >
          {selectedFlavors.length === 0 ? (
            <span>Elige 1 o 2 sabores</span>
          ) : (
            <>
              <span>Agregar</span>
              <span className="cta-price-group">
                <strong>
                  {pricing.discountPercentApplied > 0 && (
                    <s className="builder-price-strike">
                      {formatUsd(pricing.rawTotalUsd * quantity)}
                    </s>
                  )}
                  {ctaPrice.main}
                </strong>
                {ctaPrice.sub && <small>{ctaPrice.sub}</small>}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}

export function SodaBuilder({ config, bcvRate, currencyMode, onAddBuiltItem }) {
  const types = config?.types || [];
  const sizes = config?.sizes || [];

  const [selectedTypeId, setSelectedTypeId] = useState(
    () => types.find((t) => t.available)?.id || ''
  );
  const [selectedSizeId, setSelectedSizeId] = useState(
    () => sizes.find((s) => s.available)?.id || ''
  );
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const stillValid = types.some((t) => t.id === selectedTypeId && t.available);
    if (!stillValid) {
      setSelectedTypeId(types.find((t) => t.available)?.id || '');
    }
  }, [types, selectedTypeId]);

  useEffect(() => {
    const stillValid = sizes.some((s) => s.id === selectedSizeId && s.available);
    if (!stillValid) {
      setSelectedSizeId(sizes.find((s) => s.available)?.id || '');
    }
  }, [sizes, selectedSizeId]);

  const selectedType = types.find((t) => t.id === selectedTypeId && t.available) || null;
  const selectedSize = sizes.find((s) => s.id === selectedSizeId && s.available) || null;
  const unitUsd = Number(selectedSize?.priceUsd) || 0;
  const lineTotalUsd = Number((unitUsd * quantity).toFixed(2));
  const ctaPrice = formatCompactPrice(lineTotalUsd, bcvRate, currencyMode);

  const handleAdd = () => {
    if (!selectedType || !selectedSize) return;
    onAddBuiltItem({
      id: `refresco-${selectedType.id}-${selectedSize.id}`,
      name: `Refresco: ${selectedType.name} (${selectedSize.name})`,
      priceUsd: unitUsd,
      selectedExtras: [],
      note: '',
      quantity,
    });
    setQuantity(1);
  };

  return (
    <section className="builder-card" aria-label="Armador de Refrescos y Bebidas">
      <div className="builder-head">
        <div>
          <h2>{config?.title || 'Refrescos y Bebidas'}</h2>
          <p>{config?.subtitle || 'Elige la bebida y el tamaño disponible'}</p>
        </div>
      </div>

      <span className="builder-step-label">Tipo de bebida</span>
      <div className="builder-option-grid">
        {types.map((drink) => (
          <button
            key={drink.id}
            type="button"
            disabled={!drink.available}
            aria-pressed={selectedType?.id === drink.id}
            className={`builder-option-btn ${selectedType?.id === drink.id ? 'selected' : ''} ${
              !drink.available ? 'disabled' : ''
            }`}
            onClick={() => setSelectedTypeId(drink.id)}
          >
            <div className="builder-opt-top">
              <span className="builder-opt-name">{drink.name}</span>
              {selectedType?.id === drink.id && (
                <Check size={15} className="builder-check" aria-hidden="true" />
              )}
            </div>
            <div className="builder-opt-price">
              {drink.available ? 'Disponible' : 'Agotado'}
            </div>
          </button>
        ))}
      </div>

      <span className="builder-step-label">Tamaño</span>
      <div className="builder-size-row">
        {sizes.map((sz) => {
          const szPrice = formatCompactPrice(sz.priceUsd, bcvRate, currencyMode);
          return (
            <button
              key={sz.id}
              type="button"
              disabled={!sz.available}
              aria-pressed={selectedSize?.id === sz.id}
              className={`builder-size-pill ${selectedSize?.id === sz.id ? 'selected' : ''}`}
              onClick={() => setSelectedSizeId(sz.id)}
            >
              <strong>{sz.name}</strong>
              <small className="tabular">{!sz.available ? 'Agotado' : szPrice.main}</small>
            </button>
          );
        })}
      </div>

      <div className="builder-footer">
        <div className="qty-stepper">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Menos bebidas"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <span>{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Más bebidas"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          className="btn-primary-cta cta-split"
          disabled={!selectedType || !selectedSize}
          onClick={handleAdd}
        >
          {!selectedType || !selectedSize ? (
            <span>Elige bebida y tamaño</span>
          ) : (
            <>
              <span>Agregar</span>
              <span className="cta-price-group">
                <strong>{ctaPrice.main}</strong>
                {ctaPrice.sub && <small>{ctaPrice.sub}</small>}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  MapPin,
  Receipt,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CATEGORIES, DEFAULT_BUSINESS, DEFAULT_MENU_ITEMS } from '../data/menuData';
import { DEFAULT_CATALOG_CONFIG } from '../data/catalogDefaults';
import {
  createOrder,
  createTableAccount,
  loadActiveAccountLocal,
  loadCartLocal,
  requestTableBill,
  saveActiveAccountLocal,
  saveCartLocal,
} from '../services/posClient';
import {
  DEFAULT_TAX_CONFIG,
  calcFiscalBreakdown,
  formatBs,
  formatRate,
  formatShortDate,
  formatUsd,
} from '../utils/currency';
import { getItemUnitPriceUsd } from '../utils/whatsapp';
import { assetUrl } from '../utils/assets';
import { CategoryBar } from '../components/CategoryBar';
import { MenuCard } from '../components/MenuCard';
import { DishModal } from '../components/DishModal';
import { CartDrawer } from '../components/CartDrawer';
import { AccountSetupScreen } from '../components/AccountSetupScreen';
import {
  BuilderQuickCards,
  EmpanadaBuilder,
  JuiceBuilder,
  SodaBuilder,
} from '../components/CustomBuilders';

const STATUS_LABEL = {
  pendiente: 'Recibido en cocina',
  preparando: 'Preparando tu comida',
  listo: '¡Listo! Viene en camino',
  entregado: 'Servido en tu mesa',
};

const STATUS_TOAST = {
  preparando: (num) => `Pedido #${num}: ¡Ya están preparando tu comida!`,
  listo: (num) => `Pedido #${num}: ¡Listo! Ya viene en camino a tu mesa`,
  entregado: (num) => `Pedido #${num}: Servido en tu mesa. ¡Buen provecho!`,
};

const BILL_PAYMENT_OPTIONS = [
  { id: 'pago_movil', label: 'Pago Móvil (Bs)' },
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'usdt', label: 'USDT' },
  { id: 'mixto', label: 'Pago Mixto (USD + Bs)' },
];

export function ClientView({ mesa, posState, onNavigate, onNotify }) {
  const [activeAccount, setActiveAccount] = useState(() => loadActiveAccountLocal(mesa));
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = useState(false);
  const [cart, setCart] = useState(() => {
    const acc = loadActiveAccountLocal(mesa);
    return acc ? loadCartLocal(mesa, acc.id) : [];
  });
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [currencyMode, setCurrencyMode] = useState('both');
  const [selectedDish, setSelectedDish] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isBillOpen, setIsBillOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [billScope, setBillScope] = useState('account'); // 'account' | 'all'
  const [billPayment, setBillPayment] = useState('pago_movil');
  const [billMixedCash, setBillMixedCash] = useState('10');
  const [billSplitEnabled, setBillSplitEnabled] = useState(false);
  const [billSplitCount, setBillSplitCount] = useState(2);

  const bcvRate = posState.bcvRate || DEFAULT_BUSINESS.defaultBcvRate;
  const bcvShortDate = formatShortDate(posState.bcvUpdatedAt);
  const catalogConfig = posState.catalogConfig || DEFAULT_CATALOG_CONFIG;
  const taxConfig = { ...DEFAULT_TAX_CONFIG, ...(posState.taxConfig || {}) };

  useEffect(() => {
    const acc = loadActiveAccountLocal(mesa);
    setActiveAccount(acc);
    setCart(acc ? loadCartLocal(mesa, acc.id) : []);
    setIsAccountSwitcherOpen(false);
  }, [mesa]);

  const tableOrders = useMemo(
    () =>
      (posState.orders || []).filter(
        (o) => o.tableNumber === mesa && !o.paid && o.status !== 'cancelado'
      ),
    [posState.orders, mesa]
  );

  const existingAccounts = useMemo(() => {
    const map = new Map();
    const serverAccounts = Array.isArray(posState.tableAccounts?.[mesa])
      ? posState.tableAccounts[mesa]
      : [];

    serverAccounts.forEach((acc) => {
      map.set(acc.id, { ...acc, totalUsd: 0 });
    });

    tableOrders.forEach((ord) => {
      const id = ord.accountId || 'principal';
      const name = ord.accountName || ord.customerName || 'Cuenta Principal';
      const prev = map.get(id) || { id, name, totalUsd: 0 };
      map.set(id, {
        ...prev,
        totalUsd: Number((prev.totalUsd + (Number(ord.totalUsd) || 0)).toFixed(2)),
      });
    });

    return Array.from(map.values());
  }, [posState.tableAccounts, tableOrders, mesa]);

  const accountOrders = useMemo(() => {
    if (!activeAccount) return [];
    return tableOrders.filter((o) => o.accountId === activeAccount.id);
  }, [tableOrders, activeAccount]);

  const accountTotalUsd = useMemo(
    () => accountOrders.reduce((sum, o) => sum + (Number(o.totalUsd) || 0), 0),
    [accountOrders]
  );

  const tableRunningTotalUsd = useMemo(
    () => tableOrders.reduce((sum, o) => sum + (Number(o.totalUsd) || 0), 0),
    [tableOrders]
  );

  const mesaBillRequests = posState.billRequests?.[mesa] || {};
  const accountBillRequest = activeAccount ? mesaBillRequests[activeAccount.id] || null : null;
  const wholeTableBillRequest = mesaBillRequests.all || null;
  const latestOrder = accountOrders[0] || null;
  const lastStatusesRef = useRef(null);

  useEffect(() => {
    lastStatusesRef.current = null;
  }, [activeAccount?.id]);

  useEffect(() => {
    const currentMap = {};
    accountOrders.forEach((order) => {
      currentMap[order.id] = order.status;
    });

    if (lastStatusesRef.current === null) {
      lastStatusesRef.current = currentMap;
      return;
    }

    accountOrders.forEach((order) => {
      const prevStatus = lastStatusesRef.current[order.id];
      if (prevStatus && prevStatus !== order.status) {
        const makeToast = STATUS_TOAST[order.status];
        if (makeToast) {
          onNotify(makeToast(order.orderNumber));
        }
      }
    });

    lastStatusesRef.current = currentMap;
  }, [accountOrders, onNotify]);

  const updateCart = (updater) => {
    if (!activeAccount) return;
    setCart((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveCartLocal(mesa, activeAccount.id, next);
      return next;
    });
  };

  const handleSelectOrCreateAccount = async (action) => {
    try {
      let chosen = null;
      if (action.mode === 'create') {
        const res = await createTableAccount(mesa, action.name);
        chosen = res.account;
      } else {
        chosen = action.account;
      }
      if (!chosen) return;

      saveActiveAccountLocal(mesa, chosen);
      setActiveAccount(chosen);
      setCart(loadCartLocal(mesa, chosen.id));
      setIsAccountSwitcherOpen(false);
      onNotify(`Cuenta activa: ${chosen.name} (Mesa #${mesa})`);
    } catch (err) {
      onNotify(err.message || 'No se pudo abrir la cuenta');
    }
  };

  const menuItems = useMemo(
    () =>
      DEFAULT_MENU_ITEMS.map((item) => ({
        ...item,
        available:
          typeof posState.availabilityMap?.[item.id] === 'boolean'
            ? posState.availabilityMap[item.id]
            : item.available,
      })),
    [posState.availabilityMap]
  );

  const categoryCounts = useMemo(() => {
    const counts = {
      Todos: menuItems.length + 3,
      Empanadas: (catalogConfig.empanadas?.fillings || []).filter((f) => f.available).length,
      Jugos: (catalogConfig.jugos?.flavors || []).filter((f) => f.available).length,
      Refrescos: (catalogConfig.refrescos?.types || []).filter((t) => t.available).length,
    };
    ['Entradas', 'Del Mar', 'Parrilla', 'Postres'].forEach((cat) => {
      counts[cat] = menuItems.filter((item) => item.category === cat).length;
    });
    return counts;
  }, [menuItems, catalogConfig]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === 'Todos' || item.category === activeCategory;
      const matchesQuery =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotalUsd = useMemo(
    () => cart.reduce((sum, item) => sum + getItemUnitPriceUsd(item) * item.quantity, 0),
    [cart]
  );

  const qtyByDishId = useMemo(() => {
    const map = {};
    cart.forEach((line) => {
      map[line.id] = (map[line.id] || 0) + line.quantity;
    });
    return map;
  }, [cart]);

  const addToCart = ({ item, selectedExtras = [], note = '', quantity = 1 }) => {
    const extrasKey = selectedExtras
      .map((e) => e.id)
      .sort()
      .join('|');
    const cartItemId = `${item.id}::${extrasKey}::${note}`;

    updateCart((prev) => {
      const existing = prev.find((c) => c.cartItemId === cartItemId);
      if (existing) {
        return prev.map((c) =>
          c.cartItemId === cartItemId ? { ...c, quantity: c.quantity + quantity } : c
        );
      }
      return [
        ...prev,
        {
          cartItemId,
          id: item.id,
          name: item.name,
          priceUsd: item.priceUsd,
          selectedExtras,
          note,
          quantity,
        },
      ];
    });

    setSelectedDish(null);
    onNotify(`Agregado: ${item.name}`);
  };

  const handleQuickAdd = (item) => {
    addToCart({ item, selectedExtras: [], note: '', quantity: 1 });
  };

  const handleAddBuiltItem = ({ id, name, priceUsd, selectedExtras = [], note = '', quantity = 1 }) => {
    addToCart({
      item: { id, name, priceUsd },
      selectedExtras,
      note,
      quantity,
    });
  };

  const handleDecrementSimple = (dishId) => {
    updateCart((prev) => {
      const target = prev.find((c) => c.id === dishId);
      if (!target) return prev;
      if (target.quantity <= 1) {
        return prev.filter((c) => c.cartItemId !== target.cartItemId);
      }
      return prev.map((c) =>
        c.cartItemId === target.cartItemId ? { ...c, quantity: c.quantity - 1 } : c
      );
    });
  };

  const handleUpdateQty = (cartItemId, nextQty) => {
    updateCart((prev) =>
      nextQty <= 0
        ? prev.filter((c) => c.cartItemId !== cartItemId)
        : prev.map((c) => (c.cartItemId === cartItemId ? { ...c, quantity: nextQty } : c))
    );
  };

  const handleRemoveCartItem = (cartItemId) => {
    updateCart((prev) => prev.filter((c) => c.cartItemId !== cartItemId));
  };

  const handleSubmitComanda = async ({ notes }) => {
    if (!activeAccount) return;
    setIsSubmitting(true);
    try {
      const res = await createOrder({
        tableNumber: mesa,
        accountId: activeAccount.id,
        accountName: activeAccount.name,
        notes,
        items: cart,
      });
      updateCart([]);
      onNotify(`Pedido #${res.order.orderNumber} enviado a cocina`);
    } catch (err) {
      onNotify(err.message || 'No se pudo enviar el pedido');
    } finally {
      setIsSubmitting(false);
    }
  };

  const billTargetOrders = billScope === 'all' ? tableOrders : accountOrders;
  const billTargetTotalUsd = billScope === 'all' ? tableRunningTotalUsd : accountTotalUsd;

  const handleRequestBill = async () => {
    if (!activeAccount) return;
    try {
      await requestTableBill(mesa, {
        accountId: billScope === 'all' ? 'all' : activeAccount.id,
        accountName: billScope === 'all' ? 'Toda la mesa' : activeAccount.name,
        paymentPreference: billPayment,
        splitCount: billSplitEnabled ? billSplitCount : 1,
      });
      setIsBillOpen(false);
      onNotify(
        billScope === 'all'
          ? `Cuenta completa de Mesa #${mesa} solicitada a Caja`
          : `Cuenta de ${activeAccount.name} solicitada a Caja`
      );
    } catch (err) {
      onNotify(err.message || 'Error al solicitar la cuenta');
    }
  };

  useEffect(() => {
    if (!isBillOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsBillOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBillOpen]);

  if (!activeAccount || isAccountSwitcherOpen) {
    return (
      <AccountSetupScreen
        mesa={mesa}
        businessName={DEFAULT_BUSINESS.name}
        existingAccounts={existingAccounts}
        activeAccount={activeAccount}
        bcvRate={bcvRate}
        onCreateOrSelectAccount={handleSelectOrCreateAccount}
        onCancel={activeAccount ? () => setIsAccountSwitcherOpen(false) : null}
      />
    );
  }

  const billFiscal = calcFiscalBreakdown({
    amountUsd: billTargetTotalUsd,
    paymentMethod: billPayment,
    mixedCashUsd: billMixedCash,
    taxConfig,
    bcvRate,
  });
  const perPersonUsd = billFiscal.grandTotalUsd / (billSplitEnabled ? billSplitCount : 1);

  return (
    <div className="app-shell">
      <header className="beach-hero">
        <div
          className="beach-hero-bg"
          style={{ backgroundImage: `url(${assetUrl('images/hero-beach-club.jpg')})` }}
        />
        <div className="beach-hero-scrim" />

        <div className="container beach-hero-content">
          <div className="hero-top-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className="mesa-lock-pill">Mesa #{mesa}</span>
              <button
                type="button"
                className="hero-account-pill"
                onClick={() => setIsAccountSwitcherOpen(true)}
                title="Cambiar o abrir otra cuenta separada en esta mesa"
              >
                <UserPlus size={13} aria-hidden="true" />
                <span>Cuenta: {activeAccount.name}</span>
              </button>
            </div>

            <div className="bcv-badge">
              <TrendingUp size={14} aria-hidden="true" />
              <span>
                BCV{bcvShortDate ? ` ${bcvShortDate}` : ''}: Bs. {formatRate(bcvRate)}
              </span>
            </div>
          </div>

          <div className="hero-brand">
            <h1 className="brand-title">{DEFAULT_BUSINESS.name}</h1>
            <p className="brand-subtitle">
              <MapPin size={14} aria-hidden="true" />
              <span>{DEFAULT_BUSINESS.subtitle}</span>
            </p>
          </div>

          <div className="header-controls">
            <div className="currency-switch" role="group" aria-label="Formato de moneda">
              <button
                type="button"
                className={currencyMode === 'both' ? 'active' : ''}
                onClick={() => setCurrencyMode('both')}
              >
                Bs y USD
              </button>
              <button
                type="button"
                className={currencyMode === 'bs' ? 'active' : ''}
                onClick={() => setCurrencyMode('bs')}
              >
                Solo Bs
              </button>
            </div>
            <span className="iva-caption">
              {taxConfig.pricesIncludeIva
                ? `Precios incluyen IVA (${taxConfig.ivaRate}%)`
                : `Precios más IVA (${taxConfig.ivaRate}%)`}
            </span>
          </div>
        </div>
      </header>

      {accountOrders.length > 0 && (
        <section className="table-live-strip" aria-label="Estado de tu cuenta">
          <div className="container table-live-inner">
            <div className="table-live-status">
              <button
                type="button"
                className={`live-status-pill status-${latestOrder?.status || 'pendiente'}`}
                onClick={() => setIsCartOpen(true)}
              >
                <ChefHat size={14} aria-hidden="true" />
                <span>
                  Pedido #{latestOrder?.orderNumber}:{' '}
                  {STATUS_LABEL[latestOrder?.status] || 'En curso'}
                </span>
              </button>
              <span className="table-running-total">
                Tu cuenta ({activeAccount.name}):{' '}
                <strong>{formatUsd(accountTotalUsd)}</strong> ·{' '}
                {formatBs(accountTotalUsd, bcvRate)}
              </span>
            </div>

            <button
              type="button"
              className="bill-cta-btn"
              onClick={() => {
                setBillScope('account');
                setIsBillOpen(true);
              }}
            >
              {accountBillRequest || wholeTableBillRequest ? (
                <CheckCircle2 size={15} />
              ) : (
                <Receipt size={15} />
              )}
              <span>
                {accountBillRequest || wholeTableBillRequest
                  ? 'Cuenta pedida'
                  : 'Pedir mi cuenta'}
              </span>
            </button>
          </div>
        </section>
      )}

      <CategoryBar
        categories={CATEGORIES}
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        searchQuery={searchQuery}
        onChangeSearch={setSearchQuery}
        categoryCounts={categoryCounts}
      />

      <main className="menu-main">
        <div className="container">
          {activeCategory === 'Empanadas' && (
            <EmpanadaBuilder
              config={catalogConfig.empanadas}
              bcvRate={bcvRate}
              currencyMode={currencyMode}
              onAddBuiltItem={handleAddBuiltItem}
            />
          )}

          {activeCategory === 'Jugos' && (
            <JuiceBuilder
              config={catalogConfig.jugos}
              bcvRate={bcvRate}
              currencyMode={currencyMode}
              onAddBuiltItem={handleAddBuiltItem}
            />
          )}

          {activeCategory === 'Refrescos' && (
            <SodaBuilder
              config={catalogConfig.refrescos}
              bcvRate={bcvRate}
              currencyMode={currencyMode}
              onAddBuiltItem={handleAddBuiltItem}
            />
          )}

          {activeCategory === 'Todos' && !searchQuery.trim() && (
            <BuilderQuickCards
              catalogConfig={catalogConfig}
              bcvRate={bcvRate}
              currencyMode={currencyMode}
              onSelectCategory={setActiveCategory}
            />
          )}

          {!['Empanadas', 'Jugos', 'Refrescos'].includes(activeCategory) && (
            <>
              <div className="section-meta">
                <strong>
                  {activeCategory === 'Todos' ? 'Platos del restaurante' : activeCategory}
                </strong>
                <span>
                  {filteredItems.length}{' '}
                  {filteredItems.length === 1 ? 'plato' : 'platos'}
                </span>
              </div>

              {filteredItems.length === 0 ? (
                <div className="empty-state">
                  <p>No encontramos platos para "{searchQuery}".</p>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ maxWidth: 220, margin: '0 auto' }}
                    onClick={() => {
                      setSearchQuery('');
                      setActiveCategory('Todos');
                    }}
                  >
                    Ver todo el menú
                  </button>
                </div>
              ) : (
                <div className="menu-sheet">
                  {filteredItems.map((item) => (
                    <MenuCard
                      key={item.id}
                      item={item}
                      bcvRate={bcvRate}
                      currencyMode={currencyMode}
                      quantityInCart={qtyByDishId[item.id] || 0}
                      onOpenDish={setSelectedDish}
                      onQuickAdd={handleQuickAdd}
                      onDecrementSimple={handleDecrementSimple}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="client-subtle-footer">
        <span translate="no">
          {DEFAULT_BUSINESS.name}
        </span>
        <span className="client-staff-links">
          <button type="button" onClick={() => setIsAccountSwitcherOpen(true)}>
            + Otra cuenta
          </button>
          <button type="button" onClick={() => onNavigate('/cocina')}>
            Cocina
          </button>
          <button type="button" onClick={() => onNavigate('/caja')}>
            Caja
          </button>
        </span>
      </footer>

      {(cartCount > 0 || accountOrders.length > 0) && (
        <button
          type="button"
          className={`floating-cart-bar ${cartCount === 0 ? 'status-mode' : ''}`}
          onClick={() => setIsCartOpen(true)}
          aria-label="Abrir Tu Pedido"
        >
          {cartCount > 0 ? (
            <>
              <span className="floating-cart-left">
                <span className="cart-badge-count">{cartCount}</span>
                <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  <ShoppingBag
                    size={15}
                    style={{ verticalAlign: '-2px', marginRight: 5 }}
                    aria-hidden="true"
                  />
                  Tu Pedido ({activeAccount.name})
                </span>
              </span>
              <span className="floating-cart-prices">
                <strong>{formatUsd(cartSubtotalUsd)}</strong>
                <small>{formatBs(cartSubtotalUsd, bcvRate)}</small>
              </span>
            </>
          ) : (
            <>
              <span className="floating-cart-left">
                <ChefHat size={18} aria-hidden="true" />
                <span style={{ fontWeight: 700, fontSize: '0.88rem', textAlign: 'left' }}>
                  Tu Pedido · {STATUS_LABEL[latestOrder?.status] || 'En curso'}
                </span>
              </span>
              <span className="floating-cart-prices">
                <strong>Ver estado</strong>
                <small>{formatUsd(accountTotalUsd)}</small>
              </span>
            </>
          )}
        </button>
      )}

      {selectedDish && (
        <DishModal
          item={selectedDish}
          bcvRate={bcvRate}
          currencyMode={currencyMode}
          onClose={() => setSelectedDish(null)}
          onConfirmAdd={addToCart}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        accountOrders={accountOrders}
        accountTotalUsd={accountTotalUsd}
        billRequest={accountBillRequest}
        tableNumber={mesa}
        accountName={activeAccount.name}
        bcvRate={bcvRate}
        isSubmitting={isSubmitting}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => updateCart([])}
        onSubmitOrder={handleSubmitComanda}
        onOpenBill={() => {
          setBillScope('account');
          setIsBillOpen(true);
        }}
      />

      {isBillOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Pedir cuenta">
          <div className="sheet-modal">
            <div className="modal-header">
              <div>
                <h2>
                  {billScope === 'all'
                    ? `Cuenta Mesa #${mesa}`
                    : `Cuenta de ${activeAccount.name}`}
                </h2>
                <small style={{ color: 'var(--muted)' }}>
                  Mesa #{mesa} · {billTargetOrders.length} pedido(s)
                </small>
              </div>
              <button
                type="button"
                className="close-icon-btn"
                onClick={() => setIsBillOpen(false)}
                aria-label="Cerrar cuenta"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {existingAccounts.length > 1 && (
                <div className="segmented-tabs" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    className={billScope === 'account' ? 'active' : ''}
                    onClick={() => setBillScope('account')}
                  >
                    Solo {activeAccount.name}
                  </button>
                  <button
                    type="button"
                    className={billScope === 'all' ? 'active' : ''}
                    onClick={() => setBillScope('all')}
                  >
                    Toda la Mesa #{mesa}
                  </button>
                </div>
              )}

              <div className="summary-box">
                {billTargetOrders.map((ord) => (
                  <div
                    key={ord.id}
                    style={{ borderBottom: '1px dashed var(--border)', paddingBottom: 6 }}
                  >
                    <div className="summary-row" style={{ fontWeight: 700 }}>
                      <span>
                        Pedido #{ord.orderNumber}
                        {billScope === 'all' ? ` · ${ord.accountName}` : ''}
                      </span>
                      <span>{formatUsd(ord.totalUsd)}</span>
                    </div>
                    {ord.items.map((it, idx) => (
                      <div
                        key={idx}
                        className="summary-row"
                        style={{ fontSize: '0.82rem', color: 'var(--muted)' }}
                      >
                        <span>
                          {it.quantity}x {it.name}
                        </span>
                        <span>{formatUsd(it.lineTotalUsd)}</span>
                      </div>
                    ))}
                  </div>
                ))}

                <div className="summary-row" style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                  <span>Base imponible</span>
                  <span className="tabular">{formatUsd(billFiscal.baseUsd)}</span>
                </div>
                <div className="summary-row" style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                  <span>
                    IVA ({billFiscal.ivaRate}%
                    {billFiscal.pricesIncludeIva ? ' incluido' : ''})
                  </span>
                  <span className="tabular">{formatUsd(billFiscal.ivaUsd)}</span>
                </div>
                {billFiscal.igtfUsd > 0 && (
                  <div className="summary-row" style={{ fontSize: '0.82rem', color: 'var(--cta-hover)', fontWeight: 700 }}>
                    <span>IGTF ({billFiscal.igtfRate}% divisas)</span>
                    <span className="tabular">+{formatUsd(billFiscal.igtfUsd)}</span>
                  </div>
                )}

                <div className="summary-row summary-total" style={{ borderTop: 'none' }}>
                  <span>Total a pagar</span>
                  <span className="tabular">
                    {formatUsd(billFiscal.grandTotalUsd)} /{' '}
                    {formatBs(billFiscal.grandTotalUsd, bcvRate)}
                  </span>
                </div>
                <small className="summary-hint">
                  Pre-cuenta referencial (Documento no fiscal). Solicita tu factura fiscal en Caja.
                </small>
              </div>

              <div className="field-group">
                <span className="field-label">
                  ¿Cómo prefieres pagar?
                  {taxConfig.isSpecialTaxpayer && ' (Pago en Bs sin IGTF)'}
                </span>
                <div className="payment-grid">
                  {BILL_PAYMENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`payment-chip ${billPayment === opt.id ? 'active' : ''}`}
                      onClick={() => setBillPayment(opt.id)}
                    >
                      {opt.label}
                      {taxConfig.isSpecialTaxpayer && opt.id === 'pago_movil'
                        ? ' · 0% IGTF'
                        : ''}
                    </button>
                  ))}
                </div>

                {billPayment === 'mixto' && (
                  <div className="mixed-box">
                    <label htmlFor="client-mixed-cash" className="field-label">
                      Efectivo USD que vas a entregar:
                    </label>
                    <input
                      id="client-mixed-cash"
                      type="number"
                      min="0"
                      step="0.5"
                      className="text-input"
                      value={billMixedCash}
                      onChange={(e) => setBillMixedCash(e.target.value)}
                    />
                    <div className="summary-row">
                      <span>Restante en Pago Móvil:</span>
                      <strong className="tabular">
                        {formatUsd(billFiscal.remainingUsd)} ·{' '}
                        {formatBs(billFiscal.remainingUsd, bcvRate)}
                      </strong>
                    </div>
                    {billFiscal.igtfUsd > 0 && (
                      <small className="summary-hint tabular">
                        Incluye IGTF ({billFiscal.igtfRate}%): +{formatUsd(billFiscal.igtfUsd)} sobre
                        el monto en divisas ({formatUsd(billFiscal.foreignPaidUsd)}).
                      </small>
                    )}
                  </div>
                )}

                {billPayment === 'pago_movil' && (
                  <div className="mixed-box" style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                    <strong>Pago Móvil:</strong> {DEFAULT_BUSINESS.pagoMovilDemo}
                  </div>
                )}
              </div>

              <div className="split-box">
                <label className="summary-row" style={{ cursor: 'pointer' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                    <Users size={16} />
                    <span>Dividir este monto</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={billSplitEnabled}
                    onChange={(e) => setBillSplitEnabled(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
                  />
                </label>

                {billSplitEnabled && (
                  <>
                    <div className="summary-row">
                      <span>Personas:</span>
                      <div className="qty-stepper">
                        <button
                          type="button"
                          onClick={() => setBillSplitCount((c) => Math.max(2, c - 1))}
                        >
                          -
                        </button>
                        <span>{billSplitCount}</span>
                        <button
                          type="button"
                          onClick={() => setBillSplitCount((c) => Math.min(10, c + 1))}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="summary-row" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                      <span>Por persona:</span>
                      <span>
                        {formatUsd(perPersonUsd)} / {formatBs(perPersonUsd, bcvRate)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-primary-cta" onClick={handleRequestBill}>
                <Receipt size={17} />
                <span>Avisar a Caja para pagar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  ChefHat,
  Download,
  ExternalLink,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import { DEFAULT_BUSINESS, DEFAULT_MENU_ITEMS, TABLES } from '../data/menuData';
import { DEFAULT_CATALOG_CONFIG } from '../data/catalogDefaults';
import {
  checkoutTable,
  resetDemo,
  syncBcvRate,
  updateSettings,
} from '../services/posClient';
import {
  DEFAULT_TAX_CONFIG,
  calcFiscalBreakdown,
  formatBs,
  formatRate,
  formatUsd,
} from '../utils/currency';
import { CatalogManager } from '../components/CatalogManager';

const PAYMENT_METHODS = [
  { id: 'pago_movil', label: 'Pago Móvil (Bs)' },
  { id: 'efectivo_usd', label: 'Efectivo USD' },
  { id: 'zelle', label: 'Zelle' },
  { id: 'usdt', label: 'USDT' },
  { id: 'mixto', label: 'Pago Mixto (USD + Bs)' },
];

export function CashierView({
  posState,
  isConnected,
  onNavigate,
  onPrintTicket,
  onNotify,
}) {
  const [activeTab, setActiveTab] = useState('mesas');
  const [selectedMesa, setSelectedMesa] = useState(null);
  const [selectedAccountId, setSelectedAccountId] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('pago_movil');
  const [mixedCashUsd, setMixedCashUsd] = useState('10');
  const [rateInput, setRateInput] = useState(String(posState.bcvRate || 939.56));
  const [isSyncingBcv, setIsSyncingBcv] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const [qrMesa, setQrMesa] = useState('4');
  const [qrBaseUrl, setQrBaseUrl] = useState(() => window.location.origin);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!confirmingReset) return;
    const timer = window.setTimeout(() => setConfirmingReset(false), 4500);
    return () => window.clearTimeout(timer);
  }, [confirmingReset]);

  const bcvRate = posState.bcvRate || DEFAULT_BUSINESS.defaultBcvRate;
  const taxConfig = { ...DEFAULT_TAX_CONFIG, ...(posState.taxConfig || {}) };

  useEffect(() => {
    setRateInput(String(bcvRate));
  }, [bcvRate]);

  const tableSummaries = useMemo(() => {
    const activeOrders = (posState.orders || []).filter(
      (o) => !o.paid && o.status !== 'cancelado'
    );

    const allTables = new Set([...TABLES, ...activeOrders.map((o) => o.tableNumber)]);
    return Array.from(allTables).map((mesa) => {
      const orders = activeOrders.filter((o) => o.tableNumber === mesa);
      const totalUsd = orders.reduce((s, o) => s + (Number(o.totalUsd) || 0), 0);
      const itemsCount = orders.reduce(
        (s, o) => s + o.items.reduce((acc, it) => acc + it.quantity, 0),
        0
      );

      const rawReq = posState.billRequests?.[mesa];
      const billRequestsMap =
        rawReq && typeof rawReq === 'object' && !rawReq.requestedAt ? rawReq : {};
      const hasBillReq = Object.keys(billRequestsMap).length > 0;

      const accountsMap = new Map();
      orders.forEach((ord) => {
        const accId = ord.accountId || 'principal';
        const accName = ord.accountName || ord.customerName || 'Cuenta Principal';
        const prev = accountsMap.get(accId) || {
          id: accId,
          name: accName,
          orders: [],
          totalUsd: 0,
          billReq: billRequestsMap[accId] || null,
        };
        prev.orders.push(ord);
        prev.totalUsd = Number((prev.totalUsd + (Number(ord.totalUsd) || 0)).toFixed(2));
        accountsMap.set(accId, prev);
      });

      return {
        mesa,
        orders,
        accounts: Array.from(accountsMap.values()),
        totalUsd,
        itemsCount,
        billRequestsMap,
        hasBillReq,
        isOccupied: orders.length > 0,
      };
    });
  }, [posState.orders, posState.billRequests]);

  const selectedTableData = useMemo(() => {
    if (!selectedMesa) return null;
    return tableSummaries.find((t) => t.mesa === selectedMesa) || null;
  }, [tableSummaries, selectedMesa]);

  // Ajustar cuenta seleccionada al cambiar de mesa o al cerrarse una cuenta
  useEffect(() => {
    if (!selectedTableData || !selectedTableData.isOccupied) {
      setSelectedAccountId('all');
      return;
    }
    if (selectedTableData.accounts.length === 1) {
      setSelectedAccountId(selectedTableData.accounts[0].id);
      return;
    }
    const stillExists =
      selectedAccountId === 'all' ||
      selectedTableData.accounts.some((a) => a.id === selectedAccountId);
    if (!stillExists) {
      setSelectedAccountId('all');
    }
  }, [selectedTableData, selectedAccountId]);

  const scopedOrders = useMemo(() => {
    if (!selectedTableData) return [];
    if (selectedAccountId === 'all') return selectedTableData.orders;
    return selectedTableData.orders.filter(
      (o) => (o.accountId || 'principal') === selectedAccountId
    );
  }, [selectedTableData, selectedAccountId]);

  const scopedAccount = useMemo(() => {
    if (!selectedTableData || selectedAccountId === 'all') return null;
    return selectedTableData.accounts.find((a) => a.id === selectedAccountId) || null;
  }, [selectedTableData, selectedAccountId]);

  const scopedTotalUsd = useMemo(
    () =>
      Number(
        scopedOrders.reduce((sum, o) => sum + (Number(o.totalUsd) || 0), 0).toFixed(2)
      ),
    [scopedOrders]
  );

  const scopedBillReq = useMemo(() => {
    if (!selectedTableData) return null;
    if (selectedAccountId === 'all') {
      return selectedTableData.billRequestsMap.all || null;
    }
    return selectedTableData.billRequestsMap[selectedAccountId] || null;
  }, [selectedTableData, selectedAccountId]);

  useEffect(() => {
    if (scopedBillReq?.paymentPreference) {
      setPaymentMethod(scopedBillReq.paymentPreference);
    }
  }, [scopedBillReq]);

  const basePath = import.meta.env.BASE_URL || '/';
  const normalizedBasePath = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const qrTargetUrl = `${qrBaseUrl}${normalizedBasePath}?mesa=${encodeURIComponent(
    qrMesa.trim() || '1'
  )}`;

  useEffect(() => {
    if (activeTab !== 'qr') return;
    let cancelled = false;
    QRCode.toDataURL(qrTargetUrl, {
      width: 440,
      margin: 2,
      color: { dark: '#1E4D5C', light: '#FFFFFF' },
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
  }, [activeTab, qrTargetUrl]);

  const handleSyncBcv = async () => {
    setIsSyncingBcv(true);
    try {
      const updated = await syncBcvRate();
      onNotify(`Tasa BCV sincronizada: Bs. ${formatRate(updated.bcvRate)}`);
    } catch (err) {
      onNotify(err.message || 'No se pudo consultar la API BCV');
    } finally {
      setIsSyncingBcv(false);
    }
  };

  const handleManualRate = async (e) => {
    e.preventDefault();
    const numeric = Number(String(rateInput).replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onNotify('Ingresa una tasa válida');
      return;
    }
    try {
      await updateSettings({ bcvRate: numeric });
      onNotify(`Tasa manual aplicada: Bs. ${formatRate(numeric)}`);
    } catch (err) {
      onNotify(err.message || 'Error guardando tasa');
    }
  };

  const handleToggleStock = async (dish) => {
    const currentAvailable =
      typeof posState.availabilityMap?.[dish.id] === 'boolean'
        ? posState.availabilityMap[dish.id]
        : dish.available;
    try {
      await updateSettings({
        availabilityMap: { [dish.id]: !currentAvailable },
      });
    } catch (err) {
      onNotify(err.message || 'Error actualizando disponibilidad');
    }
  };

  const handleSaveCatalogConfig = async (nextCatalogConfig) => {
    try {
      await updateSettings({ catalogConfig: nextCatalogConfig });
      onNotify('Opciones del menú actualizadas en vivo');
    } catch (err) {
      onNotify(err.message || 'Error guardando opciones');
    }
  };

  const handleSaveTaxConfig = async (patch) => {
    try {
      await updateSettings({ taxConfig: { ...taxConfig, ...patch } });
      onNotify('Configuración fiscal actualizada');
    } catch (err) {
      onNotify(err.message || 'Error guardando configuración fiscal');
    }
  };

  const handleCheckout = async () => {
    if (!selectedTableData || scopedOrders.length === 0 || isCheckingOut) return;
    setIsCheckingOut(true);
    try {
      const res = await checkoutTable(selectedTableData.mesa, {
        accountId: selectedAccountId,
        accountName: scopedAccount ? scopedAccount.name : 'Toda la mesa',
        paymentMethod,
        mixedCashUsd: Number(mixedCashUsd) || 0,
      });
      onNotify(
        scopedAccount
          ? `Cuenta de ${scopedAccount.name} (Mesa #${selectedTableData.mesa}) cobrada: ${formatUsd(
              res.sale.totalUsd
            )}`
          : `Mesa #${selectedTableData.mesa} cobrada (${formatUsd(res.sale.totalUsd)}) y liberada`
      );
      if (selectedAccountId === 'all' || selectedTableData.accounts.length <= 1) {
        setSelectedMesa(null);
      } else {
        setSelectedAccountId('all');
      }
    } catch (err) {
      onNotify(err.message || 'No se pudo registrar el cobro');
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleResetAll = async () => {
    if (!confirmingReset) {
      setConfirmingReset(true);
      return;
    }
    setConfirmingReset(false);
    try {
      await resetDemo();
      setSelectedMesa(null);
      onNotify('Datos de prueba reiniciados');
    } catch (err) {
      onNotify(err.message || 'Error reiniciando datos');
    }
  };

  const salesSummary = useMemo(() => {
    const sales = posState.closedSales || [];
    const totalUsd = sales.reduce((s, item) => s + (Number(item.totalUsd) || 0), 0);
    const totalBs = sales.reduce((s, item) => s + (Number(item.totalBs) || 0), 0);
    return {
      count: sales.length,
      totalUsd,
      totalBs,
      sales,
    };
  }, [posState.closedSales]);

  const cashierFiscal = calcFiscalBreakdown({
    amountUsd: scopedTotalUsd,
    paymentMethod,
    mixedCashUsd,
    taxConfig,
    bcvRate,
  });

  const baseUrlChoices = [
    { label: `Este equipo (${window.location.origin})`, value: window.location.origin },
    ...(posState.lanUrls || []).map((url) => ({
      label: `Red Wi-Fi local (${url})`,
      value: url,
    })),
  ];

  return (
    <div className="staff-shell">
      <header className="staff-header">
        <div className="staff-container staff-header-inner">
          <div className="staff-brand">
            <Receipt size={24} aria-hidden="true" />
            <div>
              <h1>
                Caja y Control <span translate="no">{DEFAULT_BUSINESS.name}</span>
              </h1>
              <span className="conn-indicator">
                <span className={`conn-dot ${isConnected ? 'live' : 'off'}`} />
                {isConnected ? 'Sincronizado con Mesas y Cocina' : 'Reconectando…'}
              </span>
            </div>
          </div>

          <div className="staff-toolbar">
            <button
              type="button"
              className="staff-chip active"
              onClick={handleSyncBcv}
              disabled={isSyncingBcv}
              title="Actualizar desde API BCV oficial"
            >
              <TrendingUp size={15} />
              <span>BCV: Bs. {formatRate(bcvRate)}</span>
              <RefreshCw size={13} className={isSyncingBcv ? 'spin' : ''} />
            </button>

            <button type="button" className="staff-nav-btn" onClick={() => onNavigate('/cocina')}>
              <ChefHat size={15} />
              <span>Ir a Cocina</span>
            </button>

            <button
              type="button"
              className="staff-nav-btn"
              onClick={() => onNavigate('/?mesa=4')}
            >
              <UtensilsCrossed size={15} />
              <span>Ver Menú Mesa 4</span>
            </button>
          </div>
        </div>
      </header>

      <div className="staff-container" style={{ paddingTop: 16 }}>
        <div className="cashier-tabs">
          <button
            type="button"
            className={activeTab === 'mesas' ? 'active' : ''}
            onClick={() => setActiveTab('mesas')}
          >
            Mesas ({tableSummaries.filter((t) => t.isOccupied).length} activas)
          </button>
          <button
            type="button"
            className={activeTab === 'ventas' ? 'active' : ''}
            onClick={() => setActiveTab('ventas')}
          >
            Ventas Hoy ({salesSummary.count})
          </button>
          <button
            type="button"
            className={activeTab === 'bcv' ? 'active' : ''}
            onClick={() => setActiveTab('bcv')}
          >
            Gerente / Menú y BCV
          </button>
          <button
            type="button"
            className={activeTab === 'qr' ? 'active' : ''}
            onClick={() => setActiveTab('qr')}
          >
            QR Mesas
          </button>
        </div>

        {activeTab === 'mesas' && (
          <div className="cashier-workspace">
            <div className="tables-grid">
              {tableSummaries.map((table) => {
                const stateClass = table.hasBillReq
                  ? 'bill-requested'
                  : table.isOccupied
                  ? 'occupied'
                  : 'free';
                const isSelected = selectedMesa === table.mesa;

                return (
                  <button
                    key={table.mesa}
                    type="button"
                    className={`table-tile ${stateClass} ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedMesa(table.mesa)}
                  >
                    <div className="table-tile-top">
                      <strong>Mesa #{table.mesa}</strong>
                      <span className="table-state-tag">
                        {table.hasBillReq
                          ? 'Pidió cuenta'
                          : table.isOccupied
                          ? `${table.accounts.length} ${
                              table.accounts.length === 1 ? 'cuenta' : 'cuentas'
                            }`
                          : 'Libre'}
                      </span>
                    </div>

                    {table.isOccupied ? (
                      <div className="table-tile-amounts">
                        <div className="table-usd">{formatUsd(table.totalUsd)}</div>
                        <div className="table-bs">{formatBs(table.totalUsd, bcvRate)}</div>
                        <small style={{ display: 'block', marginTop: 4 }}>
                          {table.accounts.map((a) => a.name).join(', ')}
                        </small>
                      </div>
                    ) : (
                      <div className="table-tile-free-hint">Disponible</div>
                    )}
                  </button>
                );
              })}
            </div>

            <aside className="cashier-checkout-panel">
              {!selectedTableData ? (
                <div className="empty-state">
                  <p>Selecciona una mesa para ver sus cuentas y cobrar.</p>
                </div>
              ) : !selectedTableData.isOccupied ? (
                <div className="empty-state">
                  <h3>Mesa #{selectedTableData.mesa} libre</h3>
                  <p>Aún no tiene cuentas ni comandas activas.</p>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ maxWidth: 240, margin: '0 auto' }}
                    onClick={() => onNavigate(`/?mesa=${selectedTableData.mesa}`)}
                  >
                    Abrir menú de Mesa #{selectedTableData.mesa}
                  </button>
                </div>
              ) : (
                <>
                  <div className="summary-row" style={{ marginBottom: 10 }}>
                    <div>
                      <h2 style={{ margin: 0 }}>
                        Mesa #{selectedTableData.mesa}
                        {scopedAccount ? ` · ${scopedAccount.name}` : ' · Toda la mesa'}
                      </h2>
                      <small style={{ color: 'var(--muted)' }}>
                        {scopedOrders.length} comanda(s) por cobrar
                      </small>
                    </div>
                    {(scopedBillReq || selectedTableData.hasBillReq) && (
                      <span className="bill-alert-badge">Pidió cuenta</span>
                    )}
                  </div>

                  {selectedTableData.accounts.length > 0 && (
                    <div className="cashier-account-tabs">
                      {selectedTableData.accounts.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          className={`cashier-account-pill ${
                            selectedAccountId === acc.id ? 'active' : ''
                          }`}
                          onClick={() => setSelectedAccountId(acc.id)}
                        >
                          <span>{acc.name}</span>
                          <strong>{formatUsd(acc.totalUsd)}</strong>
                          {acc.billReq && <span className="pill-alert-dot" />}
                        </button>
                      ))}
                      {selectedTableData.accounts.length > 1 && (
                        <button
                          type="button"
                          className={`cashier-account-pill ${
                            selectedAccountId === 'all' ? 'active' : ''
                          }`}
                          onClick={() => setSelectedAccountId('all')}
                        >
                          <span>Toda la mesa</span>
                          <strong>{formatUsd(selectedTableData.totalUsd)}</strong>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="summary-box" style={{ marginBottom: 12 }}>
                    {scopedOrders.map((ord) => (
                      <div
                        key={ord.id}
                        style={{ borderBottom: '1px dashed var(--border)', paddingBottom: 6 }}
                      >
                        <div className="summary-row" style={{ fontWeight: 700 }}>
                          <span>
                            Comanda #{ord.orderNumber} · {ord.accountName || ord.customerName}
                          </span>
                          <span>{formatUsd(ord.totalUsd)}</span>
                        </div>
                        {ord.items.map((it, i) => (
                          <div
                            key={i}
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
                      <span className="tabular">{formatUsd(cashierFiscal.baseUsd)}</span>
                    </div>
                    <div className="summary-row" style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                      <span>
                        IVA ({cashierFiscal.ivaRate}%
                        {cashierFiscal.pricesIncludeIva ? ' incluido' : ''})
                      </span>
                      <span className="tabular">{formatUsd(cashierFiscal.ivaUsd)}</span>
                    </div>
                    {cashierFiscal.igtfUsd > 0 && (
                      <div className="summary-row" style={{ fontSize: '0.82rem', color: 'var(--cta-hover)', fontWeight: 700 }}>
                        <span>IGTF ({cashierFiscal.igtfRate}% divisas)</span>
                        <span className="tabular">+{formatUsd(cashierFiscal.igtfUsd)}</span>
                      </div>
                    )}
                    <div className="summary-row summary-total" style={{ borderTop: 'none' }}>
                      <span>
                        {scopedAccount ? `Total ${scopedAccount.name}` : 'Total Mesa'}
                      </span>
                      <span className="tabular">
                        {formatUsd(cashierFiscal.grandTotalUsd)} /{' '}
                        {formatBs(cashierFiscal.grandTotalUsd, bcvRate)}
                      </span>
                    </div>
                  </div>

                  <div className="field-group" style={{ marginBottom: 12 }}>
                    <span className="field-label">
                      Método de pago
                      {taxConfig.isSpecialTaxpayer ? ' (IGTF 3% aplica a divisas)' : ''}
                    </span>
                    <div className="payment-grid">
                      {PAYMENT_METHODS.map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          className={`payment-chip ${paymentMethod === pm.id ? 'active' : ''}`}
                          onClick={() => setPaymentMethod(pm.id)}
                        >
                          {pm.label}
                          {taxConfig.isSpecialTaxpayer && pm.id === 'pago_movil'
                            ? ' · 0%'
                            : ''}
                        </button>
                      ))}
                    </div>

                    {paymentMethod === 'mixto' && (
                      <div className="mixed-box">
                        <label htmlFor="cashier-mixed-usd" className="field-label">
                          Recibido en efectivo USD:
                        </label>
                        <input
                          id="cashier-mixed-usd"
                          type="number"
                          min="0"
                          step="0.5"
                          className="text-input"
                          value={mixedCashUsd}
                          onChange={(e) => setMixedCashUsd(e.target.value)}
                        />
                        {cashierFiscal.remainingUsd > 0 ? (
                          <div className="summary-row">
                            <span>Falta en Pago Móvil:</span>
                            <strong className="tabular">
                              {formatUsd(cashierFiscal.remainingUsd)} ·{' '}
                              {formatBs(cashierFiscal.remainingUsd, bcvRate)}
                            </strong>
                          </div>
                        ) : (
                          <div className="summary-row">
                            <span>Vuelto en USD:</span>
                            <strong className="tabular">{formatUsd(cashierFiscal.changeUsd)}</strong>
                          </div>
                        )}
                        {cashierFiscal.igtfUsd > 0 && (
                          <small className="summary-hint tabular">
                            IGTF {cashierFiscal.igtfRate}% por divisas: +
                            {formatUsd(cashierFiscal.igtfUsd)} (cobrar{' '}
                            {formatUsd(cashierFiscal.cashWithIgtfUsd)} en divisas).
                          </small>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() =>
                        onPrintTicket({
                          mode: 'bill',
                          tableNumber: selectedTableData.mesa,
                          accountName: scopedAccount ? scopedAccount.name : 'Toda la mesa',
                          orders: scopedOrders,
                          baseUsd: cashierFiscal.baseUsd,
                          ivaUsd: cashierFiscal.ivaUsd,
                          ivaRate: cashierFiscal.ivaRate,
                          igtfUsd: cashierFiscal.igtfUsd,
                          igtfRate: cashierFiscal.igtfRate,
                          totalUsd: cashierFiscal.grandTotalUsd,
                          bcvRate,
                          paymentMethod,
                          mixedCashUsd: Number(mixedCashUsd) || 0,
                          remainingBs: cashierFiscal.remainingBs,
                        })
                      }
                    >
                      <Printer size={16} aria-hidden="true" />
                      <span>Imprimir Pre-Cuenta (No Fiscal · 80mm)</span>
                    </button>

                    <button
                      type="button"
                      className="btn-primary-cta"
                      onClick={handleCheckout}
                      disabled={isCheckingOut}
                    >
                      <CheckCircle2 size={17} />
                      <span>
                        {isCheckingOut
                          ? 'Procesando…'
                          : scopedAccount
                          ? `Cobrar cuenta de ${scopedAccount.name}`
                          : 'Registrar pago y liberar mesa'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </aside>
          </div>
        )}

        {activeTab === 'ventas' && (
          <div className="cashier-card-stack">
            <div className="kpi-grid">
              <div className="kpi-card">
                <span>Cuentas cobradas</span>
                <strong>{salesSummary.count}</strong>
              </div>
              <div className="kpi-card">
                <span>Ingresos USD</span>
                <strong>{formatUsd(salesSummary.totalUsd)}</strong>
              </div>
              <div className="kpi-card">
                <span>Equivalente en Bs</span>
                <strong>
                  Bs.{' '}
                  {new Intl.NumberFormat('es-VE', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  }).format(salesSummary.totalBs)}
                </strong>
              </div>
            </div>

            {salesSummary.sales.length === 0 ? (
              <div className="empty-state">
                <p>Todavía no hay ventas cerradas hoy.</p>
              </div>
            ) : (
              salesSummary.sales.map((sale) => (
                <div key={sale.id} className="order-history-card">
                  <div className="summary-row">
                    <strong>
                      Mesa #{sale.tableNumber}
                      {sale.accountName ? ` · Cuenta: ${sale.accountName}` : ''} · Comandas #
                      {(sale.orderNumbers || []).join(', #')}
                    </strong>
                    <small style={{ color: 'var(--muted)' }}>
                      {new Date(sale.closedAt).toLocaleTimeString('es-VE', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </small>
                  </div>
                  <div className="summary-row">
                    <span>
                      {sale.itemsCount} plato(s) · {sale.paymentMethod} (Tasa Bs.{' '}
                      {formatRate(sale.bcvRate)})
                    </span>
                    <strong>{formatUsd(sale.totalUsd)}</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'bcv' && (
          <div className="cashier-card-stack">
            <div className="mixed-box">
              <div className="summary-row">
                <div>
                  <div className="field-label">Tasa del Dólar BCV</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary)' }}>
                    Bs. {formatRate(bcvRate)}
                  </div>
                  <small style={{ color: 'var(--muted)' }}>
                    Fuente: {posState.bcvSource || 'BCV Oficial'} ·{' '}
                    {posState.bcvUpdatedAt
                      ? new Date(posState.bcvUpdatedAt).toLocaleString('es-VE')
                      : ''}
                  </small>
                </div>

                <button
                  type="button"
                  className="btn-primary-cta"
                  style={{ width: 'auto', padding: '0 16px' }}
                  onClick={handleSyncBcv}
                  disabled={isSyncingBcv}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  <span>{isSyncingBcv ? 'Sincronizando…' : 'Sincronizar API BCV'}</span>
                </button>
              </div>

              <form onSubmit={handleManualRate} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  className="text-input"
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  aria-label="Ajuste manual de tasa BCV"
                />
                <button
                  type="submit"
                  className="btn-secondary"
                  style={{ width: 'auto', padding: '0 16px', flexShrink: 0 }}
                >
                  Ajuste manual
                </button>
              </form>
              <small className="legal-notice-text">
                Usa el ajuste manual únicamente si falla la conexión, colocando siempre la tasa
                oficial publicada por el BCV. El uso de tasas paralelas está prohibido por la
                SUNDDE.
              </small>
            </div>

            <section className="cashier-panel-box" aria-label="Configuración Fiscal">
              <h3 style={{ marginTop: 0, marginBottom: 8 }}>
                Configuración Fiscal (SENIAT / SUNDDE)
              </h3>
              <div className="fiscal-toggles">
                <label className="manager-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(taxConfig.pricesIncludeIva)}
                    onChange={(e) => handleSaveTaxConfig({ pricesIncludeIva: e.target.checked })}
                  />
                  <span>Precios de la carta incluyen IVA ({taxConfig.ivaRate}%)</span>
                </label>

                <label className="manager-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(taxConfig.isSpecialTaxpayer)}
                    onChange={(e) =>
                      handleSaveTaxConfig({ isSpecialTaxpayer: e.target.checked })
                    }
                  />
                  <span>
                    Contribuyente Especial (aplicar IGTF {taxConfig.igtfRate}% a pagos en divisas)
                  </span>
                </label>
              </div>
              <p className="legal-notice-text" style={{ marginBottom: 0 }}>
                Este sistema emite comandas internas y pre-cuentas no fiscales. Recuerda exhibir
                el cartel oficial con QR de la SUNDDE en caja y emitir siempre la factura fiscal
                legal mediante tu máquina fiscal o imprenta digital autorizada.
              </p>
            </section>

            <CatalogManager
              catalogConfig={posState.catalogConfig || DEFAULT_CATALOG_CONFIG}
              onSaveCatalogConfig={handleSaveCatalogConfig}
            />

            <div className="cashier-panel-box">
              <h3 style={{ marginTop: 0 }}>Platos del Restaurante (tiempo real)</h3>
              <div className="admin-stock-grid">
                {DEFAULT_MENU_ITEMS.map((dish) => {
                  const available =
                    typeof posState.availabilityMap?.[dish.id] === 'boolean'
                      ? posState.availabilityMap[dish.id]
                      : dish.available;
                  return (
                    <div key={dish.id} className="admin-dish-row">
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{dish.name}</div>
                        <small style={{ color: 'var(--muted)' }}>
                          {dish.category} · {formatUsd(dish.priceUsd)}
                        </small>
                      </div>
                      <button
                        type="button"
                        className={`status-toggle ${available ? 'on' : 'off'}`}
                        onClick={() => handleToggleStock(dish)}
                      >
                        {available ? 'Disponible' : 'Agotado'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              className={`btn-secondary ${confirmingReset ? 'btn-danger-confirm' : ''}`}
              style={{ maxWidth: 320 }}
              onClick={handleResetAll}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>
                {confirmingReset
                  ? '¿Seguro? Pulsa de nuevo para confirmar'
                  : 'Reiniciar datos de prueba'}
              </span>
            </button>
          </div>
        )}

        {activeTab === 'qr' && (
          <div className="cashier-qr-layout">
            <div className="cashier-panel-box">
              <h3 style={{ marginTop: 0 }}>Generador de QR por Mesa</h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: 0 }}>
                Cada mesa tiene su propio QR fijo para que el pedido llegue marcado y sin confusiones.
              </p>

              <div className="field-group" style={{ marginBottom: 12 }}>
                <label htmlFor="qr-mesa-select" className="field-label">
                  Número de Mesa
                </label>
                <input
                  id="qr-mesa-select"
                  type="text"
                  className="text-input"
                  value={qrMesa}
                  onChange={(e) => setQrMesa(e.target.value)}
                />
              </div>

              <div className="field-group" style={{ marginBottom: 12 }}>
                <label htmlFor="qr-base-select" className="field-label">
                  Dirección del servidor (elige Wi-Fi local para escanear con teléfono)
                </label>
                <select
                  id="qr-base-select"
                  className="select-input"
                  value={qrBaseUrl}
                  onChange={(e) => setQrBaseUrl(e.target.value)}
                >
                  {baseUrlChoices.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => onNavigate(`/?mesa=${encodeURIComponent(qrMesa.trim() || '1')}`)}
              >
                <ExternalLink size={16} />
                <span>Probar vista de Mesa #{qrMesa || '1'}</span>
              </button>
            </div>

            <div className="qr-preview-card">
              <strong>Mesa #{qrMesa || '1'}</strong>
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Mesa ${qrMesa}`}
                  width="220"
                  height="220"
                />
              )}
              <div style={{ fontSize: '0.82rem', color: 'var(--muted)', wordBreak: 'break-all' }}>
                {qrTargetUrl}
              </div>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`qr-mesa-${qrMesa.trim() || '1'}.png`}
                  className="btn-primary-cta"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={17} />
                  <span>Descargar PNG para mesa</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { DEFAULT_BUSINESS } from '../data/menuData';
import { DEFAULT_CATALOG_CONFIG } from '../data/catalogDefaults';
import { DEFAULT_TAX_CONFIG, calcFiscalBreakdown } from '../utils/currency';

const DEMO_STORAGE_KEY = 'brisa_coral_public_demo_v1';
const DEMO_CHANNEL_NAME = 'brisa_coral_demo_bus';
const BCV_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';

let backendModePromise = null;
let demoChannel = null;
const localListeners = new Set();

function getDemoChannel() {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') {
    return null;
  }
  if (!demoChannel) {
    demoChannel = new window.BroadcastChannel(DEMO_CHANNEL_NAME);
  }
  return demoChannel;
}

function createDefaultDemoState() {
  return {
    bcvRate: DEFAULT_BUSINESS.defaultBcvRate,
    bcvUpdatedAt: new Date().toISOString(),
    bcvSource: 'BCV Oficial (Demo)',
    availabilityMap: {},
    catalogConfig: structuredClone(DEFAULT_CATALOG_CONFIG),
    taxConfig: structuredClone(DEFAULT_TAX_CONFIG),
    autoPrintKitchen: false,
    orderCounter: 100,
    tableAccounts: {},
    orders: [],
    billRequests: {},
    closedSales: [],
    lanUrls: [],
  };
}

function readDemoState() {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultDemoState();
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return {
      ...createDefaultDemoState(),
      ...parsed,
      availabilityMap:
        parsed?.availabilityMap && typeof parsed.availabilityMap === 'object'
          ? parsed.availabilityMap
          : {},
      catalogConfig:
        parsed?.catalogConfig && typeof parsed.catalogConfig === 'object'
          ? {
              empanadas: {
                ...structuredClone(DEFAULT_CATALOG_CONFIG.empanadas),
                ...(parsed.catalogConfig.empanadas || {}),
              },
              jugos: {
                ...structuredClone(DEFAULT_CATALOG_CONFIG.jugos),
                ...(parsed.catalogConfig.jugos || {}),
              },
              refrescos: {
                ...structuredClone(DEFAULT_CATALOG_CONFIG.refrescos),
                ...(parsed.catalogConfig.refrescos || {}),
              },
            }
          : structuredClone(DEFAULT_CATALOG_CONFIG),
      taxConfig:
        parsed?.taxConfig && typeof parsed.taxConfig === 'object'
          ? { ...DEFAULT_TAX_CONFIG, ...parsed.taxConfig }
          : structuredClone(DEFAULT_TAX_CONFIG),
      tableAccounts:
        parsed?.tableAccounts && typeof parsed.tableAccounts === 'object'
          ? parsed.tableAccounts
          : {},
      orders: Array.isArray(parsed?.orders) ? parsed.orders : [],
      billRequests:
        parsed?.billRequests && typeof parsed.billRequests === 'object'
          ? parsed.billRequests
          : {},
      closedSales: Array.isArray(parsed?.closedSales) ? parsed.closedSales : [],
      lanUrls: [],
    };
  } catch {
    return createDefaultDemoState();
  }
}

function writeDemoState(nextState, newOrder = null) {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Ignorar errores de cuota
  }
  const ch = getDemoChannel();
  if (ch) {
    if (newOrder) ch.postMessage({ type: 'new-order', data: newOrder });
    ch.postMessage({ type: 'state', data: nextState });
  }
  localListeners.forEach((listener) => {
    if (newOrder) listener.onNewOrder?.(newOrder);
    listener.onState?.(nextState);
  });
  return nextState;
}

async function fetchLiveBcvDemo() {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(BCV_API_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rate = Number(data?.promedio);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error('Respuesta sin tasa válida');
    }
    const current = readDemoState();
    const updated = {
      ...current,
      bcvRate: Number(rate.toFixed(2)),
      bcvUpdatedAt: data?.fechaActualizacion || new Date().toISOString(),
      bcvSource: 'BCV Oficial (API)',
    };
    return writeDemoState(updated);
  } finally {
    window.clearTimeout(timeout);
  }
}

async function detectBackendMode() {
  if (!backendModePromise) {
    backendModePromise = (async () => {
      const base = import.meta.env.BASE_URL || '/';
      // En subruta pública estática (GitHub Pages) ir directo a modo demo navegador
      if (base !== '/') return 'demo';

      try {
        const res = await fetch('/api/state', {
          headers: { Accept: 'application/json' },
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          return 'server';
        }
        return 'demo';
      } catch {
        return 'demo';
      }
    })();
  }
  return backendModePromise;
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error || `Error HTTP ${response.status}`);
  }
  return payload;
}

export async function fetchState() {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson('/api/state');
  }
  const current = readDemoState();
  // Actualizar tasa BCV en segundo plano al abrir la demo pública
  fetchLiveBcvDemo().catch(() => {});
  return current;
}

export function subscribeToEvents({ onState, onNewOrder, onConnectionChange }) {
  let closed = false;
  let cleanup = () => {};

  detectBackendMode().then((mode) => {
    if (closed) return;

    if (mode === 'server') {
      const source = new EventSource('/api/events');
      source.onopen = () => onConnectionChange?.(true);
      source.onerror = () => onConnectionChange?.(false);

      source.addEventListener('state', (event) => {
        try {
          onState?.(JSON.parse(event.data));
          onConnectionChange?.(true);
        } catch {
          // Ignorar eventos malformados
        }
      });

      source.addEventListener('new-order', (event) => {
        try {
          onNewOrder?.(JSON.parse(event.data));
        } catch {
          // Ignorar eventos malformados
        }
      });

      cleanup = () => source.close();
      return;
    }

    // Modo demo estático: sincronización instantánea entre pestañas
    onConnectionChange?.(true);
    onState?.(readDemoState());

    const listener = { onState, onNewOrder };
    localListeners.add(listener);

    const ch = getDemoChannel();
    const onChannelMsg = (event) => {
      const msg = event?.data;
      if (!msg) return;
      if (msg.type === 'state') onState?.(msg.data);
      if (msg.type === 'new-order') onNewOrder?.(msg.data);
    };
    ch?.addEventListener('message', onChannelMsg);

    const onStorage = (event) => {
      if (event.key === DEMO_STORAGE_KEY && event.newValue) {
        onState?.(readDemoState());
      }
    };
    window.addEventListener('storage', onStorage);

    cleanup = () => {
      localListeners.delete(listener);
      ch?.removeEventListener('message', onChannelMsg);
      window.removeEventListener('storage', onStorage);
    };
  });

  return () => {
    closed = true;
    cleanup();
  };
}

export async function createTableAccount(mesa, name) {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson(`/api/tables/${encodeURIComponent(mesa)}/accounts`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  }

  const clean = String(name || '').trim();
  if (!clean) throw new Error('Escribe el nombre de la cuenta.');
  const state = readDemoState();
  const list = Array.isArray(state.tableAccounts[mesa]) ? state.tableAccounts[mesa] : [];
  const existing = list.find((a) => a.name.toLowerCase() === clean.toLowerCase());
  if (existing) return { account: existing, state };

  const newAccount = {
    id: `acc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    name: clean,
    createdAt: new Date().toISOString(),
  };
  const next = writeDemoState({
    ...state,
    tableAccounts: {
      ...state.tableAccounts,
      [mesa]: [...list, newAccount],
    },
  });
  return { account: newAccount, state: next };
}

export async function createOrder(payload) {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  const tableNumber = String(payload?.tableNumber || '').trim();
  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (!tableNumber) throw new Error('Falta el número de mesa.');
  if (items.length === 0) throw new Error('La comanda no tiene platos.');

  const state = readDemoState();
  const accountName =
    String(payload?.accountName || payload?.customerName || '').trim() || 'Cuenta Principal';
  let accountId = String(payload?.accountId || '').trim();
  const existingAccounts = Array.isArray(state.tableAccounts[tableNumber])
    ? state.tableAccounts[tableNumber]
    : [];
  let nextTableAccounts = state.tableAccounts;

  if (!accountId) {
    accountId = `acc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    nextTableAccounts = {
      ...state.tableAccounts,
      [tableNumber]: [
        ...existingAccounts,
        { id: accountId, name: accountName, createdAt: new Date().toISOString() },
      ],
    };
  } else if (!existingAccounts.some((a) => a.id === accountId)) {
    nextTableAccounts = {
      ...state.tableAccounts,
      [tableNumber]: [
        ...existingAccounts,
        { id: accountId, name: accountName, createdAt: new Date().toISOString() },
      ],
    };
  }

  const sanitizedItems = items.map((item) => {
    const quantity = Math.max(1, Number(item.quantity) || 1);
    const basePriceUsd = Math.max(0, Number(item.priceUsd) || 0);
    const selectedExtras = Array.isArray(item.selectedExtras)
      ? item.selectedExtras.map((e) => ({
          id: String(e.id || ''),
          name: String(e.name || ''),
          priceUsd: Math.max(0, Number(e.priceUsd) || 0),
        }))
      : [];
    const extrasSum = selectedExtras.reduce((s, e) => s + e.priceUsd, 0);
    const unitUsd = Number((basePriceUsd + extrasSum).toFixed(2));
    return {
      id: String(item.id || ''),
      name: String(item.name || ''),
      quantity,
      unitUsd,
      lineTotalUsd: Number((unitUsd * quantity).toFixed(2)),
      selectedExtras,
      note: String(item.note || '').trim(),
    };
  });

  const totalUsd = Number(
    sanitizedItems.reduce((sum, i) => sum + i.lineTotalUsd, 0).toFixed(2)
  );
  const nextCounter = (Number(state.orderCounter) || 100) + 1;
  const nowIso = new Date().toISOString();
  const newOrder = {
    id: `ord-${Date.now()}-${nextCounter}`,
    orderNumber: nextCounter,
    tableNumber,
    accountId,
    accountName,
    customerName: accountName,
    notes: String(payload?.notes || '').trim(),
    items: sanitizedItems,
    totalUsd,
    bcvRate: state.bcvRate,
    status: 'pendiente',
    paid: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  writeDemoState(
    {
      ...state,
      orderCounter: nextCounter,
      tableAccounts: nextTableAccounts,
      orders: [newOrder, ...state.orders],
    },
    newOrder
  );
  return { order: newOrder };
}

export async function updateOrderStatus(orderId, status) {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  const state = readDemoState();
  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) throw new Error('Comanda no encontrada.');
  const updatedOrders = [...state.orders];
  updatedOrders[idx] = {
    ...updatedOrders[idx],
    status,
    updatedAt: new Date().toISOString(),
  };
  const next = writeDemoState({ ...state, orders: updatedOrders });
  return { order: updatedOrders[idx], state: next };
}

export async function requestTableBill(mesa, payload) {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson(`/api/tables/${encodeURIComponent(mesa)}/request-bill`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  const state = readDemoState();
  const accountId = String(payload?.accountId || 'all').trim() || 'all';
  const accountName =
    String(payload?.accountName || '').trim() ||
    (accountId === 'all' ? 'Toda la mesa' : 'Cuenta');
  const existing = state.billRequests?.[mesa] || {};
  const next = writeDemoState({
    ...state,
    billRequests: {
      ...state.billRequests,
      [mesa]: {
        ...existing,
        [accountId]: {
          accountId,
          accountName,
          requestedAt: new Date().toISOString(),
          paymentPreference: String(payload?.paymentPreference || 'pago_movil'),
          splitCount: Math.max(1, Number(payload?.splitCount) || 1),
        },
      },
    },
  });
  return { ok: true, state: next };
}

export async function checkoutTable(mesa, payload) {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson(`/api/tables/${encodeURIComponent(mesa)}/checkout`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  const state = readDemoState();
  const targetAccountId = String(payload?.accountId || 'all').trim() || 'all';
  const isWholeTable = targetAccountId === 'all';
  const tableOrders = state.orders.filter((o) => {
    if (o.tableNumber !== mesa || o.paid || o.status === 'cancelado') return false;
    return isWholeTable ? true : o.accountId === targetAccountId;
  });
  if (tableOrders.length === 0) {
    throw new Error('No hay comandas pendientes por cobrar.');
  }

  const orderIds = new Set(tableOrders.map((o) => o.id));
  const totalUsd = Number(tableOrders.reduce((s, o) => s + o.totalUsd, 0).toFixed(2));
  const itemsCount = tableOrders.reduce(
    (s, o) => s + o.items.reduce((acc, it) => acc + it.quantity, 0),
    0
  );
  const paymentMethod = String(payload?.paymentMethod || 'pago_movil');
  const mixedCashUsd = Math.max(0, Number(payload?.mixedCashUsd) || 0);
  const fiscal = calcFiscalBreakdown({
    amountUsd: totalUsd,
    paymentMethod,
    mixedCashUsd,
    taxConfig: state.taxConfig,
    bcvRate: state.bcvRate,
  });

  const nowIso = new Date().toISOString();
  const updatedOrders = state.orders.map((o) =>
    orderIds.has(o.id) ? { ...o, paid: true, status: 'entregado', updatedAt: nowIso } : o
  );

  const nextBillRequests = { ...state.billRequests };
  if (isWholeTable) {
    delete nextBillRequests[mesa];
  } else if (nextBillRequests[mesa]) {
    const mesaReqs = { ...nextBillRequests[mesa] };
    delete mesaReqs[targetAccountId];
    if (Object.keys(mesaReqs).length === 0) delete nextBillRequests[mesa];
    else nextBillRequests[mesa] = mesaReqs;
  }

  const nextTableAccounts = { ...state.tableAccounts };
  if (isWholeTable) {
    delete nextTableAccounts[mesa];
  } else if (Array.isArray(nextTableAccounts[mesa])) {
    const rem = nextTableAccounts[mesa].filter((a) => a.id !== targetAccountId);
    if (rem.length === 0) delete nextTableAccounts[mesa];
    else nextTableAccounts[mesa] = rem;
  }

  const saleRecord = {
    id: `sale-${Date.now()}`,
    tableNumber: mesa,
    accountId: targetAccountId,
    accountName: isWholeTable
      ? 'Toda la mesa'
      : String(payload?.accountName || tableOrders[0]?.accountName || 'Cuenta'),
    closedAt: nowIso,
    orderIds: Array.from(orderIds),
    orderNumbers: tableOrders.map((o) => o.orderNumber),
    baseUsd: fiscal.baseUsd,
    ivaUsd: fiscal.ivaUsd,
    igtfUsd: fiscal.igtfUsd,
    totalUsd: fiscal.grandTotalUsd,
    totalBs: fiscal.grandTotalBs,
    bcvRate: state.bcvRate,
    paymentMethod,
    mixedCashUsd: paymentMethod === 'mixto' ? mixedCashUsd : 0,
    remainingBs: fiscal.remainingBs,
    itemsCount,
  };

  const next = writeDemoState({
    ...state,
    orders: updatedOrders,
    tableAccounts: nextTableAccounts,
    billRequests: nextBillRequests,
    closedSales: [saleRecord, ...state.closedSales],
  });
  return { sale: saleRecord, state: next };
}

export async function updateSettings(patch) {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  const state = readDemoState();
  const nextState = { ...state };
  if (patch?.bcvRate !== undefined) {
    const parsedRate = Number(patch.bcvRate);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      throw new Error('Tasa BCV inválida.');
    }
    nextState.bcvRate = Number(parsedRate.toFixed(2));
    nextState.bcvUpdatedAt = new Date().toISOString();
    nextState.bcvSource = 'Manual (Caja)';
  }
  if (patch?.availabilityMap && typeof patch.availabilityMap === 'object') {
    nextState.availabilityMap = {
      ...state.availabilityMap,
      ...patch.availabilityMap,
    };
  }
  if (patch?.catalogConfig && typeof patch.catalogConfig === 'object') {
    nextState.catalogConfig = patch.catalogConfig;
  }
  if (patch?.taxConfig && typeof patch.taxConfig === 'object') {
    nextState.taxConfig = {
      ...DEFAULT_TAX_CONFIG,
      ...(state.taxConfig || {}),
      ...patch.taxConfig,
    };
  }
  if (typeof patch?.autoPrintKitchen === 'boolean') {
    nextState.autoPrintKitchen = patch.autoPrintKitchen;
  }
  return writeDemoState(nextState);
}

export async function syncBcvRate() {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson('/api/bcv/sync', { method: 'POST' });
  }
  return fetchLiveBcvDemo();
}

export async function resetDemo() {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return requestJson('/api/reset-demo', { method: 'POST' });
  }
  const current = readDemoState();
  return writeDemoState({
    ...createDefaultDemoState(),
    bcvRate: current.bcvRate,
    bcvUpdatedAt: current.bcvUpdatedAt,
    bcvSource: current.bcvSource,
  });
}

export function loadActiveAccountLocal(mesa) {
  if (!mesa) return null;
  try {
    const raw = window.localStorage.getItem(`brisa_coral_account_mesa_${mesa}`);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && parsed.id && parsed.name) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveActiveAccountLocal(mesa, account) {
  if (!mesa) return;
  try {
    if (!account) {
      window.localStorage.removeItem(`brisa_coral_account_mesa_${mesa}`);
      return;
    }
    window.localStorage.setItem(
      `brisa_coral_account_mesa_${mesa}`,
      JSON.stringify(account)
    );
  } catch {
    // Ignorar errores de almacenamiento privado
  }
}

export function loadCartLocal(mesa, accountId = 'default') {
  if (!mesa) return [];
  try {
    const raw = window.localStorage.getItem(`brisa_coral_cart_mesa_${mesa}_${accountId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCartLocal(mesa, accountId = 'default', cart) {
  if (!mesa) return;
  try {
    window.localStorage.setItem(
      `brisa_coral_cart_mesa_${mesa}_${accountId}`,
      JSON.stringify(cart)
    );
  } catch {
    // Ignorar errores de almacenamiento privado
  }
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CATALOG_CONFIG } from '../src/data/catalogDefaults.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const STATE_FILE = path.join(DATA_DIR, 'pos-state.json');
const BCV_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';

const DEFAULT_TAX_CONFIG = {
  pricesIncludeIva: true,
  ivaRate: 16,
  isSpecialTaxpayer: false,
  igtfRate: 3,
};

const DEFAULT_STATE = {
  bcvRate: 939.56,
  bcvUpdatedAt: new Date().toISOString(),
  bcvSource: 'BCV Oficial (Respaldo)',
  availabilityMap: {},
  catalogConfig: structuredClone(DEFAULT_CATALOG_CONFIG),
  taxConfig: structuredClone(DEFAULT_TAX_CONFIG),
  autoPrintKitchen: false,
  orderCounter: 100,
  tableAccounts: {},
  orders: [],
  billRequests: {},
  closedSales: [],
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadPersistedState() {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) {
    fs.writeFileSync(STATE_FILE, JSON.stringify(DEFAULT_STATE, null, 2), 'utf8');
    return structuredClone(DEFAULT_STATE);
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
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
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function savePersistedState(state) {
  ensureDataDir();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function getLanUrls(port = 5173) {
  const interfaces = os.networkInterfaces();
  const urls = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Body demasiado grande'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

export function createPosApiMiddleware() {
  let state = loadPersistedState();
  const sseClients = new Set();
  let lastPort = 5173;

  function buildPublicState() {
    return {
      ...state,
      lanUrls: getLanUrls(lastPort),
    };
  }

  function broadcastEvent(eventName, data) {
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const clientRes of sseClients) {
      try {
        clientRes.write(payload);
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }

  function commitState(extraEvent) {
    savePersistedState(state);
    const snapshot = buildPublicState();
    if (extraEvent) {
      broadcastEvent(extraEvent.name, extraEvent.data);
    }
    broadcastEvent('state', snapshot);
    return snapshot;
  }

  async function fetchLiveBcvRate() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(BCV_API_URL, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      const rate = Number(data?.promedio);
      if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error('Respuesta sin promedio válido');
      }
      state = {
        ...state,
        bcvRate: Number(rate.toFixed(2)),
        bcvUpdatedAt: data?.fechaActualizacion || new Date().toISOString(),
        bcvSource: 'BCV Oficial (API)',
      };
      return commitState();
    } finally {
      clearTimeout(timeout);
    }
  }

  // Sincronización inicial no bloqueante al arrancar el servidor
  fetchLiveBcvRate().catch(() => {
    // Mantiene la última tasa persistida si no hay conexión al iniciar
  });

  // Heartbeat para mantener vivas las conexiones SSE en redes Wi-Fi locales
  const heartbeat = setInterval(() => {
    for (const clientRes of sseClients) {
      try {
        clientRes.write(': ping\n\n');
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }, 25000);
  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  return async function posApiMiddleware(req, res, next) {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname;

    if (!pathname.startsWith('/api/')) {
      return next();
    }

    if (req.socket?.localPort) {
      lastPort = req.socket.localPort;
    }

    // SSE stream
    if (req.method === 'GET' && pathname === '/api/events') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }
      sseClients.add(res);
      res.write(`event: state\ndata: ${JSON.stringify(buildPublicState())}\n\n`);

      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, buildPublicState());
    }

    try {
      const accountCreateMatch = pathname.match(/^\/api\/tables\/([^/]+)\/accounts$/);
      if (req.method === 'POST' && accountCreateMatch) {
        const mesa = decodeURIComponent(accountCreateMatch[1]);
        const body = await readJsonBody(req);
        const name = String(body?.name || '').trim();
        if (!name) {
          return sendJson(res, 400, { error: 'Escribe el nombre de la cuenta.' });
        }

        const existingList = Array.isArray(state.tableAccounts?.[mesa])
          ? state.tableAccounts[mesa]
          : [];
        const existing = existingList.find(
          (acc) => acc.name.toLowerCase() === name.toLowerCase()
        );
        if (existing) {
          return sendJson(res, 200, { account: existing, state: buildPublicState() });
        }

        const newAccount = {
          id: `acc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
          name,
          createdAt: new Date().toISOString(),
        };
        state = {
          ...state,
          tableAccounts: {
            ...state.tableAccounts,
            [mesa]: [...existingList, newAccount],
          },
        };
        const snapshot = commitState();
        return sendJson(res, 201, { account: newAccount, state: snapshot });
      }

      if (req.method === 'POST' && pathname === '/api/orders') {
        const body = await readJsonBody(req);
        const tableNumber = String(body?.tableNumber || '').trim();
        const items = Array.isArray(body?.items) ? body.items : [];

        if (!tableNumber) {
          return sendJson(res, 400, { error: 'Falta el número de mesa.' });
        }
        if (items.length === 0) {
          return sendJson(res, 400, { error: 'La comanda no tiene platos.' });
        }

        const accountName =
          String(body?.accountName || body?.customerName || '').trim() || 'Cuenta Principal';
        let accountId = String(body?.accountId || '').trim();
        const existingAccounts = Array.isArray(state.tableAccounts?.[tableNumber])
          ? state.tableAccounts[tableNumber]
          : [];
        let nextTableAccounts = state.tableAccounts;

        if (!accountId) {
          const matched = existingAccounts.find(
            (a) => a.name.toLowerCase() === accountName.toLowerCase()
          );
          if (matched) {
            accountId = matched.id;
          } else {
            accountId = `acc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
            nextTableAccounts = {
              ...state.tableAccounts,
              [tableNumber]: [
                ...existingAccounts,
                { id: accountId, name: accountName, createdAt: new Date().toISOString() },
              ],
            };
          }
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
          notes: String(body?.notes || '').trim(),
          items: sanitizedItems,
          totalUsd,
          bcvRate: state.bcvRate,
          status: 'pendiente',
          paid: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        state = {
          ...state,
          orderCounter: nextCounter,
          tableAccounts: nextTableAccounts,
          orders: [newOrder, ...state.orders],
        };

        commitState({ name: 'new-order', data: newOrder });
        return sendJson(res, 201, { order: newOrder });
      }

      if (req.method === 'PATCH' && pathname.startsWith('/api/orders/')) {
        const orderId = decodeURIComponent(pathname.replace('/api/orders/', ''));
        const body = await readJsonBody(req);
        const allowed = new Set([
          'pendiente',
          'preparando',
          'listo',
          'entregado',
          'cancelado',
        ]);
        const nextStatus = String(body?.status || '').trim();
        if (!allowed.has(nextStatus)) {
          return sendJson(res, 400, { error: 'Estado de comanda inválido.' });
        }

        const idx = state.orders.findIndex((o) => o.id === orderId);
        if (idx === -1) {
          return sendJson(res, 404, { error: 'Comanda no encontrada.' });
        }

        const updatedOrders = [...state.orders];
        updatedOrders[idx] = {
          ...updatedOrders[idx],
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
        state = { ...state, orders: updatedOrders };
        const snapshot = commitState();
        return sendJson(res, 200, { order: updatedOrders[idx], state: snapshot });
      }

      const reqBillMatch = pathname.match(/^\/api\/tables\/([^/]+)\/request-bill$/);
      if (req.method === 'POST' && reqBillMatch) {
        const mesa = decodeURIComponent(reqBillMatch[1]);
        const body = await readJsonBody(req);
        const accountId = String(body?.accountId || 'all').trim() || 'all';
        const accountName =
          String(body?.accountName || '').trim() ||
          (accountId === 'all' ? 'Toda la mesa' : 'Cuenta');

        const existingMesaRequests =
          state.billRequests?.[mesa] &&
          typeof state.billRequests[mesa] === 'object' &&
          !state.billRequests[mesa].requestedAt
            ? state.billRequests[mesa]
            : {};

        state = {
          ...state,
          billRequests: {
            ...state.billRequests,
            [mesa]: {
              ...existingMesaRequests,
              [accountId]: {
                accountId,
                accountName,
                requestedAt: new Date().toISOString(),
                paymentPreference: String(body?.paymentPreference || 'pago_movil'),
                splitCount: Math.max(1, Number(body?.splitCount) || 1),
              },
            },
          },
        };
        const snapshot = commitState();
        return sendJson(res, 200, { ok: true, state: snapshot });
      }

      const checkoutMatch = pathname.match(/^\/api\/tables\/([^/]+)\/checkout$/);
      if (req.method === 'POST' && checkoutMatch) {
        const mesa = decodeURIComponent(checkoutMatch[1]);
        const body = await readJsonBody(req);
        const targetAccountId = String(body?.accountId || 'all').trim() || 'all';
        const isWholeTable = targetAccountId === 'all';

        const tableOrders = state.orders.filter((o) => {
          if (o.tableNumber !== mesa || o.paid || o.status === 'cancelado') return false;
          if (isWholeTable) return true;
          return o.accountId === targetAccountId;
        });

        if (tableOrders.length === 0) {
          return sendJson(res, 400, {
            error: isWholeTable
              ? `La Mesa #${mesa} no tiene comandas pendientes por cobrar.`
              : `Esta cuenta no tiene comandas pendientes por cobrar.`,
          });
        }

        const orderIds = new Set(tableOrders.map((o) => o.id));
        const totalUsd = Number(
          tableOrders.reduce((sum, o) => sum + o.totalUsd, 0).toFixed(2)
        );
        const itemsCount = tableOrders.reduce(
          (sum, o) => sum + o.items.reduce((acc, it) => acc + it.quantity, 0),
          0
        );
        const paymentMethod = String(body?.paymentMethod || 'pago_movil');
        const mixedCashUsd = Math.max(0, Number(body?.mixedCashUsd) || 0);
        const taxCfg = { ...DEFAULT_TAX_CONFIG, ...(state.taxConfig || {}) };
        const baseUsd = taxCfg.pricesIncludeIva
          ? Number((totalUsd / (1 + taxCfg.ivaRate / 100)).toFixed(2))
          : Number(totalUsd.toFixed(2));
        const ivaUsd = taxCfg.pricesIncludeIva
          ? Number((totalUsd - baseUsd).toFixed(2))
          : Number((baseUsd * (taxCfg.ivaRate / 100)).toFixed(2));
        const subtotalWithIvaUsd = taxCfg.pricesIncludeIva
          ? totalUsd
          : Number((baseUsd + ivaUsd).toFixed(2));
        const foreignPaidUsd =
          paymentMethod === 'pago_movil'
            ? 0
            : paymentMethod === 'mixto'
            ? Math.min(subtotalWithIvaUsd, mixedCashUsd)
            : subtotalWithIvaUsd;
        const igtfUsd =
          taxCfg.isSpecialTaxpayer && foreignPaidUsd > 0
            ? Number((foreignPaidUsd * (taxCfg.igtfRate / 100)).toFixed(2))
            : 0;
        const finalTotalUsd = Number((subtotalWithIvaUsd + igtfUsd).toFixed(2));
        const totalBs = Number((finalTotalUsd * state.bcvRate).toFixed(2));
        const remainingUsd = Math.max(
          0,
          Number((subtotalWithIvaUsd - foreignPaidUsd).toFixed(2))
        );
        const remainingBs =
          paymentMethod === 'mixto'
            ? Number((remainingUsd * state.bcvRate).toFixed(2))
            : 0;

        const nowIso = new Date().toISOString();
        const updatedOrders = state.orders.map((o) => {
          if (!orderIds.has(o.id)) return o;
          return {
            ...o,
            paid: true,
            status: o.status === 'cancelado' ? 'cancelado' : 'entregado',
            updatedAt: nowIso,
          };
        });

        const nextBillRequests = { ...state.billRequests };
        if (isWholeTable) {
          delete nextBillRequests[mesa];
        } else if (nextBillRequests[mesa]) {
          const mesaReqs = { ...nextBillRequests[mesa] };
          delete mesaReqs[targetAccountId];
          if (Object.keys(mesaReqs).length === 0) {
            delete nextBillRequests[mesa];
          } else {
            nextBillRequests[mesa] = mesaReqs;
          }
        }

        const nextTableAccounts = { ...state.tableAccounts };
        if (isWholeTable) {
          delete nextTableAccounts[mesa];
        } else if (Array.isArray(nextTableAccounts[mesa])) {
          const remainingAccs = nextTableAccounts[mesa].filter(
            (acc) => acc.id !== targetAccountId
          );
          if (remainingAccs.length === 0) {
            delete nextTableAccounts[mesa];
          } else {
            nextTableAccounts[mesa] = remainingAccs;
          }
        }

        const accountName = isWholeTable
          ? 'Toda la mesa'
          : String(body?.accountName || tableOrders[0]?.accountName || 'Cuenta');

        const saleRecord = {
          id: `sale-${Date.now()}`,
          tableNumber: mesa,
          accountId: targetAccountId,
          accountName,
          closedAt: nowIso,
          orderIds: Array.from(orderIds),
          orderNumbers: tableOrders.map((o) => o.orderNumber),
          baseUsd,
          ivaUsd,
          igtfUsd,
          totalUsd: finalTotalUsd,
          totalBs,
          bcvRate: state.bcvRate,
          paymentMethod,
          mixedCashUsd: paymentMethod === 'mixto' ? mixedCashUsd : 0,
          remainingBs,
          itemsCount,
        };

        state = {
          ...state,
          orders: updatedOrders,
          tableAccounts: nextTableAccounts,
          billRequests: nextBillRequests,
          closedSales: [saleRecord, ...state.closedSales],
        };

        const snapshot = commitState();
        return sendJson(res, 200, { sale: saleRecord, state: snapshot });
      }

      if (req.method === 'PATCH' && pathname === '/api/settings') {
        const body = await readJsonBody(req);
        const nextState = { ...state };

        if (body?.bcvRate !== undefined) {
          const parsedRate = Number(body.bcvRate);
          if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
            return sendJson(res, 400, { error: 'Tasa BCV inválida.' });
          }
          nextState.bcvRate = Number(parsedRate.toFixed(2));
          nextState.bcvUpdatedAt = new Date().toISOString();
          nextState.bcvSource = 'Manual (Caja)';
        }

        if (body?.availabilityMap && typeof body.availabilityMap === 'object') {
          nextState.availabilityMap = {
            ...state.availabilityMap,
            ...body.availabilityMap,
          };
        }

        if (body?.catalogConfig && typeof body.catalogConfig === 'object') {
          nextState.catalogConfig = body.catalogConfig;
        }

        if (body?.taxConfig && typeof body.taxConfig === 'object') {
          nextState.taxConfig = {
            ...DEFAULT_TAX_CONFIG,
            ...(state.taxConfig || {}),
            ...body.taxConfig,
          };
        }

        if (typeof body?.autoPrintKitchen === 'boolean') {
          nextState.autoPrintKitchen = body.autoPrintKitchen;
        }

        state = nextState;
        const snapshot = commitState();
        return sendJson(res, 200, snapshot);
      }

      if (req.method === 'POST' && pathname === '/api/bcv/sync') {
        try {
          const snapshot = await fetchLiveBcvRate();
          return sendJson(res, 200, snapshot);
        } catch (err) {
          return sendJson(res, 502, {
            error: 'No se pudo conectar con la API BCV en este momento.',
            detail: err?.message || 'Error de red',
          });
        }
      }

      if (req.method === 'POST' && pathname === '/api/reset-demo') {
        state = {
          ...state,
          availabilityMap: {},
          catalogConfig: structuredClone(DEFAULT_CATALOG_CONFIG),
          taxConfig: structuredClone(DEFAULT_TAX_CONFIG),
          orderCounter: 100,
          tableAccounts: {},
          orders: [],
          billRequests: {},
          closedSales: [],
        };
        const snapshot = commitState();
        return sendJson(res, 200, snapshot);
      }

      return sendJson(res, 404, { error: 'Endpoint no encontrado.' });
    } catch (err) {
      return sendJson(res, 400, { error: err?.message || 'Error procesando solicitud.' });
    }
  };
}

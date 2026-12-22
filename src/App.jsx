import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { DEFAULT_BUSINESS } from './data/menuData';
import { fetchState, subscribeToEvents } from './services/posClient';
import { QrGateScreen } from './components/QrGateScreen';
import { PhoneViewportShell } from './components/PhoneViewportShell';
import { PrintTicket } from './components/PrintTicket';
import { ClientView } from './views/ClientView';

const KitchenView = lazy(() =>
  import('./views/KitchenView').then((m) => ({ default: m.KitchenView }))
);
const CashierView = lazy(() =>
  import('./views/CashierView').then((m) => ({ default: m.CashierView }))
);

const INITIAL_POS_STATE = {
  bcvRate: DEFAULT_BUSINESS.defaultBcvRate,
  bcvUpdatedAt: new Date().toISOString(),
  bcvSource: 'BCV Oficial',
  availabilityMap: {},
  autoPrintKitchen: false,
  tableAccounts: {},
  orders: [],
  billRequests: {},
  closedSales: [],
  lanUrls: [],
};

function readRoute() {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const rawPath = window.location.pathname;
  const stripped =
    normalizedBase && rawPath.startsWith(normalizedBase)
      ? rawPath.slice(normalizedBase.length)
      : rawPath;
  const pathname = stripped.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const mesa = (params.get('mesa') || '').trim();
  const vista = (params.get('vista') || '').trim().toLowerCase();

  let view = 'gate';
  if (vista === 'cocina' || pathname === '/cocina') view = 'cocina';
  else if (vista === 'caja' || pathname === '/caja') view = 'caja';
  else if (mesa) view = 'cliente';

  return { view, mesa };
}

function resolveNavTarget(to) {
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/') return to;

  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (to === '/cocina') return `${normalizedBase}?vista=cocina`;
  if (to === '/caja') return `${normalizedBase}?vista=caja`;
  if (to.startsWith('/?')) return `${normalizedBase}${to.slice(1)}`;
  if (to === '/') return normalizedBase;
  return to;
}

export default function App() {
  const [route, setRoute] = useState(() => readRoute());
  const [posState, setPosState] = useState(INITIAL_POS_STATE);
  const [isConnected, setIsConnected] = useState(false);
  const [latestIncomingOrder, setLatestIncomingOrder] = useState(null);
  const [printTicket, setPrintTicket] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const navigate = useCallback((to) => {
    window.history.pushState({}, '', resolveNavTarget(to));
    setRoute(readRoute());
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(readRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    fetchState()
      .then((data) => {
        if (active && data) setPosState(data);
      })
      .catch(() => {
        // Reintento automático vía suscripción
      });

    const unsubscribe = subscribeToEvents({
      onState: (next) => {
        if (active && next) setPosState(next);
      },
      onNewOrder: (order) => {
        if (active && order) setLatestIncomingOrder(order);
      },
      onConnectionChange: (connected) => {
        if (active) setIsConnected(connected);
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(''), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handlePrintTicket = useCallback((ticketPayload) => {
    setPrintTicket(ticketPayload);
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

  let activeScreen = null;
  if (route.view === 'cocina') {
    activeScreen = (
      <Suspense fallback={<div className="route-loading">Cargando Cocina…</div>}>
        <KitchenView
          posState={posState}
          isConnected={isConnected}
          latestIncomingOrder={latestIncomingOrder}
          onNavigate={navigate}
          onPrintTicket={handlePrintTicket}
          onNotify={setToastMessage}
        />
      </Suspense>
    );
  } else if (route.view === 'caja') {
    activeScreen = (
      <Suspense fallback={<div className="route-loading">Cargando Caja…</div>}>
        <CashierView
          posState={posState}
          isConnected={isConnected}
          onNavigate={navigate}
          onPrintTicket={handlePrintTicket}
          onNotify={setToastMessage}
        />
      </Suspense>
    );
  } else if (route.view === 'cliente') {
    activeScreen = (
      <PhoneViewportShell mesa={route.mesa} onNavigate={navigate}>
        <ClientView
          mesa={route.mesa}
          posState={posState}
          onNavigate={navigate}
          onNotify={setToastMessage}
        />
      </PhoneViewportShell>
    );
  } else {
    activeScreen = (
      <PhoneViewportShell mesa="" onNavigate={navigate}>
        <QrGateScreen
          business={DEFAULT_BUSINESS}
          onSelectMesa={(mesa) => navigate(`/?mesa=${encodeURIComponent(mesa)}`)}
          onNavigate={navigate}
        />
      </PhoneViewportShell>
    );
  }

  return (
    <>
      <div className="screen-root">{activeScreen}</div>
      <PrintTicket ticket={printTicket} />

      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </>
  );
}

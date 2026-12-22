const STORAGE_KEY = 'brisa_coral_menu_v1';

/**
 * Capa de persistencia desacoplada.
 * Hoy lee/escribe en localStorage; en Fase 3 se reemplazará por llamadas a API / DB
 * manteniendo exactamente la misma interfaz pública.
 */
export function loadState(defaultRate) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        bcvRate: defaultRate,
        availabilityMap: {},
        orders: [],
        cart: [],
      };
    }

    const parsed = JSON.parse(raw);
    const parsedRate = Number(parsed?.bcvRate);

    return {
      bcvRate: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : defaultRate,
      availabilityMap:
        parsed?.availabilityMap && typeof parsed.availabilityMap === 'object'
          ? parsed.availabilityMap
          : {},
      orders: Array.isArray(parsed?.orders) ? parsed.orders : [],
      cart: Array.isArray(parsed?.cart) ? parsed.cart : [],
    };
  } catch {
    return {
      bcvRate: defaultRate,
      availabilityMap: {},
      orders: [],
      cart: [],
    };
  }
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar errores de cuota o modo privado para no romper la experiencia
  }
}

export function resetDemoData(defaultRate) {
  const initialState = {
    bcvRate: defaultRate,
    availabilityMap: {},
    orders: [],
    cart: [],
  };
  saveState(initialState);
  return initialState;
}

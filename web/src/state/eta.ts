import { signal } from '@preact/signals';
import { dynamicRemaining, emptyModel, learn, remaining, TripLog, type EtaModel, type TripRecord } from '../nav/eta.ts';
import { hooks } from './nav.ts';
import { settings } from './settings.ts';
import { enabled, limit } from './features.ts';

/**
 * Smart ETA en marcha: con permiso (Ajustes), apunta cómo va cada viaje y, con tres viajes o más,
 * corrige la hora de llegada que se muestra; durante el viaje, además, se adapta a cómo vas en cada
 * tipo de vía. Todo se queda en el teléfono y se puede borrar.
 */
const KEY = 'eta-modelo', TRIPS = 'eta-viajes';
/** Viajes que se guardan como mucho (además del límite de días) */
const MAX_TRIPS = 500;

function load(): EtaModel {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return m && m.v === 1 && typeof m.cells === 'object' ? m : emptyModel();
  } catch {
    return emptyModel();
  }
}
function loadTrips(): TripRecord[] {
  try {
    const l = JSON.parse(localStorage.getItem(TRIPS) ?? '[]');
    return Array.isArray(l) ? l.filter((x) => x && typeof x.t === 'number' && typeof x.real === 'number') : [];
  } catch {
    return [];
  }
}
export const etaModel = signal<EtaModel>(load());
export const etaTrips = signal<TripRecord[]>(loadTrips());
const store = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch { /* sin espacio */ }
};
const save = (m: EtaModel) => {
  etaModel.value = m;
  store(KEY, m);
};
/** Guarda un viaje y quita los que pasan del límite de días del plan (o de 500). */
export function keepTrip(r: TripRecord, now = Date.now()) {
  const days = limit('eta.history.days');
  const l = [...etaTrips.value, r].filter((x) => !Number.isFinite(days) || now - x.t <= days * 86400e3).slice(-MAX_TRIPS);
  etaTrips.value = l;
  store(TRIPS, l);
}
export function forgetTrip(t: number) {
  etaTrips.value = etaTrips.value.filter((x) => x.t !== t);
  store(TRIPS, etaTrips.value);
}
export function forgetEta() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(TRIPS);
  etaModel.value = emptyModel();
  etaTrips.value = [];
}

const on = () => settings.value.etaLearn && enabled('smart-eta');

let log: TripLog | null = null;
let check: { base: number; learned: number; personal: boolean; t: number; mode: 'car' | 'moto' } | null = null;

hooks.push({
  start(ses) {
    log = null;
    check = null;
    if (!on() || ses.sim || (ses.route.mode !== 'car' && ses.route.mode !== 'moto')) return;
    log = new TripLog(ses.route);
    // La previsión personal se calcula al salir, con lo aprendido hasta ahora: así el viaje sirve
    // para medir el error con datos que el modelo no ha visto
    const r = remaining(ses.route, 0, etaModel.value, new Date().getHours());
    check = { base: r.base, learned: r.secs, personal: r.learned, t: Date.now(), mode: ses.route.mode };
  },
  state(s) {
    log?.sample(s.d, Date.now(), s.status === 'going' && !s.estimated);
  },
  route(r) {
    log?.setRoute(r);
    // Con la ruta cambiada, la previsión del principio ya no es comparable
    check = null;
  },
  end(arrived) {
    if (log && log.moving > 300) {
      const real = log.moving;
      save(learn(etaModel.value, log, arrived && check ? { ...check, real } : undefined));
      if (arrived && check)
        keepTrip({ t: check.t, mode: check.mode, km: Math.round(log.meters / 100) / 10, base: Math.round(check.base), learned: Math.round(check.learned), real: Math.round(real), personal: check.personal, longStops: log.longStops, longStopS: Math.round(log.longStopS) });
    }
    log = null;
  },
  adjust(s, ses) {
    if (!on() || ses.sim) return s;
    const r = dynamicRemaining(ses.route, s.d, etaModel.value, new Date().getHours(), log);
    if ((!r.learned && !r.live) || r.base <= 0) return s;
    const left = Math.round(s.left * (r.secs / r.base));
    return { ...s, left, eta: Date.now() + left * 1000, learned: true };
  },
});

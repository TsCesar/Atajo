import { signal } from '@preact/signals';
import { emptyModel, learn, remaining, TripLog, type EtaModel } from '../nav/eta.ts';
import { hooks } from './nav.ts';
import { settings } from './settings.ts';

/**
 * Smart ETA en marcha: con permiso (Ajustes), apunta cómo va cada viaje y, con tres viajes o más,
 * corrige la hora de llegada que se muestra. Todo se queda en el teléfono y se puede borrar.
 */
const KEY = 'eta-modelo';
function load(): EtaModel {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return m && m.v === 1 && typeof m.cells === 'object' ? m : emptyModel();
  } catch {
    return emptyModel();
  }
}
export const etaModel = signal<EtaModel>(load());
const save = (m: EtaModel) => {
  etaModel.value = m;
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch { /* sin espacio */ }
};
export function forgetEta() {
  localStorage.removeItem(KEY);
  etaModel.value = emptyModel();
}

let log: TripLog | null = null;
let check: { base: number; learned: number } | null = null;

hooks.push({
  start(ses) {
    log = null;
    check = null;
    if (!settings.value.etaLearn || ses.sim || (ses.route.mode !== 'car' && ses.route.mode !== 'moto')) return;
    log = new TripLog(ses.route);
    const r = remaining(ses.route, 0, etaModel.value, new Date().getHours());
    check = { base: r.base, learned: r.secs };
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
    if (log && log.moving > 300) save(learn(etaModel.value, log, arrived && check ? { ...check, real: log.moving } : undefined));
    log = null;
  },
  adjust(s, ses) {
    if (!settings.value.etaLearn || ses.sim) return s;
    const r = remaining(ses.route, s.d, etaModel.value, new Date().getHours());
    if (!r.learned || r.base <= 0) return s;
    const left = Math.round(s.left * (r.secs / r.base));
    return { ...s, left, eta: Date.now() + left * 1000, learned: true };
  },
});

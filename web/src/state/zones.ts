/** Zonas de bajas emisiones de una ruta: con qué vehículo se miran, y los avisos que salen de ellas. */
import { msg } from '../i18n/index.ts';
import type { RouteHazard } from '../nav/hazards.ts';
import { crossed, judge, loadZones, zoneName, type Emitter, type LezHit, type Verdict } from '../nav/lez.ts';
import { secondsAt } from '../truck/calendar.ts';
import type { Hazard, Mode, Route } from '../types.ts';
import { settings } from './settings.ts';
import { activeTruck } from './truck.ts';
import { thereAt } from '../util/zone.ts';

/** El vehículo con el que se va, visto por lo que contamina; null a pie o en bici. */
export function emitter(mode: Mode): Emitter | null {
  if (mode === 'foot' || mode === 'bike') return null;
  if (mode === 'truck') {
    const t = activeTruck.value;
    if (!t) return null;
    const n = /^euro(\d)$/.exec(t.euro);
    return { who: t.kind === 'furgoneta' ? 'van' : t.kind === 'autocaravana' ? 'car' : 'truck', power: t.euro === 'cero' ? 'electrico' : t.fuel ?? 'diesel', euro: n ? +n[1] : null };
  }
  const s = settings.value;
  return { who: mode === 'moto' ? 'moto' : 'car', power: s.motor || (/^diesel/.test(s.fuel) ? 'diesel' : s.fuel === 'glp' ? 'gas' : 'gasolina'), euro: s.euro || null };
}

/** Apunta en cada ruta las zonas que cruza. Devuelve si ha encontrado alguna. */
export async function addZones(routes: Route[]): Promise<boolean> {
  const l = routes.filter((r) => !r.zones && emitter(r.mode));
  if (!l.length) return false;
  const f = await loadZones();
  if (!f) return false;
  for (const r of l) r.zones = crossed(r, f.zonas, new Date());
  return l.some((r) => r.zones!.length > 0);
}
export interface ZoneView { h: LezHit; v: Verdict }
/** Lo que se sabe de cada zona de la ruta a la hora a la que se llega a ella. */
export function zonesOf(r: Route, from = Date.now()): ZoneView[] {
  const e = emitter(r.mode);
  // La misma zona publicada en varios trozos sale una vez, con lo más restrictivo que diga alguno
  const l = e ? (r.zones ?? []).map((h) => ({ h, v: judge(h, e, thereAt(r.line.at(h.d).p, from + secondsAt(r, h.d) * 1000)) })) : [], rank = { no: 0, duda: 1, norma: 2, si: 3 };
  return l.filter((x) => { const same = l.filter((y) => y.h.z.cc === x.h.z.cc && y.h.z.n && y.h.z.n === x.h.z.n).sort((a, b) => rank[a.v.can] - rank[b.v.can] || a.h.d - b.h.d); return !same.length || same[0] === x; });
}
/** Avisos en marcha: solo las zonas donde no se puede entrar o no se sabe. */
export function zonesOnRoute(r: Route): RouteHazard[] {
  return zonesOf(r).filter((x) => x.v.can !== 'si' && x.h.d > 150).map(({ h, v }): RouteHazard => {
    const x: Hazard = { id: `zona:${h.z.id}`, kind: 'zone', at: r.line.at(h.d).p, label: v.can === 'no' ? msg('zonas.zona_de_bajas_emisiones_donde_tu') : msg('comun.zona_de_bajas_emisiones'), detail: [zoneName(h.z), v.can === 'no' ? v.why : msg('zonas.comprueba_si_puedes_entrar')].filter(Boolean).join('. '), src: 'oficial' };
    return { h: x, d: h.d };
  });
}

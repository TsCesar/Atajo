/**
 * Correcciones de lugares: «ha cerrado», «se ha trasladado», «el horario está mal»… Se aplican al momento en
 * el teléfono de quien las hace y, si hay servidor de la comunidad, se envían a moderación: a los demás solo
 * les llegan cuando alguien las aprueba y salen en la siguiente versión de los datos.
 */
import { msg } from '../i18n/index.ts';
import { effect, signal } from '@preact/signals';
import { getJson, request } from '../api/http.ts';
import { kvGet } from '../offline/db.ts';
import { kvSet } from '../offline/db.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { landOf } from '../search/groups.ts';
import { fold } from '../search/text.ts';
import { settings } from './settings.ts';

export type FixKind = 'cerrado' | 'trasladado' | 'horario' | 'direccion' | 'ubicacion' | 'falta' | 'acceso' | 'duplicado';
export const FIXES: { k: FixKind; label: string; ask?: string; need?: 'text' | 'at' | 'both'; icon: string }[] = [
  { k: 'cerrado', label: msg('correccion.ha_cerrado'), ask: msg('correccion.desde_cuando_o_que_hay_ahora_opcional'), icon: 'x-circle' },
  { k: 'trasladado', label: msg('correccion.se_ha_trasladado'), ask: msg('correccion.direccion_nueva_si_la_sabes'), icon: 'arrows-clockwise' },
  { k: 'horario', label: msg('correccion.el_horario_esta_mal'), ask: msg('correccion.horario_correcto_p_ej_lunes_a_viernes'), need: 'text', icon: 'clock' },
  { k: 'direccion', label: msg('correccion.la_direccion_esta_mal'), ask: msg('correccion.direccion_correcta'), need: 'text', icon: 'map-pin' },
  { k: 'ubicacion', label: msg('correccion.no_esta_en_ese_punto'), need: 'at', icon: 'crosshair-simple' },
  { k: 'acceso', label: msg('correccion.la_entrada_esta_en_otro_sitio'), ask: msg('correccion.por_donde_se_entra'), need: 'at', icon: 'sign-in' },
  { k: 'duplicado', label: msg('correccion.esta_repetido'), icon: 'copy' },
];
export interface Fix {
  id: string;
  kind: FixKind;
  place: { id: string; name: string; at: LngLat; kind?: string; icon?: string; cc?: string };
  text: string;
  at?: LngLat;
  t: number;
  /** enviado al servidor de la comunidad */
  sent?: boolean;
  estado?: 'pendiente' | 'aprobado' | 'rechazado';
}

function load(): Fix[] {
  try {
    const l = JSON.parse(localStorage.getItem('correcciones') ?? '[]');
    return Array.isArray(l) ? l.filter((x) => x && typeof x.id === 'string' && x.place?.at) : [];
  } catch {
    return [];
  }
}
export const fixes = signal<Fix[]>(typeof localStorage === 'undefined' ? [] : load());
effect(() => {
  const v = JSON.stringify(fixes.value);
  try {
    localStorage.setItem('correcciones', v);
  } catch { /* sin espacio */ }
});

const base = () => settings.value.server.trim().replace(/\/+$/, '');
export const canShare = () => !!base();
async function key(): Promise<string> {
  const k = (await kvGet<string>('install'))?.v ?? crypto.randomUUID();
  void kvSet('install', k);
  return k;
}
/** Guarda la corrección y, si hay servidor, la manda a revisar. */
export function correct(kind: FixKind, p: Place, text = '', at?: LngLat): Fix {
  const f: Fix = { id: crypto.randomUUID().replace(/-/g, '').slice(0, 14), kind, place: { id: p.id, name: p.name, at: p.at, kind: p.kind, icon: p.icon, cc: landOf(p) }, text: text.trim().slice(0, 400), at, t: Date.now() };
  fixes.value = [f, ...fixes.value.filter((x) => !(x.place.id === p.id && x.kind === kind))].slice(0, 300);
  void sendFix(f);
  return f;
}
export async function sendFix(f: Fix) {
  if (!base() || f.sent) return;
  try {
    const r = await (await request(`${base()}/lugares/avisos`, { method: 'POST', timeout: 8000, headers: { 'Content-Type': 'application/json', 'X-Atajo-Key': await key() }, body: JSON.stringify({ id: f.id, kind: f.kind, place: { id: f.place.id, name: f.place.name, lng: f.place.at[0], lat: f.place.at[1], cc: f.place.cc }, text: f.text, ...(f.at ? { lng: f.at[0], lat: f.at[1] } : {}) }) })).json();
    fixes.value = fixes.value.map((x) => (x.id === f.id ? { ...x, sent: true, estado: r.estado } : x));
  } catch { /* sin red o servidor apagado: queda en el teléfono y se reintenta al abrir la lista */ }
}
/** Pone al día el estado de lo enviado y reintenta lo que no salió. */
export async function syncFixes() {
  if (!base()) return;
  for (const f of fixes.value) {
    if (!f.sent) await sendFix(f);
    else if (f.estado === 'pendiente') {
      const r = await getJson<{ estado: Fix['estado'] }>(`${base()}/lugares/avisos/${f.id}`, { timeout: 8000, headers: { 'X-Atajo-Key': await key() } }).catch(() => null);
      if (r?.estado) fixes.value = fixes.value.map((x) => (x.id === f.id ? { ...x, estado: r.estado } : x));
    }
  }
}
export const removeFix = (id: string) => (fixes.value = fixes.value.filter((f) => f.id !== id));

/** Lo que ha corregido esta persona de un sitio. */
export const fixesOf = (p: Place) => fixes.value.filter((f) => f.kind !== 'falta' && (f.place.id === p.id || (dist(f.place.at, p.at) < 60 && fold(f.place.name) === fold(p.name))));
/** Aplica las correcciones propias a una ficha. */
export function applyMine(p: Place): Place {
  if (!fixes.value.length) return p;
  let out = p;
  for (const f of fixesOf(p)) {
    if (f.kind === 'ubicacion' && f.at) out = { ...out, at: f.at };
    if (f.kind === 'direccion' && f.text) out = { ...out, address: f.text };
    if (f.kind === 'cerrado' && out.live) out = { ...out, live: { ...out.live, state: 'cerrado' } };
  }
  return out;
}
/** Sitios que faltaban y ha añadido esta persona: salen en sus búsquedas. */
export const myPlaces = (text: string): Place[] => {
  const w = fold(text);
  return fixes.value.filter((f) => f.kind === 'falta' && f.at && fold(f.place.name).includes(w)).map((f) => ({ id: `mio:${f.id}`, name: f.place.name, kind: f.place.kind || 'Añadido por ti', icon: f.place.icon || 'marker', at: f.at!, address: f.text || undefined, tags: {} }));
};

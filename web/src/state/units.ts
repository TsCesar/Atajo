/**
 * Kilómetros o millas: lo que digan las señales del país por el que se va, o lo elegido en Ajustes. No depende del idioma: quien va de León a Bristol
 * con Atajo en español tiene que leer «30» donde la señal pone 30.
 */
import { effect, signal } from '@preact/signals';
import { countryAt } from '../api/world.ts';
import { miles } from '../i18n/units.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { onFix } from './location.ts';
import { settings } from './settings.ts';

/** Con señales en millas por hora. Para lo de cerca, yardas en el Reino Unido y sus islas y pies en América. */
const YARDS = 'GB GG JE IM FK SH', FEET = 'US PR VI GU MP AS BS BZ KY AG DM GD KN LC VC VG AI MS TC LR FM MH PW WS';
const of = (cc: string): 'ft' | 'yd' | '' => (cc && YARDS.includes(cc) ? 'yd' : cc && FEET.includes(cc) ? 'ft' : '');
const region = () => { try { const l = typeof navigator === 'undefined' ? '' : navigator.languages?.[0] ?? navigator.language; return /-([A-Z]{2})\b/.exec(l)?.[1] ?? new Intl.Locale(l).maximize().region ?? ''; } catch { return ''; } };
const kept = () => { try { return localStorage.getItem('pais') ?? ''; } catch { return ''; } };

/** El país donde se está; hasta que hay posición, el de la última vez o, si nunca la hubo, el de la región del teléfono. */
export const land = signal(kept() || region());
let from: LngLat | null = null;
onFix((f) => {
  const at: LngLat = [f.lng, f.lat];
  if (from && dist(from, at) < 2000) return;
  from = at;
  const cc = countryAt(at); // en el mar, ninguno: se queda el de antes
  if (!cc || cc === land.peek()) return;
  land.value = cc;
  try { localStorage.setItem('pais', cc); } catch { /* sin espacio: solo es para el próximo arranque */ }
});

effect(() => { const u = settings.value.units; miles.value = u === 'km' ? '' : u === 'mi' ? of(land.value) || 'ft' : of(land.value); });

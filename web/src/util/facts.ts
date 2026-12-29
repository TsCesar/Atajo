/**
 * Lo que se sabe de un sitio, sacado de sus etiquetas de OpenStreetMap. Lo que no está etiquetado no se
 * dice ni se adivina: en los cargadores, además, se dice expresamente lo que no se sabe (si están libres).
 * Sin dependencias, para poder probarlo aparte.
 */
import { dec } from '../i18n/index.ts';

export interface Fact {
  /** icono (de los de la app) */
  icon: string;
  title: string;
  sub?: string;
}

export type Connector = '' | 'type2' | 'ccs' | 'chademo' | 'tesla' | 'schuko';

export const CONNECTORS: { id: Connector; label: string }[] = [
  { id: '', label: 'No lo sé o no tengo coche eléctrico' },
  { id: 'type2', label: 'Tipo 2 (Mennekes)' },
  { id: 'ccs', label: 'CCS (Combo 2)' },
  { id: 'chademo', label: 'CHAdeMO' },
  { id: 'tesla', label: 'Tesla' },
  { id: 'schuko', label: 'Enchufe doméstico (Schuko)' },
];

/** Etiqueta socket:* de OpenStreetMap → conector y nombre */
const SOCKETS: Record<string, [Connector | 'other', string]> = {
  type2: ['type2', 'Tipo 2'], type2_cable: ['type2', 'Tipo 2 con cable'], type2_combo: ['ccs', 'CCS (Combo 2)'], chademo: ['chademo', 'CHAdeMO'],
  tesla_supercharger: ['tesla', 'Tesla'], tesla_supercharger_ccs: ['ccs', 'Tesla con CCS'], tesla_destination: ['tesla', 'Tesla (destino)'],
  schuko: ['schuko', 'Schuko'], type1: ['other', 'Tipo 1'], type1_combo: ['other', 'CCS (Combo 1)'], cee_blue: ['other', 'CEE azul'], cee_red_16a: ['other', 'CEE rojo'],
  cee_red_32a: ['other', 'CEE rojo'], type3c: ['other', 'Tipo 3C'], type3a: ['other', 'Tipo 3A'],
};

export interface Socket { key: string; kind: Connector | 'other'; name: string; count: number | null; kw: number | null }

/** «50 kW», «22kW», «3,7 kW», «11000 W», «50 kW;22 kW» → kW (la mayor), o null */
export function power(v?: string): number | null {
  if (!v) return null;
  let best: number | null = null;
  for (const part of v.split(';')) {
    const m = /([\d]+(?:[.,]\d+)?)\s*(kw|w|kva)?\b/i.exec(part.trim());
    if (!m) continue;
    let n = parseFloat(m[1].replace(',', '.'));
    const u = (m[2] ?? 'kw').toLowerCase();
    if (u === 'w') n /= 1000;
    if (Number.isFinite(n) && n > 0 && n < 2000) best = Math.max(best ?? 0, Math.round(n * 10) / 10);
  }
  return best;
}

/** Conectores de un cargador; vacío si no están etiquetados. */
export function sockets(t: Record<string, string>): Socket[] {
  const out: Socket[] = [];
  for (const [k, v] of Object.entries(t)) {
    const m = /^socket:([a-z0-9_]+)$/.exec(k);
    if (!m || v === 'no' || v === '0') continue;
    const [kind, name] = SOCKETS[m[1]] ?? ['other', m[1].replace(/_/g, ' ')];
    const n = parseInt(v, 10);
    out.push({ key: m[1], kind, name, count: Number.isFinite(n) && n > 0 ? n : null, kw: power(t[`socket:${m[1]}:output`]) });
  }
  return out.sort((a, b) => (b.kw ?? 0) - (a.kw ?? 0) || a.name.localeCompare(b.name));
}

/** ¿Tiene el conector del coche? true, false o null si no se sabe (no hay conectores etiquetados). */
export function compatible(t: Record<string, string>, c: Connector): boolean | null {
  if (!c) return null;
  const s = sockets(t);
  if (!s.length) return null;
  return s.some((x) => x.kind === c);
}

export const maxPower = (t: Record<string, string>): number | null => {
  const s = sockets(t).map((x) => x.kw).filter((x): x is number => x !== null);
  return s.length ? Math.max(...s) : power(t['charging_station:output'] ?? t.output);
};

const yes = (v?: string) => v === 'yes' || v === 'designated';
const fmtKw = (n: number) => `${dec(n, 2)} kW`;

/** Datos comprobables para la ficha. `connector`: el del coche del usuario, para decir si sirve. */
export function facts(t: Record<string, string>, connector: Connector = ''): Fact[] {
  const out: Fact[] = [];
  const who = t.operator ?? t.brand ?? t.network;
  const charger = t.amenity === 'charging_station';
  if (charger) {
    const s = sockets(t);
    if (s.length)
      out.push({ icon: 'charging-station', title: s.map((x) => `${x.name}${x.count ? ` ×${x.count}` : ''}${x.kw ? `, ${fmtKw(x.kw)}` : ''}`).join(' · '), sub: 'Conectores según OpenStreetMap' });
    else out.push({ icon: 'charging-station', title: 'Conectores sin datos', sub: 'OpenStreetMap no dice qué conectores tiene' });
    const c = compatible(t, connector);
    if (connector) out.push({ icon: c ? 'check' : 'info', title: c === true ? 'Tiene el conector de tu coche' : c === false ? 'No consta el conector de tu coche' : 'No se sabe si tiene el conector de tu coche' });
    if (t.capacity) out.push({ icon: 'info', title: `${t.capacity} ${t.capacity === '1' ? 'punto de carga' : 'puntos de carga'}` });
    if (t.fee === 'no') out.push({ icon: 'ticket', title: 'Gratis', sub: 'Según OpenStreetMap' });
    else if (t.charge || t.fee === 'yes') out.push({ icon: 'ticket', title: t.charge ? `Precio: ${t.charge}` : 'De pago', sub: t.charge ? 'Según OpenStreetMap: puede no estar al día' : 'El precio no consta' });
    if (t.authentication) out.push({ icon: 'info', title: `Acceso: ${t.authentication.split(';').map((a) => ({ app: 'app', membership_card: 'tarjeta de socio', nfc: 'NFC', none: 'libre', phone_call: 'llamada', short_message: 'SMS' })[a] ?? a).join(', ')}` });
    out.push({ icon: 'info', title: 'Si está libre ahora: no se sabe', sub: 'Ninguna fuente abierta integrada da la ocupación en tiempo real' });
  }
  if (t['heritage:operator'] === 'whc' || t.heritage === '1') out.push({ icon: 'star', title: 'Patrimonio Mundial (UNESCO)', sub: 'Según OpenStreetMap' });
  else if (t['ref:bic'] || t.heritage === '2') out.push({ icon: 'star', title: 'Bien de Interés Cultural', sub: 'Según OpenStreetMap' });
  if (who) out.push({ icon: 'briefcase', title: who, sub: t.operator ? 'Operador' : t.brand ? 'Marca' : 'Red' });
  if (t.amenity === 'fuel') {
    const f = Object.entries({ 'fuel:diesel': 'Gasóleo', 'fuel:octane_95': 'Gasolina 95', 'fuel:octane_98': 'Gasolina 98', 'fuel:lpg': 'GLP', 'fuel:cng': 'GNC', 'fuel:adblue': 'AdBlue', 'fuel:e85': 'E85', 'fuel:hgv_diesel': 'Gasóleo camiones' })
      .filter(([k]) => t[k] === 'yes').map(([, v]) => v);
    if (f.length) out.push({ icon: 'gas-pump', title: f.join(', '), sub: 'Combustibles según OpenStreetMap' });
    if (t.self_service === 'yes') out.push({ icon: 'info', title: 'Autoservicio' });
    if (t.compressed_air === 'yes') out.push({ icon: 'info', title: 'Aire para las ruedas' });
  }
  if (t.amenity === 'parking') {
    if (t.fee === 'no') out.push({ icon: 'ticket', title: 'Gratis' });
    else if (t.fee === 'yes') out.push({ icon: 'ticket', title: t.charge ? `De pago: ${t.charge}` : 'De pago' });
    if (t.capacity) out.push({ icon: 'car', title: `${t.capacity} plazas${t['capacity:disabled'] && t['capacity:disabled'] !== 'no' ? `, ${t['capacity:disabled'] === 'yes' ? 'con' : t['capacity:disabled']} para personas con movilidad reducida` : ''}` });
    const kind = ({ underground: 'Subterráneo', 'multi-storey': 'De varias plantas', surface: 'En superficie', rooftop: 'En azotea' } as Record<string, string>)[t.parking ?? ''];
    if (kind) out.push({ icon: 'info', title: kind });
    if (t.maxheight) out.push({ icon: 'info', title: `Altura máxima ${/^[\d.]+$/.test(t.maxheight) ? dec(+t.maxheight, 2) : t.maxheight} m` });
    if (t.maxstay) out.push({ icon: 'clock', title: `Estancia máxima: ${t.maxstay}` });
    if (t.supervised === 'yes') out.push({ icon: 'shield-check', title: 'Vigilado' });
  }
  if (t.tourism && /^(hotel|motel|guest_house|hostel)$/.test(t.tourism)) {
    if (t.stars) out.push({ icon: 'star', title: `${t.stars.replace(/S$/, '')} ${t.stars === '1' ? 'estrella' : 'estrellas'}` });
    if (t.rooms) out.push({ icon: 'bed', title: `${t.rooms} habitaciones` });
  }
  const svc = [t.toilets === 'yes' && 'aseos', t.shop && t.shop !== 'no' && t.amenity === 'fuel' && 'tienda', t.restaurant === 'yes' && 'restaurante', t.car_wash === 'yes' && 'lavado'].filter(Boolean);
  if (svc.length) out.push({ icon: 'check', title: `También: ${svc.join(', ')}` });
  if (t.wheelchair === 'yes') out.push({ icon: 'wheelchair', title: 'Accesible en silla de ruedas' });
  else if (t.wheelchair === 'limited') out.push({ icon: 'wheelchair', title: 'Accesibilidad limitada en silla de ruedas' });
  else if (t.wheelchair === 'no') out.push({ icon: 'wheelchair', title: 'No accesible en silla de ruedas' });
  if (yes(t['toilets:wheelchair'])) out.push({ icon: 'wheelchair', title: 'Aseo adaptado' });
  const pay = [yes(t['payment:cash']) && 'efectivo', (yes(t['payment:credit_cards']) || yes(t['payment:cards']) || yes(t['payment:debit_cards'])) && 'tarjeta', yes(t['payment:contactless']) && 'sin contacto', yes(t['payment:app']) && 'app'].filter(Boolean);
  if (pay.length) out.push({ icon: 'ticket', title: `Pago: ${pay.join(', ')}` });
  return out;
}

// --- filtros de búsqueda ---------------------------------------------------------------------------------

export interface Filters {
  /** solo abiertos ahora (los de horario desconocido no se cuentan como abiertos) */
  open: boolean;
  /** con `open`, también los que no dicen su horario */
  unsure: boolean;
  /** solo los que constan como abiertos las 24 horas */
  allday: boolean;
  /** lo que tiene que ofrecer, según su ficha: para llevar, a domicilio, terraza, wifi, perros */
  offers: Offer[];
  /** solo accesibles en silla de ruedas (etiquetados) */
  access: boolean;
  /** km como mucho (0 = sin límite) */
  maxKm: number;
  /** precio máximo del combustible elegido (0 = sin límite) */
  maxPrice: number;
  /** minutos de desvío como mucho, en ruta (0 = sin límite) */
  maxDetour: number;
  /** llegar antes de esta hora, en ruta (milisegundos de época; 0 = sin límite) */
  before: number;
  /** solo los que tengan el conector del coche (cargadores) */
  connector: boolean;
  /** potencia mínima en kW (cargadores; 0 = cualquiera) */
  minKw: number;
  /** servicios que tiene que tener (gasolineras y áreas): aseos, tienda, restaurante, recarga */
  services: ('wc' | 'shop' | 'food' | 'charge')[];
  /** atiende urgencias o abre las 24 horas, según su ficha o su propio nombre */
  urgent: boolean;
  /** alojamientos sencillos: hostales, pensiones, albergues y hoteles de una o dos estrellas. No hay precios abiertos */
  simple: boolean;
}

export type Offer = 'takeaway' | 'delivery' | 'terrace' | 'wifi' | 'dogs';
export const OFFERS: { id: Offer; label: string; has: (t: Record<string, string>) => boolean }[] = [
  { id: 'takeaway', label: 'Comida para llevar', has: (t) => /^(yes|only)$/.test(t.takeaway ?? '') },
  { id: 'delivery', label: 'Reparto a domicilio', has: (t) => /^(yes|only)$/.test(t.delivery ?? '') },
  { id: 'terrace', label: 'Terraza', has: (t) => !!t.outdoor_seating && t.outdoor_seating !== 'no' },
  { id: 'wifi', label: 'Wifi', has: (t) => /^(yes|wlan|wifi)$/.test(t.internet_access ?? '') },
  { id: 'dogs', label: 'Admite perros', has: (t) => /^(yes|leashed|outside)$/.test(t.dog ?? '') },
];
/** «24/7» en la etiqueta de horario: abre siempre. */
export const allDay = (t: Record<string, string>) => /^\s*(24\/7|Mo-Su(,PH)? 00:00-24:00|00:00-24:00)\s*(;|$)/i.test(t.opening_hours ?? '');

export const noFilters = (): Filters => ({ open: false, unsure: false, allday: false, offers: [], access: false, maxKm: 0, maxPrice: 0, maxDetour: 0, before: 0, connector: false, minKw: 0, services: [], urgent: false, simple: false });
export const filterCount = (f: Filters) =>
  +f.open + +f.allday + f.offers.length + +f.access + +(f.maxKm > 0) + +(f.maxPrice > 0) + +(f.maxDetour > 0) + +(f.before > 0) + +f.connector + +(f.minKw > 0) + f.services.length + +f.urgent + +f.simple;

/** Lo que hace falta saber de cada resultado para filtrarlo (lo calcula quien llama). */
/** Dice que atiende urgencias: su etiqueta, su horario o el nombre con el que se anuncia. */
export const urgent = (t: Record<string, string>, name = '') => t.emergency === 'yes' || allDay(t) || /\burg[eè]n|\bemergenc|\b24 ?(?:h\b|hs\b|hrs?\b|horas|hours|heures|ore|stunden)|\b24\/7|\bnotdienst|\bnotfall|\bhospital veterinari/i.test(name);
/** Un alojamiento de los sencillos, por su tipo, sus estrellas o su nombre. */
export const simple = (t: Record<string, string>, name = '') => /^(?:hostel|guest_house|motel)$/.test(t.tourism ?? '') || /hostel|guest_house|motel|bed_and_breakfast/.test(t['atajo:cat'] ?? '') || /^[12](?:\D|$)/.test(t.stars ?? '') || /\bhostal|\bpensi[oó]n?\b|\balbergue|\bhostel|\bmotel|\bfonda\b|\bposada\b|\bbudget\b|\bb&b\b|\bostello|\bauberge de jeunesse|\bjugendherberge/i.test(name);

export interface Facets {
  tags: Record<string, string>;
  name?: string;
  /** abierto ahora: true, false o null si no hay horario */
  open: boolean | null;
  /** metros desde donde estás o por delante en la ruta */
  meters: number;
  price?: number;
  /** segundos de desvío estimados, en ruta */
  detour?: number;
  /** cuándo se llegaría, en ruta (milisegundos de época) */
  arrive?: number;
}

const has = (t: Record<string, string>, s: Filters['services'][number]): boolean | null => {
  const v = { wc: t.toilets, shop: t.shop, food: t.restaurant ?? t.fast_food, charge: t['fuel:electricity'] ?? (t.amenity === 'charging_station' ? 'yes' : undefined) }[s];
  return v === undefined ? null : v !== 'no';
};

/**
 * ¿Pasa el filtro? Lo desconocido no pasa cuando se pide expresamente (abierto, accesible, conector,
 * servicios): mejor no enseñar un sitio que no cumple que prometer lo que no se sabe.
 */
export function passes(x: Facets, f: Filters, connector: Connector): boolean {
  if (f.open && x.open !== true && !(f.unsure && x.open === null)) return false;
  if (f.allday && !allDay(x.tags)) return false;
  for (const o of f.offers) if (!OFFERS.find((y) => y.id === o)!.has(x.tags)) return false;
  if (f.access && x.tags.wheelchair !== 'yes') return false;
  if (f.maxKm > 0 && x.meters > f.maxKm * 1000) return false;
  if (f.maxPrice > 0 && (x.price === undefined || x.price > f.maxPrice)) return false;
  if (f.maxDetour > 0 && (x.detour === undefined || x.detour > f.maxDetour * 60)) return false;
  if (f.before > 0 && (x.arrive === undefined || x.arrive > f.before)) return false;
  if (f.connector && compatible(x.tags, connector) !== true) return false;
  if (f.minKw > 0 && (maxPower(x.tags) ?? 0) < f.minKw) return false;
  for (const s of f.services) if (has(x.tags, s) !== true) return false;
  if (f.urgent && !urgent(x.tags, x.name)) return false;
  if (f.simple && !simple(x.tags, x.name)) return false;
  return true;
}

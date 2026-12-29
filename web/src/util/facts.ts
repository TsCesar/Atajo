/**
 * Lo que se sabe de un sitio, sacado de sus etiquetas de OpenStreetMap. Lo que no está etiquetado no se
 * dice ni se adivina: en los cargadores, además, se dice expresamente lo que no se sabe (si están libres).
 * Sin dependencias, para poder probarlo aparte.
 */
import { dec, msg } from '../i18n/index.ts';

export interface Fact {
  /** icono (de los de la app) */
  icon: string;
  title: string;
  sub?: string;
}

export type Connector = '' | 'type2' | 'ccs' | 'chademo' | 'tesla' | 'schuko';

export const CONNECTORS: { id: Connector; label: string }[] = [
  { id: '', label: msg('ficha.no_lo_se_o_no_tengo_coche_electrico') },
  { id: 'type2', label: msg('ficha.tipo_2_mennekes') },
  { id: 'ccs', label: 'CCS (Combo 2)' },
  { id: 'chademo', label: 'CHAdeMO' },
  { id: 'tesla', label: msg('ficha.tesla') },
  { id: 'schuko', label: msg('ficha.enchufe_domestico_schuko') },
];

/** Etiqueta socket:* de OpenStreetMap → conector y nombre */
const SOCKETS: Record<string, [Connector | 'other', string]> = {
  type2: ['type2', msg('ficha.tipo_2')], type2_cable: ['type2', msg('ficha.tipo_2_con_cable')], type2_combo: ['ccs', 'CCS (Combo 2)'], chademo: ['chademo', 'CHAdeMO'],
  tesla_supercharger: ['tesla', msg('ficha.tesla')], tesla_supercharger_ccs: ['ccs', msg('ficha.tesla_con_ccs')], tesla_destination: ['tesla', msg('ficha.tesla_destino')],
  schuko: ['schuko', msg('ficha.schuko')], type1: ['other', msg('ficha.tipo_1')], type1_combo: ['other', 'CCS (Combo 1)'], cee_blue: ['other', msg('ficha.cee_azul')], cee_red_16a: ['other', msg('ficha.cee_rojo')],
  cee_red_32a: ['other', msg('ficha.cee_rojo')], type3c: ['other', msg('ficha.tipo_3c')], type3a: ['other', msg('ficha.tipo_3a')],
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
      out.push({ icon: 'charging-station', title: s.map((x) => `${x.name}${x.count ? ` ×${x.count}` : ''}${x.kw ? `, ${fmtKw(x.kw)}` : ''}`).join(' · '), sub: msg('ficha.conectores_segun_openstreetmap') });
    else out.push({ icon: 'charging-station', title: msg('ficha.conectores_sin_datos'), sub: msg('ficha.openstreetmap_no_dice_que_conectores') });
    const c = compatible(t, connector);
    if (connector) out.push({ icon: c ? 'check' : 'info', title: c === true ? msg('ficha.tiene_el_conector_de_tu_coche') : c === false ? msg('ficha.no_consta_el_conector_de_tu_coche') : msg('ficha.no_se_sabe_si_tiene_el_conector_de_tu') });
    if (t.capacity) out.push({ icon: 'info', title: msg('ficha.punto_de_carga', { n: t.capacity, uno: t.capacity === '1' }) });
    if (t.fee === 'no') out.push({ icon: 'ticket', title: msg('ficha.gratis'), sub: msg('ficha.segun_openstreetmap') });
    else if (t.charge || t.fee === 'yes') out.push({ icon: 'ticket', title: t.charge ? msg('ficha.precio', { precio: t.charge }) : msg('ficha.de_pago'), sub: t.charge ? msg('ficha.segun_openstreetmap_puede_no_estar_al') : msg('ficha.el_precio_no_consta') });
    if (t.authentication) out.push({ icon: 'info', title: msg('ficha.acceso', { quien: t.authentication.split(';').map((a) => ({ app: 'app', membership_card: msg('ficha.tarjeta_de_socio'), nfc: 'NFC', none: 'libre', phone_call: 'llamada', short_message: 'SMS' })[a] ?? a).join(', ') }) });
    out.push({ icon: 'info', title: msg('ficha.si_esta_libre_ahora_no_se_sabe'), sub: msg('ficha.ninguna_fuente_abierta_integrada_da_la') });
  }
  if (t['heritage:operator'] === 'whc' || t.heritage === '1') out.push({ icon: 'star', title: msg('comun.patrimonio_mundial_unesco'), sub: msg('ficha.segun_openstreetmap') });
  else if (t['ref:bic'] || t.heritage === '2') out.push({ icon: 'star', title: msg('comun.bien_de_interes_cultural'), sub: msg('ficha.segun_openstreetmap') });
  if (who) out.push({ icon: 'briefcase', title: who, sub: t.operator ? msg('ficha.operador') : t.brand ? msg('ficha.marca') : msg('ficha.red') });
  if (t.amenity === 'fuel') {
    const f = Object.entries({ 'fuel:diesel': msg('ficha.gasoleo'), 'fuel:octane_95': msg('ficha.gasolina_95'), 'fuel:octane_98': msg('ficha.gasolina_98'), 'fuel:lpg': msg('ficha.glp'), 'fuel:cng': msg('ficha.gnc'), 'fuel:adblue': 'AdBlue', 'fuel:e85': 'E85', 'fuel:hgv_diesel': msg('ficha.gasoleo_camiones') })
      .filter(([k]) => t[k] === 'yes').map(([, v]) => v);
    if (f.length) out.push({ icon: 'gas-pump', title: f.join(', '), sub: msg('ficha.combustibles_segun_openstreetmap') });
    if (t.self_service === 'yes') out.push({ icon: 'info', title: msg('ficha.autoservicio') });
    if (t.compressed_air === 'yes') out.push({ icon: 'info', title: msg('ficha.aire_para_las_ruedas') });
  }
  if (t.amenity === 'parking') {
    if (t.fee === 'no') out.push({ icon: 'ticket', title: msg('ficha.gratis') });
    else if (t.fee === 'yes') out.push({ icon: 'ticket', title: t.charge ? msg('ficha.de_pago_2', { precio: t.charge }) : msg('ficha.de_pago') });
    if (t.capacity) out.push({ icon: 'car', title: [msg('ficha.plazas', { n: t.capacity }), t['capacity:disabled'] && t['capacity:disabled'] !== 'no' && (t['capacity:disabled'] === 'yes' ? msg('ficha.plazas_adaptadas') : msg('ficha.plazas_adaptadas_n', { n: t['capacity:disabled'] }))].filter(Boolean).join(', ') });
    const kind = ({ underground: msg('ficha.subterraneo'), 'multi-storey': msg('ficha.de_varias_plantas'), surface: msg('ficha.en_superficie'), rooftop: msg('ficha.en_azotea') } as Record<string, string>)[t.parking ?? ''];
    if (kind) out.push({ icon: 'info', title: kind });
    if (t.maxheight) out.push({ icon: 'info', title: msg('ficha.altura_maxima_m', { valor: /^[\d.]+$/.test(t.maxheight) ? dec(+t.maxheight, 2) : t.maxheight }) });
    if (t.maxstay) out.push({ icon: 'clock', title: msg('ficha.estancia_maxima', { dur: t.maxstay }) });
    if (t.supervised === 'yes') out.push({ icon: 'shield-check', title: msg('ficha.vigilado') });
  }
  if (t.tourism && /^(hotel|motel|guest_house|hostel)$/.test(t.tourism)) {
    if (t.stars) out.push({ icon: 'star', title: msg('ficha.estrella', { n: t.stars.replace(/S$/, ''), uno: t.stars === '1' }) });
    if (t.rooms) out.push({ icon: 'bed', title: /^\d+$/.test(t.rooms) ? msg('ficha.habitaciones', { n: +t.rooms }) : t.rooms });
  }
  const svc = [t.toilets === 'yes' && msg('ficha.aseos'), t.shop && t.shop !== 'no' && t.amenity === 'fuel' && msg('ficha.tienda'), t.restaurant === 'yes' && msg('ficha.restaurante'), t.car_wash === 'yes' && msg('ficha.lavado')].filter(Boolean);
  if (svc.length) out.push({ icon: 'check', title: msg('ficha.tambien', { servicios: svc.join(', ') }) });
  if (t.wheelchair === 'yes') out.push({ icon: 'wheelchair', title: msg('comun.accesible_en_silla_de_ruedas') });
  else if (t.wheelchair === 'limited') out.push({ icon: 'wheelchair', title: msg('ficha.accesibilidad_limitada_en_silla_de') });
  else if (t.wheelchair === 'no') out.push({ icon: 'wheelchair', title: msg('comun.no_accesible_en_silla_de_ruedas') });
  if (yes(t['toilets:wheelchair'])) out.push({ icon: 'wheelchair', title: msg('ficha.aseo_adaptado') });
  const pay = [yes(t['payment:cash']) && msg('ficha.efectivo'), (yes(t['payment:credit_cards']) || yes(t['payment:cards']) || yes(t['payment:debit_cards'])) && msg('ficha.tarjeta'), yes(t['payment:contactless']) && msg('ficha.sin_contacto'), yes(t['payment:app']) && msg('ficha.app')].filter(Boolean);
  if (pay.length) out.push({ icon: 'ticket', title: msg('ficha.pago', { medios: pay.join(', ') }) });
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
  { id: 'takeaway', label: msg('ficha.comida_para_llevar'), has: (t) => /^(yes|only)$/.test(t.takeaway ?? '') },
  { id: 'delivery', label: msg('ficha.reparto_a_domicilio'), has: (t) => /^(yes|only)$/.test(t.delivery ?? '') },
  { id: 'terrace', label: msg('ficha.terraza'), has: (t) => !!t.outdoor_seating && t.outdoor_seating !== 'no' },
  { id: 'wifi', label: msg('ficha.wifi'), has: (t) => /^(yes|wlan|wifi)$/.test(t.internet_access ?? '') },
  { id: 'dogs', label: msg('ficha.admite_perros'), has: (t) => /^(yes|leashed|outside)$/.test(t.dog ?? '') },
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

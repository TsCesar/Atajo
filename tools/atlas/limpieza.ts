/**
 * Live Places, limpieza: textos mal codificados, nombres que no son un nombre y nombres que dicen ellos mismos que el sitio ha
 * cerrado («The Gas Lamp Lounge (Closed)», «Tejidos J. M. Rodríguez. Cerrado por jubilación»). Se aplica a todas las fuentes, y
 * también al rehacer un paquete publicado.
 */
import type { AtlasPlace } from '../../web/src/atlas/format.ts';

// --- textos ----------------------------------------------------------------------------------------------------------
const NAMED: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', laquo: '«', raquo: '»', ordm: 'º', ordf: 'ª', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€', deg: '°', middot: '·', iexcl: '¡', iquest: '¿', szlig: 'ß', oslash: 'ø', Oslash: 'Ø', aelig: 'æ', shy: '', acute: '´', uml: '¨' };
const MARK: Record<string, string> = { acute: '\u0301', grave: '\u0300', uml: '\u0308', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', ring: '\u030a', caron: '\u030c' };
const entity = (e: string): string | null => {
  if (e[0] === '#') { const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c >= 32 && c < 0x110000 ? String.fromCodePoint(c) : c === 10 || c === 13 || c === 9 ? ' ' : null; }
  if (e in NAMED) return NAMED[e];
  const m = /^([a-z])(acute|grave|uml|circ|tilde|cedil|ring|caron)$/i.exec(e);
  return m ? (m[1] + MARK[m[2].toLowerCase()]).normalize('NFC') : null;
};
const CP = new Map([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'].map((c, i) => [c, [0x80, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x8b, 0x8c, 0x8e, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b, 0x9c, 0x9e, 0x9f][i]]));
const utf8 = new TextDecoder('utf-8', { fatal: true });
/** «CÃ³rdoba» es «Córdoba» leído con el alfabeto que no era. Solo se toca lo que, vuelto a leer bien, tiene sentido. */
function reread(s: string): string {
  for (let i = 0; i < 3 && /[ÂÃÄÅãâ][\u0080-\u00bf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/.test(s); i++) {
    // Lo que además se pasó a minúsculas: «Rã³tulo»
    const t = s.replace(/ã(?=[\u0080-\u00bf])/g, 'Ã').replace(/[^\x00-\x7f]+/g, (r) => {
      const b = [...r].map((c) => (c.codePointAt(0)! < 256 ? c.codePointAt(0)! : CP.get(c)));
      if (b.some((x) => x === undefined) || !b.some((x) => x! >= 0xc2 && x! <= 0xc5 || x === 0xe2)) return r;
      try { return utf8.decode(new Uint8Array(b as number[])); } catch { return r; }
    });
    if (t === s) break;
    s = t;
  }
  return s;
}
const HALF = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
/** Corta un texto sin partir por la mitad una letra de las que ocupan dos («𝐁», un emoji): media letra no se puede guardar. */
export const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).replace(/[\ud800-\udbff]$/, ''));
/** Un texto como se debería leer: sin códigos de página web y con sus tildes. */
export function clean(s: string): string {
  if (!/[&<\\\u0080-\uffff]/.test(s)) return s;
  let t = s.replace(HALF, '');
  if (t.includes('\\u')) t = t.replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  for (let i = 0; i < 2 && /&#?\w{2,8};/.test(t); i++) t = t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => entity(e) ?? m);
  if (/<\/?[a-z][^<>]*>/i.test(t)) t = t.replace(/<\/?(p|br|div|span|a|b|i|strong|em|ul|li|h\d|font|table|tr|td)\b[^<>]*>/gi, ' ');
  // Una letra perdida dentro de una palabra se deja a la vista: quitarla haría otra palabra
  t = reread(t).replace(/(^|\s)\ufffd+|\ufffd+(?=\s|$)/g, '$1').replace(/[\u{1d400}-\u{1d7ff}\u{1f110}-\u{1f14f}\u24b6-\u24e9]+/gu, (x) => x.normalize('NFKC'))
    .replace(/[\u2102\u210a-\u2113\u2115\u2119-\u211d\u2124\u2128\u212c\u212d\u212f-\u2131\u2133\u2134]/g, (x) => x.normalize('NFKC')).replace(/[\u{1f150}-\u{1f169}\u{1f170}-\u{1f189}]/gu, (x) => String.fromCharCode(65 + ((x.codePointAt(0)! - 0x1f150) % 32)));
  return t === s ? s : t.replace(/[\s\u00a0]+/g, ' ').trim();
}

// --- nombres que no son un nombre ------------------------------------------------------------------------------------
const NOTHING = /^(r[oó]tulo no informado|sin (r[oó]tulo|nombre|informaci[oó]n|denominaci[oó]n|actividad)|no (consta|informado|disponible|name|aplica)|desconocid[oa]|unknown|unnamed|sans nom|ohne namen?|senza nome|sem nome|n\/?a|s\/?n|null|undefined|none|test|prueba|se (vende|alquila|traspasa)|for sale|local( comercial)?|[^\p{L}\p{N}]*)$/iu;
/** Lo que se busca por lo que es y puede ir sin nombre. */
const FACILITY = /^amenity:(toilets|parking|drinking_water|atm|charging_station|fuel|shower|recycling|telephone|post_box|vending_machine|bicycle_parking|shelter)|^highway:|^leisure:(picnic_table|playground)/;

// --- nombres que dicen que ha cerrado --------------------------------------------------------------------------------
const SHUT = String.raw`(?:closed|cerrad[oa]s?|clausurad[oa]|geschlossen|ferm(?:é|ée|és|ées)|chius[oa]|encerrad[oa]|gesloten|tancada?|tancat|pechad[oa]|zamkni[eę]t[eya]|nieczynn[eya]|zavřeno|uzavřeno|zatvoren[oa]?|închis|lukket|stängt|suljettu|κλειστ[όή]|закрыт[оа]?|kapalı|kapandı|閉店|閉業|閉院|閉館|廃業|休業中?|폐업|폐점|휴업중?)`;
const BEFORE = String.raw`(?:(?:now|permanently|temporarily|temp\.?|currently|presently|at (?:the )?moment|already|actualmente|definitivamente|temporalmente|ya|vor[uü]bergehend|derzeit|dauerhaft|f[uü]r immer|endg[uü]ltig|leider|zur ?zeit|d[ée]finitivement|temporairement|actuellement|tijdelijk|definitief|midlertidig|tillfälligt|is|est|ist|está|esta)\s+)*`;
const AFTER = String.raw`(?:[\s,.:;–—-]*(?:permanente(?:mente)?|definitiv[oa](?:mente|men)?|temporal(?:mente)?|temporaneamente|temporariamente|per sempre|permanently|temporarily|down|relocated|moved|retired|d[ée]finitivement|temporairement|provisoirement|(?:por|desde|hasta|for|since|until|due to|seit|wegen|bis|ab|depuis|pour|jusqu|per|dal|fino|sinds|van|od)\b[^()\[\]]{0,40}|(?:19|20)\d\d|!+))*`;
const IN = new RegExp(String.raw`\s*[(\[（【]\s*${BEFORE}${SHUT}(?![\p{L}])${AFTER}\s*[.!]*\s*[)\]）】]`, 'iu');
const END = new RegExp(String.raw`(?:\s*[-–—:|/*]+\s*|[.,;…]+\s+)${BEFORE}${SHUT}(?![\p{L}])${AFTER}\s*[.!*]*$`, 'iu');
const START = new RegExp(String.raw`^[^\p{L}\p{N}]*${BEFORE}${SHUT}(?![\p{L}])${AFTER}\s*[-–—:!*|]+\s*(?=\S)`, 'iu');
// (`\W` no vale aquí: para él las letras griegas o japonesas no son letras, y «Κλειστό Γυμναστήριο», un pabellón cubierto, «cerraba»)
const ALONE = new RegExp(String.raw`^[^\p{L}\p{N}]*${BEFORE}${SHUT}(?![\p{L}])${AFTER}[^\p{L}\p{N}]*$`, 'iu');
const SHOUT = /^(CLOSED|GESCHLOSSEN|CERRADO|CERRADA|FERMÉE?|CHIUSO|GESLOTEN)\s+(?=.*\p{Ll})/u;
const PHRASE = /[\s,.;:~–—-]*(?:\b(?:is|are) )?(?:\b(?:permanently|temporarily|now) closed\b|\bclosed (?:permanently|temporarily|down)\b|\bcerrad[oa]s? (?:permanente|definitiva|temporal)mente|\bcerrad[oa]s? por (?:reforma|obra|jubilaci|traspaso|cese|defunci|liquidaci)\S*|(?:dauerhaft|vor[uü]bergehend|f[uü]r immer|endg[uü]ltig|derzeit(?: vorsorglich)?) geschlossen|ferm[ée]e?s? (?:d[ée]finitivement|temporairement|provisoirement)|fermeture d[ée]finitive|chius[oa] (?:definitivamente|temporaneamente|per sempre)|(?:definitief|tijdelijk) gesloten|encerrad[oa] (?:permanente|definitiva|temporaria)mente).*$/iu;
const MOVED = /[\s,.;:–—(-]*(?:nos (?:hemos )?(?:traslad(?:amos|ado)|mudado)|we(?:'ve| have) (?:moved|relocated)|has (?:moved|relocated) to|(?:closed|cerrado)[^()]{0,6}(?:relocated|trasladado)|(?:wir sind |ist )?umgezogen (?:nach|in)|nous avons d[ée]m[ée]nag[ée]|ci siamo trasferiti|zijn verhuisd|estamos em novo endere[çc]o).*$/iu;
// En japonés, chino y coreano va pegado al nombre y a veces con la fecha: «カルディ犬山店【2/26(日)閉店】», «幡随院長兵衛 閉店»
const DAY = String.raw`(?:[※\s]|(?:(?:19|20)\d\d\s*[年\/.-]\s*)?\d{1,2}\s*[月\/.-]\s*\d{1,2}日?(?:\s*[(（][日月火水木金土][)）])?|をもって|をもちまして|[でに]|無期限|現在|既に)*`;
const EAST = String.raw`(?:閉店|閉業|閉院|閉館|廃業|休業|폐업|폐점|휴업|歇业|歇業|停业|停業|已关闭|已關閉|倒闭)(?:しました|しています|しております|期間中|済み?|です|中|함)?`;
const EAST_IN = new RegExp(String.raw`\s*[(\[（【〔《]${DAY}${EAST}\s*[)\]）】〕》]`, 'u');
const EAST_END = new RegExp(String.raw`(?:[\s※＊*・:：–-]+|(?<=[店舗館院屋園堂所]))${DAY}${EAST}[\s。!！]*$`, 'u');
const EAST_START = new RegExp(String.raw`^\s*[(\[（【〔]?${EAST}[)\]）】〕\s:：・-]+(?=\S)`, 'u');
const GONE = /[(\[]\s*(?:ya )?(?:desaparecid[oa]s?|demolid[oa]s?|derribad[oa]s?|destruid[oa]s?|demolished|destroyed|abgerissen|zerst[öo]rt|d[ée]truite?s?|d[ée]molie?s?|disparue?s?|demolit[oa]|scompars[oa]|afgebroken|gesloopt)\s*[)\]]/iu;
const FOR_NOW = /tempor|moment|derzeit|vor[uü]bergehend|zur ?zeit|provis|obra|reforma|renov|umbau|travaux|refurb|tijdelijk|midlertidig|tillfäl|covid|hasta|until|\bbis\b|jusqu|休業|휴업/iu;
/** Un día de la semana o un acceso no es un cierre: «(cerrado los lunes)», «(closed to the public)». */
const PARTLY = /lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|festivo|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|holiday|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|p[uú]bli|access|acceso|road|gate|winter|invierno|verano|summer|season|temporada|noche|night|derribo|\d{1,2}[:h]\d{2}/iu;
/** Topónimos: la Cerrada de los Valles no ha cerrado. */
const GEO = /^(place|natural|waterway|landuse|geological|highway|railway|aeroway|boundary):/;

export interface NameSays { name: string; state?: 'cerrado' | 'temporal' }
/** Lo que el propio nombre dice del sitio, y el nombre sin ello. */
export function nameSays(name: string, cat: string): NameSays {
  if (GEO.test(cat) || name.length < 6) return { name };
  if (GONE.test(name)) return { name, state: 'cerrado' };
  const cut = (m: RegExpExecArray | null): NameSays | null => {
    if (!m || PARTLY.test(m[0])) return null;
    const rest = (name.slice(0, m.index) + ' ' + name.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/\s*[(\[][^)\]]*$/, (x) => (/[)\]]$/.test(name) || !/[(\[]/.test(m[0]) ? '' : x)).replace(/^[\s\-–—:|,.*!]+|[\s\-–—:|,*]+$/g, '').trim();
    return { name: rest, state: FOR_NOW.test(m[0]) ? 'temporal' : 'cerrado' };
  };
  if (ALONE.test(name) && !PARTLY.test(name)) return { name: '', state: 'cerrado' };
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(name)) { const x = cut(EAST_IN.exec(name)) ?? cut(EAST_END.exec(name)) ?? cut(EAST_START.exec(name)); if (x) return x; }
  return cut(IN.exec(name)) ?? cut(MOVED.exec(name)) ?? cut(PHRASE.exec(name)) ?? cut(END.exec(name)) ?? cut(START.exec(name)) ?? cut(SHOUT.exec(name)) ?? { name };
}

// --- direcciones de los registros oficiales --------------------------------------------------------------------------
const SMALL = new Set('de del la las los el y e en a al i d l les els dels'.split(' ')), ROMAN = /^[IVXLC]+$/;
const ACRONYM = /^(CAP|CEIP|IES|ZER|CUAP|EAP|ITV|UNED|FGC|MNAC|MACBA|CCCB|CSMA|CDIAP|INEFC|INE|CAR|UAB|UPC|UPF|SL|SLU|SA|SCP|CB|CF|FC|CE|UE|UD|CD|AE|BBVA|BM|KFC|IKEA|LIDL|ALDI|YMCA|CCOO|UGT|ONCE|AMPA|AFA|NH|ABX|BTT|GR|PR|FM|TV|ASSIR|CRAI|CRARC|EMD|CIM|MUHBA|MAC|MMB|MEAM|DHUB)$/;
/** «Calle FUENTE HELECHA» → «Calle Fuente Helecha». Las carreteras (N-601, LE-20) y los números romanos se quedan como están. */
function calm(s: string): string {
  if (!/\p{Lu}{4}/u.test(s)) return s;
  let first = true;
  return s.replace(/[\p{L}\d][\p{L}\p{M}\d·-]*/gu, (w, i: number) => {
    const lead = first; first = false;
    if (/\d/.test(w) || w !== w.toUpperCase() || (ROMAN.test(w) && !lead && !/^(DI|LI|MI|CID|CIVIL)$/.test(w) && (w.length > 1 || i + 1 === s.length)) || ACRONYM.test(w) || (w.length < 2 && !SMALL.has(w.toLowerCase()) && s[i + 1] !== "'" && s[i + 1] !== '’')) return w;
    const l = w.toLowerCase();
    return !lead && SMALL.has(l) ? l : l.replace(/(^|-)\p{L}/gu, (c) => c.toUpperCase());
  });
}
/** Un nombre escrito a gritos: «PISTA POLIESPORTIVA LA PAU» → «Pista Poliesportiva la Pau». Si lleva alguna minúscula, se respeta. */
export const quiet = (s: string) => (/\p{Ll}/u.test(s) || s.replace(/[^\p{L}]/gu, '').length < 6 ? s : calm(s));
const WAY: Record<string, string> = { c: 'Calle', cl: 'Calle', av: 'Avenida', avd: 'Avenida', avda: 'Avenida', pl: 'Plaza', pz: 'Plaza', pza: 'Plaza', ps: 'Paseo', pso: 'Paseo', ctra: 'Carretera', crta: 'Carretera', cr: 'Carretera', cm: 'Camino', ds: 'Diseminado', ur: 'Urbanización', urb: 'Urbanización', pg: 'Polígono', trv: 'Travesía', tr: 'Travesía' };
const WAY_CA: Record<string, string> = { c: 'Carrer', cr: 'Carrer', av: 'Avinguda', avda: 'Avinguda', pl: 'Plaça', pza: 'Plaça', pg: 'Passeig', ps: 'Passeig', ct: 'Carretera', ctra: 'Carretera', rb: 'Rambla', rbla: 'Rambla', rd: 'Ronda', cm: 'Camí', pj: 'Passatge', ptge: 'Passatge' };
/**
 * Cada registro escribe las direcciones a su manera: «CT DE GOMBRÈN, 20, 20», «NA, s/n», «CALLE PARQUE ALBAN Nº S/N Compl.Dom.
 * LOCAL MCD», «C/virgen de la Vega, S/n.», «C. de la Pau, 12, Masquefa, 12». Aquí se dejan como las escribiría una persona.
 */
export function address(raw: string, ca = false, town = ''): string | undefined {
  let s = clean(raw).replace(/\s*\b(Pta\/Letra|Compl\.? ?Dom|Bloque\/Portal)\b.*$/i, '').replace(/(\s*\bN[ºo°]\.?\s*-)?\s*\bCalif\.\s*/i, ' ').replace(/,?\s*\bN[ºo°]\.?\s*(?=\d|s\/n)/i, ', ').replace(/,?\s*\bs\/n\b\.?/gi, ', s/n').replace(/\s*\bN[ºo°]\.?\s*-?\s*$/i, '');
  s = s.replace(/^,\s*/, '').replace(/\s+,/g, ',').replace(/,(?=[^\s\d])/g, ', ').replace(/(,\s*[^,]+)\1+$/, '$1').replace(/^(.*?, s\/n)\b.*, s\/n$/, '$1').replace(/^(.*?, (\d[\d.-]*[a-z]?)), .+, \2$/i, '$1').replace(/[\s,]+0$/, '').replace(/^N\/?A(?=,|$)[,\s]*/, '').replace(/\s+/g, ' ').trim();
  const flat = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(), k = s.lastIndexOf(', ');
  if (town && k > 0 && flat(s.slice(k + 2)) === flat(town)) s = s.slice(0, k);
  if (!s || /^(s\/n|\d+[a-z]?)$/i.test(s)) return undefined;
  s = calm(s).replace(/^(\p{L}{1,4})(\/\s*|\.\s*|\s+)(?=[\p{L}«"])/u, (m, w: string, sep: string) => { const t = (ca ? WAY_CA : WAY)[w.toLowerCase()]; return t && (sep.trim() || w.length > 1) ? `${t} ` : m; });
  if (ca) s = s.replace(/(?<=\s)([LD])(['’])(?!en |els? )(\p{L})/giu, (_, a: string, q: string, b: string) => a.toLowerCase() + q + b.toUpperCase());
  return s.replace(/^(Calle|Plaza|Avenida|Paseo) (?:C\/|Cl\.?|Pl\.?|Av\.?|Avda\.?|Ps\.?)\s+/, '$1 ').replace(/^((?:Calle|Plaza|Avenida|Paseo|Carretera|Camino|Travesía) )(?!(?:de|del|la|las|los|el) )(\p{Ll})/u, (_, w: string, c: string) => w + c.toUpperCase());
}

/** Palabras que en un país quieren decir otra cosa: en Colombia, «droguería» es la farmacia (en España, no), y son una de cada dos. */
const LOCAL: Record<string, [cat: RegExp, name: RegExp, to: string][]> = { CO: [[/^(pharmacy|drugstore)$/, /(?<!\p{L})(droguer[ií]as?|drogas)(?!\p{L})/iu, 'amenity:pharmacy']] };

export interface CleanStats { textos: number; sinNombre: number; cierres: number; temporales: number }
/**
 * Nombre del fichero en Wikimedia Commons, que es lo que la app sabe pedir, con su autor y su licencia. En OpenStreetMap viene a veces
 * como nombre y a veces como dirección completa; una foto de cualquier otra web no se puede usar: no se sabe con qué permiso.
 */
export function photoName(v?: string): string | undefined {
  if (!v) return;
  let f = v.trim().split(';')[0].trim();
  if (/^https?:/i.test(f)) {
    const m = /^https?:\/\/commons\.(?:m\.)?wikimedia\.org\/wiki\/(?:Special:(?:FilePath|Redirect\/file)\/|[^/?#]*?(?::|%3A))([^?#]+)/i.exec(f) ?? /^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?#]+)/i.exec(f);
    if (!m || /\/wiki\/Category(?::|%3A)/i.test(f)) return;
    f = m[1];
    try { f = decodeURIComponent(f); } catch { return; }
  }
  f = f.replace(/^(?:File|Archivo|Image|Imagen|Datei|Fichier|Ficheiro|Fitxer|Bestand|Plik):/i, '').replace(/_/g, ' ').trim();
  return /^[^/\\<>|{}[\]]{2,240}\.(?:jpe?g|png|webp|tiff?)$/i.test(f) ? f : undefined;
}

/** Limpia un lugar. Devuelve false si no queda nada que enseñar. `now`: AAAAMM. */
export function tidy(p: AtlasPlace, st: CleanStats, now: number, cc = ''): boolean {
  // «Fallen Astronaut» está en la Luna, y sus coordenadas lunares caen en el desierto de Argelia
  if (p.id === 'q1161218') return false;
  if (p.tags && (p.tags.image || p.tags.wikimedia_commons)) { const f = photoName(p.tags.image) ?? photoName(/^File:/i.test(p.tags.wikimedia_commons ?? '') ? p.tags.wikimedia_commons : ''); if (f) p.tags.image = f; else delete p.tags.image; }
  let touched = false;
  const fix = (v: string) => { const t = clean(v); if (t !== v) touched = true; return t; };
  // «Galería_Nacional_de_Escocia»: el título de un artículo copiado tal cual
  const bars = (v: string) => { if (!/[\p{L}\d]_[\p{L}\d]/u.test(v)) return v; touched = true; return v.replace(/_+/g, ' ').trim(); };
  if (p.name) p.name = bars(fix(p.name));
  if (p.alt) p.alt = bars(p.alt);
  for (const k of ['alt', 'addr', 'town', 'brand'] as const) if (p[k]) p[k] = fix(p[k]!) || undefined;
  if (p.tags) for (const k of ['description', 'operator', 'heritage', 'charge', 'visita', 'cuisine'] as const) { const v = p.tags[k]; if (typeof v === 'string' && v) p.tags[k] = fix(v); }
  if (touched) st.textos++;
  for (const [cat, name, to] of LOCAL[cc] ?? []) if (cat.test(p.cat) && name.test(p.name)) p.cat = to;
  if (p.name && NOTHING.test(p.name)) { st.sinNombre++; if (!FACILITY.test(p.cat)) return false; p.name = ''; }
  const s = p.name ? nameSays(p.name, p.cat) : null;
  if (s?.state && p.state !== 'cerrado') {
    if (!s.name) { st.cierres++; return false; }
    // «Cerrado temporalmente» escrito hace años ya no dice nada de hoy: es información antigua
    const old = s.state === 'temporal' && p.date > 0 && (Math.floor(now / 100) - Math.floor(p.date / 100)) * 12 + (now % 100) - (p.date % 100) > 12;
    p.name = s.name; p.state = old ? 'antiguo' : s.state; p.q = Math.max(1, Math.round(p.q * (s.state === 'cerrado' ? 0.5 : 0.7)));
    st[s.state === 'cerrado' ? 'cierres' : 'temporales']++;
  } else if (s && s.name !== p.name && s.name) p.name = s.name;
  // El mismo nombre con el cierre puesto por otra fuente: no se sabe quién tiene razón. Con otro nombre es el negocio que hubo antes
  if (p.alt && p.name && p.state !== 'cerrado' && p.state !== 'temporal') {
    const low = (x: string) => x.toLowerCase(), l = p.alt.split('|').map((a) => ({ a, x: nameSays(a, p.cat) }));
    if (l.some(({ x }) => x.state)) {
      if (l.some(({ x }) => x.state && (low(x.name) === low(p.name)))) { p.state = 'contradictorio'; p.q = Math.max(1, Math.round(p.q * 0.6)); st.cierres++; }
      p.alt = [...new Set(l.filter(({ x }) => !x.state).map(({ a }) => a))].join('|') || undefined;
    }
  }
  return true;
}

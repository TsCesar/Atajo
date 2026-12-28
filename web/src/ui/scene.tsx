/**
 * Dibujos para los sitios sin foto. Son propios, hechos aquí con formas planas y pocos tonos, al modo de los paneles turísticos de las
 * autopistas: se ve que es un dibujo y no una foto del sitio, y dice de un vistazo qué clase de sitio es. Cada uno cambia un poco (por
 * dónde sale el sol, las lomas, hacia qué lado mira) según el identificador, para que una fila de iglesias no sea la misma estampa repetida.
 *
 * Lienzo de 240 × 160. En las tarjetas cuadradas solo se ve el centro: lo importante va entre x = 45 y x = 195.
 */
import type { ComponentChildren } from 'preact';
import type { Sight, SightKind } from '../api/explore.ts';

type SceneId = 'castillo' | 'torre' | 'puente' | 'ruinas' | 'palacio' | 'plaza' | 'casco' | 'iglesia' | 'catedral' | 'claustro' | 'museo' | 'escena' | 'estatua' | 'monte' | 'jardin' | 'playa' | 'cascada' | 'cueva' | 'mirador' | 'faro' | 'noria' | 'animales' | 'mesa' | 'senda' | 'hito';

const BY_CAT: [RegExp, SceneId][] = [
  [/castle|fort|citywalls/, 'castillo'], [/city_gate|triumphal_arch|:tower|obelisk/, 'torre'], [/bridge|aqueduct/, 'puente'], [/archaeolog|ruins|amphitheatre|tomb|pyramid|cave_paint/, 'ruinas'], [/palace|manor|building:palace/, 'palacio'],
  [/place:square|fountain/, 'plaza'], [/district|place:/, 'casco'], [/lighthouse/, 'faro'], [/cathedral|basilica/, 'catedral'], [/monaster|convent/, 'claustro'], [/theatre|theater|arts_centre|concert/, 'escena'], [/artwork|memorial|monument/, 'estatua'],
  [/theme_park|amusement|water_park/, 'noria'], [/beach|swimming|bay/, 'playa'], [/waterfall/, 'cascada'], [/cave|mine|adit/, 'cueva'], [/garden|leisure:park/, 'jardin'], [/zoo|aquarium|safari/, 'animales'],
];
const BY_NAME: [RegExp, SceneId][] = [
  [/\b(castillo|fortaleza|alc[aá]zar|alcazaba|murallas?|ciudadela|castelo|ch[aâ]teau|castle|castello|burg)\b/i, 'castillo'], [/\b(puente|acueducto|ponte|pont|bridge|viaducto)\b/i, 'puente'], [/\b(yacimiento|ruinas|dolmen|castro|villa romana|teatro romano|anfiteatro|termas|necr[oó]polis)\b/i, 'ruinas'],
  [/\b(catedral|bas[ií]lica|cathedral|cath[eé]drale|duomo|dom|s[eé])\b/i, 'catedral'], [/\b(monasterio|convento|cartuja|abad[ií]a|claustro|mosteiro|abbaye|abbey)\b/i, 'claustro'], [/\b(palacio|palau|pazo|pal[aá]cio|palais|palace|palazzo)\b/i, 'palacio'], [/\b(plaza|fuente|pra[cç]a|place|piazza|square)\b/i, 'plaza'],
  [/\b(casco|barrio|conjunto hist[oó]rico|centro hist[oó]rico|pueblo|juder[ií]a)\b/i, 'casco'], [/\b(torre|arco|puerta|torres|tower|tour)\b/i, 'torre'], [/\bfaro\b/i, 'faro'], [/\b(playa|cala|praia|plage|beach|spiaggia)\b/i, 'playa'], [/\b(cascada|salto|catarata|waterfall)\b/i, 'cascada'], [/\b(cueva|gruta|mina|cova)\b/i, 'cueva'],
  [/\b(jard[ií]n|jardines|parque|garden|park|jardin)\b/i, 'jardin'], [/\b(teatro|auditorio|[oó]pera|theatre)\b/i, 'escena'], [/\b(estatua|monumento|escultura|busto|memorial)\b/i, 'estatua'], [/\b(zoo\w*|acuario|granja)\b/i, 'animales'],
];
const BY_KIND: Record<SightKind, SceneId> = { historia: 'torre', cultura: 'museo', religioso: 'iglesia', naturaleza: 'monte', mirador: 'mirador', ocio: 'noria', gastronomia: 'mesa', sendero: 'senda', otro: 'hito' };
/** Los tipos que admiten cada dibujo: un «Palacio de Deportes» de ocio no es un palacio. */
const FITS: Record<SightKind, RegExp> = {
  historia: /^(castillo|torre|puente|ruinas|palacio|plaza|casco|faro|estatua|claustro)$/, religioso: /^(catedral|claustro)$/, cultura: /^(escena|estatua|castillo|palacio)$/, naturaleza: /^(playa|cascada|cueva|jardin)$/,
  mirador: /^faro$/, ocio: /^(animales|noria)$/, gastronomia: /^$/, sendero: /^$/, otro: /^(castillo|torre|puente|ruinas|palacio|plaza|casco|faro|estatua|playa|cascada|cueva|jardin|escena)$/,
};
export function sceneOf(s: Pick<Sight, 'name' | 'kind'> & { cat?: string }): SceneId {
  const ok = FITS[s.kind];
  for (const [re, id] of BY_CAT) if (s.cat && re.test(s.cat) && ok.test(id)) return id;
  for (const [re, id] of BY_NAME) if (re.test(s.name) && ok.test(id)) return id;
  return BY_KIND[s.kind];
}

/** Tonos de cada estampa: cielo, lejos, medio, cerca y claro. */
type Tones = [string, string, string, string, string];
const PIEDRA: Tones = ['#F4E4C6', '#E0C08F', '#BC8750', '#74441F', '#FFF7E6'], MALVA: Tones = ['#ECE4F4', '#C9B8E0', '#8D75B6', '#493574', '#FFFFFF'], TEJA: Tones = ['#FBE5D4', '#EFBB97', '#C96F3D', '#743112', '#FFF8EE'], MONTE: Tones = ['#DDF0EF', '#A8CFBB', '#569672', '#1F563E', '#F4FBF6'],
  AGUA: Tones = ['#E3F2F8', '#A4D2E6', '#4698BF', '#17557B', '#F8E7C1'], TARDE: Tones = ['#FFEACF', '#F8C195', '#CB7B68', '#54304C', '#FFF7E8'], FERIA: Tones = ['#E2EEFB', '#B0CDF0', '#4A80C6', '#1A407B', '#FFD25E'], VINO: Tones = ['#FBE7E1', '#F1BCAF', '#C55848', '#731F1D', '#FFF2DE'], CAMPO: Tones = ['#ECF3DD', '#C3D9A1', '#7CA251', '#3A5E26', '#FFF8E1'], PIZARRA: Tones = ['#E6EBEF', '#BEC9D2', '#7B8C99', '#37464F', '#FFFFFF'];
const TONES: Record<SceneId, Tones> = { castillo: PIEDRA, torre: PIEDRA, puente: PIEDRA, ruinas: PIEDRA, palacio: TEJA, plaza: TEJA, casco: TEJA, iglesia: MALVA, catedral: MALVA, claustro: MALVA, museo: TEJA, escena: VINO, estatua: PIZARRA, monte: MONTE, jardin: MONTE, playa: AGUA, cascada: AGUA, cueva: PIZARRA, mirador: TARDE, faro: AGUA, noria: FERIA, animales: CAMPO, mesa: VINO, senda: CAMPO, hito: PIZARRA };

/** Lomas del fondo y del primer plano, tres de cada. */
const FAR = ['M0 104C34 84 66 92 98 80s70-10 142 14v66H0Z', 'M0 96c40 10 62-16 104-10s72 22 136 2v72H0Z', 'M0 88c26-8 60 22 100 14s84-28 140-4v62H0Z'];
const NEAR = ['M0 134c52-14 96-6 140-2s74-6 100-10v38H0Z', 'M0 126c44 12 88 12 128 6s78-6 112 4v24H0Z', 'M0 132c40-6 70 4 120 0s88-12 120-2v30H0Z'];

const pine = (x: number, y: number, h: number, c: string) => <path d={`M${x} ${y - h}l${h * 0.3} ${h * 0.42}h${-h * 0.12}l${h * 0.2} ${h * 0.3}h${-h * 0.13}l${h * 0.18} ${h * 0.28}H${x - h * 0.43}l${h * 0.18} ${-h * 0.28}h${-h * 0.13}l${h * 0.2} ${-h * 0.3}h${-h * 0.12}Z`} fill={c} />;
const tree = (x: number, y: number, r: number, c: string, t: string) => <><path d={`M${x - r * 0.12} ${y}v${-r * 1.1}h${r * 0.24}V${y}Z`} fill={t} /><circle cx={x} cy={y - r * 1.7} r={r} fill={c} /></>;

/** El motivo de cada estampa. `t`: cielo, lejos, medio, cerca, claro. */
const DRAW: Record<SceneId, (t: Tones) => ComponentChildren> = {
  castillo: ([, , m, n, l]) => <>
    <path d="M60 132V86h-4V72h7v7h6v-7h8v7h6v-7h7v14h-4v12h26V62h-5V46h9v8h7v-8h10v8h7v-8h9v16h-5v36h26V86h-4V72h7v7h6v-7h8v7h6v-7h7v14h-4v46Z" fill={m} />
    <path d="M109 132v-18a11 11 0 0 1 22 0v18Z" fill={n} /><path d="M117 68h6v12h-6ZM68 96h5v10h-5ZM167 96h5v10h-5Z" fill={n} /><path d="M120 46V27l19 6.500-16 6.500v6Z" fill={l} />
  </>,
  torre: ([, , m, n, l]) => <><path d="M92 134V64h-6V48h9v7h9v-7h10v7h12v-7h10v7h9v-7h9v16h-6v70Z" fill={m} /><path d="M106 134v-26a14 14 0 0 1 28 0v26Z" fill={n} /><path d="M115 72h10v14h-10Z" fill={n} /><path d="M92 92h56v4H92Z" fill={l} opacity=".5" /></>,
  puente: ([, f, m, n, l]) => <><path d="M0 128h240v32H0Z" fill={f} /><path d="M20 82h200v12h-10v44h-16v-20a18 18 0 0 0-36 0v20h-18v-24a20 20 0 0 0-40 0v24H82v-20a18 18 0 0 0-36 0v20H30V94H20Z" fill={m} /><path d="M20 76h200v7H20Z" fill={n} /><path d="M34 146h46M104 152h50M170 146h40" stroke={l} stroke-width="3" stroke-linecap="round" /></>,
  ruinas: ([, , m, n, l]) => <><path d="M70 60h100v9H70Z" fill={n} /><path d="M77 69h12v58H77ZM103 69h12v58h-12ZM129 69h12v58h-12Z" fill={m} /><path d="M155 94h12v33h-12Z" fill={m} /><path d="M62 127h118v8H62Z" fill={n} /><path d="M80 69h3v58h-3ZM106 69h3v58h-3ZM132 69h3v58h-3Z" fill={l} opacity=".45" /><path d="M176 122l14-5 4 10-13 5Z" fill={m} /></>,
  palacio: ([, , m, n, l]) => <><path d="M54 134V72h132v62Z" fill={m} /><path d="M48 72l12-12h120l12 12Z" fill={n} /><path d="M98 60l22-17 22 17Z" fill={m} /><path d="M66 82h12v16H66ZM88 82h12v16H88ZM140 82h12v16h-12ZM162 82h12v16h-12ZM66 108h12v16H66ZM88 108h12v16H88ZM140 108h12v16h-12ZM162 108h12v16h-12Z" fill={l} /><path d="M110 134v-24a10 10 0 0 1 20 0v24Z" fill={n} /></>,
  plaza: ([, f, m, n, l]) => <><path d="M28 128V72h44v56ZM168 128V66h44v62Z" fill={f} /><path d="M24 72l26-14 26 14ZM164 66l26-14 26 14Z" fill={m} /><path d="M76 128h88l-10 14H86Z" fill={n} /><path d="M112 128V92h16v36Z" fill={m} /><path d="M96 98a24 9 0 0 0 48 0Z" fill={n} /><path d="M120 66c-18 2-20 16-20 30M120 66c18 2 20 16 20 30M120 62v32" stroke={l} stroke-width="3.500" fill="none" stroke-linecap="round" /></>,
  casco: ([, , m, n, l]) => <><path d="M46 134V88l18-14 18 14v46Z" fill={m} /><path d="M82 134V72l20-16 20 16v62Z" fill={n} /><path d="M122 134V84l17-13 17 13v50Z" fill={m} /><path d="M156 134V94l17-13 17 13v40Z" fill={n} /><path d="M58 98h10v12H58ZM96 82h12v14H96ZM96 106h12v14H96ZM134 94h10v12h-10ZM168 102h10v12h-10Z" fill={l} /></>,
  iglesia: ([, , m, n, l]) => <><path d="M74 134V96l34-20 34 20v38Z" fill={m} /><path d="M142 134V60l14-16 14 16v74Z" fill={n} /><path d="M154.500 30h3v5h5v3h-5v9h-3v-9h-5v-3h5Z" fill={n} /><path d="M151 72a5 5 0 0 1 10 0v12h-10Z" fill={l} /><path d="M100 134v-18a8 8 0 0 1 16 0v18Z" fill={n} /><circle cx="108" cy="97" r="6" fill={l} /></>,
  catedral: ([, , m, n, l]) => <><path d="M66 134V70l12-34 12 34v64ZM150 134V70l12-34 12 34v64Z" fill={n} /><path d="M90 134V84l30-22 30 22v50Z" fill={m} /><circle cx="120" cy="92" r="11" fill={l} /><path d="M120 81v22M109 92h22M112 84l16 16M128 84l-16 16" stroke={m} stroke-width="2" /><path d="M109 134v-14a11 13 0 0 1 22 0v14Z" fill={n} /><path d="M74 78h8v16h-8ZM158 78h8v16h-8ZM74 104h8v16h-8ZM158 104h8v16h-8Z" fill={l} opacity=".8" /></>,
  claustro: ([, , m, n, l]) => <><path d="M40 82l80-34 80 34v8H40Z" fill={n} /><path d="M46 90h148v44H46Z" fill={m} /><path d="M56 134v-22a10 10 0 0 1 20 0v22ZM84 134v-22a10 10 0 0 1 20 0v22ZM112 134v-22a10 10 0 0 1 20 0v22ZM140 134v-22a10 10 0 0 1 20 0v22ZM168 134v-22a10 10 0 0 1 20 0v22Z" fill={l} opacity=".9" /><path d="M118.500 26h3v7h6v3h-6v13h-3V36h-6v-3h6Z" fill={n} /></>,
  museo: ([, , m, n, l]) => <><path d="M52 76l68-34 68 34Z" fill={n} /><path d="M58 76h124v8H58Z" fill={m} /><path d="M66 84h14v40H66ZM94 84h14v40H94ZM132 84h14v40h-14ZM160 84h14v40h-14Z" fill={m} /><path d="M113 94h14v30h-14Z" fill={n} /><path d="M52 124h136v7H52ZM46 131h148v7H46Z" fill={n} /><circle cx="120" cy="64" r="6" fill={l} /></>,
  escena: ([, f, m, n, l]) => <><path d="M0 0h240v160H0Z" fill={f} /><path d="M0 128h240v32H0Z" fill={n} /><ellipse cx="120" cy="132" rx="56" ry="9" fill={l} /><path d="M0 0h84c-4 50-26 90-62 130H0ZM240 0h-84c4 50 26 90 62 130h22Z" fill={m} /><path d="M0 0h240v20c-20 14-40 14-60 0-20 14-40 14-60 0-20 14-40 14-60 0C40 34 20 34 0 20Z" fill={n} /></>,
  estatua: ([, , m, n, l]) => <><path d="M92 134v-26h56v26Z" fill={n} /><path d="M86 104h68v7H86Z" fill={m} /><path d="M98 104c-2-18 6-26 16-28v-7h12v7c10 2 18 10 16 28Z" fill={m} /><path d="M120 34c9 0 14 7 13 17l-2 12c-1 6-6 9-11 9s-10-3-11-9l-2-12c-1-10 4-17 13-17Z" fill={m} /><path d="M108 80l12 14 12-14 5 3-17 21-17-21Z" fill={n} opacity=".6" /><path d="M104 118h32v6h-32Z" fill={l} opacity=".7" /></>,
  monte: ([, , m, n, l]) => <><path d="M28 132l58-82 26 34 20-26 78 74Z" fill={m} /><path d="M86 50l-16 23 9 6 8-8 9 9 6-9ZM132 58l-13 17 10 4 8-7 11 1Z" fill={l} />{pine(70, 142, 40, n)}{pine(98, 146, 30, n)}{pine(168, 143, 44, n)}{pine(146, 147, 28, n)}</>,
  jardin: ([, , m, n, l]) => <>{tree(76, 134, 21, m, n)}{tree(166, 136, 25, m, n)}{tree(120, 128, 16, n, n)}<path d="M100 160c4-16 12-24 20-32 8 8 16 16 20 32Z" fill={l} opacity=".85" /><path d="M58 140h28v3H58ZM62 143h3v7h-3ZM79 143h3v7h-3ZM58 133h28v3H58Z" fill={n} /></>,
  playa: ([, f, m, n, l]) => <><path d="M0 84h240v36H0Z" fill={m} /><path d="M0 112c40-10 60 8 104 0s90-8 136 2v46H0Z" fill={l} /><path d="M0 106c40-10 60 8 104 0s90-8 136 2" stroke="#fff" stroke-width="4" fill="none" opacity=".85" /><path d="M96 92a36 30 0 0 1 72 0c-8-6-16-6-24 0-8-6-16-6-24 0-8-6-16-6-24 0Z" fill={n} /><path d="M130.500 88h3v54h-3Z" fill={n} /><path d="M70 142h40v5H70Z" fill={f} /></>,
  cascada: ([, , m, n]) => <><path d="M30 160V62l26-16 34 8 10-8v114ZM210 160V58l-30-14-30 10-8-6v112Z" fill={n} /><path d="M98 46h44v96H98Z" fill={m} /><path d="M106 46h6v90h-6ZM119 46h5v90h-5ZM131 46h5v90h-5Z" fill="#fff" opacity=".8" /><ellipse cx="120" cy="142" rx="54" ry="13" fill={m} /><ellipse cx="120" cy="138" rx="30" ry="7" fill="#fff" opacity=".75" /></>,
  cueva: ([, , m, n, l]) => <><path d="M22 150c4-60 40-98 100-98s94 40 98 98Z" fill={m} /><path d="M76 150c-2-44 16-66 44-66s48 24 44 66Z" fill={n} /><path d="M92 90l6 20 6-24M114 84l6 24 7-24M136 87l6 20 6-14" fill={m} /><circle cx="120" cy="136" r="5" fill={l} /><path d="M120 118l5 13h-10Z" fill={l} /></>,
  mirador: ([, , m, n, l]) => <><path d="M0 118c40-18 60-4 96-10s80-26 144-16v68H0Z" fill={m} /><path d="M36 136h168v6H36ZM36 116h168v5H36ZM44 116h5v32h-5ZM76 116h5v32h-5ZM159 116h5v32h-5ZM191 116h5v32h-5Z" fill={n} /><path d="M100 72l40-9 4 15-40 10ZM96 76l6-2 3 12-6 2Z" fill={n} /><path d="M118 84h8l4 64h-16Z" fill={n} /><path d="M139 65l4-1 3 13-4 1Z" fill={l} /></>,
  faro: ([, , m, n, l]) => <><path d="M0 112h240v48H0Z" fill={m} /><path d="M60 142c10-16 30-24 60-24s52 8 62 24v18H60Z" fill={n} /><path d="M106 122l5-62h18l5 62Z" fill="#fff" /><path d="M109.500 78h21l1 13h-23ZM107.300 105h25.400l1.300 14h-28Z" fill="#C4503F" /><path d="M108 60h24v-5h-24ZM112 55V41h16v14Z" fill={n} /><path d="M115 44h10v11h-10Z" fill={l} /><path d="M110 41l10-9 10 9Z" fill="#C4503F" /><path d="M128 47l70-14v28ZM112 47L42 33v28Z" fill={l} opacity=".5" /></>,
  noria: ([, , m, n, l]) => <><path d="M120 78l-30 62h8l22-46 22 46h8Z" fill={n} /><g stroke={m} stroke-width="4" fill="none"><circle cx="120" cy="78" r="44" /><path d="M120 34v88M76 78h88M89 47l62 62M151 47l-62 62" stroke-width="2.500" /></g><g fill={l}><rect x="112" y="27" width="16" height="13" rx="4" /><rect x="112" y="116" width="16" height="13" rx="4" /><rect x="68" y="72" width="16" height="13" rx="4" /><rect x="156" y="72" width="16" height="13" rx="4" /></g><g fill={n}><rect x="81" y="40" width="16" height="13" rx="4" /><rect x="143" y="40" width="16" height="13" rx="4" /><rect x="81" y="103" width="16" height="13" rx="4" /><rect x="143" y="103" width="16" height="13" rx="4" /></g><circle cx="120" cy="78" r="6" fill={l} /></>,
  animales: ([, , m, n, l]) => <>{tree(176, 136, 26, m, n)}<path d="M86 138v-28h-6v28h-7v-34c0-6 2-9 6-11l22-9 8-38h-4l2-6 8-2 2-5 4 5c6 1 8 4 8 8h-8l-8 44c8 4 9 10 9 16v32h-7v-30h-6v30h-7v-28Z" fill={n} /><circle cx="112" cy="44" r="1.500" fill={l} /><path d="M92 104h6v6h-6ZM104 98h6v7h-6ZM82 110h5v5h-5Z" fill={l} opacity=".6" /></>,
  mesa: ([, , m, n, l]) => <><path d="M30 126h180v10H30Z" fill={n} /><path d="M42 136h12v24H42ZM186 136h12v24h-12Z" fill={n} /><path d="M82 126V78c0-7 6-9 6-16V46h12v16c0 7 6 9 6 16v48Z" fill={m} /><path d="M82 92h24v18H82Z" fill={l} /><path d="M120 84h26c0 16-3 25-10 27v11h8v4h-22v-4h8v-11c-7-2-10-11-10-27Z" fill={l} /><path d="M122.500 94h21c-1 10-4 14-10.500 14s-9.500-4-10.500-14Z" fill={m} /><path d="M154 126c0-14 10-20 22-20s20 8 20 20Z" fill={m} /><path d="M164 112l5 6M173 108l5 6M182 109l5 6" stroke={l} stroke-width="2.500" stroke-linecap="round" /></>,
  senda: ([, , m, n, l]) => <><path d="M0 108c50-20 90-6 128-14s74-14 112-4v70H0Z" fill={m} /><path d="M92 160c10-14 42-20 40-32s-30-10-26-20 26-8 28-16l5 1c0 11-24 11-25 18s34 6 36 20-14 18-16 29Z" fill={l} /><path d="M166 144V74h6v70Z" fill={n} /><path d="M146 78h36l8 7-8 7h-36ZM192 98h-34l-8 7 8 7h34Z" fill={n} /><path d="M152 83.500h22v3h-22ZM164 103.500h22v3h-22Z" fill={l} />{pine(62, 136, 34, n)}{pine(80, 132, 24, n)}{pine(44, 140, 26, n)}</>,
  hito: ([, , m, n, l]) => <><path d="M108 132l6-84 6-10 6 10 6 84Z" fill={m} /><path d="M120 38l6 10 6 84h-12Z" fill={n} /><path d="M92 132h56v9H92Z" fill={n} />{tree(70, 138, 15, m, n)}{tree(172, 138, 17, m, n)}<path d="M116 96h8v12h-8Z" fill={l} /></>,
};
/** Los que ya llenan el fondo por su cuenta. */
const OWN_GROUND = /^(puente|escena|playa|faro|mirador|senda)$/;

const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
export function Scene({ s, class: c }: { s: Sight; class?: string }) {
  const id = sceneOf(s), t = TONES[id], h = hash(s.id), sun = [62, 178, 196, 48][h % 4], own = OWN_GROUND.test(id), flip = (h >>> 3) % 2 === 1 && id !== 'faro';
  return (
    <svg class={`pic scene ${c ?? ''}`} viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" data-scene={id}>
      <path d="M0 0h240v160H0Z" fill={t[0]} />
      {id !== 'escena' && <circle cx={sun} cy={34 + ((h >>> 5) % 3) * 6} r="15" fill={id === 'mirador' ? '#F2A65A' : t[4]} opacity=".95" />}
      {id !== 'escena' && <path d={FAR[(h >>> 7) % 3]} fill={t[1]} />}
      <g transform={flip ? 'translate(240 0) scale(-1 1)' : undefined}>
        {!own && !/^(monte|cascada|cueva)$/.test(id) && <path d={NEAR[(h >>> 9) % 3]} fill={t[2]} opacity=".55" />}
        {DRAW[id](t)}
      </g>
      <path class="scene-dim" d="M0 0h240v160H0Z" />
    </svg>
  );
}

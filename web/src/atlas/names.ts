/**
 * En Grecia o en Japón los datos llevan el nombre del cartel: «Μυκήνες», «東大寺». Quien viaja necesita uno que pueda leer y
 * también el del cartel, para reconocerlo al llegar. Los otros nombres salen de los propios datos: aquí no se traduce ni se inventa.
 */
import { lang, msg } from '../i18n/index.ts';
const LATIN = /\p{Script=Latin}/u, FOREIGN = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const word = (l: string) => new RegExp(`(?:^|[\\s'’(-])(?:${l})(?=[\\s'’),-]|$)`, 'i');
/** Palabras que dicen en qué lengua está un nombre: se prefiere el español; si no, el propio sin traducir; si no, el inglés. */
const SPANISH = word('iglesia|catedral|bas[ií]lica|templo|monasterio|convento|ermita|museo|castillo|palacio|fortaleza|muralla|isla|islas|minas|santuario|parque|puente|torre|puerta|mezquita|sinagoga|jard[ií]n|jardines|baños|sitio|yacimiento|monte|teatro|estadio|casa|cueva|plaza|tumba|ruinas');
const ENGLISH = word('church|cathedral|temple|museum|castle|palace|shrine|park|bridge|tower|gate|mosque|gardens?|baths?|fortress|fort|site|sanctuary|cave|monastery|theatre|stadium|house|tomb|ruins|mount|island|national|archaeological|ancient|old|of|the');
const OTHER = word("di|dell|della|delle|dei|degli|do|dos|das|da|des|du|le|les|l|et|und|der|die|von|van|im|am|chiesa|[ée]glise|igreja|capela|mus[ée]e|museu|ch[âa]teau|palais|palazzo|pal[áa]cio nacional d[eo]|forteresse|fortezza|bains|parc|parco|temple de|tempel|tempio|kirche|kloster|schloss|burg|turm|br[üu]cke|pont|ponte|porta|tour|mosqu[ée]e|moschea|moschee|jardin|giardino|cattedrale|cath[ée]drale|kathedrale|monast[èe]re|monastero|mosteiro|grotte|grotta|[îi]le|isola|insel|mont|berg|site du|site arch[ée]ologique|arch[ée]olog(?:ique|ico)|archeologic[oa]|nazionale|nationale?|storic[oa]|historique|arch[äa]ologisch\\w*");
/** El alfabeto de quien usa la aplicación en un idioma que no se escribe con letras latinas: para esa persona, 東大寺 o القاهرة se leen perfectamente. */
const OWN = ({ ar: /\p{Script=Arabic}/u, fa: /\p{Script=Arabic}/u, ur: /\p{Script=Arabic}/u, he: /\p{Script=Hebrew}/u, el: /\p{Script=Greek}/u, ru: /\p{Script=Cyrillic}/u, uk: /\p{Script=Cyrillic}/u, bg: /\p{Script=Cyrillic}/u, sr: /\p{Script=Cyrillic}/u, mk: /\p{Script=Cyrillic}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, zh: /\p{Script=Han}/u, ko: /\p{Script=Hangul}/u, th: /\p{Script=Thai}/u, hi: /\p{Script=Devanagari}/u, ka: /\p{Script=Georgian}/u, hy: /\p{Script=Armenian}/u } as Record<string, RegExp>)[lang.split('-')[0]];
/** Ni una letra de las suyas: quien no conozca ese alfabeto no lo puede leer (ni la voz decirlo). */
export const unreadable = (s: string) => FOREIGN.test(s) && !LATIN.test(s) && !OWN?.test(s);
/** En español, gallego, catalán y euskera se entiende antes el nombre en español; en los demás, el inglés, que es el que traen casi todos los sitios. */
const IBERIAN = /^(es|ca|gl|eu|ast|an|pt)\b/.test(lang);
/** «santuario Kamigamo» → «Santuario Kamigamo» */
const big = (s: string) => (/^\p{Ll}{2}/u.test(s) ? s[0].toUpperCase() + s.slice(1) : s);
const count = (s: string) => (s.match(/\p{Script=Latin}/gu) ?? []).length;

/** El nombre que se enseña de una ficha: si el suyo no se puede leer, el primero de los otros que sí (el paquete ya los trae por orden). */
export function readable(name: string, others: (string | undefined)[]): { name: string; local?: string } {
  const best = unreadable(name) ? others.flatMap((x) => (x ? x.split('|') : [])).find((x) => LATIN.test(x) && !FOREIGN.test(x)) : undefined;
  return best ? { name: big(best), local: name } : { name };
}

/** Elige entre todos los nombres de una ficha: al preparar los datos y en la guía. */
export function legible(name: string, alt?: string, article?: string): { name: string; local?: string } {
  // «Abadía de Westminster.»: el punto de quien escribió la ficha
  const plain = big(name.replace(/(?<=\p{Ll}{4})\.$/u, ''));
  if (!FOREIGN.test(plain) || OWN?.test(plain)) return { name: plain };
  if (LATIN.test(plain)) {
    // «Mosquée al-Quaraouiyine جامعة القرويين»: las dos escrituras juntas
    const only = plain.replace(/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]+/gu, ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—/·|,()]+|[\s\-–—/·|,(]+$/g, '');
    return count(only) >= 4 ? { name: only, local: name } : { name: plain };
  }
  const own = lang.split('-')[0], title = article?.startsWith(`${own}:`) ? article.slice(own.length + 1).replace(/\s*\([^)]*\)$/, '') : '';
  const l = [title, ...(alt ?? '').split('|')].filter((x) => LATIN.test(x) && !FOREIGN.test(x));
  const best = (title && l[0] === title ? title : undefined) ?? (IBERIAN ? l.find((x) => SPANISH.test(x) && !OTHER.test(x)) : l.find((x) => ENGLISH.test(x) && !OTHER.test(x))) ?? l.find((x) => !OTHER.test(x) && !ENGLISH.test(x))
    ?? l.find((x) => ENGLISH.test(x) && !OTHER.test(x)) ?? l[0];
  return best ? { name: big(best), local: name } : { name: plain };
}

/** Donde la división mayor se llama provincia; en los demás países, «región» vale para estados, óblast, prefecturas y condados. */
const PROVINCES = new Set(['ES', 'AR', 'BE', 'CA', 'CR', 'CU', 'DO', 'EC', 'IT', 'NL', 'PA', 'PH', 'TH', 'TR', 'VN', 'ZA']);
export const isProvince = (cc?: string | null) => !cc || PROVINCES.has(cc);
/** «la provincia de León», «el distrito de Braga», «la región de Toscana»; un nombre que no se puede leer se calla. */
/** «en la provincia de León», «in Tuscany», «(Toscane)»: lleno, para rematar una frase. */
export const inRegion = (name?: string, cc?: string | null): string =>
  !name || unreadable(name) ? msg(isProvince(cc) ? 'donde.en_la_provincia' : 'donde.en_la_region') : msg('donde.en_region', { sitio: regionName(name, cc) });
export function regionName(name?: string, cc?: string | null): string {
  if (!name || unreadable(name)) return msg(isProvince(cc) ? 'donde.la_provincia' : 'donde.la_region');
  if (lang !== 'es') return name;
  if (/^(provincia|regi[oó]n|prefectura|comunidad|comarca)\b/i.test(name)) return `la ${name[0].toLowerCase()}${name.slice(1)}`;
  if (/^(distrito|subdistrito|condado|departamento|estado|cant[oó]n|gobernaci[oó]n|[oó]blast)\b/i.test(name)) return `el ${name[0].toLowerCase()}${name.slice(1)}`;
  return isProvince(cc) ? `la provincia de ${name}` : `la región de ${name}`;
}

const TOWN = /^(((gran|peque[ñn]a) )?(ciudad|poblaci[oó]n|municipio|comuna|localidad|pueblo|villa(?=,| capital| espa[ñn]ola| y (?:municipio|capital))|aldea|asentamiento|barrio|parroquia civil|freguesia|city|town|village|municipality|commune|human settlement|hamlet|suburb))\b/i;
const ANCIENT = /roman|etrusc|grec|griega|antig|medieval|celt|[ií]ber|fenici|p[uú]nic|\bmaya|\binca|azteca|abandonad|ruina|arqueol|hist[oó]ric|palladian/i;
/** ¿Habla de una población de hoy? «Ciudad de Malta» o «comuna suiza», sí; «ciudad romana en Hispania» es un yacimiento. */
export const aboutTown = (description?: string) => !!description && TOWN.test(description) && !ANCIENT.test(description);

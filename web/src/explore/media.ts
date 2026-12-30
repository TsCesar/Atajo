/**
 * Textos, datos y fotos de un sitio para visitar: Wikipedia (CC BY-SA 4.0), Wikidata (CC0) y Wikimedia Commons
 * (la licencia y el autor de cada foto se enseñan con ella). Lo que no exista en las fuentes no se enseña.
 */
import { msg, num } from '../i18n/index.ts';
import { unit } from '../i18n/units.ts';
import type { Sight } from '../api/explore.ts';
import { articleOf as article, inOwn, readIn, READS, type Article } from '../api/article.ts';
import { getJson } from '../api/http.ts';

const COMMONS = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*';
const bare = (f: string) => f.replace(/^(File|Archivo|Fichier|Datei):/, '');
/** Miniatura de Commons. Anchos que ya tiene hechos su servidor: 250, 330, 500, 960, 1280. */
export type ThumbW = 250 | 330 | 500 | 960 | 1280;
/**
 * Los tamaños de miniatura que Wikimedia ya tiene hechos. Se pide el que hace falta para esos puntos de pantalla y no más: en una tableta de 1,5×
 * una tarjeta va bien con 250 píxeles, y son la cuarta parte de datos y de memoria que con 500.
 */
export const thumbFor = (css: number, dpr: number): ThumbW => { const need = css * Math.min(dpr, 2) * 0.8; return ([250, 330, 500, 960, 1280] as const).find((w) => w >= need) ?? 1280; };
export const commonsThumb = (file: string, width: ThumbW) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(bare(file))}?width=${width}`;

export interface Story { text: string; url: string; lang: string; title: string; image?: string }
const articleOf = (s: Pick<Sight, 'article'>) => article(s.article);
const pageUrl = (lang: string, title: string) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

/** Resumen del artículo. */
export async function storyOf(s: Sight, signal?: AbortSignal): Promise<Story | null> {
  const a0 = articleOf(s), a = a0 && (await inOwn(a0, signal));
  if (!a) return null;
  const j = await getJson(`https://${a.lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(a.title.replace(/ /g, '_'))}?redirect=true`, { signal, timeout: 9000 });
  return j?.extract ? { text: j.extract, url: j.content_urls?.mobile?.page ?? pageUrl(a.lang, a.title), lang: a.lang, title: j.title ?? a.title, image: j.thumbnail?.source } : null;
}

/** Corta por frases completas sin pasar de `max` letras. */
export function clip(t: string, max: number): string {
  const x = t.replace(/\s+/g, ' ').trim();
  if (x.length <= max) return x;
  const cut = x.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.» '), cut.lastIndexOf('.\u00a0'));
  return end > max * 0.4 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}
const SECTION: Record<'historia' | 'curiosidades', RegExp> = {
  historia: /^(historia|historia y .*|or[ií]genes?|antecedentes|history(?: and .*)?|histoire|geschichte|storia|hist[oòó]ri[ae]|historikk|geschiedenis|historia? .{1,12}|istori[ea]|dějiny|dejiny|történe[lt]e?m?|historie|tarihçe?|ιστορία|история|історія|تاريخ|التاريخ|歴史|历史|歷史|역사)$/iu,
  curiosidades: /^(curiosidades|leyendas?|an[eé]cdotas?|en la cultura popular|trivia|legends?|in popular culture|l[eé]gendes?|curiosit[aà]|llegendes?|curiositats|lendas?|legendak|trivia|legenden|leggende|legendy|legende|ciekawostki)$/iu,
};
/** Apartados «Historia» y «Curiosidades o leyendas» del texto plano de un artículo. */
export function sectionsOf(extract: string): { historia?: string; curiosidades?: string } {
  const out: { historia?: string; curiosidades?: string } = {};
  const parts = extract.split(/^(={2,4})\s*(.+?)\s*\1\s*$/m); // texto, nivel, título, texto…
  for (let i = 1; i + 2 < parts.length + 1; i += 3) {
    const lvl = parts[i].length, title = parts[i + 1]?.trim() ?? '';
    let body = parts[i + 2] ?? '';
    // El apartado puede empezar directamente con otro subtítulo: se toma el texto de sus subapartados
    for (let j = i + 3; !body.trim() && j < parts.length && parts[j].length > lvl; j += 3) body = parts[j + 2] ?? '';
    for (const k of ['historia', 'curiosidades'] as const) if (!out[k] && SECTION[k].test(title) && body.trim().length > 80) out[k] = clip(body, k === 'historia' ? 1100 : 700);
  }
  return out;
}
export async function deepStory(s: Sight, signal?: AbortSignal): Promise<{ historia?: string; curiosidades?: string } | null> {
  const a0 = articleOf(s), a = a0 && (await inOwn(a0, signal));
  if (!a) return null;
  const j = await getJson(`https://${a.lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=extracts&explaintext=1&exsectionformat=wiki&titles=${encodeURIComponent(a.title)}`, { signal, timeout: 12000 });
  const t = j?.query?.pages?.[0]?.extract;
  return typeof t === 'string' ? sectionsOf(t) : null;
}
/** Resúmenes de muchos sitios con pocas peticiones (guías para descargar). */
export async function manyStories(l: Sight[], signal?: AbortSignal, onPart?: (n: number) => void): Promise<Map<string, string>> {
  const out = new Map<string, string>(), by = new Map<string, Map<string, Sight[]>>();
  const own = new Map<string, Article>(), told = l.filter((s) => articleOf(s)); (await readIn(told.map((s) => articleOf(s)!), signal)).forEach((a, i) => own.set(told[i].id, a));
  for (const s of told) { const a = own.get(s.id)!; const m = by.get(a.lang) ?? by.set(a.lang, new Map()).get(a.lang)!, k = a.title.replace(/_/g, ' '); (m.get(k) ?? m.set(k, []).get(k)!).push(s); }
  let n = 0;
  for (const [lang, titles] of by) {
    const all = [...titles.keys()];
    for (let i = 0; i < all.length; i += 20) {
      const j = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=extracts&explaintext=1&exintro=1&exlimit=20&titles=${encodeURIComponent(all.slice(i, i + 20).join('|'))}`, { signal, timeout: 15000 }).catch((e) => { if (signal?.aborted) throw e; return null; });
      const from = new Map<string, string>((j?.query?.redirects ?? []).map((r: any) => [r.to, r.from]));
      for (const p of j?.query?.pages ?? []) if (p.extract) for (const s of [...(titles.get(p.title) ?? []), ...(titles.get(from.get(p.title) ?? '') ?? [])]) out.set(s.id, clip(p.extract, 1200));
      onPart?.((n += Math.min(20, all.length - i)));
    }
  }
  return out;
}

export interface Photo { file: string; thumb: string; full: string; author: string; license: string; licenseUrl?: string; page: string; title: string }
const strip = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
/** Solo licencias libres que permiten reutilizar la foto indicando autor y licencia. */
const FREE = /^(cc0|cc[ -]by(?!-?n)|public domain|pd\b|gfdl|fal\b|attribution|no restrictions|ogl|copyrighted free use)/i;
const PROPS = '&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=960&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|ObjectName|Credit';
export function readPhotos(j: any): Photo[] {
  return (j?.query?.pages ?? []).flatMap((p: any) => {
    const i = p.imageinfo?.[0], m = i?.extmetadata ?? {}, lic = strip(m.LicenseShortName?.value ?? '');
    if (!i?.thumburl || !/^image\/(jpeg|png|webp|tiff)$/.test(i.mime ?? '') || (i.width ?? 0) < 600 || !FREE.test(lic)) return [];
    return [{ file: bare(String(p.title)), thumb: i.thumburl, full: i.url, author: strip(m.Artist?.value ?? '').slice(0, 90) || strip(m.Credit?.value ?? '').slice(0, 90) || msg('guias.autor_desconocido'), license: lic.slice(0, 40), ...(m.LicenseUrl?.value ? { licenseUrl: m.LicenseUrl.value } : {}), page: i.descriptionurl, title: strip(m.ObjectName?.value ?? '').slice(0, 90) }];
  });
}
/** Fotos de un sitio: la principal, las de su categoría en Commons y, si faltan, las hechas allí mismo. */
export async function photosOf(s: Sight, signal?: AbortSignal, max = 12): Promise<Photo[]> {
  const ask = (q: string) => getJson(`${COMMONS}${q}${PROPS}`, { signal, timeout: 10000 }).then(readPhotos).catch((e) => { if (signal?.aborted) throw e; return [] as Photo[]; });
  const cat = s.wd ? getJson(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&origin=*&entity=${s.wd}&property=P373`, { signal, timeout: 8000 }).then((j) => j?.claims?.P373?.[0]?.mainsnak?.datavalue?.value as string | undefined).catch(() => undefined) : Promise.resolve(undefined);
  const main = s.image?.file ? ask(`&titles=${encodeURIComponent('File:' + s.image.file)}`) : Promise.resolve([]);
  const c = await cat, more = c ? await ask(`&generator=categorymembers&gcmtype=file&gcmlimit=${max + 10}&gcmtitle=${encodeURIComponent('Category:' + c)}`) : [];
  const out = [...(await main), ...more];
  if (out.length < 4) out.push(...(await ask(`&generator=geosearch&ggsnamespace=6&ggscoord=${s.at[1]}|${s.at[0]}&ggsradius=80&ggslimit=${max}`)));
  return [...new Map(out.map((p) => [p.file, p])).values()].slice(0, max);
}
/** Autor y licencia de varias fotos a la vez (hasta 50 por petición). */
export async function credits(files: string[], signal?: AbortSignal): Promise<Map<string, Photo>> {
  const out = new Map<string, Photo>();
  for (let i = 0; i < files.length; i += 40) for (const p of readPhotos(await getJson(`${COMMONS}&titles=${encodeURIComponent(files.slice(i, i + 40).map((f) => 'File:' + bare(f)).join('|'))}${PROPS}`, { signal, timeout: 15000 }).catch(() => null))) out.set(p.file, p);
  return out;
}

/** Datos sueltos de Wikidata: época, autor, estilo, altura, visitantes. */
export async function factsOf(wd: string, signal?: AbortSignal): Promise<{ k: string; v: string }[]> {
  const j = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=${wd}`, { signal, timeout: 10000 });
  const c = j?.entities?.[wd]?.claims ?? {};
  const best = (p: string): any[] => { const l = (c[p] ?? []).filter((x: any) => x.rank !== 'deprecated' && x.mainsnak?.datavalue); const pref = l.filter((x: any) => x.rank === 'preferred'); return pref.length ? pref : l; };
  const items = (p: string, n = 3) => best(p).slice(0, n).map((x) => x.mainsnak.datavalue.value?.id as string).filter(Boolean);
  const need = [...new Set([...items('P84'), ...items('P149'), ...items('P1435', 2), ...items('P170', 2)])];
  const lab = need.length ? (await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=labels&languages=${READS.join('|')}&ids=${need.join('|')}`, { signal, timeout: 10000 }).catch(() => null))?.entities ?? {} : {};
  const names = (p: string, n = 3) => items(p, n).map((q) => READS.map((l) => lab[q]?.labels?.[l]?.value).find(Boolean)).filter(Boolean).join(', ');
  const out: { k: string; v: string }[] = [], t = best('P571')[0]?.mainsnak.datavalue.value;
  if (t) { const y = parseInt(t.time.slice(0, t.time.indexOf('-', 1)), 10), a = Math.abs(y); out.push({ k: msg('guias.epoca'), v: t.precision >= 9 ? `${a}${y < 0 ? ' a. C.' : ''}` : t.precision === 7 ? msg('guias.siglo', { siglo: roman(Math.ceil(a / 100)), x: y < 0 ? ' a. C.' : '' }) : t.precision === 8 ? msg('guias.decada_de', { a }) : msg('guias.hacia', { a, x: y < 0 ? ' a. C.' : '' }) }); }
  if (names('P84')) out.push({ k: msg('guias.arquitecto', { n: items('P84').length }), v: names('P84') });
  if (names('P170', 2)) out.push({ k: msg('guias.autor'), v: names('P170', 2) });
  if (names('P149')) out.push({ k: msg('guias.estilo'), v: names('P149') });
  const h = best('P2048')[0]?.mainsnak.datavalue.value;
  if (h?.unit?.endsWith('Q11573')) out.push({ k: msg('guias.altura'), v: unit(+h.amount, 'meter', 2) });
  const v = best('P1174').map((x) => ({ n: +x.mainsnak.datavalue.value.amount, y: x.qualifiers?.P585?.[0]?.datavalue?.value?.time?.slice(1, 5) })).filter((x) => x.n > 0 && x.y).sort((a, b) => b.y.localeCompare(a.y))[0];
  if (v) out.push({ k: msg('guias.visitantes'), v: msg('guias.en', { n: num(v.n), y: v.y }) });
  if (names('P1435', 2)) out.push({ k: msg('guias.proteccion'), v: names('P1435', 2) });
  return out;
}
const roman = (n: number) => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((s, [v, r]) => { while (n >= (v as number)) { s += r; n -= v as number; } return s; }, '');

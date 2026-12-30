/**
 * En qué lengua se lee un artículo de Wikipedia: la de la interfaz, si lo hay; si no, la más cercana de las que se entienden. Los paquetes de lugares traen
 * el español o, si no existe, el de allí: a quien usa Atajo en otro idioma se le busca el suyo por los enlaces entre Wikipedias.
 */
import { lang } from '../i18n/index.ts';
import { getJson } from './http.ts';

export interface Article { lang: string; title: string }
/** «es:Catedral de León» */
export const articleOf = (s: string | undefined): Article | null => { const m = /^([a-z][a-z-]+):(.+)$/.exec(s ?? ''); return m ? { lang: m[1], title: m[2] } : null; };
const own = lang.split('-')[0];
/** Por orden: la propia, el español para quien usa otra lengua de la península, y el inglés. */
export const READS: string[] = [...new Set([own === 'nb' ? 'no' : own, ...(/^(ca|gl|eu|ast|an|pt)$/.test(own) ? ['es'] : []), 'en', 'es'])];
const rank = (l: string) => { const i = READS.indexOf(l); return i < 0 ? 99 : i; };
const seen = new Map<string, Article>();
const key = (a: Article) => `${a.lang}:${a.title.replace(/_/g, ' ')}`;

/** Los mismos artículos en la mejor lengua que tengan. Los que no se han podido mirar, como estaban. */
export async function readIn(list: Article[], signal?: AbortSignal): Promise<Article[]> {
  // En español ya vienen elegidos de los datos: solo se pregunta por los que no lo están
  const ask = new Map<string, Article[]>();
  if (own !== 'es') for (const a of list) if (rank(a.lang) > 0 && !seen.has(key(a))) (ask.get(a.lang) ?? ask.set(a.lang, []).get(a.lang)!).push(a);
  for (const [from, l] of ask) for (let i = 0; i < l.length; i += 40) {
    const part = l.slice(i, i + 40), at = `https://${from}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=langlinks&lllimit=max&titles=${encodeURIComponent(part.map((a) => a.title.replace(/_/g, ' ')).join('|'))}`;
    // Primero, solo la propia; si a alguno le falta, las demás que se entienden
    let left = part;
    for (const want of READS.slice(0, Math.min(3, rank(from)))) {
      if (!left.length) break;
      const j = await getJson(`${at}&lllang=${want}`, { signal, timeout: 9000 }).catch((e) => { if (signal?.aborted) throw e; return null; });
      if (!j) break;
      const back = new Map<string, string>([...(j.query?.normalized ?? []), ...(j.query?.redirects ?? [])].map((r: { from: string; to: string }) => [r.from, r.to])), to = new Map<string, string>((j.query?.pages ?? []).filter((p: any) => p.langlinks?.[0]?.title).map((p: any) => [p.title, p.langlinks[0].title]));
      left = left.filter((a) => { let t = a.title.replace(/_/g, ' '); for (let k = 0; k < 3 && back.has(t); k++) t = back.get(t)!; const n = to.get(t); if (!n) return true; seen.set(key(a), { lang: want, title: n }); return false; });
    }
    for (const a of left) if (!signal?.aborted) seen.set(key(a), a);
  }
  return list.map((a) => seen.get(key(a)) ?? a);
}
export const inOwn = async (a: Article, signal?: AbortSignal): Promise<Article> => (own === 'es' || rank(a.lang) === 0 ? a : (await readIn([a], signal))[0]);

const FEW = /(^|\s)(de|del|la|las|el|los|en|una?|con|por|que|y|su|al)(?=[\s,.;:)]|$)/gi, SURE = /(^|\s)(el|los|las|y|una|del|con)(?=[\s,.;:)]|$)/i, NOT = /(^|\s)(os|uma|com|não|do|da|dos|das|amb|dels|els|les|il|della|gli|unha|cun|ea|du|des|et)(?=[\s,.;:)]|$)/i;
/**
 * ¿Está en español un texto que se va a enseñar con la interfaz en otro idioma? Los registros oficiales de turismo solo describen sus sitios en la lengua
 * de allí: se enseña, porque es lo que hay, y se dice en qué idioma está.
 */
export function inSpanishHere(s: string | undefined): boolean {
  if (own === 'es' || !s) return false;
  const words = s.split(/\s+/).length, n = s.match(FEW)?.length ?? 0;
  return n >= 2 && n / words > 0.2 && SURE.test(s) && !NOT.test(s);
}

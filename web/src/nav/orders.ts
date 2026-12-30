/** Cómo se dicen las órdenes en el idioma de la interfaz: varias formas por orden, en sus textos (orden.*). El español va por reglas (voicecmd.ts). */
import { maybe } from '../i18n/index.ts';
import { fold } from '../search/text.ts';

export const plain = (s: string): string => fold(s.replace(/['’ʼ`´]/g, ' '));
const forms = new Map<string, string[]>();
/** Las formas de una orden, de la más larga a la más corta. */
export const saying = (k: string): string[] => { let l = forms.get(k); if (!l) forms.set(k, (l = (maybe(`orden.${k}`) ?? '').split('|').map(plain).filter(Boolean).sort((a, b) => b.length - a.length))); return l; };
/** ¿Está dicha en algún sitio de la frase? */
export const says = (s: string, k: string): boolean => saying(k).some((p) => ` ${s} `.includes(` ${p} `));
/** Con cuál empieza la frase. */
export const starts = (s: string, k: string): string | undefined => saying(k).find((p) => s === p || s.startsWith(`${p} `));

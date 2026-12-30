/**
 * Con qué nombre se rotula el mapa: en el idioma de la interfaz; si no lo tiene, con letras que se puedan leer; y si no, como se escribe allí. Los
 * mapas (los de internet y los descargados) traen los nombres en decenas de idiomas y uno con letras latinas (`name:latin`).
 */
import type { ExpressionSpecification as Ex } from 'maplibre-gl';
import { lang } from '../i18n/index.ts';

const base = lang.split('-')[0];
const LATIN = !/^(ar|fa|ur|he|hi|mr|ne|bn|ta|te|kn|ml|th|my|km|lo|ja|ko|zh|ru|uk|be|bg|sr|mk|el|ka|hy|kk|mn|am)$/.test(base) || /-Latn/i.test(lang);
export const NAME_KEYS: string[] = [...new Set([`name:${lang}`, `name:${base}`, ...(base === 'nb' || base === 'nn' ? ['name:no'] : []), ...(/^(ca|gl|eu|ast|an)$/.test(base) ? ['name:es'] : []), ...(LATIN ? ['name:latin'] : []), 'name'])];
export const NAME: Ex = ['coalesce', ...NAME_KEYS.map((k) => ['get', k])] as unknown as Ex;
export const nameOf = (p: Record<string, unknown>): string => String(NAME_KEYS.map((k) => p[k]).find(Boolean) ?? '');

/**
 * Parejas de palabras del índice de nombres. En una palabra muy corriente («pizzeria», «michele») el índice solo guarda los más
 * conocidos, así que «Pizzeria da Michele», hecho solo de palabras corrientes, no salía por ninguna de ellas si quedaba lejos: en
 * España, el 3,7 % de las fichas. Para esos se guarda en qué celdas hay alguno con cada dos de sus palabras.
 */
import { msg } from '../i18n/index.ts';
import { sound, STOP, tokens } from '../search/text.ts';

export interface PairDir { /** primera pareja de cada trozo */ p: string[]; len: number[]; off: number }
/** `w`: parejas ordenadas, sin lo que comparten con la anterior; `c`: celdas de cada una (diferencias). */
export interface PairJson { w: string[]; c: number[][] }
export const PAIRS_PER = 2500;

export const pairWords = (name: string) => [...new Set(tokens(name).key.map(sound))].filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w));
/** Las parejas de un nombre. En uno muy largo, las de sus seis palabras más largas, que son las que se escriben. */
export function pairsOf(words: string[]): string[] {
  const l = words.length > 6 ? [...words].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)).slice(0, 6) : words, out: string[] = [];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) out.push(l[i] < l[j] ? `${l[i]} ${l[j]}` : `${l[j]} ${l[i]}`);
  return out;
}
export function encodePairs(l: { k: string; c: number[] }[]): PairJson {
  let prev = '';
  return {
    w: l.map(({ k }) => { let s = 0; while (s < 35 && s < prev.length && s < k.length && prev[s] === k[s]) s++; prev = k; return s.toString(36) + k.slice(s); }),
    c: l.map(({ c }) => c.map((v, i) => (i ? v - c[i - 1] : v))),
  };
}
export function decodePairs(j: PairJson): Map<string, number[]> {
  if (!Array.isArray(j?.w) || !Array.isArray(j.c) || j.w.length !== j.c.length) throw new Error(msg('pairs.indice_de_parejas_danado'));
  const out = new Map<string, number[]>();
  let prev = '';
  j.w.forEach((x, i) => { prev = prev.slice(0, parseInt(x[0], 36)) + x.slice(1); let at = 0; out.set(prev, j.c[i].map((d) => (at += d))); });
  return out;
}

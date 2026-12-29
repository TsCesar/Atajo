/**
 * Una descarga a la vista: el mismo trazo del icono, la carretera larga en tenue y lo ya hecho encima, con la flecha donde va de verdad. Nada gira
 * por girar: si la línea no avanza es que no está bajando, y se dice por qué.
 */
import { Rich } from './rich.tsx';
import { low, msg } from '../i18n/index.ts';
import { unit } from '../i18n/units.ts';
import { useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { push } from '../state/app.ts';
import { downloads, going, metered, useData, type Download } from '../state/downloads.ts';
import { netInfo } from '../state/net.ts';
import { Btn, Icon, type IconName } from './kit.tsx';
import { level, move, ms } from './motion.ts';

export const mb = (b: number) => (b >= 1e9 ? unit(b / 1e9, 'gigabyte', 1) : b >= 1e6 ? unit(Math.round(b / 1e6), 'megabyte') : unit(Math.max(1, Math.round(b / 1e3)), 'kilobyte'));
const speedOf = (b: number) => (b >= 1e6 ? unit(b / 1e6, 'megabyte-per-second', 1) : unit(Math.round(b / 1e3), 'kilobyte-per-second'));
export const etaOf = (s: number) => (s < 0 ? '' : s < 60 ? msg('descarga.menos_de', { dur: unit(1, 'minute') }) : s < 3600 ? msg('descarga.unos', { dur: unit(Math.round(s / 60), 'minute') }) : msg('descarga.unas', { dur: unit(s / 3600, 'hour', 1) }));
const STATE: Record<Download['state'], string> = {
  queued: msg('descarga.en_cola'), downloading: msg('descarga.descargando'), paused: msg('descarga.en_pausa'), waiting: msg('descarga.esperando_a_una_red_wifi'), verifying: msg('descarga.comprobando_que_esta_completa'),
  done: msg('descarga.lista_para_usar_sin_conexion'), error: msg('descarga.parada'), cancelled: msg('descarga.cancelada'), capped: msg('descarga.parte_completa_hasta_el_tope_de_50_mb'),
};
const SIGN: Partial<Record<Download['state'], IconName>> = { paused: 'pause', waiting: 'wifi-slash', verifying: 'shield-check', done: 'check-circle', error: 'warning-circle', capped: 'pause' };
export const stateOf = (s: Download['state']) => (s === 'waiting' && !netInfo.value.online ? msg('descarga.esperando_a_tener_conexion') : STATE[s]);
/** Nunca 100 antes de estar: el último uno por ciento es comprobar que ha llegado bien. */
export const pctOf = (d: Pick<Download, 'done' | 'total' | 'state'>) => (d.state === 'done' ? 100 : d.total > 0 ? Math.min(99, Math.floor((d.done / d.total) * 100)) : 0);

const ROAD = 'M12 49H86C120 49 116 17 150 17H192C226 17 222 40 256 40H302', AT = `path('${ROAD}')`;
export function Road({ pct, state, label }: { pct: number; state: Download['state']; label: string }) {
  const at = Math.max(0, Math.min(100, pct));
  return (
    <svg class={`dl-road ${state}`} viewBox="0 0 320 66" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(at)} aria-label={label}>
      <path class="base" d={ROAD} />
      <path class="done" d={ROAD} pathLength={100} style={{ strokeDashoffset: 100 - at }} />
      {state === 'downloading' && level() === 'full' && at > 6 && [0, 1, 2].map((k) => <circle key={k} class="go" r="2.3" style={{ offsetPath: AT, '--to': `${at}%`, animationDelay: `${k * -620}ms` }} />)}
      <g class="tip" style={{ offsetPath: AT, offsetDistance: `${at}%` }}><path d="M-9 -11L3 0L-9 11" /></g>
    </svg>
  );
}

/** Desde qué botón se ha empezado: la tarjeta sale de él. */
let born: { from: DOMRect; t: number } | null = null;
/** Se llama al empezar una descarga. Lleva arriba, donde están las descargas, y la siguiente tarjeta nueva crece desde el botón. */
export function bornFrom(el: Element | null | undefined) {
  born = el ? { from: el.getBoundingClientRect(), t: performance.now() } : null;
  el?.closest('.page-body')?.scrollTo({ top: 0 });
}

export function DownloadCard({ d }: { d: Download }) {
  const el = useRef<HTMLDivElement>(null), open = useSignal(false), pct = pctOf(d), on = going(d), live = d.state === 'downloading';
  useLayoutEffect(() => {
    const b = born, card = el.current;
    if (!b || !card || performance.now() - b.t > 1500 || !ms(1)) return;
    born = null;
    // Lo que se mueve es una copia del botón: la tarjeta, con sus textos, no se estira
    const to = card.getBoundingClientRect(), g = document.createElement('i');
    g.className = 'dl-ghost'; g.style.cssText = `left:${b.from.left}px;top:${b.from.top}px;width:${b.from.width}px;height:${b.from.height}px`;
    document.body.append(g);
    void move(g, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: `translate(${to.left + to.width / 2 - b.from.left - b.from.width / 2}px, ${to.top + to.height / 2 - b.from.top - b.from.height / 2}px) scale(${to.width / b.from.width}, ${to.height / b.from.height})`, opacity: 0 }], 420, { easing: 'cubic-bezier(0.4, 0, 0.15, 1)' }).then(() => g.remove());
    void move(card, [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], 420, { easing: 'linear' });
  }, []);
  const ready = d.parts.filter((p) => p.state === 'done').length;
  return (
    <div class={`dl-card ${d.state}`} role="group" aria-label={msg('descarga.descarga_de', { nombre: d.name })} ref={el}>
      <div class="dl-head"><b>{d.name}</b><span class="dl-pct">{pct}<small> %</small></span></div>
      <p class="dl-state" role="status">{SIGN[d.state] && <Icon n={SIGN[d.state]!} s={17} />}{stateOf(d.state)}</p>
      <Road pct={d.total > 0 ? (d.state === 'done' ? 100 : (d.done / d.total) * 100) : 0} state={d.state} label={msg('descarga.descarga_de', { nombre: d.name })} />
      <dl class="dl-nums">
        <div><dt>{msg('descarga.descargado')}</dt><dd>{d.bytes !== undefined ? mb(d.bytes) : d.total > 1000 ? <Rich k="descarga.de" v={{ hecho: mb(d.done), total: mb(d.total) }} /> : '—'}</dd></div>
        {live && <div><dt>{msg('descarga.velocidad')}</dt><dd>{d.speed > 0 ? speedOf(d.speed) : '—'}</dd></div>}
        {live && <div><dt>{msg('descarga.queda_2')}</dt><dd>{d.eta >= 0 ? etaOf(d.eta) : msg('descarga.calculando')}</dd></div>}
      </dl>
      {d.error && <p class="dl-error">{d.error}</p>}
      {d.parts.length > 1 && (
        <>
          <button type="button" class="dl-more" aria-expanded={open.value} onClick={() => (open.value = !open.value)}>{msg('descarga.de_partes_listas', { listas: ready, partes: d.parts.length })}<Icon n={open.value ? 'caret-up' : 'caret-down'} s={16} /></button>
          {open.value && <ul class="dl-parts">{d.parts.map((p) => <li key={p.id} class={p.state}><span>{p.name}</span><i>{p.state === 'done' ? <Icon n="check" s={16} /> : p.state === 'error' ? <Icon n="warning-circle" s={16} /> : p.state === 'queued' ? msg('descarga.en_cola') : `${Math.floor(p.frac * 100)}\u00a0%`}</i></li>)}</ul>}
        </>
      )}
      <div class="dl-acts">
        {d.state === 'waiting' && netInfo.value.online && metered.value && <Btn n="download-simple" label={msg('descarga.usar_datos_moviles')} onClick={() => useData(d.ids)} />}
        {on && d.error && <Btn n="arrows-clockwise" label={msg('descarga.reanudar_lo_parado')} kind="main" onClick={d.resume} />}
        {d.state === 'done' ? <Btn n="check" label={msg('descarga.hecho')} kind="main" onClick={d.dismiss} /> : on ? <Btn n="pause" label={msg('descarga.pausar')} onClick={d.pause} /> : <Btn n="play" label={d.state === 'capped' ? msg('descarga.seguir_con_lo_que_falta') : msg('descarga.reanudar')} kind="main" onClick={d.resume} />}
        {d.state !== 'done' && <Btn n="x" label={msg('comun.cancelar')} onClick={d.cancel} />}
      </div>
    </div>
  );
}

/** Resumen en una línea: «Castilla y León: 43 %, quedan unos 3 min». */
export const downloadLine = (): string => {
  const l = downloads.value.filter((d) => d.state !== 'done'), d = l.find((x) => x.state === 'downloading') ?? l[0];
  if (!d) return '';
  return `${l.length > 1 ? `${msg('descarga.varias', { n: l.length })} ` : ''}${d.name}: ${d.state === 'downloading' || d.state === 'verifying' ? `${pctOf(d)}\u00a0%${d.state === 'downloading' && d.eta >= 0 ? `, ${d.eta < 60 ? msg('descarga.queda', { eta: etaOf(d.eta) }) : msg('descarga.quedan', { eta: etaOf(d.eta) })}` : ''}` : low(stateOf(d.state))}`;
};
/** La descarga que está en marcha, en la pantalla de inicio: se sabe cómo va sin entrar a mirarla. */
export function DownloadStrip() {
  const l = downloads.value.filter((d) => d.state !== 'done'), d = l.find((x) => x.state === 'downloading') ?? l[0];
  if (!d) return null;
  return (
    <button type="button" class={`dl-strip ${d.state}`} onClick={() => push({ id: 'offline' })} aria-label={msg('descarga.mapas_sin_conexion', { estado: downloadLine() })}>
      <Icon n={d.state === 'downloading' || d.state === 'queued' ? 'download-simple' : SIGN[d.state] ?? 'download-simple'} s={20} />
      <span><b>{d.name}</b><small>{d.state === 'downloading' ? [`${pctOf(d)}\u00a0%`, d.speed > 0 && speedOf(d.speed), d.eta >= 0 && etaOf(d.eta)].filter(Boolean).join(' · ') : stateOf(d.state)}</small></span>
      <Icon n="caret-right" s={18} />
      <i class="dl-line"><i style={{ transform: `scaleX(${d.total ? Math.min(1, d.done / d.total) : 0})` }} /></i>
    </button>
  );
}

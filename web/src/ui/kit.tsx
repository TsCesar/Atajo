import { msg, rtl } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { view } from '../map/view.ts';
import { hazardSvg } from '../map/images.ts';
import { MAKI } from '../map/maki.gen.ts';
import { signOf, SIGN } from '../map/signs.ts';
import { stack } from '../state/app.ts';
import type { Hazard } from '../types.ts';
import { ICONS } from './icons.gen.ts';
import { EASE_IN, leave, move as anim } from './motion.ts';

export type IconName = keyof typeof ICONS;

/** Los que señalan hacia delante o hacia atrás en la lectura, y no a la derecha o a la izquierda de verdad: en árabe o en hebreo van al revés. */
const AHEAD = /^(arrow-(left|right|square-out)|caret-(left|right)|paper-plane-(right|tilt)|list-(bullets|checks|numbers)|sign-out|list)$/;
export const Icon = ({ n, s = 24, class: c }: { n: IconName; s?: number; class?: string }) => (
  <svg class={`ic ${rtl && AHEAD.test(n) ? 'ahead ' : ''}${c ?? ''}`} width={s} height={s} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
    <path d={ICONS[n]} />
  </svg>
);

/** Icono de categoría de sitio (los mismos del mapa). */
export const PlaceIcon = ({ n, s = 18 }: { n?: string; s?: number }) => {
  if (n === 'road') return <Icon n="road-horizon" s={s + 2} />;
  if (n && !MAKI[n] && n in ICONS) return <Icon n={n as IconName} s={s + 2} />;
  return (
    <svg class="ic" width={s} height={s} viewBox="0 0 15 15" fill="currentColor" aria-hidden="true">
      <path d={MAKI[n ?? 'marker'] ?? MAKI.marker} />
    </svg>
  );
};

export const HazardSign = ({ h, s = 40 }: { h: Pick<Hazard, 'kind' | 'limit'>; s?: number }) => (
  <span class="hz-sign" style={{ width: `${s}px`, height: `${s}px` }} dangerouslySetInnerHTML={{ __html: hazardSvg(h.kind, h.limit) }} />
);

/** Cajetín de carretera con sus colores oficiales. */
export const Shield = ({ r, motorway }: { r: string; motorway?: boolean }) => {
  const c = SIGN[signOf(r, motorway)];
  return (
    <span class="shield" style={{ background: c.bg, color: c.fg }}>
      {r}
    </span>
  );
};

interface BtnProps {
  n?: IconName;
  label: string;
  kind?: 'main' | 'soft' | 'plain' | 'danger';
  hideLabel?: boolean;
  disabled?: boolean;
  class?: string;
  onClick?: (e: MouseEvent) => void;
}
export const Btn = ({ n, label, kind = 'soft', hideLabel, class: c, ...p }: BtnProps) => (
  <button type="button" class={`btn ${kind} ${hideLabel ? 'only' : ''} ${c ?? ''}`} aria-label={label} {...p}>
    {n && <Icon n={n} s={hideLabel ? 24 : 20} />}
    {!hideLabel && <span>{label}</span>}
  </button>
);

export const Fab = ({ n, label, on, onClick, class: c }: { n: IconName; label: string; on?: boolean; onClick: () => void; class?: string }) => (
  <button type="button" class={`fab ${on ? 'on' : ''} ${c ?? ''}`} aria-label={label} aria-pressed={on} onClick={onClick}>
    <Icon n={n} s={25} />
  </button>
);

export const Row = ({ lead, title, sub, end, onClick, class: c, id, expanded }: { /** para encontrar la fila de un sitio */ id?: string; /** despliega algo debajo */ expanded?: boolean; lead?: ComponentChildren; title: ComponentChildren; sub?: ComponentChildren; end?: ComponentChildren; onClick?: () => void; class?: string }) => {
  const main = <>{lead && <span class="row-lead">{lead}</span>}<span class="row-main"><span class="row-title">{title}</span>{sub && <span class="row-sub">{sub}</span>}</span></>;
  if (!onClick) return <div class={`row ${c ?? ''}`} data-id={id}>{main}{end && <span class="row-end">{end}</span>}</div>;
  // Los botones del final van fuera del de la fila: dentro, pulsar «Borrar» pulsaba también la fila, y un lector de pantalla no los encontraba
  return (
    <div class={`row tap ${c ?? ''}`} data-id={id} aria-current={id && c === 'sel' ? 'true' : undefined} onClick={onClick}>
      <button type="button" class="row-hit" aria-expanded={expanded}>{main}</button>
      {end && <span class="row-end" onClick={(e) => { if ((e.target as Element).closest('button, a, input, select')) e.stopPropagation(); }}>{end}</span>}
    </div>
  );
};

export const Toggle = ({ on, label, sub, onChange }: { on: boolean; label: string; sub?: string; onChange: (b: boolean) => void }) => (
  <button type="button" class="row toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
    <span class="row-main">
      <span class="row-title">{label}</span>
      {sub && <span class="row-sub">{sub}</span>}
    </span>
    <span class={`switch ${on ? 'on' : ''}`} />
  </button>
);

export function Choice<T extends string | number>({ value, options, onChange, label, show }: { /** enseña el nombre encima */ show?: boolean; value: T; options: { v: T; label: string; n?: IconName }[]; onChange: (v: T) => void; label: string }) {
  const box = (
    <div class={`choice ${options.length > 4 ? 'many' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.v} role="radio" aria-checked={o.v === value} class={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.n && <Icon n={o.n} s={22} />}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
  return show ? <><span class="choice-l" aria-hidden="true">{label}</span>{box}</> : box;
}

// --- medidas de la ventana ---------------------------------------------------------------------------------

export const size = signal({ w: 0, h: 0 });
/** En la ventana flotante de Atajo (la que queda al minimizar en ruta) solo se ve el cartel, la velocidad y el mapa. */
export const pip = signal(false);
/** Vuelve a mirar cuánto mide la ventana. Solo cambia algo si de verdad ha cambiado. */
export const upd = () => { if (size.peek().w !== innerWidth || size.peek().h !== innerHeight) size.value = { w: innerWidth, h: innerHeight }; };
/** márgenes del sistema: barra de estado, barra de gestos, cámara */
export const safe = signal({ top: 0, right: 0, bottom: 0, left: 0 });
if (typeof window !== 'undefined') {
  upd();
  addEventListener('resize', upd);
}
/**
 * Disposición en horizontal con panel lateral: móviles tumbados, tablets de 7-8" (unos 600 dp de alto) y
 * tablets grandes o pantallas de coche anchas, donde una hoja centrada abajo desperdicia el mapa.
 */
export const landscape = () => size.value.w > size.value.h && (size.value.h < 620 || size.value.w >= 960);

// --- hoja inferior --------------------------------------------------------------------------------------------

/**
 * Hoja que se arrastra entre varias alturas. `peek` se mide sola: es lo que ocupa la cabecera.
 * En horizontal se convierte en un panel lateral.
 */
/** Separación entre el panel lateral y la barra del sistema (o el borde) en horizontal. */
const SIDE_GAP = 12;
/** Por dónde entra lo que va a un lado: por donde se empieza a leer. */
const ASIDE = `translateX(${rtl ? 28 : -28}px)`;
/** Lo que tapan la hoja (`start`, al lado por el que se empieza a leer) y los botones (`end`), más los márgenes del sistema. */
export const beside = (start: number, end: number, top: number, bottom: number) => { const x = safe.value; return { top: x.top + top, bottom: x.bottom + bottom, left: x.left + (rtl ? end : start), right: x.right + (rtl ? start : end) }; };

/** Cómo estaba cada hoja de las que siguen abiertas más abajo: al volver a ella está igual de alta y por el mismo renglón. */
const was = new Map<string, { at: 0 | 1 | 2; y: number }>();
stack.subscribe((l) => { for (const k of [...was.keys()]) { const [i, id] = k.split('|'); if (l[+i]?.id !== id) was.delete(k); } });
const placeIn = (id: string) => { const l = stack.peek(); return `${l.length - 1}|${l[l.length - 1].id}|${id}`; };

/** La última hoja que se ha quitado y lo que enseñaba: la siguiente sale desde ahí, como si fuera la misma. */
let gone: { h: number; t: number } | null = null, mounted = 0;
/** La primera hoja sale con la aplicación, ya en su sitio: medirla ahí para moverla obligaba a colocar toda la pantalla dos veces al arrancar. */
let cold = true;

export function Sheet({ head, children, start = 0, half = 0.5, full = true, id, above }: { head: ComponentChildren; children?: ComponentChildren; start?: 0 | 1 | 2; half?: number; full?: boolean; id: string; above?: number }) {
  const box = useRef<HTMLDivElement>(null), headEl = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const [headH, setHeadH] = useState(140);
  const key = useRef(''), now = useRef<{ at: 0 | 1 | 2; y: number }>({ at: start, y: 0 });
  if (!key.current) { key.current = placeIn(id); now.current = was.get(key.current) ?? now.current; }
  const [at, setAt] = useState<0 | 1 | 2>(now.current.at);
  now.current.at = at;
  const side = landscape();
  // De lado flota por encima de la barra del sistema; abajo llega al borde y reserva ese margen dentro
  // Un móvil tumbado no tiene alto para una cabecera fija y una lista: el panel se desplaza entero
  const H = size.value.h, low = side && H < 480, lift = side ? safe.value.bottom + SIDE_GAP : 0, max = H - safe.value.top - lift - (side ? 24 : 10);
  // La parte plegada incluye siempre el margen de los botones del sistema: nada queda debajo de ellos
  const peek = headH + (side ? 0 : safe.value.bottom);
  const snapsOf = (hh: number) => { const p = hh + (side ? 0 : safe.value.bottom); return [Math.min(p, max), side ? max : Math.min(max, Math.max(p, H * half)), full ? max : Math.min(max, Math.max(p, H * half))]; };
  const snaps = snapsOf(headH), h = snaps[at], shown = useRef(h);
  shown.current = h;
  // De lado (horizontal) es un panel: su contenido se desplaza con el dedo en cualquier posición.
  // Abajo (vertical), el dedo mueve la hoja hasta que está abierta del todo, y entonces desplaza.
  const scrolls = side || at === 2;

  useLayoutEffect(() => {
    const el = headEl.current!;
    const ro = new ResizeObserver(() => setHeadH(el.offsetHeight));
    ro.observe(el);
    // La hoja pasa de la altura de la anterior a la suya, y lo que lleva dentro aparece; si no había ninguna, sube desde abajo o entra de lado
    const p = gone && performance.now() - gone.t < 250 ? gone : null, still = cold, b = box.current!, real = still ? 0 : snapsOf(el.offsetHeight)[now.current.at];
    gone = null; cold = false; mounted++;
    if (still) { /* ya está */ } else if (side) void anim(b, p ? [{ opacity: 0.6 }, { opacity: 1 }] : [{ opacity: 0, transform: ASIDE }, { opacity: 1, transform: 'none' }], p ? 140 : 240);
    else if (Math.abs((p?.h ?? 0) - real) > 3) void anim(b, [{ transform: `translateY(${max - (p?.h ?? 0)}px)` }, { transform: `translateY(${max - real}px)` }], 280);
    if (p) for (const x of [el, body.current]) void anim(x, [{ opacity: 0.15 }, { opacity: 1 }], 170, { easing: 'linear' });
    return () => {
      ro.disconnect(); mounted--;
      const h = shown.current, y = new DOMMatrixReadOnly(getComputedStyle(b).transform).m42; gone = { h, t: performance.now() };
      leave(b, (n) => [anim(n, side ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: ASIDE }] : [{ transform: `translateY(${y}px)` }, { transform: `translateY(${y + h + 20}px)` }], 200, { easing: EASE_IN, fill: 'forwards' })], () => mounted > 0);
    };
  }, []);
  // Otra cosa en la misma hoja (otra ficha, otra lista) empieza desde el principio; la que ya estaba, donde se dejó
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } key.current = placeIn(id); setAt(start); }, [id, start]);
  useLayoutEffect(() => {
    const el = low ? box.current : body.current;
    if (now.current.y && el) el.scrollTop = now.current.y;
    return () => { const [i, sid] = key.current.split('|'); if (stack.peek()[+i]?.id === sid) was.set(key.current, { ...now.current }); };
  }, []);
  useEffect(() => {
    // El mapa centra lo que queda a la vista, no lo que tapa la hoja
    view.insets = side ? beside(SIDE_GAP + Math.min(440, size.value.w * 0.42) + 6 /* lo que ocupa .sheet.side */, 70, above ?? 20, 20) : { top: safe.value.top + (above ?? 66), right: 14, bottom: Math.min(h, H * 0.56), left: 14 };
    document.documentElement.style.setProperty('--sheet', side ? '0px' : `${Math.min(h, H * 0.56)}px`);
  }, [h, side, H, above]);

  const seen = (e: Event) => { const el = e.currentTarget as HTMLElement; if (e.target === el && el === (low ? box.current : body.current)) now.current.y = el.scrollTop; };
  // En una pantalla baja, la posición de en medio puede coincidir con la plegada: se pasa a la primera que de verdad enseñe más
  const toggle = () => setAt((at === 0 ? (snaps[1] - snaps[0] > 40 ? 1 : 2) : 0) as 0 | 1 | 2);
  const drag = useRef<{ y: number; h: number; t: number; live: boolean; inBody: boolean } | null>(null);
  const down = (e: PointerEvent) => {
    if (e.button || low) return;
    const inBody = !!body.current?.contains(e.target as Node);
    if (inBody && (side || (at === 2 && body.current!.scrollTop > 0))) return;
    drag.current = { y: e.clientY, h, t: performance.now(), live: false, inBody };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.live) {
      if (Math.abs(dy) < 7) return;
      // Con la hoja abierta del todo, subir el dedo es hacer scroll, no mover la hoja
      if (d.inBody && at === 2 && dy < 0) return void (drag.current = null);
      d.live = true;
      box.current!.setPointerCapture(e.pointerId);
      box.current!.classList.add('drag');
    }
    const nh = Math.max(snaps[0] * 0.7, Math.min(max, d.h - dy));
    if (side) box.current!.style.height = `${nh}px`;
    else box.current!.style.transform = `translateY(${max - nh}px)`;
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.live) return;
    box.current!.classList.remove('drag');
    const dy = e.clientY - d.y, v = dy / Math.max(1, performance.now() - d.t);
    const cur = d.h - dy - v * 160;
    let best = 0;
    snaps.forEach((s, i) => {
      if (Math.abs(s - cur) < Math.abs(snaps[best] - cur) - 1) best = i;
    });
    if (side) box.current!.style.height = `${snaps[best]}px`;
    else box.current!.style.transform = `translateY(${max - snaps[best]}px)`;
    setAt(best as 0 | 1 | 2);
  };

  return (
    <div ref={box} onScroll={seen} class={`sheet ${side ? 'side' : ''} ${low ? 'low' : ''}`} style={side ? { height: low ? 'auto' : `${h}px`, ...(low ? { maxHeight: `${max}px` } : {}), bottom: `${lift}px`, transform: 'none' } : { height: `${max}px`, transform: `translateY(${max - h}px)` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={headEl} class="sheet-head" onClick={(e) => (e.target as HTMLElement).classList.contains('grab') && toggle()}>
        <div class="grab" role="button" tabIndex={0} aria-label={at === 0 ? msg('kit.ampliar_el_panel') : msg('kit.reducir_el_panel')} aria-expanded={at > 0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle())} />
        {head}
      </div>
      {children && (
        <div ref={body} class="sheet-body" onScroll={seen} style={{ height: `${Math.max(0, h - peek)}px`, overflowY: 'auto', touchAction: scrolls ? 'pan-y' : 'none' }}>
          {children}
          <div class="sheet-end" />
        </div>
      )}
    </div>
  );
}

/** Ventana pequeña que sale desde abajo para una elección rápida. */
export function Modal({ title, onClose, children, class: c }: { title?: string; onClose: () => void; children: ComponentChildren; class?: string }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => () => leave(el.current, (n) => [anim(n, [{ opacity: 1 }, { opacity: 0 }], 170, { easing: 'linear', fill: 'forwards' }), anim(n.firstElementChild, [{ transform: 'none' }, { transform: 'translateY(36px)' }], 170, { easing: EASE_IN, fill: 'forwards' })], () => !!document.querySelector('.app > .modal, .page .modal')), []);
  return (
    <div ref={el} class={`modal ${c ?? ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal-box" role="dialog" aria-modal="true" aria-label={title}>
        {title && (
          <div class="modal-head">
            <h2>{title}</h2>
            <Btn n="x" label={msg('comun.cerrar')} hideLabel kind="plain" onClick={onClose} />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export const Spinner = ({ label }: { label: string }) => (
  <div class="busy" role="status">
    <i />
    {label}
  </div>
);

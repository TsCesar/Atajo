import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { view } from '../map/view.ts';
import { hazardSvg } from '../map/images.ts';
import { MAKI } from '../map/maki.gen.ts';
import { signOf, SIGN } from '../map/signs.ts';
import type { Hazard } from '../types.ts';
import { ICONS } from './icons.gen.ts';

export type IconName = keyof typeof ICONS;

export const Icon = ({ n, s = 24, class: c }: { n: IconName; s?: number; class?: string }) => (
  <svg class={`ic ${c ?? ''}`} width={s} height={s} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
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

export const Row = ({ lead, title, sub, end, onClick, class: c }: { lead?: ComponentChildren; title: ComponentChildren; sub?: ComponentChildren; end?: ComponentChildren; onClick?: () => void; class?: string }) => {
  const T = onClick ? 'button' : 'div';
  return (
    <T class={`row ${c ?? ''}`} onClick={onClick}>
      {lead && <span class="row-lead">{lead}</span>}
      <span class="row-main">
        <span class="row-title">{title}</span>
        {sub && <span class="row-sub">{sub}</span>}
      </span>
      {end && <span class="row-end">{end}</span>}
    </T>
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

export function Choice<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string; n?: IconName }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="choice" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.v} role="radio" aria-checked={o.v === value} class={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.n && <Icon n={o.n} s={22} />}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// --- medidas de la ventana ---------------------------------------------------------------------------------

export const size = signal({ w: 0, h: 0 });
/** márgenes del sistema: barra de estado, barra de gestos, cámara */
export const safe = signal({ top: 0, right: 0, bottom: 0, left: 0 });
if (typeof window !== 'undefined') {
  const upd = () => (size.value = { w: innerWidth, h: innerHeight });
  upd();
  addEventListener('resize', upd);
}
export const landscape = () => size.value.w > size.value.h && size.value.h < 620;

// --- hoja inferior --------------------------------------------------------------------------------------------

/**
 * Hoja que se arrastra entre varias alturas. `peek` se mide sola: es lo que ocupa la cabecera.
 * En horizontal se convierte en un panel lateral.
 */
export function Sheet({ head, children, start = 0, half = 0.5, full = true, id, above = 66 }: { head: ComponentChildren; children?: ComponentChildren; start?: 0 | 1 | 2; half?: number; full?: boolean; id: string; above?: number }) {
  const box = useRef<HTMLDivElement>(null), headEl = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState(150);
  const [at, setAt] = useState(start);
  const side = landscape();
  const H = size.value.h, max = H - safe.value.top - (side ? 24 : 10);
  const snaps = [Math.min(peek, max), Math.min(max, Math.max(peek, H * (side ? 0.92 : half))), full ? max : Math.min(max, Math.max(peek, H * half))];
  const h = snaps[at];

  useLayoutEffect(() => {
    const el = headEl.current!;
    const ro = new ResizeObserver(() => setPeek(el.offsetHeight + (children ? 0 : safe.value.bottom)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!children]);
  useEffect(() => setAt(start), [id, start]);
  useEffect(() => {
    // El mapa centra lo que queda a la vista, no lo que tapa la hoja
    view.insets = side ? { top: 20, right: 70, bottom: 20, left: Math.min(420, size.value.w * 0.46) } : { top: safe.value.top + above, right: 14, bottom: Math.min(h, H * 0.56), left: 14 };
    document.documentElement.style.setProperty('--sheet', side ? '0px' : `${Math.min(h, H * 0.56)}px`);
  }, [h, side, H, above]);

  const drag = useRef<{ y: number; h: number; t: number; live: boolean; inBody: boolean } | null>(null);
  const down = (e: PointerEvent) => {
    if (e.button) return;
    const inBody = !!body.current?.contains(e.target as Node);
    if (inBody && at === 2 && body.current!.scrollTop > 0) return;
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
    box.current!.style.transform = `translateY(${max - nh}px)`;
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
    box.current!.style.transform = `translateY(${max - snaps[best]}px)`;
    setAt(best as 0 | 1 | 2);
  };

  return (
    <div ref={box} class={`sheet ${side ? 'side' : ''}`} style={{ height: `${max}px`, transform: `translateY(${max - h}px)` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={headEl} class="sheet-head" onClick={(e) => (e.target as HTMLElement).classList.contains('grab') && setAt(at === 0 ? 1 : 0)}>
        <div class="grab" />
        {head}
      </div>
      {children && (
        <div ref={body} class="sheet-body" style={{ height: `${Math.max(0, h - peek)}px`, overflowY: at === 2 || !full ? 'auto' : at === 1 ? 'auto' : 'hidden', touchAction: at === 2 ? 'pan-y' : 'none' }}>
          {children}
          <div class="sab" />
        </div>
      )}
    </div>
  );
}

/** Ventana pequeña que sale desde abajo para una elección rápida. */
export function Modal({ title, onClose, children, class: c }: { title?: string; onClose: () => void; children: ComponentChildren; class?: string }) {
  return (
    <div class={`modal ${c ?? ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal-box" role="dialog" aria-modal="true" aria-label={title}>
        {title && (
          <div class="modal-head">
            <h2>{title}</h2>
            <Btn n="x" label="Cerrar" hideLabel kind="plain" onClick={onClose} />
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

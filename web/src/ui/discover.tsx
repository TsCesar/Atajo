/**
 * Entrar en «Qué ver cerca». Los prismáticos del botón van al centro y su color llena la pantalla, como al preparar un viaje; alrededor van saliendo
 * sitios, cada uno con su dibujo, mientras la guía se carga debajo. En cuanto hay algo que enseñar se abre, haya llegado hasta donde haya llegado:
 * la animación acompaña a la espera, no la hace.
 */
import { msg } from '../i18n/index.ts';
import { effect, untracked } from '@preact/signals';
import { render } from 'preact';
import { view } from '../map/view.ts';
import { me, stack } from '../state/app.ts';
import { haveTour, tour } from '../state/explore.ts';
import { Icon, type IconName } from './kit.tsx';
import { cascade, EASE, level, ms } from './motion.ts';

const PINS: [IconName, number, number][] = [['castle-turret', -98, 82], ['tree', -34, 98], ['mountains', 24, 84], ['fork-knife', 82, 96], ['church', 143, 84], ['book-open', -158, 100]];
/** Un sitio visto desde arriba: los prismáticos en medio y lo que se va descubriendo alrededor. */
export const Scout = () => (
  <div class="scout" aria-hidden="true">
    <i class="ring r1" /><i class="ring r2" /><i class="ring r3" />
    {PINS.map(([n, deg, r], k) => {
      const a = (deg * Math.PI) / 180;
      return <span key={n} class="pin" style={{ left: `calc(50% + ${Math.round(Math.cos(a) * r)}px)`, top: `calc(50% + ${Math.round(Math.sin(a) * r)}px)`, animationDelay: `${k * 150}ms` }}><Icon n={n} s={18} /></span>;
    })}
    <b><Icon n="binoculars" s={40} /></b>
  </div>
);

const settle = (a: Animation | undefined) => (a ? a.finished.then(() => {}, () => {}) : Promise.resolve());
const ready = () => { const t = tour.value; return !!t && (!t.loading || t.list.length > 0); };
/** Lo más que tapa la pantalla: después se ve la página, con lo que haya y sus botones, aunque siga cargando. */
const MOST = 2600;

/** `from`: el botón que se ha pulsado. `go`: abrir la pantalla, que ya se pone debajo y empieza a cargar. */
export function discover(from: HTMLElement | null, go: () => void) {
  const btn = from?.getBoundingClientRect(), tile = from?.querySelector('i')?.getBoundingClientRect();
  if (!btn || !tile || level() === 'none') return go();
  // Si la guía ya se tiene no hay nada que descubrir: el color pasa por encima, abriéndose, y lo que hay se ve desde el primer momento
  const now = haveTour({ k: 'near', at: me() ?? view.center });
  const box = document.createElement('div'), W = innerWidth, H = innerHeight, cx = tile.left + tile.width / 2, cy = tile.top + tile.height / 2;
  box.className = now ? 'disc now' : 'disc';
  render(<><i class="disc-fill" />{!now && <div class="disc-in"><Scout /><p role="status">{msg('guias.descubriendo_que_ver')}</p></div>}<span class="disc-eye"><Icon n="binoculars" s={24} /></span></>, box);
  document.body.append(box);
  const fill = box.querySelector<HTMLElement>('.disc-fill')!, eye = box.querySelector<HTMLElement>('.disc-eye')!, d = tile.width, R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 8, big = `scale(${((R * 2) / d).toFixed(2)})`;
  fill.style.cssText = `left:${cx - d / 2}px;top:${cy - d / 2}px;width:${d}px;height:${d}px`;
  eye.style.cssText = `left:${cx - 12}px;top:${cy - 12}px`;
  const bye = () => { render(null, box); box.remove(); }, reveal = () => { if (level() === 'full') requestAnimationFrame(() => cascade(document.querySelectorAll('.layer:last-child .page-body > *'))); };
  if (now) {
    go(); reveal();
    void settle(eye.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${W / 2 - cx}px, ${H / 2 - cy}px) scale(1.67)`, opacity: 0 }], { duration: ms(300), easing: EASE, fill: 'forwards' }));
    return void settle(fill.animate([{ transform: 'scale(1)', opacity: 1 }, { opacity: 0.8, offset: 0.3 }, { transform: big, opacity: 0 }], { duration: ms(340), easing: 'cubic-bezier(0.4, 0, 0.3, 1)', fill: 'forwards' })).then(bye);
  }
  // La pantalla nueva se monta y carga desde ya, pero no asoma hasta que el color ha pasado por encima (o hasta que tiene algo)
  const inner = box.querySelector<HTMLElement>('.disc-in')!, scout = box.querySelector<HTMLElement>('.scout')!, to = scout.getBoundingClientRect(), root = document.documentElement, shown = () => root.classList.remove('opening');
  root.classList.add('opening');
  void settle(fill.animate([{ transform: 'scale(1)' }, { transform: big }], { duration: ms(360), easing: 'cubic-bezier(0.55, 0, 0.2, 1)', fill: 'forwards' })).then(shown);
  void settle(eye.animate([{ transform: 'none' }, { transform: `translate(${to.left + to.width / 2 - cx}px, ${to.top + to.height / 2 - cy}px) scale(1.67)` }], { duration: ms(380), easing: EASE, fill: 'forwards' })).then(() => { inner.classList.add('on'); eye.remove(); });
  let gone = false;
  const open = () => {
    if (gone) return;
    gone = true; stop(); clearTimeout(limit); shown();
    if (ready()) reveal();
    scout.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(2.1)', opacity: 0 }], { duration: ms(240), easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)', fill: 'forwards' });
    void settle(box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.max(1, ms(240)), easing: 'ease-in', fill: 'forwards' })).then(bye);
    box.style.pointerEvents = 'none';
  };
  const limit = window.setTimeout(open, MOST);
  // Con un toque se deja de mirar la animación y se ve lo que haya
  box.addEventListener('click', open);
  go();
  const stop = effect(() => { const here = stack.value[stack.value.length - 1]?.id === 'sights', ok = ready(); if (!here || ok) untracked(() => queueMicrotask(open)); });
}

/**
 * Preparar un viaje, desde que se pulsa el botón hasta que se ve. Las estrellas del botón van a su centro y se tragan el texto, crecen, y su color
 * llena la pantalla; ahí siguen, dando vueltas, lo que tarde de verdad en prepararse, con lo que se está haciendo y cuánto queda. Todo eso pasa
 * a la vez que el cálculo, que no lo espera: si acaba antes, el viaje sale antes. Nada de esto vuelve a colocar la página: son transformaciones.
 */
import { msg } from '../i18n/index.ts';
import { render } from 'preact';
import { backers } from '../state/app.ts';
import { building, cancelTrip } from '../state/trip.ts';
import { ICONS } from './icons.gen.ts';
import { cascade, EASE, level, ms } from './motion.ts';

/** Una estrella de cuatro puntas, como las del botón. */
const STAR = 'M50 0C53 32 68 47 100 50C68 53 53 68 50 100C47 68 32 53 0 50C32 47 47 32 50 0Z';
const Star = ({ c, s }: { c: string; s: number }) => <svg class={`st ${c}`} viewBox="0 0 100 100" width={s} height={s} aria-hidden="true"><path d={STAR} fill="currentColor" /></svg>;

const after = (a: Animation | undefined) => (a ? a.finished.then(() => {}, () => {}) : Promise.resolve());

/**
 * Lanza `work` y lo acompaña. `from`: el botón que se ha pulsado. Devuelve lo que devuelva `work`; al acabar bien llama a `show` (que pone la
 * pantalla nueva debajo) y se retira. Si falla o se cancela, se recoge y el error sigue su camino.
 */
export async function prepare<T>(from: HTMLElement | null, work: () => Promise<T>, show: (v: T) => void): Promise<T> {
  const btn = from?.getBoundingClientRect(), full = level(), box = document.createElement('div');
  box.className = 'prep'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', msg('viaje.preparando'));
  last = null;
  const task = work();
  document.body.append(box);
  render(<Panel />, box);
  const fill = box.querySelector<HTMLElement>('.prep-fill')!, sky = box.querySelector<HTMLElement>('.prep-sky')!, text = box.querySelector<HTMLElement>('.prep-text')!;
  let cut = false;
  const intro = async () => {
    if (!btn || !from || full === 'none') { fill.style.transform = 'none'; box.classList.add('on'); return; }
    const W = innerWidth, H = innerHeight, cx = btn.left + btn.width / 2, cy = btn.top + btn.height / 2;
    // El botón, copiado donde está: el fondo por un lado, las letras una a una y las estrellas
    const copy = document.createElement('div'); copy.className = 'prep-btn'; copy.style.cssText = `left:${btn.left}px;top:${btn.top}px;width:${btn.width}px;height:${btn.height}px`;
    const letters = document.createElement('span'); letters.className = 'prep-l';
    const label = from.querySelector('span')?.innerText ?? from.innerText.trim();
    for (const ch of label) { const i = document.createElement('i'); i.textContent = ch === ' ' ? '\u00a0' : ch; letters.append(i); }
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); icon.setAttribute('viewBox', '0 0 256 256'); icon.innerHTML = `<path d="${ICONS.sparkle}" fill="currentColor"/>`; icon.classList.add('prep-i');
    copy.append(icon, letters); box.append(copy); from.style.visibility = 'hidden';
    // 1. Las estrellas, al centro, y las letras detrás, las más cercanas primero
    const at = icon.getBoundingClientRect(), to = cx - (at.left + at.width / 2), n = letters.children.length;
    const go = icon.animate([{ transform: 'none' }, { transform: `translateX(${to}px) rotate(90deg) scale(1.15)` }], { duration: ms(300), easing: EASE, fill: 'forwards' });
    [...letters.children].forEach((l, k) => {
      const r = l.getBoundingClientRect(), dx = cx - (r.left + r.width / 2);
      l.animate([{ transform: 'none', opacity: 1 }, { opacity: 0.9, offset: 0.5 }, { transform: `translateX(${dx}px) scale(0.1)`, opacity: 0 }], { duration: ms(260), delay: ms(20 + (n - Math.abs(k - n / 2)) * -2 + 60 + (Math.abs(dx) / Math.max(1, btn.width)) * 90), easing: 'cubic-bezier(0.55, 0, 0.7, 0.2)', fill: 'both' });
    });
    await after(go);
    if (cut) return void copy.remove();
    // 2. Crecen un instante, con todo el texto dentro
    await after(icon.animate([{ transform: `translateX(${to}px) rotate(90deg) scale(1.15)` }, { transform: `translateX(${to}px) rotate(150deg) scale(1.7)` }], { duration: ms(170), easing: 'cubic-bezier(0.3, 0, 0.4, 1.4)', fill: 'forwards' }));
    if (cut) return void copy.remove();
    // 3. El color del botón llena la pantalla y las estrellas se van al medio
    const d = Math.max(btn.height, 44), R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 8;
    fill.style.cssText = `left:${cx - d / 2}px;top:${cy - d / 2}px;width:${d}px;height:${d}px;border-radius:50%`;
    const grow = fill.animate([{ transform: 'scale(0.6)' }, { transform: `scale(${((R * 2) / d).toFixed(2)})` }], { duration: ms(420), easing: 'cubic-bezier(0.6, 0, 0.2, 1)', fill: 'forwards' });
    const s = sky.getBoundingClientRect();
    icon.animate([{ transform: `translateX(${to}px) rotate(150deg) scale(1.7)`, opacity: 1 }, { transform: `translate(${s.left + s.width / 2 - (at.left + at.width / 2)}px, ${s.top + s.height / 2 - (at.top + at.height / 2)}px) rotate(270deg) scale(3)`, opacity: 1 }], { duration: ms(420), easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' });
    await after(grow);
    box.classList.add('on');
    icon.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(160), fill: 'forwards' });
    void after(sky.animate([{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: ms(260), easing: EASE })).then(() => copy.remove());
    text.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: ms(260), easing: EASE });
  };
  const open = intro();
  const shut = async (ok: boolean) => {
    cut = true; box.classList.add('bye');
    // Bien: las estrellas se abren y dejan ver el viaje, que ya está debajo. Mal o cancelado: se recoge sin más
    const t = ms(ok ? 340 : 200);
    if (t) {
      if (ok) sky.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(2.6) rotate(40deg)', opacity: 0 }], { duration: t, easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)', fill: 'forwards' });
      await after(box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: t, easing: 'ease-in', fill: 'forwards' }));
    }
    if (from) from.style.visibility = '';
    render(null, box); box.remove();
  };
  try {
    const v = await task;
    show(v);
    if (full === 'full') requestAnimationFrame(() => cascade(document.querySelectorAll('.layer:last-child .page-body > *')));
    // Ya hay algo que enseñar: no se espera a que acabe la entrada, salvo lo justo para que no dé un salto
    void open; await shut(true);
    return v;
  } catch (e) { await shut(false); throw e; }
}

/** Lo que se está haciendo, cuánto va hecho y cómo dejarlo. */
let last: NonNullable<typeof building.value> | null = null;
function Panel() {
  // Al acabar se queda como estaba mientras se retira, no vuelve al principio
  const b = (last = building.value ?? last);
  return (
    <>
      <i class="prep-fill" />
      <div class="prep-in">
        <div class="prep-sky"><Star c="a" s={76} /><span class="orb o1"><Star c="b" s={30} /></span><span class="orb o2"><Star c="c" s={20} /></span><span class="orb o3"><Star c="d" s={13} /></span></div>
        <div class="prep-text">
          <p role="status">{b?.step ?? msg('viaje.preparando_el_viaje')}</p>
          <span class="prep-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={b ? Math.round((b.done / b.total) * 100) : 0}><i style={{ transform: `scaleX(${b ? Math.max(0.03, b.done / b.total) : 0.03})` }} /></span>
          <button type="button" onClick={cancelTrip}>{msg('comun.cancelar')}</button>
        </div>
      </div>
    </>
  );
}
// Con el gesto de volver también se deja
backers.push(() => { if (!building.value) return false; cancelTrip(); return true; });

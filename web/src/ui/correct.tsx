import { msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { view } from '../map/view.ts';
import { back, me, openPlace, push, say } from '../state/app.ts';
import { canShare, correct, FIXES, fixes, removeFix, syncFixes, type FixKind } from '../state/corrections.ts';
import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { openUrl } from './place.tsx';
import { Btn, Icon, PlaceIcon, Row, type IconName } from './kit.tsx';

const Head = ({ title }: { title: string }) => (
  <header class="page-head"><Btn n="arrow-left" label={msg('correccion.volver')} hideLabel kind="plain" onClick={back} /><h1>{title}</h1></header>
);
const STATE_LABEL = { pendiente: msg('correccion.en_revision'), aprobado: msg('correccion.aceptada'), rechazado: msg('correccion.no_aceptada') } as const;

/** «Sugerir un cambio» en la ficha de un sitio. */
export function CorrectScreen({ p }: { p: Place }) {
  const kind = useSignal<FixKind | null>(null), text = useSignal('');
  const f = FIXES.find((x) => x.k === kind.value);
  const send = (at?: LngLat) => {
    correct(kind.value!, p, text.value, at);
    back();
    say(canShare() ? msg('correccion.gracias_se_ha_enviado_a_revision') : msg('correccion.guardado_en_este_telefono'));
  };
  /** La posición nueva se elige con el centro del mapa. */
  const pick = () => {
    const k = kind.value!, t = text.value;
    back(); back();
    view.go(p.at, 18);
    say(msg('correccion.mueve_el_mapa_hasta_dejar_el_sitio_en'), msg('correccion.guardar_aqui'), () => { correct(k, p, t, view.center); say(canShare() ? msg('correccion.gracias_se_ha_enviado_a_revision') : msg('correccion.guardado_en_este_telefono')); openPlace({ ...p, at: view.center }); }, 60000);
  };
  return (
    <div class="page">
      <Head title={msg('comun.sugerir_un_cambio')} />
      <div class="page-body">
        <p class="page-text">{p.name}{p.address ? `, ${p.address}` : ''}</p>
        <section>
          <h2>{msg('correccion.que_esta_mal')}</h2>
          {FIXES.map((x) => (
            <Row key={x.k} class={kind.value === x.k ? 'picked' : ''} lead={<Icon n={x.icon as IconName} s={22} />} title={x.label} end={kind.value === x.k ? <Icon n="check" s={20} /> : undefined} onClick={() => (kind.value = x.k)} />
          ))}
        </section>
        {f && (
          <section class="fix-form">
            {f.ask && <label class="field"><span>{f.ask}</span><textarea rows={3} maxLength={400} value={text.value} onInput={(e) => (text.value = e.currentTarget.value)} /></label>}
            <Btn kind="main" n={f.need === 'at' ? 'map-pin' : 'paper-plane-tilt'} label={f.need === 'at' ? msg('correccion.elegir_el_punto_en_el_mapa') : msg('comun.guardar')} disabled={f.need === 'text' && text.value.trim().length < 3} onClick={() => (f.need === 'at' ? pick() : send())} />
            <p class="hint small">{canShare() ? msg('correccion.se_envia_sin_tu_nombre_ni_tu_ubicacion') : msg('correccion.el_cambio_se_aplica_en_este_telefono')}</p>
            {!canShare() && <Btn n="arrow-square-out" label={msg('correccion.avisar_en_openstreetmap')} onClick={() => { void navigator.clipboard?.writeText(`${p.name}: ${f.label.toLowerCase()}. ${text.value}`.trim()).catch(() => {}); openUrl(`https://www.openstreetmap.org/note/new#map=18/${p.at[1].toFixed(5)}/${p.at[0].toFixed(5)}`); }} />}
          </section>
        )}
        <div class="sab" />
      </div>
    </div>
  );
}

/** «Falta un sitio»: se añade para uno mismo y, si hay servidor, se propone a los demás. */
export function MissingScreen({ name }: { name?: string }) {
  const n = useSignal(name ?? ''), kind = useSignal(''), addr = useSignal('');
  const add = () => {
    const nm = n.value.trim(), k = kind.value.trim(), a = addr.value.trim();
    back();
    const go = () => {
      const at = view.center;
      const f = correct('falta', { id: `mio:${Date.now()}`, name: nm, kind: k || undefined, icon: 'marker', at, live: undefined }, a || k || nm, at);
      say(canShare() ? msg('correccion.anadido_se_ha_enviado_a_revision') : msg('correccion.anadido_a_tus_sitios'));
      openPlace({ id: `mio:${f.id}`, name: nm, kind: k || 'Añadido por ti', icon: 'marker', at, address: a || undefined, tags: {} });
    };
    const c = me();
    if (c && view.map.getZoom() < 14) view.go(c, 17);
    say(msg('correccion.mueve_el_mapa_hasta_dejar_el_sitio_en'), msg('correccion.guardar_aqui'), go, 60000);
  };
  return (
    <div class="page">
      <Head title={msg('correccion.anadir_un_sitio_que_falta')} />
      <div class="page-body">
        <section class="fix-form">
          <label class="field"><span>{msg('correccion.nombre')}</span><input type="text" maxLength={120} value={n.value} onInput={(e) => (n.value = e.currentTarget.value)} /></label>
          <label class="field"><span>{msg('correccion.que_es_bar_taller_tienda')}</span><input type="text" maxLength={60} value={kind.value} onInput={(e) => (kind.value = e.currentTarget.value)} /></label>
          <label class="field"><span>{msg('correccion.direccion_si_la_sabes')}</span><input type="text" maxLength={200} value={addr.value} onInput={(e) => (addr.value = e.currentTarget.value)} /></label>
          <Btn kind="main" n="map-pin" label={msg('correccion.elegir_el_punto_en_el_mapa')} disabled={n.value.trim().length < 2} onClick={add} />
        </section>
        <div class="sab" />
      </div>
    </div>
  );
}

/** Lista de cambios sugeridos. */
export function FixesScreen() {
  useEffect(() => void syncFixes(), []);
  const l = fixes.value;
  return (
    <div class="page">
      <Head title={msg('comun.tus_correcciones')} />
      <div class="page-body">
        {!l.length && <p class="hint">{msg('correccion.todavia_no_has_sugerido_ningun_cambio')}</p>}
        {l.map((f) => (
          <Row
            key={f.id}
            lead={<i class="dot"><PlaceIcon n={f.place.icon} /></i>}
            title={f.place.name}
            sub={`${f.kind === 'falta' ? msg('correccion.sitio_anadido') : FIXES.find((x) => x.k === f.kind)?.label}${f.text ? `: ${f.text}` : ''} · ${f.sent ? STATE_LABEL[f.estado ?? 'pendiente'] : msg('comun.solo_en_este_telefono')}`}
            end={<button type="button" class="btn plain only" aria-label={msg('comun.borrar')} onClick={(e) => { e.stopPropagation(); removeFix(f.id); }}><Icon n="trash" s={20} /></button>}
          />
        ))}
        <Row lead={<Icon n="plus-circle" s={22} />} title={msg('correccion.anadir_un_sitio_que_falta')} onClick={() => push({ id: 'missing' })} />
        <div class="sab" />
      </div>
    </div>
  );
}

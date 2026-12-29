/** Zonas de bajas emisiones que cruza la ruta: si el vehículo puede entrar y qué hacer si no. */
import { dec, msg } from '../i18n/index.ts';
import type { Route } from '../types.ts';
import { avoidZones, push } from '../state/app.ts';
import { CATEGORIES } from '../search/catalog.ts';
import { openCategory } from '../state/nearby.ts';
import { zonesOf, type ZoneView } from '../state/zones.ts';
import { zoneName } from '../nav/lez.ts';
import { activeTruck } from '../state/truck.ts';
import { yours } from '../truck/profiles.ts';
import { fmtDist } from '../nav/phrases.ts';
import { Btn, Icon, Row } from './kit.tsx';
import { openUrl } from './place.tsx';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function Zones({ r }: { r: Route }) {
  const l = zonesOf(r);
  if (!l.length) return null;
  const mine = r.mode === 'truck' ? yours(activeTruck.value) : r.mode === 'moto' ? msg('zonas.tu_moto') : msg('zonas.tu_coche'), bad = l.filter((x) => x.v.can === 'no');
  // ¿Acaba dentro? Entonces no hay ruta que la evite: lo que sirve es dejar el coche antes
  const inside = bad.find((x) => r.line.length - x.h.d <= x.h.m * 1.15 + 120), start = bad.some((x) => x.h.d < 60);
  const edit = () => push(r.mode === 'truck' && activeTruck.value ? { id: 'truckedit', truck: activeTruck.value } : { id: 'settings', tab: 'vehiculo' });
  const row = ({ h, v }: ZoneView) => {
    const name = cap(zoneName(h.z)), where = msg('zonas.entrarias_en_el_km', { puede: v.can === 'no', valor: dec(h.d / 1000) });
    const sub = v.can === 'no' ? msg('zonas.no_puede_entrar', { que: cap(mine), motivo: v.why, donde: where }) : v.can === 'si' ? msg('zonas.puede_entrar', { que: cap(mine), motivo: v.why ? `: ${v.why}` : '' }) : v.can === 'duda' ? msg('zonas.dinos_el_motor_y_la_norma_euro_de_y', { tuyo: mine }) : `${v.why ? msg('zonas.compruebalo', { que: cap(v.why) }) : msg('zonas.no_tenemos_su_norma_consultala_antes')}. ${where}`;
    const end = h.z.web ? <Btn n="arrow-square-out" label={msg('zonas.ver_la_norma')} hideLabel onClick={() => openUrl(h.z.web!)} /> : undefined;
    return <Row key={h.z.id} lead={<Icon n={v.can === 'no' ? 'x-circle' : v.can === 'si' ? 'check-circle' : 'info'} s={20} />} title={name} sub={sub} end={end} onClick={v.can === 'duda' ? edit : undefined} />;
  };
  return (
    <div class={`truck-card zones ${bad.length ? 'bad' : l.some((x) => x.v.can !== 'si') ? 'doubt' : 'good'}`}>
      <div class="truck-h"><Icon n="leaf" s={24} /><div><b>{bad.length ? (msg('zonas.la_ruta_entra_donde_no_puedes_circular', { bad: bad.length })) : l.length === 1 ? msg('zonas.pasa_por_una_zona_de_bajas_emisiones') : msg('zonas.pasa_por_zonas_de_bajas_emisiones', { l: l.length })}</b></div></div>
      {l.slice(0, 5).map(row)}
      {bad.length > 0 && (
        <div class="dl-acts">
          {!inside && !start && <Btn n="path" label={msg('zonas.buscar_una_ruta_que_no_entre')} onClick={() => void avoidZones(r)} />}
          {inside && inside.h.d > 200 && <Btn n="letter-circle-p" label={msg('zonas.aparcar_antes_de_entrar')} onClick={() => void openCategory(CATEGORIES.find((c) => c.id === 'parking')!, { kind: 'place', name: msg('zonas.la_entrada_de_la_zona'), at: r.line.at(Math.max(0, inside.h.d - 250)).p })} />}
        </div>
      )}
      <p class="fine">{msg('zonas.puede_haber_excepciones_para')}{' '}{l.length > 5 ? `${msg('zonas.y_zonas_mas', { l: l.length - 5 })} ` : ''}{msg('zonas.la_ruta_recorre_dentro', { dist: fmtDist(l.reduce((s, x) => s + x.h.m, 0)) })}</p>
    </div>
  );
}

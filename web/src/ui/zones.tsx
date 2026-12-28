/** Zonas de bajas emisiones que cruza la ruta: si el vehículo puede entrar y qué hacer si no. */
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
  const mine = r.mode === 'truck' ? yours(activeTruck.value) : r.mode === 'moto' ? 'tu moto' : 'tu coche', bad = l.filter((x) => x.v.can === 'no');
  // ¿Acaba dentro? Entonces no hay ruta que la evite: lo que sirve es dejar el coche antes
  const inside = bad.find((x) => r.line.length - x.h.d <= x.h.m * 1.15 + 120), start = bad.some((x) => x.h.d < 60);
  const edit = () => push(r.mode === 'truck' && activeTruck.value ? { id: 'truckedit', truck: activeTruck.value } : { id: 'settings', tab: 'vehiculo' });
  const row = ({ h, v }: ZoneView) => {
    const name = cap(zoneName(h.z)), where = `${v.can === 'no' ? 'Entrarías' : 'Entras'} en el km ${(h.d / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}`;
    const sub = v.can === 'no' ? `${cap(mine)} no puede entrar (${v.why}). ${where}` : v.can === 'si' ? `${cap(mine)} puede entrar${v.why ? `: ${v.why}` : ''}` : v.can === 'duda' ? `Dinos el motor y la norma Euro de ${mine} y sabrás si puedes entrar` : `${v.why ? `${cap(v.why)}: compruébalo` : 'No tenemos su norma. Consúltala antes de entrar'}. ${where}`;
    const end = h.z.web ? <Btn n="arrow-square-out" label="Ver la norma" hideLabel onClick={() => openUrl(h.z.web!)} /> : undefined;
    return <Row key={h.z.id} lead={<Icon n={v.can === 'no' ? 'x-circle' : v.can === 'si' ? 'check-circle' : 'info'} s={20} />} title={name} sub={sub} end={end} onClick={v.can === 'duda' ? edit : undefined} />;
  };
  return (
    <div class={`truck-card zones ${bad.length ? 'bad' : l.some((x) => x.v.can !== 'si') ? 'doubt' : 'good'}`}>
      <div class="truck-h"><Icon n="leaf" s={24} /><div><b>{bad.length ? (bad.length === 1 ? 'La ruta entra donde no puedes circular' : 'La ruta entra en zonas donde no puedes circular') : l.length === 1 ? 'Pasa por una zona de bajas emisiones' : `Pasa por ${l.length} zonas de bajas emisiones`}</b></div></div>
      {l.slice(0, 5).map(row)}
      {bad.length > 0 && (
        <div class="dl-acts">
          {!inside && !start && <Btn n="path" label="Buscar una ruta que no entre" onClick={() => void avoidZones(r)} />}
          {inside && inside.h.d > 200 && <Btn n="letter-circle-p" label="Aparcar antes de entrar" onClick={() => void openCategory(CATEGORIES.find((c) => c.id === 'parking')!, { kind: 'place', name: 'la entrada de la zona', at: r.line.at(Math.max(0, inside.h.d - 250)).p })} />}
        </div>
      )}
      <p class="fine">Puede haber excepciones para residentes, reparto o personas con movilidad reducida: manda la señalización de la entrada. {l.length > 5 ? `Y ${l.length - 5} zonas más. ` : ''}La ruta recorre {fmtDist(l.reduce((s, x) => s + x.h.m, 0))} dentro.</p>
    </div>
  );
}

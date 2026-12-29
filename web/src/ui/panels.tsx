import { useSignal } from '@preact/signals';
import { Fragment, isValidElement, toChildArray, type ComponentChildren, type VNode } from 'preact';
import { useEffect } from 'preact/hooks';
import { fmtDist } from '../nav/phrases.ts';
import { back, me, sheet } from '../state/app.ts';
import { removeReport } from '../state/reports.ts';
import { set, settings } from '../state/settings.ts';
import { gfx, graphics } from '../state/graphics.ts';
import { PROFILES } from '../map/quality.ts';
import { incidentsAt } from '../state/traffic.ts';
import type { Camera, Hazard } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Choice, HazardSign, Icon, Modal, Row, Shield, Toggle } from './kit.tsx';
import { openUrl } from './place.tsx';

export function LayersSheet() {
  const s = settings.value;
  return (
    <Modal title="Mapa" onClose={() => (sheet.value = null)}>
      <Choice label="Tipo de mapa" value={s.satellite ? 'sat' : 'map'} options={[{ v: 'map', label: 'Calles', n: 'map-trifold' }, { v: 'sat', label: 'Satélite', n: 'planet' }]} onChange={(v) => set({ satellite: v === 'sat' })} />
      <Toggle on={s.showIncidents} label="Incidencias de tráfico" sub={incidentsAt.value ? `Actualizadas a las ${new Date(incidentsAt.value).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : 'Accidentes, obras y cortes'} onChange={(v) => set({ showIncidents: v })} />
      <Toggle on={s.showRadars} label="Radares" sub="Fijos y de tramo" onChange={(v) => set({ showRadars: v })} />
      <Toggle on={s.showCameras} label="Cámaras de tráfico" sub="Toca una para ver la carretera en directo" onChange={(v) => set({ showCameras: v })} />
      <Toggle on={s.buildings3d} label="Edificios en 3D" sub={gfx.value.extras ? undefined : `Pausado por el perfil ${profileName(graphics.value.profile)}`} onChange={(v) => set({ buildings3d: v })} />
      <Toggle on={s.relief} label="Relieve" sub={gfx.value.extras ? undefined : `Pausado por el perfil ${profileName(graphics.value.profile)}`} onChange={(v) => set({ relief: v })} />
    </Modal>
  );
}

export function HazardSheet({ h }: { h: Hazard }) {
  const m = me();
  const where = [h.km !== undefined && `km ${h.km.toFixed(1).replace('.', ',')}${h.kmTo !== undefined && Math.abs(h.kmTo - h.km) > 0.2 ? ` a ${h.kmTo.toFixed(1).replace('.', ',')}` : ''}`, m && `a ${fmtDist(dist(m, h.at))}`].filter(Boolean).join(', ');
  return (
    <Modal onClose={() => (sheet.value = null)}>
      <div class="hz-card">
        <HazardSign h={h} s={64} />
        <div>
          <h1>{h.label}</h1>
          <p>{h.road && <Shield r={h.road} />} {where}</p>
          {h.detail && <p>{h.detail}</p>}
          {h.since && (h.kind === 'radar' || h.kind === 'tramo')
            ? <p class="dim">Lista oficial de radares publicada el {new Date(h.since).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}{Date.now() - h.since > 180 * 864e5 ? ': puede haber radares nuevos o retirados que no estén' : ''}</p>
            : h.since && <p class="dim">Desde {new Date(h.since).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>}
          {(h.src === 'user' || h.src === 'shared') && <p class="dim">{h.src === 'user' ? 'Lo has avisado tú' : 'Avisado por otro conductor'}</p>}
        </div>
      </div>
      <div class="menu-acts">
        {(h.src === 'user' || h.src === 'shared') && <Btn n="trash" label="Ya no está" onClick={() => { removeReport(h.id); sheet.value = null; }} />}
        <Btn n="x" label="Cerrar" onClick={() => (sheet.value = null)} />
      </div>
    </Modal>
  );
}

export function CameraSheet({ c }: { c: Camera }) {
  const t = useSignal(Date.now()), bad = useSignal(false);
  return (
    <Modal onClose={() => (sheet.value = null)}>
      <div class="cam">
        <p><Shield r={c.road} /> {c.km !== undefined && `km ${c.km.toFixed(1).replace('.', ',')}`}</p>
        {bad.value ? <p class="hint">Esta cámara no envía imagen ahora mismo.</p> : <img key={t.value} src={`${c.img}?t=${t.value}`} alt={`Cámara de tráfico en ${c.road}`} onError={() => (bad.value = true)} />}
        <div class="menu-acts">
          <Btn n="arrows-clockwise" label="Actualizar" onClick={() => { bad.value = false; t.value = Date.now(); }} />
          <Btn n="x" label="Cerrar" onClick={() => (sheet.value = null)} />
        </div>
        <p class="dim">La imagen se renueva cada pocos minutos.</p>
      </div>
    </Modal>
  );
}

/** `wide`: páginas de tarjetas, que en una tablet aprovechan el ancho; las de texto se quedan estrechas para leerse bien. */
export const Page = ({ title, wide, ground, children }: { title: string; wide?: boolean; ground?: boolean; children: preact.ComponentChildren }) => (
  <div class={`page${wide ? ' wide' : ''}${ground ? ' ground' : ''}`}>
    <div class="page-head"><Btn n="arrow-left" label="Volver" hideLabel kind="plain" onClick={back} /><h1>{title}</h1></div>
    <div class="page-body">{children}<div class="sab" /></div>
  </div>
);

type Kid = VNode<any> | string | number;
const flat = (c: ComponentChildren): Kid[] => toChildArray(c).flatMap((x) => (isValidElement(x) && x.type === Fragment ? flat((x as VNode<any>).props.children) : [x as Kid]));
const has = (x: Kid, c: RegExp) => isValidElement(x) && typeof x.type === 'string' && c.test(String((x as VNode<any>).props.class ?? ''));
/**
 * Una página de ajustes: cada apartado con su nombre y sus opciones en una tarjeta, y las explicaciones fuera, debajo de aquello de lo que
 * hablan. Se le da la lista seguida, con los títulos (h3.sec) entre medias, y la reparte.
 */
export function Cards({ title, wide, children }: { title: string; wide?: boolean; children: ComponentChildren }) {
  const parts: { head: Kid | null; blocks: { card: boolean; kids: Kid[] }[] }[] = [];
  for (const x of flat(children)) {
    if (has(x, /^sec$/)) { parts.push({ head: x, blocks: [] }); continue; }
    // Los que ya traen sus propias tarjetas
    if (isValidElement(x) && (has(x, /^set\b/) || (x.type as { own?: boolean }).own)) { parts.push({ head: null, blocks: [{ card: false, kids: [x] }] }); parts.push({ head: null, blocks: [] }); continue; }
    if (!parts.length) parts.push({ head: null, blocks: [] });
    const b = parts[parts.length - 1].blocks, card = !has(x, /^(?:fine|hint|empty|about|lead)\b/), l = b[b.length - 1];
    if (l?.card && card) l.kids.push(x); else b.push({ card, kids: [x] });
  }
  return (
    <Page title={title} wide={wide} ground>
      {parts.map((p, i) => (!p.head && !p.blocks.length ? null : <section class="set" key={i}>{p.head}{p.blocks.map((b, k) => (b.card ? <div class="card" key={k}>{b.kids}</div> : <Fragment key={k}>{b.kids}</Fragment>))}</section>))}
    </Page>
  );
}

const profileName = (id: string) => PROFILES.find((p) => p.id === id)?.name ?? id;

const SOURCES: [string, string, string][] = [
  ['Mapa', '© OpenStreetMap, OpenMapTiles y OpenFreeMap. Los mapas sin conexión se generan con Planetiler a partir de OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  ['Rutas', 'Valhalla y OSRM, servidores de FOSSGIS. Datos © colaboradores de OpenStreetMap (ODbL)', 'https://valhalla.openstreetmap.de'],
  ['Lugares y establecimientos', 'Base de datos propia con licencia ODbL a partir de OpenStreetMap, Overture Maps, Wikidata (CC0) y registros públicos', 'https://opendatacommons.org/licenses/odbl/'],
  ['Búsqueda y direcciones', 'Photon, Nominatim y CartoCiudad © Instituto Geográfico Nacional (CC BY 4.0)', 'https://photon.komoot.io'],
  ['Registros oficiales de España y Portugal', 'Junta de Castilla y León, Generalitat de Catalunya, Gobierno de Aragón, Gobierno Vasco, Junta de Andalucía, Ayuntamientos de Madrid, Barcelona y València (CC BY 4.0) y Câmara Municipal de Lisboa (CC0). Los datos se han unido y adaptado', 'https://datos.gob.es'],
  ['Registros oficiales de otros países', 'Francia: INSEE, base Sirene (Licence Ouverte 2.0) y Ville de Paris (ODbL). Italia: Ministero delle Imprese e del Made in Italy (IODL 2.0) y Comune di Milano (CC BY 4.0). Reino Unido: Food Standards Agency; contains public sector information licensed under the Open Government Licence v3.0. Irlanda: Fáilte Ireland (CC BY 4.0). México: INEGI, Directorio Estadístico Nacional de Unidades Económicas, noviembre de 2026. Estados Unidos: USDA, NYC Open Data, Estado de Nueva York, San Francisco (PDDL), Austin y Boston (PDDL). Canadá: Ville de Montréal (CC BY 4.0); contains information licensed under the Open Government Licence – Vancouver and the Open Government Licence – City of Calgary. Argentina: Gobierno de la Ciudad de Buenos Aires (CC BY 2.5 AR). Australia: City of Melbourne (CC BY 4.0). Japón: municipios y prefecturas que publican en BODIK (CC BY). Singapur: National Environment Agency, data.gov.sg (Singapore Open Data Licence). África: centros públicos de salud, KEMRI-Wellcome Trust (CC BY 4.0). Los datos se han unido y adaptado', 'https://github.com/TsCesar/Atajo'],
  ['Puntos de recarga', 'OpenStreetMap (ODbL). Francia: Base nationale des IRVE, data.gouv.fr (Licence Ouverte 2.0). Alemania: Bundesnetzagentur.de (CC BY 4.0)', 'https://www.data.gouv.fr'],
  ['Overture Maps', 'Overture Maps Foundation, overturemaps.org. Fuentes: Meta, Microsoft, BrightQuery y otras (CDLA Permissive 2.0); Foursquare (Apache 2.0, Copyright 2024 Foursquare Labs, Inc.); AllThePlaces (CC0)', 'https://docs.overturemaps.org/attribution/'],
  ['Incidencias, radares y cámaras', 'Dirección General de Tráfico, Servei Català de Trànsit, Open Data Euskadi (CC BY 4.0) y Ayuntamiento de Madrid (origen de los datos: Ayuntamiento de Madrid)', 'https://nap.dgt.es'],
  ['Incidencias en otros países', 'Francia: Bison Futé (Licence Ouverte 2.0). Países Bajos: NDW. Alemania: Die Autobahn GmbH des Bundes. Finlandia: Fintraffic / digitraffic.fi (CC BY 4.0). Londres: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights 2016 and Geomni UK Map data © and database rights 2019', 'https://transport.data.gouv.fr'],
  ['Restricciones a camiones', 'Señales registradas en OpenStreetMap (ODbL) y resoluciones anuales de la Dirección General de Tráfico, el País Vasco y Navarra publicadas en el BOE', 'https://www.boe.es'],
  ['Zonas de bajas emisiones', 'Base nacional francesa (transport.data.gouv.fr, ODbL), nombres de geo.api.gouv.fr (Licence Ouverte) y OpenStreetMap (ODbL)', 'https://transport.data.gouv.fr'],
  ['Precios de carburante', 'Geoportal de Gasolineras, Gobierno de España', 'https://geoportalgasolineras.es'],
  ['Satélite', 'PNOA © Instituto Geográfico Nacional. Fuera de España, Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', 'https://pnoa.ign.es'],
  ['Relieve', 'Terrain Tiles, Mapzen', 'https://registry.opendata.aws/terrain-tiles/'],
  ['El tiempo', 'Open-Meteo', 'https://open-meteo.com'],
  ['Textos de los sitios', 'Wikipedia (CC BY-SA 4.0)', 'https://es.wikipedia.org'],
  ['Fotos', 'Wikimedia Commons. El autor y la licencia de cada foto se enseñan con ella', 'https://commons.wikimedia.org'],
  ['Agenda', 'Junta de Castilla y León, Open Data Euskadi, Generalitat de Catalunya, Ayuntamiento de Madrid y OpenAgenda (Licence Ouverte)', 'https://datos.gob.es'],
  ['Fronteras y ciudades', 'Natural Earth (dominio público) y Wikidata (CC0)', 'https://www.naturalearthdata.com'],
  ['Husos horarios', 'IANA Time Zone Database (dominio público) y timezone-boundary-builder (ODbL, © colaboradores de OpenStreetMap)', 'https://www.iana.org/time-zones'],
  ['Programa', 'MapLibre GL JS, PMTiles, Preact, tz-lookup, iconos Phosphor y Maki, letra Overpass', 'https://maplibre.org'],
];
export const About = () => (
  <Page title="Atribuciones y licencias">
    <p class="hint">Atajo funciona con servicios públicos y datos abiertos. Los radares y límites pueden estar desactualizados: manda siempre la señal de la carretera.</p>
    {SOURCES.map(([a, b, u]) => <Row key={a} title={a} sub={b} end={<Icon n="arrow-square-out" s={18} />} onClick={() => openUrl(u)} />)}
  </Page>
);

export function Licenses() {
  const t = useSignal('');
  useEffect(() => void fetch('licencias.txt').then((r) => r.text()).then((x) => (t.value = x)).catch(() => {}), []);
  return <Page title="Licencias"><pre class="lic">{t.value}</pre></Page>;
}


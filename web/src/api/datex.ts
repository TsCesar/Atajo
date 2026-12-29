import { msg } from '../i18n/index.ts';
import type { Camera, Hazard, HazardKind } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { own } from '../util/own.ts';

/**
 * Lectura de los ficheros DATEX II de la DGT y del Servei Català de Trànsit (nap.dgt.es).
 * Pesan varios megas, así que se recorren a golpe de indexOf y expresiones regulares en un
 * worker, sin construir el árbol XML.
 */
const opens = new Map<string, RegExp>();
function* blocks(xml: string, tag: string): Generator<string> {
  const open = new RegExp(`<(?:\\w+:)?${tag}[\\s>]`, 'g');
  let m: RegExpExecArray | null;
  while ((m = open.exec(xml))) {
    const name = m[0].slice(1, -1).trim(), close = `</${name}>`;
    let inner = opens.get(name);
    if (!inner) opens.set(name, (inner = new RegExp(`<${name}[\\s>]`, 'g')));
    let end = xml.indexOf(close, m.index);
    // Hay etiquetas que se contienen a sí mismas (predefinedLocation, carriageway): se busca su cierre
    inner.lastIndex = m.index + 1;
    for (let k = inner.exec(xml); end >= 0 && k && k.index < end; k = inner.exec(xml)) end = xml.indexOf(close, end + close.length);
    if (end < 0) return;
    yield xml.slice(m.index, end);
    open.lastIndex = end + close.length;
  }
}

const unescape = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const cache = new Map<string, RegExp>();
function val(b: string, tag: string): string | undefined {
  let re = cache.get(tag);
  if (!re) cache.set(tag, (re = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([^<]*)<`)));
  const m = re.exec(b);
  return m ? unescape(m[1].trim()) || undefined : undefined;
}
const first = (b: string, tag: string) => blocks(b, tag).next().value as string | undefined;
const time = (s?: string) => (s ? Date.parse(s) || undefined : undefined);

function point(b: string | undefined): { at: LngLat; km?: number; town?: string; province?: string } | undefined {
  if (!b) return;
  const lat = parseFloat(val(b, 'latitude') ?? ''), lng = parseFloat(val(b, 'longitude') ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (!lat && !lng)) return;
  const km = parseFloat(val(b, 'kilometerPoint') ?? '');
  return { at: [lng, lat], km: Number.isFinite(km) ? km : undefined, town: val(b, 'municipality'), province: val(b, 'province') };
}

const CAUSE: Record<string, [HazardKind, string]> = {
  accident: ['accident', msg('trafico.accidente')],
  abnormalTraffic: ['jam', msg('trafico.retencion')],
  vehicleObstruction: ['stopped', msg('comun.vehiculo_detenido')],
  roadMaintenance: ['works', msg('trafico.obras')],
  constructionWorks: ['works', msg('trafico.obras')],
  infrastructureDamageObstruction: ['object', msg('trafico.calzada_en_mal_estado')],
  generalObstruction: ['object', msg('comun.obstaculo_en_la_calzada')],
  obstruction: ['object', msg('comun.obstaculo_en_la_calzada')],
  environmentalObstruction: ['object', msg('comun.obstaculo_en_la_calzada')],
  animalPresenceObstruction: ['animal', msg('comun.animales_en_la_calzada')],
  poorEnvironment: ['weather', msg('trafico.mal_tiempo')],
  weatherRelatedRoadConditions: ['weather', msg('trafico.calzada_peligrosa_por_el_tiempo')],
  nonWeatherRelatedRoadConditions: ['object', msg('trafico.calzada_deslizante')],
  roadConditions: ['weather', msg('trafico.calzada_peligrosa')],
  publicEvent: ['event', msg('trafico.evento')],
  disturbanceActivity: ['event', msg('trafico.altercado')],
  authorityOperation: ['police', msg('comun.control_policial')],
  roadOrCarriagewayOrLaneManagement: ['lane', msg('trafico.trafico_regulado')],
};

const DETAIL: Record<string, [HazardKind | null, string]> = {
  stationaryTraffic: ['jam', msg('trafico.trafico_parado')], queuingTraffic: ['jam', msg('trafico.retencion')], slowTraffic: ['jam', msg('trafico.trafico_lento')], heavyTraffic: ['jam', msg('trafico.trafico_denso')],
  vehicleStuck: ['stopped', msg('comun.vehiculo_detenido')], brokenDownVehicle: ['stopped', msg('trafico.vehiculo_averiado')], brokenDownHeavyLorry: ['stopped', msg('trafico.camion_averiado')],
  abandonedVehicle: ['stopped', msg('trafico.vehiculo_abandonado')], vehicleOnFire: ['stopped', msg('trafico.vehiculo_incendiado')], slowVehicle: ['stopped', msg('trafico.vehiculo_lento')],
  vehicleOnWrongCarriageway: ['object', msg('trafico.vehiculo_en_sentido_contrario')], damagedVehicle: ['stopped', msg('trafico.vehiculo_averiado')],
  flooding: ['weather', msg('trafico.calzada_inundada')], flashFloods: ['weather', msg('trafico.calzada_inundada')], landslips: ['object', msg('trafico.desprendimientos')], rockfalls: ['object', msg('trafico.desprendimientos')],
  mudSlide: ['object', msg('trafico.barro_en_la_calzada')], fallenTrees: ['object', msg('trafico.arbol_caido')], avalanches: ['weather', msg('trafico.alud')], seriousFire: ['object', msg('trafico.incendio')], grassFire: ['object', msg('trafico.incendio')], forestFire: ['object', msg('trafico.incendio_forestal')],
  fog: ['weather', msg('trafico.niebla')], denseFog: ['weather', msg('trafico.niebla_densa')], patchyFog: ['weather', msg('trafico.bancos_de_niebla')], rain: ['weather', msg('trafico.lluvia')], heavyRain: ['weather', msg('trafico.lluvia_intensa')],
  snowfall: ['weather', msg('trafico.nieve')], heavySnowfall: ['weather', msg('trafico.nevada_intensa')], strongWinds: ['weather', msg('trafico.viento_fuerte')], hail: ['weather', msg('trafico.granizo')], smokeHazard: ['weather', msg('trafico.humo_en_la_calzada')],
  ice: ['weather', msg('trafico.hielo_en_la_calzada')], blackIce: ['weather', msg('trafico.placas_de_hielo')], snowOnTheRoad: ['weather', msg('trafico.nieve_en_la_calzada')], icyPatches: ['weather', msg('trafico.placas_de_hielo')], surfaceWater: ['weather', msg('trafico.agua_en_la_calzada')],
  objectOnTheRoad: ['object', msg('trafico.objeto_en_la_calzada')], spillageOccurringFromMovingVehicle: ['object', msg('trafico.vertido_en_la_calzada')], spillageOnTheRoad: ['object', msg('trafico.vertido_en_la_calzada')],
  damagedRoadSurface: ['object', msg('trafico.firme_en_mal_estado')], sportsMeeting: ['event', msg('trafico.prueba_deportiva')], marathon: ['event', msg('trafico.carrera')], procession: ['event', msg('trafico.procesion')],
  resurfacingWork: ['works', msg('trafico.obras_de_asfaltado')], roadworks: ['works', msg('trafico.obras')], maintenanceWork: ['works', msg('trafico.trabajos_de_mantenimiento')],
};

const MANAGE: Record<string, string> = {
  roadClosed: msg('comun.carretera_cortada'), carriagewayClosures: msg('trafico.calzada_cortada'), laneClosures: msg('trafico.carril_cortado'), hardShoulderClosures: '', narrowLanes: msg('trafico.carriles_estrechos'),
  singleAlternateLineTraffic: msg('trafico.paso_alternativo'), lanesDeviated: msg('trafico.desvio'), contraflow: msg('trafico.circulacion_en_doble_sentido'), newRoadworksLayout: msg('trafico.trazado_provisional'),
  doNotUseSpecifiedLanesOrCarriageways: msg('trafico.carril_cortado'), keepToTheLeft: msg('trafico.circula_por_la_izquierda'), keepToTheRight: msg('trafico.circula_por_la_derecha'), intermittentShortTermClosures: msg('trafico.cortes_intermitentes'),
  roadLayoutUnchanged: '', obstacleSignalling: msg('trafico.obstaculo_senalizado'),
};
const CLOSED = new Set(['roadClosed', 'carriagewayClosures']);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Incidencias de la DGT, DATEX II v3 (datex2_v37.xml). */
export function parseIncidents(xml: string, now = Date.now()): Hazard[] {
  const out: Hazard[] = [];
  for (const sit of blocks(xml, 'situation')) {
    const id = /\sid="([^"]+)"/.exec(sit)?.[1] ?? String(out.length);
    let n = 0;
    for (const r of blocks(sit, 'situationRecord')) {
      const start = time(val(r, 'overallStartTime')), end = time(val(r, 'overallEndTime'));
      if ((start && start > now + 1800e3) || (end && end < now)) continue;
      // Restricciones solo para camiones: no interesan a un turismo
      const heavy = /<(?:\w+:)?(grossWeight|length|width|height|heaviestAxle)\w*Characteristic/.test(r);
      const veh = val(r, 'vehicleType');
      if (heavy || (veh && veh !== 'anyVehicle' && veh !== 'carWithTrailer' && veh !== 'car')) continue;

      const cause = first(r, 'cause') ?? '';
      const type = val(cause, 'causeType') ?? '';
      const det = /<(?:\w+:)?detailedCauseType[^>]*>\s*<(?:\w+:)?\w+[^>]*>([^<]+)</.exec(cause)?.[1].trim() ?? '';
      const rest = cause ? r.replace(cause, '') : r;
      const manage = val(rest, 'roadOrCarriagewayOrLaneManagementType') ?? '';
      const [k0, l0] = own(CAUSE, type) ?? ['other', msg('trafico.incidencia')];
      const d = own(DETAIL, det);
      let kind: HazardKind = d?.[0] ?? k0;
      const why = d?.[1] ?? l0, how = own(MANAGE, manage) ?? '';
      let label = why, detail = how || undefined;
      if (CLOSED.has(manage)) {
        kind = 'closed';
        label = how;
        detail = why !== msg('trafico.incidencia') && why !== msg('trafico.trafico_regulado') ? msg('trafico.motivo', { motivo: why.toLowerCase() }) : undefined;
      } else if (type === 'roadOrCarriagewayOrLaneManagement' && how) {
        label = how;
        detail = undefined;
      }

      const loc = first(r, 'locationReference') ?? r;
      const a = point(first(loc, 'from')), b = point(first(loc, 'to'));
      const p = a ?? b ?? point(first(loc, 'point') ?? loc);
      if (!p) continue;
      const way = val(loc, 'tpegDirectionRoad');
      const dest = val(loc, 'roadDestination');
      out.push({
        id: `dgt:${id}:${n++}`,
        kind,
        at: p.at,
        to: a && b ? b.at : undefined,
        label,
        detail: [detail, dest && msg('donde.sentido', { nombre: cap(dest.toLowerCase()) })].filter(Boolean).join(', ') || undefined,
        road: val(loc, 'roadName'),
        km: p.km,
        kmTo: a && b ? b.km : undefined,
        dir: way === 'positive' ? 'up' : way === 'negative' ? 'down' : 'both',
        since: start,
        src: 'dgt',
      });
    }
  }
  return out;
}

const V1: Record<string, [HazardKind, string]> = {
  Accident: ['accident', msg('trafico.accidente')], AbnormalTraffic: ['jam', msg('trafico.retencion')], MaintenanceWorks: ['works', msg('trafico.obras')], ConstructionWorks: ['works', msg('trafico.obras')], Roadworks: ['works', msg('trafico.obras')],
  VehicleObstruction: ['stopped', msg('comun.vehiculo_detenido')], GeneralObstruction: ['object', msg('comun.obstaculo_en_la_calzada')], EnvironmentalObstruction: ['object', msg('comun.obstaculo_en_la_calzada')],
  AnimalPresenceObstruction: ['animal', msg('comun.animales_en_la_calzada')], InfrastructureDamageObstruction: ['object', msg('trafico.calzada_en_mal_estado')], PoorEnvironmentConditions: ['weather', msg('trafico.mal_tiempo')],
  WeatherRelatedRoadConditions: ['weather', msg('trafico.calzada_peligrosa_por_el_tiempo')], NonWeatherRelatedRoadConditions: ['object', msg('trafico.calzada_deslizante')], PublicEvent: ['event', msg('trafico.evento')],
  RoadOrCarriagewayOrLaneManagement: ['lane', msg('trafico.trafico_regulado')], ReroutingManagement: ['lane', msg('trafico.desvio')], AuthorityOperation: ['police', msg('comun.control_policial')],
};

/** Incidencias de Cataluña, DATEX II v1. */
export function parseIncidentsV1(xml: string, now = Date.now()): Hazard[] {
  const out: Hazard[] = [];
  for (const sit of blocks(xml, 'situation')) {
    for (const r of blocks(sit, 'situationRecord')) {
      const head = r.slice(0, r.indexOf('>'));
      const type = /type="(?:\w+:)?(\w+)"/.exec(head)?.[1] ?? '', id = /\sid="([^"]+)"/.exec(head)?.[1] ?? String(out.length);
      const start = time(val(r, 'overallStartTime')), end = time(val(r, 'overallEndTime'));
      if ((start && start > now + 1800e3) || (end && end < now)) continue;
      const [k0, l0] = own(V1, type) ?? ['other', msg('trafico.incidencia')];
      const sub = /<(?:\w+:)?(?:roadMaintenanceType|abnormalTrafficType|vehicleObstructionType|environmentalObstructionType|poorEnvironmentType|obstructionType|weatherRelatedRoadConditionType|constructionWorkType)[^>]*>([^<]+)</.exec(r)?.[1].trim();
      const d = sub ? own(DETAIL, sub) : undefined;
      const effect = val(r, 'effectOnRoadLayout') ?? val(r, 'roadOrCarriagewayOrLaneManagementType') ?? '';
      const how = own(MANAGE, effect) ?? '';
      const closed = CLOSED.has(effect) || val(r, 'impactOnTraffic') === 'impossible';
      const a = point(first(r, 'from')), b = point(first(r, 'to')), p = a ?? b ?? point(r);
      if (!p) continue;
      const kms = [...r.matchAll(/referencePointDistance>([\d.]+)</g)].map((m) => +m[1] / 1000);
      const why = d?.[1] ?? l0, rel = val(r, 'directionRelative');
      out.push({
        id: `sct:${id}`,
        kind: closed ? 'closed' : (d?.[0] ?? k0),
        at: p.at,
        to: a && b ? b.at : undefined,
        label: closed ? msg('comun.carretera_cortada') : why,
        detail: closed ? msg('trafico.motivo', { motivo: why.toLowerCase() }) : how || undefined,
        road: val(r, 'roadNumber'),
        km: kms[0],
        kmTo: kms[1],
        dir: rel === 'positive' ? 'up' : rel === 'negative' ? 'down' : 'both',
        since: start,
        src: 'sct',
      });
    }
  }
  return out;
}

/** Medidas de gestión que no son un aviso para quien conduce: límites variables, paneles, puentes que se abren, vialidad invernal. */
const SILENT = /^(SpeedManagement|GeneralNetworkManagement|WinterDrivingManagement|GeneralInstructionOrMessageToRoadUsers|RoadsideServiceDisruption|OperatorAction|ReroutingManagement)$/;
/** Incidencias de otros países, DATEX II v2 y v3 (Francia, Países Bajos): el tipo va en xsi:type y la posición, en puntos o en una línea. */
export function parseIncidentsX(xml: string, now = Date.now()): Hazard[] {
  const out: Hazard[] = [], cc = /<(?:\w+:)?country>(\w\w)</.exec(xml.slice(0, 3000))?.[1]?.toLowerCase() ?? 'xx';
  for (const sit of blocks(xml, 'situation')) for (const r of blocks(sit, 'situationRecord')) {
    const head = r.slice(0, r.indexOf('>')), type = /type="(?:\w+:)?(\w+)"/.exec(head)?.[1] ?? '', id = /\sid="([^"]+)"/.exec(head)?.[1] ?? String(out.length);
    if (SILENT.test(type)) continue;
    const start = time(val(r, 'overallStartTime')), end = time(val(r, 'overallEndTime')), status = val(r, 'validityStatus');
    if ((start && start > now + 1800e3) || (end && end < now) || status === 'suspended') continue;
    // Solo para camiones: no interesa a un turismo
    if (/<(?:\w+:)?(grossWeight|heightCharacteristic|lengthCharacteristic|widthCharacteristic|heaviestAxle)/.test(r)) continue;
    const [k0, l0] = own(V1, type) ?? ['other', msg('trafico.incidencia')];
    const sub = /<(?:\w+:)?(?:roadMaintenanceType|abnormalTrafficType|vehicleObstructionType|environmentalObstructionType|poorEnvironmentType|obstructionType|weatherRelatedRoadConditionType|constructionWorkType|accidentType)[^>]*>([^<]+)</.exec(r)?.[1].trim(), d = sub ? own(DETAIL, sub) : undefined;
    const effect = val(r, 'roadOrCarriagewayOrLaneManagementType') ?? '', how = own(MANAGE, effect) ?? '', closed = CLOSED.has(effect);
    if (type === 'RoadOrCarriagewayOrLaneManagement' && !how) continue;
    let a = point(first(r, 'from')), b = point(first(r, 'to')), p = a ?? b ?? point(r);
    // Línea en «lat lon lat lon…» (WGS 84)
    const line = /<(?:\w+:)?gmlLineString([^>]*)>\s*<(?:\w+:)?posList[^>]*>([\d.\s-]+)</.exec(r);
    if (!p && line && !/31370/.test(line[1])) { const n = line[2].trim().split(/\s+/).map(Number); if (n.length >= 4 && Math.abs(n[0]) < 90) { a = { at: [n[1], n[0]] }; b = { at: [n[n.length - 1], n[n.length - 2]] }; p = a; } }
    if (!p) continue;
    const link = /<(?:\w+:)?value[^>]*>([^<]{1,12})<\/[^>]+>\s*<\/[^>]+>\s*<\/[^>]+>\s*<(?:\w+:)?tpegOtherPointDescriptorType>linkName/.exec(r)?.[1], why = d?.[1] ?? l0;
    out.push({ id: `${cc}:${id}`, kind: closed ? 'closed' : (d?.[0] ?? k0), at: p.at, ...(a && b ? { to: b.at } : {}), label: closed ? how : type === 'RoadOrCarriagewayOrLaneManagement' ? how : why, detail: closed && why !== msg('trafico.trafico_regulado') ? msg('trafico.motivo', { motivo: why.toLowerCase() }) : undefined, road: (val(r, 'roadNumber') ?? link)?.replace(/\s+/g, '').replace(/^([A-Z]+)0+(?=\d)/, '$1'), since: start, src: 'oficial' });
  }
  return out;
}

/** Radares fijos y de tramo de la DGT. */
export function parseRadars(xml: string): Hazard[] {
  const out: Hazard[] = [];
  // Fecha de publicación del fichero: la DGT no lo actualiza a menudo y conviene decirlo
  const published = time(val(xml.slice(0, 4000), 'publicationTime'));
  for (const set of blocks(xml, 'predefinedLocationSet'))
    for (const r of blocks(set.slice(set.indexOf('>') + 1), 'predefinedLocation')) {
      const id = /\sid="([^"]+)"/.exec(r)?.[1];
      if (!id) continue;
      const a = point(first(r, 'from')), b = point(first(r, 'to')), p = a ?? point(r);
      if (!p) continue;
      const kms = [...r.matchAll(/referencePointDistance>([\d.]+)</g)].map((m) => +m[1] / 1000);
      const rel = val(r, 'directionRelative');
      const zone = !!(a && b);
      out.push({
        id: `dgt:${id.replace('GUID_', '')}`,
        kind: zone ? 'tramo' : 'radar',
        at: p.at,
        to: zone ? b!.at : undefined,
        label: zone ? msg('trafico.radar_de_tramo') : msg('trafico.radar_fijo'),
        road: val(r, 'roadNumber'),
        km: kms[0],
        kmTo: zone ? kms[1] : undefined,
        dir: rel === 'positive' ? 'up' : rel === 'negative' ? 'down' : 'both',
        since: published,
        src: 'dgt',
      });
    }
  return out;
}

/** Cámaras de tráfico con su imagen en directo. */
export function parseCameras(xml: string): Camera[] {
  const out: Camera[] = [];
  for (const d of blocks(xml, 'device')) {
    const img = val(d, 'deviceUrl'), p = point(d);
    if (!img || !p || val(d, 'typeOfDevice') !== 'camera') continue;
    out.push({ id: /\sid="([^"]+)"/.exec(d)?.[1] ?? String(out.length), at: p.at, road: val(d, 'roadName') ?? '', km: p.km, img });
  }
  return out;
}

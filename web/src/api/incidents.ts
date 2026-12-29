/**
 * Lectores de incidencias de tráfico en JSON o XML sencillo de autoridades de otros sitios: Euskadi, la ciudad de
 * Madrid, las autopistas alemanas, Finlandia y Londres. Solo traducen; las peticiones están en worldtraffic.ts.
 */
import { msg } from '../i18n/index.ts';
import type { Hazard, HazardKind } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { momentIn, thereIn } from '../util/zone.ts';

const mk = (id: string, kind: HazardKind, at: LngLat, label: string, o: Partial<Hazard> = {}): Hazard => ({ id, kind, at, label, src: 'oficial', ...o });

const EUS: [RegExp, HazardKind, string][] = [[/accidente/i, 'accident', msg('trafico.accidente')], [/retenci|caravana|congesti/i, 'jam', msg('trafico.retencion')], [/obra|mantenimiento/i, 'works', msg('trafico.obras')], [/objeto|obst[aá]culo|vertido/i, 'object', msg('comun.obstaculo_en_la_calzada')], [/aver[ií]a|veh[ií]culo/i, 'stopped', msg('comun.vehiculo_detenido')], [/nieve|hielo|niebla|viento|meteor/i, 'weather', msg('trafico.mal_tiempo')], [/cort|cerrad/i, 'closed', msg('comun.carretera_cortada')]];
/** Incidencias de Euskadi: las de hoy que siguen abiertas, los puertos con restricciones y las obras urbanas en curso. */
export const euskadi = (j: any, now = Date.now()): Hazard[] => (j?.incidences ?? []).flatMap((x: any) => {
  const at: LngLat = [+x.longitude, +x.latitude], t = momentIn('ES', String(x.startDate)), end = x.endDate ? momentIn('ES', String(x.endDate)) : NaN;
  if (!at[0] || !at[1] || !(t <= now)) return [];
  const pass = /puerto/i.test(x.incidenceType ?? ''), level = String(x.incidenceLevel ?? '');
  // Sin hora de fin, lo de hace más de ocho horas no se da por vigente (los puertos se publican una vez al día)
  if (Number.isFinite(end) ? end < now : now - t > (pass ? 24 : 8) * 3600e3) return [];
  const km = parseFloat(x.pkStart), o = { road: x.road?.replace(/\s+/g, ''), km: Number.isFinite(km) && km > 0 && km < 900 ? km : undefined, detail: x.direction && x.road ? msg('donde.sentido', { nombre: x.direction }) : undefined, since: t };
  if (pass) {
    const car = /T: *([^:]+?)(?= [A-Z]:|$)/.exec(level)?.[1] ?? level;
    return /cerrad/i.test(car) ? [mk(`eus:${x.incidenceId}`, 'closed', at, msg('trafico.puerto_cerrado'), o)] : /cadena/i.test(car) ? [mk(`eus:${x.incidenceId}`, 'weather', at, msg('trafico.cadenas_obligatorias'), o)] : /precauci/i.test(car) ? [mk(`eus:${x.incidenceId}`, 'weather', at, msg('trafico.puerto_con_precaucion'), o)] : [];
  }
  const txt = `${x.incidenceType} ${x.cause ?? ''}`, k = EUS.find(([re]) => re.test(txt));
  return [mk(`eus:${x.incidenceId}`, k?.[1] ?? 'other', at, k?.[2] ?? msg('trafico.incidencia'), o)];
});
const val = (b: string, t: string) => new RegExp(`<${t}>([^<]*)</${t}>`).exec(b)?.[1]?.trim() ?? '';
/** Incidencias de la ciudad de Madrid en curso. */
export const madrid = (xml: string, now = Date.now()): Hazard[] => (xml.match(/<Incidencia>[\s\S]*?<\/Incidencia>/g) ?? []).flatMap((b) => {
  const at: LngLat = [+val(b, 'longitud'), +val(b, 'latitud')], a = momentIn('ES', val(b, 'fh_inicio').slice(0, 19)), z = momentIn('ES', val(b, 'fh_final').slice(0, 19)), text = val(b, 'descripcion');
  if (!at[0] || !at[1] || now < a || (z > a && now > z)) return [];
  const works = val(b, 'es_obras') === 'S', crash = val(b, 'es_accidente') === 'S', cut = /corte total|cortad[ao]/i.test(text) && !/carril/i.test(text);
  // «Previsión de corte total en horario nocturno de 22:00 a 6:00»: solo está cortado a esas horas
  const h = /de (\d{1,2}):(\d{2}) a (\d{1,2}):(\d{2})/.exec(text), d = thereIn('ES', now), m = d.getHours() * 60 + d.getMinutes(), from = h ? +h[1] * 60 + +h[2] : 0, to = h ? +h[3] * 60 + +h[4] : 1440;
  const closed = cut && (from < to ? m >= from && m < to : m >= from || m < to);
  return [mk(`mad:${val(b, 'id_incidencia')}`, closed ? 'closed' : crash ? 'accident' : works || cut ? 'works' : 'other', at, closed ? msg('trafico.calle_cortada') : cut ? msg('trafico.corte_previsto_de_a', { h: h![1], h2: h![2], h3: h![3], h4: h![4] }) : crash ? msg('trafico.accidente') : works ? msg('trafico.obras') : msg('trafico.incidencia'), { detail: text.slice(0, 220) || undefined, since: a || undefined })];
});
/** Autopistas alemanas: avisos y cortes de las que usa la ruta. */
export const autobahn = (j: any, road: string, now = Date.now()): Hazard[] => (j?.closure ?? j?.warning ?? j?.roadworks ?? []).flatMap((x: any) => {
  const at: LngLat = [+x.coordinate?.long, +x.coordinate?.lat], ext = String(x.extent ?? '').split(',').map(Number), t = x.startTimestamp ? Date.parse(x.startTimestamp) : undefined;
  if (!at[0] || x.future || (t && t > now + 1800e3)) return [];
  const closed = x.display_type === 'CLOSURE' || x.isBlocked === 'true', entry = /ENTRY_EXIT/.test(x.display_type ?? ''), text = `${x.title} ${(x.description ?? []).join(' ')}`;
  if (entry) return [];
  const kind: HazardKind = closed ? 'closed' : /unfall/i.test(text) ? 'accident' : /stau|stockend/i.test(text) ? 'jam' : x.display_type === 'ROADWORKS' ? 'works' : /gegenst|hindernis/i.test(text) ? 'object' : 'other';
  const label = { closed: msg('trafico.autopista_cortada'), accident: msg('trafico.accidente'), jam: msg('trafico.retencion'), works: msg('trafico.obras'), object: msg('comun.obstaculo_en_la_calzada'), other: msg('trafico.aviso') }[kind as 'closed'] ?? msg('trafico.aviso');
  return [mk(`de:${x.identifier}`, kind, at, label, { road, since: t, ...(ext.length === 4 && ext.every(Number.isFinite) ? { at: [ext[1], ext[0]] as LngLat, to: [ext[3], ext[2]] as LngLat } : {}), detail: x.subtitle ? msg('donde.sentido', { nombre: String(x.subtitle).split('->').pop()!.trim() }) : undefined })];
});
export const finland = (j: any): Hazard[] => (j?.features ?? []).flatMap((f: any) => {
  const p = f.properties ?? {}, c = JSON.stringify(f.geometry ?? '').match(/\[(-?[\d.]+),(-?[\d.]+)/), a = p.announcements?.[0];
  if (!c || !a || p.trafficAnnouncementType === 'ENDED') return [];
  const acc = /ACCIDENT/.test(p.trafficAnnouncementType ?? ''), closed = (a.features ?? []).some((x: any) => /tie on suljettu|road closed/i.test(x.name ?? x)), names = (a.features ?? []).map((x: any) => String(x.name ?? x)).join(' '), lane = /kaista.*suljettu|lane closed/i.test(names), works = /ty[öo]maa|tiety|roadwork/i.test(names);
  return [mk(`fi:${p.situationId}`, closed ? 'closed' : acc ? 'accident' : lane ? 'lane' : works ? 'works' : 'other', [+c[1], +c[2]], closed ? msg('comun.carretera_cortada') : acc ? msg('trafico.accidente') : lane ? msg('trafico.carril_cortado') : works ? msg('trafico.obras') : msg('trafico.incidencia'), { road: a.locationDetails?.roadAddressLocation?.primaryPoint?.roadAddress?.road ? String(a.locationDetails.roadAddressLocation.primaryPoint.roadAddress.road) : undefined, since: Date.parse(p.releaseTime) || undefined })];
});
export const london = (j: any): Hazard[] => (Array.isArray(j) ? j : []).flatMap((x: any) => {
  const c = /\[(-?[\d.]+),(-?[\d.]+)\]/.exec(x.point ?? '');
  if (!c || !/^Active/.test(x.status ?? '')) return [];
  const kind: HazardKind = x.hasClosures ? 'closed' : /collision/i.test(x.category) ? 'accident' : /works/i.test(x.category) ? 'works' : 'other';
  return [mk(`tfl:${x.id}`, kind, [+c[1], +c[2]], { closed: msg('trafico.via_cortada'), accident: msg('trafico.accidente'), works: msg('trafico.obras') }[kind as 'closed'] ?? msg('trafico.incidencia'), { road: x.corridorIds?.[0]?.toUpperCase(), since: Date.parse(x.startDateTime) || undefined })];
});

import { carry, msg } from '../i18n/index.ts';
import code from 'inline:./datex.worker.ts';
import type { Camera, Hazard } from '../types.ts';
import type { BBox } from '../util/geo.ts';
import { cellsOf } from '../util/cells.ts';
import { cached } from '../offline/db.ts';
import { getText } from './http.ts';
import { overpass } from './overpass.ts';
import type { Job } from './datex.worker.ts';

const NAP = 'https://nap.dgt.es/datex2';
const MIN = 60e3, DAY = 864e5;

let worker: Worker | null = null, seq = 0;
const jobs = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();

function parse<T>(job: Job, xml: string): Promise<T> {
  if (!worker) {
    worker = new Worker(URL.createObjectURL(new Blob([carry(), code], { type: 'text/javascript' })));
    worker.onmessage = (e) => {
      const j = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      e.data.error ? j?.no(new Error(e.data.error)) : j?.ok(e.data.v);
    };
  }
  const id = ++seq;
  return new Promise((ok, no) => {
    jobs.set(id, { ok, no });
    worker!.postMessage({ id, job, xml });
  });
}

/** Lee un XML de tráfico en el worker, sin parar la interfaz. */
export const parseXml = (job: Job, xml: string) => parse<Hazard[]>(job, xml);

const feed = <T>(key: string, ttl: number, url: string, job: Job) =>
  cached<T>(key, ttl, async () => parse<T>(job, await getText(url, { timeout: 45000 })));

/** Incidencias en vivo de toda España salvo Euskadi (que publica en otro formato). */
export async function incidents(maxAge = 4 * MIN): Promise<{ list: Hazard[]; t: number; ok: boolean }> {
  const [dgt, sct] = await Promise.allSettled([
    feed<Hazard[]>('dgt:incidents', maxAge, `${NAP}/v3/dgt/SituationPublication/datex2_v37.xml`, 'parseIncidents'),
    feed<Hazard[]>('sct:incidents', Math.max(maxAge, 10 * MIN), `${NAP}/sct/SituationPublication/all/content.xml`, 'parseIncidentsV1'),
  ]);
  const list: Hazard[] = [];
  let t = 0;
  // Una incidencia de ayer ya no dice nada: lo caducado solo se usa si tiene menos de una hora
  if (dgt.status === 'fulfilled' && Date.now() - dgt.value.t < 60 * MIN) {
    list.push(...dgt.value.v);
    t = dgt.value.t;
  }
  if (sct.status === 'fulfilled' && Date.now() - sct.value.t < 60 * MIN) list.push(...sct.value.v);
  return { list, t, ok: t > 0 };
}

export const dgtRadars = () =>
  feed<Hazard[]>('dgt:radars', 5 * DAY, `${NAP}/dgt/PredefinedLocationsPublication/radares/content.xml`, 'parseRadars').then((r) => r.v);

export const cameras = () =>
  feed<Camera[]>('dgt:cameras', 5 * DAY, `${NAP}/v3/dgt/DevicePublication/camaras_datex2_v37.xml`, 'parseCameras').then((r) => r.v);

// --- radares de OpenStreetMap, por celdas de un grado que se guardan dos semanas -----------------

const cell = (x: number, y: number) => `osmcam:${x}:${y}`;

async function osmCell(x: number, y: number): Promise<Hazard[]> {
  const r = await cached<[number, number, number, number][]>(cell(x, y), 14 * DAY, async () => {
    const els = await overpass(`[out:json][timeout:25];node[highway=speed_camera](${y},${x},${y + 1},${x + 1});out;`);
    return els.map((e): [number, number, number, number] => [e.id, e.at[0], e.at[1], parseInt(e.tags.maxspeed ?? '') || 0]);
  });
  return r.v.map(([id, lng, lat, ms]) => ({ id: `osm:${id}`, kind: 'radar', at: [lng, lat], label: msg('feeds.radar_fijo'), limit: ms || undefined, src: 'osm' }));
}

export async function osmRadars(cells: [number, number][]): Promise<Hazard[]> {
  const out: Hazard[] = [];
  // De una en una: el servidor de Overpass es compartido y no conviene agobiarlo
  for (const [x, y] of cells.slice(0, 16)) {
    try {
      out.push(...(await osmCell(x, y)));
    } catch {
      /* sin red o servidor ocupado: quedan los de la DGT */
    }
  }
  return out;
}

export const boxCells = (b: BBox): [number, number][] => cellsOf([[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]);

import { parseCameras, parseIncidents, parseIncidentsV1, parseIncidentsX, parseRadars } from './datex.ts';

const jobs = { parseCameras, parseIncidents, parseIncidentsV1, parseIncidentsX, parseRadars };
export type Job = keyof typeof jobs;

self.onmessage = (e: MessageEvent<{ id: number; job: Job; xml: string }>) => {
  const { id, job, xml } = e.data;
  try {
    postMessage({ id, v: jobs[job](xml) });
  } catch (err) {
    postMessage({ id, error: String(err) });
  }
};

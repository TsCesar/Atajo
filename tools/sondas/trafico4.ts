/** Pasa los ficheros reales de tráfico de otros países por los mismos lectores que lleva la app y enseña qué sale. */
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
const { parseIncidentsX } = await import('../../web/src/api/datex.ts');
const w = await import('../../web/src/api/worldtraffic.ts');
const UA = { 'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Digitraffic-User': 'Atajo' };
const show = (id: string, l: any[], raw = '') => {
  const by: Record<string, number> = {};
  for (const h of l) by[`${h.kind}: ${h.label}`] = (by[`${h.kind}: ${h.label}`] ?? 0) + 1;
  console.log(`\n=== ${id}: ${l.length} incidencias ${raw}`);
  for (const [k, n] of Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log('  ', n, k);
  for (const h of l.slice(0, 5)) console.log('   ', JSON.stringify(h));
  const bad = l.filter((h) => !Number.isFinite(h.at[0]) || Math.abs(h.at[1]) > 85); if (bad.length) console.log('POSICIONES MALAS', bad.length);
};
const get = async (u: string) => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const gz = async (r: Response) => { const b = new Uint8Array(await r.arrayBuffer()); return b[0] === 0x1f && b[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(b); };
const run = async (id: string, f: () => Promise<void>) => { try { await f(); } catch (e) { console.log('ERROR', id, e); } };
await run('fr', async () => { const x = await (await get('https://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml')).text(), t = performance.now(), l = parseIncidentsX(x); show('Francia', l, `${x.length} bytes, ${(performance.now() - t).toFixed(0)} ms`); });
await run('nl', async () => {
  const x = await gz(await get('https://opendata.ndw.nu/actueel_beeld.xml.gz')), t = performance.now(), l = parseIncidentsX(x);
  show('Países Bajos', l, `${x.length} bytes, ${(performance.now() - t).toFixed(0)} ms`);
  for (const k of ['AbnormalTraffic', 'Accident', 'VehicleObstruction']) { const i = x.indexOf(`xsi:type="sit:${k}"`); if (i > 0) console.log(`\n-- ${k}`, x.slice(i - 30, x.indexOf('</sit:situationRecord>', i)).slice(0, 5200)); }
});
await run('eus', async () => { const d = new Date().toLocaleDateString('sv-SE').split('-').map(Number).join('/'); for (const p of [1, 2, 3, 8, 14]) show(`Euskadi ${p}`, w.euskadi(await (await get(`https://api.euskadi.eus/traffic/v1.0/incidences/byDate/${d}?_page=${p}`)).json())); });
await run('mad', async () => { const x = await (await get('https://informo.madrid.es/informo/tmadrid/incid_aytomadrid.xml')).text(); show('Madrid', w.madrid(x), `${x.length} bytes`); console.log(x.slice(0, 1500)); });
await run('fi', async () => show('Finlandia', w.finland(await (await get('https://tie.digitraffic.fi/api/traffic-message/v1/messages?inactiveHours=0&includeAreaGeometry=false&situationType=TRAFFIC_ANNOUNCEMENT')).json())));
await run('tfl', async () => show('Londres', w.london(await (await get('https://api.tfl.gov.uk/Road/all/Disruption')).json())));
for (const road of ['A3', 'A8', 'A5']) for (const k of ['closure', 'warning']) await run(`de ${road}`, async () => show(`Alemania ${road} ${k}`, w.autobahn(await (await get(`https://verkehr.autobahn.de/o/autobahn/${road}/services/${k}`)).json(), road)));

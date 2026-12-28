/**
 * Con rutas del servidor real y los datos publicados: dónde pararía a cargar un eléctrico, qué zonas de bajas emisiones cruza un diésel
 * antiguo y cuántos kilómetros de una ruta de camión van con el límite del vehículo. Usa el código de la app.
 */
const store = new Map<string, string>([['ajustes', JSON.stringify({ motor: 'electrico', evConnector: 'ccs', ev: { kwh: 58, use: 17, kw: 120, now: 90, min: 10, end: 15 } })]]);
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
(globalThis as any).__DEV__ = false;
const { fetchRoutes } = await import('../../web/src/api/routing.ts'), { atlas } = await import('../../web/src/atlas/live.ts'), { CATEGORIES } = await import('../../web/src/search/catalog.ts');
const { planCharges } = await import('../../web/src/nav/ev.ts'), { compatible, maxPower } = await import('../../web/src/util/facts.ts'), L = await import('../../web/src/nav/lez.ts'), { capRoute } = await import('../../web/src/truck/speeds.ts'), { KINDS } = await import('../../web/src/truck/profiles.ts');
const P: Record<string, [number, number]> = {
  Madrid: [-3.7038, 40.4168], Barcelona: [2.1734, 41.3851], León: [-5.5671, 42.5987], Málaga: [-4.4214, 36.7213], Vigo: [-8.7207, 42.2406], Lisboa: [-9.1393, 38.7223], Oporto: [-8.6291, 41.1579], París: [2.3522, 48.8566], Lyon: [4.8357, 45.764],
  Múnich: [11.582, 48.1351], Hamburgo: [9.9937, 53.5511], Girona: [2.8249, 41.9794], Tarragona: [1.2453, 41.1189], Hospitalet: [2.1, 41.3597], Badalona: [2.2474, 41.4500], Alcobendas: [-3.6419, 40.5475], Getafe: [-3.7327, 40.3057], Potsdam: [13.0645, 52.3906],
  Berlín: [13.405, 52.52], Dresde: [13.7373, 51.0504], Rostock: [12.0991, 54.0924], Milán: [9.19, 45.4642], Bérgamo: [9.6773, 45.6983], Bruselas: [4.3517, 50.8503], Amberes: [4.4025, 51.2194], Londres: [-0.1276, 51.5072], Oxford: [-1.2577, 51.752], Astorga: [-6.0535, 42.4588],
};
const wait = () => new Promise((r) => setTimeout(r, 2500)), avoid = { tolls: false, motorways: false, ferries: false, unpaved: true }, km = (m: number) => (m / 1000).toFixed(0);
console.log('== Eléctrico: 58 kWh, 17 kWh/100 km, CCS, sale con el 90 %');
for (const [a, b] of [['Madrid', 'Barcelona'], ['León', 'Málaga'], ['Madrid', 'Vigo'], ['Lisboa', 'Oporto'], ['París', 'Lyon'], ['Múnich', 'Hamburgo']]) {
  await wait();
  try {
    const [r] = await fetchRoutes({ stops: [P[a], P[b]], mode: 'car', avoid, alternatives: false }), t0 = Date.now();
    const { finder: f } = await atlas.find(CATEGORIES.find((c) => c.id === 'charge')!, { kind: 'route', line: r.line, from: 0, to: r.line.length, width: 1500 });
    while (!f.done) await f.next(Infinity, { budget: 120 });
    const l = f.all.flatMap((p) => { const t = p.tags ?? {}, x = r.line.passes(p.at, 1500)[0]; return x ? [{ id: p.id, name: p.name, at: p.at, d: x.d, off: x.off, kw: maxPower(t), fits: compatible(t, 'ccs'), tags: t }] : []; });
    const p = planCharges(r, { kwh: 58, use: 17, kw: 120 }, { now: 90, min: 10, end: 15 }, l);
    console.log(`\n${a} – ${b}: ${km(r.distance)} km. Cargadores a menos de 1,5 km: ${l.length}; con potencia ${l.filter((x) => x.kw !== null).length}, con conector ${l.filter((x) => x.fits !== null).length}, CCS ${l.filter((x) => x.fits).length}, CCS de 50 kW o más ${l.filter((x) => x.fits && (x.kw ?? 0) >= 50).length} (${Date.now() - t0} ms, ${f.read} celdas)`);
    console.log(`  ${p.ok ? 'llega' : `NO LLEGA (desde el km ${km(p.stuck ?? 0)})`} con ${p.arrive.toFixed(0)} %`);
    for (const s of p.stops) console.log(`   km ${km(s.d)}: ${s.c.name}, ${s.c.kw ?? '?'} kW, conector ${s.c.fits}, a ${s.c.off.toFixed(0)} m; ${s.from.toFixed(0)} → ${s.to} %, ${s.minutes} min`);
  } catch (e) { console.log(`\n${a} – ${b}: ${(e as Error).message}`); }
}
console.log('\n== Zonas de bajas emisiones: diésel Euro 3');
const z = await L.loadZones(), car = { who: 'car', power: 'diesel', euro: 3 } as const, when = new Date('2026-12-29T10:00:00');
for (const [a, b] of [['Girona', 'Tarragona'], ['Hospitalet', 'Badalona'], ['Girona', 'Barcelona'], ['Alcobendas', 'Getafe'], ['Getafe', 'Madrid'], ['Astorga', 'León'], ['Potsdam', 'Berlín'], ['Dresde', 'Rostock'], ['Bérgamo', 'Milán'], ['Bruselas', 'Amberes'], ['Oxford', 'Londres'], ['Lyon', 'París']]) {
  await wait();
  try {
    const [r] = await fetchRoutes({ stops: [P[a], P[b]], mode: 'car', avoid, alternatives: false }), t0 = Date.now(), h = L.crossed(r, z!.zonas, when);
    console.log(`${a} – ${b} (${km(r.distance)} km, ${Date.now() - t0} ms): ${h.length ? h.map((x) => { const v = L.verdict(x.z, car, when); return `${L.zoneName(x.z)} [${x.z.id}] entra en el km ${(x.d / 1000).toFixed(1)}, ${(x.m / 1000).toFixed(1)} km dentro → ${v.can}${v.why ? ` (${v.why})` : ''}`; }).join(' · ') : 'ninguna'}`);
  } catch (e) { console.log(`${a} – ${b}: ${(e as Error).message}`); }
}
console.log('\n== Camión articulado de 40 t: límite del vehículo');
const T: any = { id: 't', name: 'Articulado', kind: 'articulado', ...structuredClone(KINDS.articulado.make) };
for (const [a, b] of [['León', 'Madrid'], ['París', 'Lyon'], ['Múnich', 'Hamburgo'], ['Oxford', 'Londres']]) {
  await wait();
  try {
    const [r] = await fetchRoutes({ stops: [P[a], P[b]], mode: 'truck', truck: T, avoid, alternatives: false }), before = [...r.limits], miss = capRoute(r, T), sum = (f: (i: number) => boolean) => r.line.cum.reduce((s, _, i) => (i && f(i - 1) ? s + r.line.cum[i] - r.line.cum[i - 1] : s), 0);
    console.log(`${a} – ${b}: ${km(r.distance)} km; límite de la señal mayor que el del camión en ${km(sum((i) => !!r.ownLimit?.[i]))} km; máximo antes ${Math.max(...before)}, después ${Math.max(...r.limits)}${miss.length ? `; sin datos de ${miss}` : ''}`);
  } catch (e) { console.log(`${a} – ${b}: ${(e as Error).message}`); }
}
process.exit(0);

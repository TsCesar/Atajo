/** Rutas de camión del servidor real, cruzadas con las restricciones publicadas por el código de la app: ¿cuánto se separan? */
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const { fetchRoutes } = await import('../../web/src/api/routing.ts'), C = await import('../../web/src/truck/check.ts'), { KINDS } = await import('../../web/src/truck/profiles.ts');
const T: any = { id: 't', name: 'Articulado', kind: 'articulado', ...structuredClone(KINDS.articulado.make), height: 4, width: 2.55, length: 16.5, weight: 38, mma: 40 }, when = new Date('2026-12-28T10:00:00');
const P: Record<string, [number, number]> = { León: [-5.5671, 42.5987], Oviedo: [-5.8448, 43.3603], Madrid: [-3.7038, 40.4168], Valencia: [-0.3763, 39.4699], Barcelona: [2.1734, 41.3851], Zaragoza: [-0.8773, 41.6561], Bilbao: [-2.935, 43.263], Santander: [-3.81, 43.462], Sevilla: [-5.9845, 37.3891], Lisboa: [-9.1393, 38.7223], Oporto: [-8.611, 41.1496], París: [2.3522, 48.8566], Lille: [3.0573, 50.6292], Berlín: [13.405, 52.52], Leipzig: [12.3731, 51.3397], Milán: [9.19, 45.4642], Bolonia: [11.3426, 44.4949] };
for (const [a, b] of [['León', 'Oviedo'], ['León', 'Madrid'], ['Madrid', 'Valencia'], ['Barcelona', 'Zaragoza'], ['Bilbao', 'Santander'], ['Madrid', 'Sevilla'], ['Lisboa', 'Oporto'], ['París', 'Lille'], ['Berlín', 'Leipzig'], ['Milán', 'Bolonia']]) {
  await new Promise((r) => setTimeout(r, 2500));
  try {
    const [r] = await fetchRoutes({ stops: [P[a], P[b]], mode: 'truck', truck: T, when, avoid: { tolls: false, motorways: false, ferries: false, unpaved: false }, alternatives: false } as any);
    const { list, missing, date } = await C.limitsAlong(r.line), h = C.onLine(list, r.line), own = h.filter((x) => x.off <= C.SAME), side = h.filter((x) => x.off > C.SAME), rep = await C.checkRoute(r, T, when);
    const near = own.map((x) => x.off).sort((x, y) => x - y);
    console.log(`\n${a} – ${b}: ${(r.distance / 1000).toFixed(0)} km (${r.source}), datos del ${date}${missing.length ? `, faltan ${missing}` : ''}`);
    console.log(`  en la vía: ${own.length} (separación mediana ${near[near.length >> 1]?.toFixed(2)} m, p95 ${near[Math.floor(near.length * 0.95)]?.toFixed(2)} m); al lado: ${side.length} (de ${Math.min(...side.map((x) => x.off)).toFixed(1)} a ${Math.max(...side.map((x) => x.off)).toFixed(1)} m)`);
    console.log(`  la comprobación: ${rep.checked} cruzadas, ${rep.blocks.length} impiden el paso, ${rep.warnings.length} avisos, de ellos ${rep.warnings.filter((w) => /^Junto/.test(w.issues[0].text)).length} de la vía de al lado`);
    for (const w of rep.blocks) console.log('  IMPIDE', (w.d / 1000).toFixed(1), 'km', w.road, w.issues.map((i) => i.text).join('; '), w.at.map((x) => x.toFixed(5)).join(','));
    for (const w of rep.warnings.filter((x) => /^Junto/.test(x.issues[0].text)).slice(0, 6)) console.log('  al lado', (w.d / 1000).toFixed(1), 'km', w.road, w.issues.map((i) => i.text).join('; '), w.at.map((x) => x.toFixed(5)).join(','));
  } catch (e) { console.log(`\n${a} – ${b}: ${(e as Error).message}`); }
}
process.exit(0);

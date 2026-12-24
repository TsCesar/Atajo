// Compara varias compilaciones con el banco de measure.mjs, intercaladas: una vuelta entera de cada versión y dispositivo
// antes de repetir, para que lo que cambie en la máquina durante la sesión afecte a todas por igual.
//   node test/perf/compare.mjs --rounds 5 --out ../docs/rendimiento/rc3 [--device movil,tablet] RC1=<dir> RC2=<dir> RC3=dist
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const rounds = +arg('rounds', 5), out = path.resolve(arg('out', 'perf')), devices = arg('device', 'movil,tablet,tablet12,basico').split(',');
const builds = process.argv.slice(2).filter((a) => /^[\w.-]+=/.test(a)).map((a) => [a.slice(0, a.indexOf('=')), path.resolve(a.slice(a.indexOf('=') + 1))]);
const all = Object.fromEntries(builds.map(([l]) => [l, Object.fromEntries(devices.map((d) => [d, []]))]));
fs.mkdirSync(out, { recursive: true });
const mid = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const save = () => {
  for (const [l, dir] of builds) {
    const devs = Object.fromEntries(devices.filter((d) => all[l][d].length).map((d) => {
      const rs = all[l][d], keys = Object.keys(rs[0]);
      return [d, { mediana: Object.fromEntries(keys.map((k) => [k, Math.round(mid(rs.map((r) => r[k])) * 10) / 10])), minimo: Object.fromEntries(keys.map((k) => [k, Math.min(...rs.map((r) => r[k]))])), maximo: Object.fromEntries(keys.map((k) => [k, Math.max(...rs.map((r) => r[k]))])), ejecuciones: rs }];
    }));
    fs.writeFileSync(path.join(out, `${l.toLowerCase()}.json`), JSON.stringify({ version: l, fecha: new Date().toISOString(), compilacion: path.basename(dir), dispositivos: devs }, null, 1));
  }
};
for (let r = 0; r < rounds; r++) for (const d of devices) for (const [l, dir] of r % 2 ? [...builds].reverse() : builds) {
  const tmp = path.join(out, '_una.json');
  const x = spawnSync('node', ['test/perf/measure.mjs', '--dist', dir, '--label', l, '--runs', '1', '--device', d, '--out', tmp], { encoding: 'utf8', timeout: 300000 });
  if (x.status !== 0) { console.log('FALLO', r + 1, d, l, (x.stderr || x.stdout || '').split('\n').slice(-4).join(' ').slice(0, 300)); continue; }
  const m = JSON.parse(fs.readFileSync(tmp, 'utf8')).devices[d].runs[0];
  all[l][d].push(m); save();
  console.log(r + 1, d, l, `ui ${m.ui_ms} asentado ${m.settled_ms} fps ${m.fps} p95 ${m.frame_p95_ms} cpu ${m.gesture_cpu_s} nav ${m.nav_map_fps} viva ${m.heap_live_mb} kb ${m.boot_kb}`);
}
fs.rmSync(path.join(out, '_una.json'), { force: true });
console.log('FIN');

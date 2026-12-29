// Un Android de mentira para el navegador: el mismo puente que MainActivity, sin teléfono.
/** Sustituye al puente nativo: mismas funciones y mismo camino para las respuestas HTTP. */
export async function fakeAndroid(page, o = {}) {
  const store = new Map();
  await page.exposeFunction('__store', (id, b) => void store.set(String(id), Buffer.from(b, 'base64')));
  await page.route('**/__res/*', (r) => { const id = r.request().url().split('/').pop(), b = store.get(id); store.delete(id); return b ? r.fulfill({ body: b }) : r.fulfill({ status: 404 }); });
  await page.addInitScript((o) => {
    const log = (window.__log = { said: [], nav: [], calls: [] }), ctl = new Map();
    window.AtajoNative = {
      info: () => JSON.stringify({ version: '1.0', sdk: 35, granted: o.granted !== false, insets: o.insets ?? { top: 30, right: 0, bottom: 18, left: 0 }, ...o.info }), settings(w) { (log.settings ??= []).push(w); }, clearCache() { log.calls.push('clearCache'); }, ...(o.regions ? {} : { storage: () => JSON.stringify({ free: 8e9, total: 32e9, regions: 0, cache: 3e6 }) }),
      ready() { log.calls.push('ready'); if (o.granted !== false) this.where(); }, requestLocation() { log.calls.push('loc'); this.where(); }, where() { if (o.at) setTimeout(() => window.__atajo('loc', { lat: o.at[1], lng: o.at[0], acc: 8, speed: 0, brg: -1, t: Date.now() }), 30); },
      location(m) { log.calls.push('mode:' + m); }, compass() {}, speak(t, f, c) { log.said.push((c ? `[${c}] ` : '') + t); }, hush() {}, voices: () => JSON.stringify([{ id: 'es-a', region: 'ES', net: false }, { id: 'es-b', region: 'ES', net: false }, { id: 'x', region: 'US', net: true }]), setVoice() {},
      navStart(j) { log.nav.push('start'); }, navUpdate(j) { const x = JSON.parse(j); log.last = x; log.nav.push(x.title); if (x.png) log.png = x.png; }, navStop() { log.nav.push('stop'); }, screenOn(b) { log.calls.push('screen:' + b); }, bars() {},
      http(id, method, url, headers, body, timeout) { const c = new AbortController(); ctl.set(id, c); const h = JSON.parse(headers), fin = h['X-Atajo-Final-Url']; delete h['X-Atajo-Final-Url']; delete h['Accept-Encoding']; fetch(url, { method, headers: h, body: body ?? undefined, signal: c.signal }).then(async (r) => { let b = new Uint8Array(await r.arrayBuffer()); if (fin) { const u = new TextEncoder().encode((r.url || url) + '\n'), x = new Uint8Array(u.length + b.length); x.set(u); x.set(b, u.length); b = x; } let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); await window.__store(id, btoa(s)); window.__atajo('http', { id, status: r.status }); }).catch(() => window.__atajo('http', { id, status: 0, error: 'offline' })); },
      httpCancel(id) { ctl.get(id)?.abort(); }, share(t, x) { log.shared = x; }, saveFile(name, mime, text) { log.file = { name, mime, text }; setTimeout(() => window.__atajo('saved', true), 10); }, openFile() { log.calls.push('openFile'); }, dial(n) { log.calls.push('dial:' + n); }, open(u) { log.calls.push('open:' + u); }, dictate(t) { log.calls.push('dictate:' + t); }, vibrate() {}, background() { log.calls.push('background'); },
    };
    if (o.store) for (const k in o.store) localStorage.setItem(k, JSON.stringify(o.store[k]));
    // Regiones sin conexión y descargas (Regions.java y Downloads.java), simuladas
    if (o.regions) {
      const R = (window.__regions = (o.regions.installed ?? []).map((r) => ({ ...r })));
      const jobs = new Map(), strip = ({ manifest, timer, ...x }) => x, emit = (j) => window.__atajo('download', strip(j));
      const tick = (j) => {
        clearInterval(j.timer);
        j.timer = setInterval(() => {
          if (j.state !== 'downloading') return clearInterval(j.timer);
          // Una prueba corta la descarga: window.__corta = 'motivo'
          if (window.__corta) { j.state = 'error'; j.error = window.__corta; j.speed = 0; window.__corta = ''; clearInterval(j.timer); return emit(j); }
          j.done = Math.min(j.total, j.done + j.total * (o.regions.step ?? 0.05));
          j.speed = 2500000;
          j.eta = Math.round((j.total - j.done) / j.speed);
          emit(j);
          if (j.done < j.total) return;
          clearInterval(j.timer);
          j.state = 'verifying';
          emit(j);
          setTimeout(() => { j.state = 'done'; { const i = R.findIndex((r) => r.id === j.id); if (i >= 0) R.splice(i, 1); } R.push({ ...j.manifest, disk: j.total }); jobs.delete(j.id); emit(j); window.__atajo('regions', null); }, 150);
        }, 120);
      };
      Object.assign(window.AtajoNative, {
        regions: () => JSON.stringify(R),
        regionDelete(id) { const i = R.findIndex((r) => r.id === id); if (i < 0) return false; R.splice(i, 1); setTimeout(() => window.__atajo('regions', null)); return true; },
        regionCheck(id) { setTimeout(() => { const bad = window.__broken?.includes(id) ? ['routing.bin.gz'] : []; window.__broken = (window.__broken ?? []).filter((x) => x !== id); window.__atajo('regioncheck', { id, bad }); }, 60); },
        storage: () => JSON.stringify({ free: 8e9, total: 32e9, regions: R.reduce((s, r) => s + (r.disk || 0), 0) }),
        download(json) {
          const q = JSON.parse(json);
          let j = jobs.get(q.id);
          if (!j) { j = { id: q.id, name: q.name, state: 'queued', done: 0, total: q.files.reduce((s, f) => s + f.size, 0), speed: 0, eta: -1, error: '', wifiOnly: !!q.wifiOnly, manifest: q.manifest }; jobs.set(q.id, j); log.calls.push('download:' + q.id); }
          j.state = 'downloading'; j.error = '';
          emit(j);
          tick(j);
        },
        downloadPause(id) { const j = jobs.get(id); if (j) { j.state = 'paused'; j.speed = 0; emit(j); } },
        downloadCancel(id) { const j = jobs.get(id); if (j) { clearInterval(j.timer); j.state = 'cancelled'; jobs.delete(id); emit(j); } },
        downloads: () => JSON.stringify([...jobs.values()].map(strip)),
      });
    }
  }, o);
}

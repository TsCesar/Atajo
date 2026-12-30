import { Map as GlMap, Marker, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import workerCode from 'inline:../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs';
import type { Camera, Fix, Hazard, HazardKind, Place, Route } from '../types.ts';
import type { NavState } from '../nav/engine.ts';
import { angDiff, bboxOf, bearing, dist, offset, simplify, type BBox, type LngLat } from '../util/geo.ts';
import { installProtocols } from '../offline/tiles.ts';
import { installImages, pinSvg } from './images.ts';
import { buildStyle, type StyleOptions } from './style.ts';
import { nameOf } from './names.ts';
import { fc, LAYERS_OF, withOverlay, type FC } from './overlay.ts';
import { msg } from '../i18n/index.ts';
import { fmtDur } from '../nav/phrases.ts';
import { GL1 } from '../util/gl1.ts';
import { Fit, qualityFor, Smoothness, type Quality } from './quality.ts';

const line = (coordinates: LngLat[], properties: object = {}, id?: number) => ({ type: 'Feature', id, properties, geometry: { type: 'LineString', coordinates } });
const point = (at: LngLat, properties: object = {}) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: at } });

const CHUNK = 1000; // metros por trozo de ruta
/** Escalón de resolución que se aprendió en cada perfil. */
const FIT = 'mapa-nitidez';
const learnt = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(FIT) ?? '{}') ?? {}; } catch { return {}; } };

export interface Insets { top: number; right: number; bottom: number; left: number }

export interface MapHandlers {
  poi(p: { name: string; cls: string; at: LngLat }): void;
  hold(at: LngLat): void;
  tap(): void;
  place(id: string): void;
  hazard(id: string): void;
  camera(id: string): void;
  route(i: number): void;
  moved(): void;
}

export type Follow = 'none' | 'center' | 'heading' | 'nav' | 'overview';

const PRIORITY: Partial<Record<HazardKind, number>> = { closed: 1, accident: 2, radar: 3, tramo: 3, police: 3, jam: 4, stopped: 4, object: 5, weather: 5, animal: 5, lane: 7, works: 8, event: 8, other: 9 };

/** El mapa y todo lo que se dibuja encima. Es la única parte de la app que habla con MapLibre. */
/** Teselas en memoria con los perfiles Rendimiento y Ahorro; con los demás, las que MapLibre calcula según la pantalla. */
const LITE_TILE_CACHE = 60;

class MapView {
  map!: GlMap;
  private opts: StyleOptions = { dark: false, satellite: false, spain: true, relief: false, buildings3d: true, driving: false };
  private data: Record<string, FC> = {};
  /** los datos con los que se hizo el estilo que está puesto */
  private built: Record<string, FC> = {};
  private h!: MapHandlers;
  private puck!: Marker;
  private puckEl!: HTMLElement;
  private marks: Marker[] = [];
  /** Las etiquetas de las rutas, la elegida primero, y dónde puede ir cada una: de más a menos separada de las demás rutas. */
  private tags: { m: Marker; at: LngLat[] }[] = [];
  private stopMarks: Marker[] = [];
  follow: Follow = 'none';
  onFollow: (f: Follow) => void = () => {};
  insets: Insets = { top: 80, right: 12, bottom: 160, left: 12 };
  private route: Route | null = null;
  private chunk = -1;
  private ready = false;
  /** Calidad gráfica en uso (ver quality.ts). */
  private q: Quality = qualityFor('equilibrado', window.devicePixelRatio || 1);
  /** Fluidez medida del mapa; avisa si va a tirones de verdad. */
  onSlow: (slow: boolean) => void = () => {};
  private smooth = new Smoothness((s) => this.onSlow(s));
  /** Resolución que aguanta la gráfica (ver Fit). Se recuerda: la próxima vez empieza ya con ella. */
  private fit = new Fit();
  private lastDraw = 0;
  /** Lo que ha ocupado el hilo principal la última imagen, ms. */
  private cpu = 0;
  /**
   * Dedos encima del mapa. Mientras los haya, la cámara y el lienzo son suyos: ni se sigue al coche, ni se cambia la resolución, ni se
   * rehace el estilo. Cualquiera de las tres cosas corta el gesto a medias.
   */
  private fingers = 0;
  private touched = 0;
  private waiting: (() => void)[] = [];
  private quiet = 0;
  /** Una pantalla opaca tapa el mapa entero. */
  private covered = false;

  init(el: HTMLElement, opts: Partial<StyleOptions>, at: { center: LngLat; zoom: number }, h: MapHandlers, q?: Quality) {
    if (q) this.q = q;
    this.fit = new Fit(learnt()[this.q.id]);
    if (workerCode) setWorkerUrl(URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' })));
    // Una tesela de la frontera, completada ya con la de la red: se cambia en el mapa que se ve
    installProtocols((l) => { try { if (this.map?.getSource('osm')) this.map.refreshTiles('osm', l); } catch { /* el estilo se está cambiando: la pedirá él */ } });
    this.opts = { ...this.opts, ...opts };
    this.h = h;
    const map = (this.map = new GlMap({
      container: el,
      style: this.style(),
      center: at.center,
      zoom: at.zoom,
      maxPitch: 70,
      minZoom: 2,
      maxZoom: 20,
      attributionControl: false,
      locale: { 'Map.Title': msg('app.mapa') },
      // Del tamaño se ocupa keepSize(): MapLibre lo cambia en cuanto se entera, y con un dedo puesto eso cancela el gesto
      trackResize: false,
      fadeDuration: this.q.fade,
      dragRotate: GL1 ? (true as never) : { around: 'pointer' },
      // Más allá de 2,4 la nitidez extra no se aprecia y el coste se dispara (ver quality.ts)
      pixelRatio: this.ratio,
      maxTileCacheZoomLevels: 4, zoomLevelsToOverscale: 5,
      // Perfiles ligeros (teléfonos y tablets con poca memoria): menos teselas guardadas en memoria
      maxTileCacheSize: this.q.lite ? LITE_TILE_CACHE : null,
      localIdeographFontFamily: 'sans-serif',
      // El estilo lo escribe la app y lo comprueba test/unit/style.test.ts: repasarlo en cada arranque retrasa el mapa para nada
      validateStyle: __DEV__,
    } as ConstructorParameters<typeof GlMap>[0]));
    installImages(map, () => this.opts.dark);
    map.touchPitch.enable();
    map.on('style.load', () => {
      this.ready = true;
      this.ensure();
    });
    map.on('error', (e) => {
      // Una tesela que falla sin cobertura es normal: no hay que alarmar
      if (__DEV__) console.warn('mapa:', (e as any).error?.message ?? e);
    });
    this.puckEl = document.createElement('div');
    this.puckEl.className = 'puck';
    this.puckEl.innerHTML = '<i class="puck-cone"></i><i class="puck-dot"></i><svg class="puck-arrow" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" class="pa-disc"/><path d="M32 10 49 49.5c.9 2.1-1.2 4.2-3.2 3.3L32 46.6l-13.8 6.2c-2 .9-4.1-1.2-3.2-3.3Z" class="pa-arrow"/></svg><svg class="puck-car" viewBox="0 0 64 64"><ellipse cx="32" cy="33" rx="17" ry="28" class="pc-shadow"/><path d="M20 14c0-6 5-9.5 12-9.5S44 8 44 14v34c0 6-4 9.5-12 9.5S20 54 20 48Z" class="pc-body"/><path d="M22.5 21.5C25 18.6 39 18.6 41.5 21.5L40 28H24Z M24 44.5h16l1.2 5c-2.6 2-15.8 2-18.4 0Z" class="pc-glass"/><path d="M24.2 30.5h15.6v11.6H24.2Z" class="pc-roof"/><path d="M21.6 9.8c1-2 3-3 5.2-3.3M42.4 9.8c-1-2-3-3-5.2-3.3" class="pc-light"/></svg>';
    this.puck = new Marker({ element: this.puckEl, pitchAlignment: 'map', rotationAlignment: 'map', subpixelPositioning: true });
    this.gestures();
    this.watch(map);
    this.keepSize(map);
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; this.refit(); this.wake(); });
    this.wake();
  }

  /** Fluidez real: cuánto pasa entre imágenes con el mapa en movimiento y cuánto de eso es trabajo del hilo principal. */
  private watch(map: GlMap) {
    // Interno de MapLibre: si un día cambia de nombre, solo se deja de medir
    const own = map as unknown as { _render?: (t: number) => unknown }, draw = own._render;
    if (typeof draw === 'function') own._render = (t) => { const a = performance.now(), r = draw.call(map, t); this.cpu = performance.now() - a; return r; };
    map.on('render', () => {
      const t = performance.now(), dt = t - this.lastDraw;
      this.lastDraw = t;
      if (this.covered || document.hidden) return;
      const moving = map.isMoving() || (this.loop && this.follow !== 'none');
      this.smooth.frame(t, this.cpu, moving);
      if (moving && this.moved) this.fit.frame(dt, this.cpu);
      this.moved = moving;
    });
    map.on('moveend', this.settle);
    map.on('moveend', this.spread);
    map.once('idle', () => this.trial(map));
    this.atOnce();
    const touch = (e: TouchEvent) => { this.fingers = e.touches.length; this.touched = performance.now(); if (!this.fingers) { this.wake(); this.settle(); } };
    for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) map.getCanvasContainer().addEventListener(k, touch, { passive: true });
  }

  /** ¿Se movía ya en la imagen anterior? El hueco de la primera es lo que llevaba quieto, no lo que cuesta dibujar. */
  private moved = false;
  /**
   * Con el mapa recién puesto y quieto, cinco imágenes seguidas: en casi todos los equipos son ochenta milisegundos que no se ven; en uno que tarda un
   * cuarto de segundo en cada una se baja ya la resolución, y no después de dos arrastres a tirones. Se hace una vez y se recuerda.
   */
  private trial(map: GlMap) {
    if (this.q.id === 'alta' || learnt()[this.q.id] !== undefined || this.busy || document.hidden || this.covered) return;
    const dts: number[] = [], cpus: number[] = []; let last = 0;
    const next = () => {
      const t = performance.now();
      if (last) { dts.push(t - last); cpus.push(this.cpu); }
      last = t;
      if (this.busy || document.hidden || this.covered) return;
      if (dts.length < 5) { map.once('render', next); map.triggerRepaint(); return; }
      // Las dos primeras se dibujan mientras la gráfica aún no ha notado el atasco
      if (this.fit.probe(dts.slice(2), cpus.slice(2))) this.calm(() => this.resolution());
      try { localStorage.setItem(FIT, JSON.stringify({ ...learnt(), [this.q.id]: this.fit.level })); } catch { /* sin espacio */ }
    };
    map.once('render', next); map.triggerRepaint();
  }

  /** Con el dedo puesto. Si lo que se tocaba desaparece de la pantalla, el aviso de que se levanta no llega nunca: a los cuatro segundos sin noticias, se da por levantado. */
  private get held() { return this.fingers > 0 && performance.now() - this.touched < 4000; }
  /**
   * El mapa, siempre a la medida de su hueco: al girar, al partir la pantalla, al arrastrar el borde de una ventana o al pasar a la flotante. Mientras
   * se ajusta, lo que ya estaba dibujado cubre el hueco nuevo (app.css), así que no se ven franjas. Se mira también al volver a la aplicación y
   * cuando avisa Android: en una ventana flotante recién abierta la página podía no enterarse hasta que alguien la tocaba (RC4-030).
   */
  private keepSize(map: GlMap) {
    const el = map.getContainer();
    let last = 0, timer = 0;
    const fits = () => { const c = map.getCanvas(), r = map.getPixelRatio(); return Math.abs(c.width - el.clientWidth * r) < 2 && Math.abs(c.height - el.clientHeight * r) < 2; };
    const go = () => {
      timer = 0;
      if (this.covered || !el.clientWidth || !el.clientHeight || fits()) return;
      if (this.held) return void (timer = window.setTimeout(go, 100));
      last = performance.now();
      this.resizing = true;
      try { map.resize(); map.redraw(); } finally { this.resizing = false; }
      this.wake();
    };
    // Arrastrando el borde de una ventana llegan decenas de medidas por segundo: se rehace el mapa a un ritmo que el equipo aguante, y siempre con la última
    // (con tope: en uno que tardase dos segundos en dibujar, el mapa se quedaba cinco con la medida de antes)
    this.refit = () => { if (timer) return; const wait = Math.min(500, Math.max(90, this.cpu * 2.5)) - (performance.now() - last); if (wait <= 0) go(); else timer = window.setTimeout(go, wait); };
    new ResizeObserver(() => this.refit()).observe(el);
    addEventListener('resize', () => this.refit());
  }
  /** Comprueba que el mapa mide lo que tiene que medir, y si no, lo ajusta. */
  refit: () => void = () => {};

  /** ¿Hay un gesto en marcha, o el impulso que deja? */
  private get busy() { return this.held || this.map.isMoving(); }
  /** Hace algo que obliga a rehacer el mapa (otra resolución, otro estilo): ya, o en cuanto acabe el gesto en marcha. */
  private calm(fn: () => void) {
    if (!this.map || !this.busy) return fn();
    this.waiting.push(fn);
  }
  /** Se ha parado de mover. Lo que esperaba se hace ahora; siguiendo al coche no se para nunca, y ahí no hay gesto que cortar. */
  private settle = () => {
    clearTimeout(this.quiet);
    if (this.resizing) return;
    this.quiet = window.setTimeout(() => {
      if (this.busy) return void this.settle();
      const l = this.waiting; this.waiting = [];
      for (const fn of l) fn();
      // En un equipo justo los rótulos se colocan a trozos, y al parar tardaban un segundo en acabar: se terminan de una vez
      if (this.cpu > 12) this.labels();
      if (!this.loop && this.fit.rest() && this.q.id !== 'alta') { try { localStorage.setItem(FIT, JSON.stringify({ ...learnt(), [this.q.id]: this.fit.level })); } catch { /* sin espacio */ } this.resolution(); }
    }, 140);
  };
  /**
   * Hasta que el mapa acabe de cargar, los rótulos salen de golpe y no apareciendo poco a poco: al abrir la aplicación y al destaparse nadie los ve
   * llegar, y eran un tercio de segundo de imágenes seguidas justo cuando se está buscando algo.
   */
  private atOnce() {
    const m = this.map as unknown as { _fadeDuration?: number };
    if (typeof m._fadeDuration !== 'number') return;
    m._fadeDuration = 0;
    this.map.once('idle', () => { m._fadeDuration = this.q.fade; });
  }
  private labels() {
    const m = this.map as unknown as { _fadeDuration?: number };
    if (typeof m._fadeDuration !== 'number' || this.covered) return;
    m._fadeDuration = 0;
    this.map.once('render', () => { m._fadeDuration = this.q.fade; });
    this.map.triggerRepaint();
  }

  /** Puntos que se dibujan por punto de la página. Nunca menos de uno: los nombres de las calles se siguen leyendo. */
  private get ratio() { return this.q.id === 'alta' ? this.q.pixelRatio : Math.max(Math.min(1, this.q.pixelRatio), this.q.pixelRatio * this.fit.scale); }
  private resolution() {
    if (Math.abs(this.ratio - this.map.getPixelRatio()) < 0.02) return;
    this.resizing = true;
    // Al cambiar de tamaño, el lienzo se vacía y se vería un parpadeo: se dibuja en el acto
    try { this.map.setPixelRatio(this.ratio); this.map.redraw(); } finally { this.resizing = false; }
  }
  /** El cambio de resolución avisa como si el mapa se hubiera movido: no lo ha hecho. */
  resizing = false;
  /**
   * Una pantalla opaca tapa el mapa (los ajustes, la guía, el buscador): no se dibuja hasta que vuelva a verse, y conserva su tamaño
   * aunque el teclado encoja la página. Antes, abrir el teclado en el buscador rehacía el mapa entero sin que nadie lo viera.
   */
  cover(on: boolean) {
    if (on === this.covered || !this.map) return;
    this.covered = on;
    const el = this.map.getContainer();
    Object.assign(el.style, on ? { width: `${el.clientWidth}px`, height: `${el.clientHeight}px`, visibility: 'hidden' } : { width: '', height: '', visibility: '' });
    if (!on) { this.refit(); this.atOnce(); this.map.triggerRepaint(); this.wake(); }
  }

  /** Cambia la calidad gráfica sin recargar el mapa (el estilo lo cambia set()). */
  setQuality(q: Quality) {
    const old = this.q;
    this.q = q;
    if (!this.map) return;
    if (q.id !== old.id) this.fit = new Fit(learnt()[q.id]);
    if (q.pixelRatio !== old.pixelRatio || q.id !== old.id) this.calm(() => this.resolution());
    // Interno de MapLibre (la opción del constructor no tiene método público para cambiarla después)
    if (q.lite !== old.lite && '_maxTileCacheSize' in this.map) (this.map as any)._maxTileCacheSize = q.lite ? LITE_TILE_CACHE : null;
    // Interno de MapLibre: si un día cambia, simplemente no tiene efecto
    if ('_fadeDuration' in this.map) (this.map as any)._fadeDuration = q.fade;
    this.wake();
  }

  get quality() {
    return this.q;
  }

  private style(): StyleSpecification {
    this.built = { ...this.data };
    return withOverlay(buildStyle(this.opts), this.opts.dark || this.opts.satellite, this.data);
  }

  /** Cambia el aspecto. Si solo cambia el modo conducción se retocan capas sueltas, sin recargar. */
  set(o: Partial<StyleOptions>) {
    const n = { ...this.opts, ...o };
    const keys = (Object.keys(n) as (keyof StyleOptions)[]).filter((k) => n[k] !== this.opts[k]);
    if (!keys.length) return;
    this.opts = n;
    // Estar o no en España solo cambia la ortofoto: con el mapa de calles no hay nada que rehacer
    if (!this.map || (!n.satellite && keys.every((k) => k === 'spain'))) return;
    if (keys.length === 1 && keys[0] === 'driving' && this.ready) {
      for (const l of buildStyle(this.opts).layers as any[]) {
        if (!['path', 'house', 'poi', 'peak', 'building-3d'].includes(l.id) || !this.map.getLayer(l.id)) continue;
        if (l.filter) this.map.setFilter(l.id, l.filter);
        if (l.layout?.visibility) this.map.setLayoutProperty(l.id, 'visibility', l.layout.visibility);
        for (const k of ['line-opacity', 'fill-extrusion-opacity'] as const) if (l.paint?.[k] !== undefined) this.map.setPaintProperty(l.id, k as any, l.paint[k]);
      }
      return;
    }
    if (this.restyling) return;
    this.restyling = true;
    this.calm(() => {
      this.restyling = false;
      this.ready = false;
      this.map.setStyle(this.style(), { diff: false, validate: __DEV__ });
    });
  }
  private restyling = false;

  get dark() {
    return this.opts.dark;
  }

  // --- capas propias -------------------------------------------------------------------------------

  /** Al cargar el estilo: los datos que han cambiado mientras se cargaba y lo que ya se ha recorrido. */
  private ensure() {
    for (const [id, d] of Object.entries(this.data)) if (d !== this.built[id]) { (this.map.getSource(id) as GeoJSONSource | undefined)?.setData(d as any); this.show(id, d.features.length > 0); }
    if (this.route) this.markDone(this.chunk, true);
  }

  private put(id: string, features: any[]) {
    const was = !!this.data[id]?.features.length, is = features.length > 0, src = this.map?.getSource(id) as GeoJSONSource | undefined;
    this.data[id] = fc(features);
    src?.setData(this.data[id] as any);
    if (src && was !== is) this.show(id, is);
  }
  /** Las capas de una fuente sin datos se apagan (ver overlay.ts). */
  private show(id: string, on: boolean) {
    for (const l of LAYERS_OF[id] ?? []) if (this.map.getLayer(l)) this.map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none', { validate: __DEV__ });
  }

  showHazards(list: Hazard[]) {
    this.put('hz', list.map((h) => point(h.at, { id: h.id, icon: `hz-${h.kind}${h.kind === 'radar' && h.limit ? ':' + h.limit : ''}`, p: PRIORITY[h.kind] ?? 9 })));
    this.put('hz-lines', list.filter((h) => h.to && h.kind !== 'tramo' && dist(h.at, h.to) < 40000).map((h) => line([h.at, h.to!], { kind: h.kind })));
  }

  showCameras(list: Camera[]) {
    this.put('cams', list.map((c) => point(c.at, { id: c.id })));
  }

  showPlaces(list: { p: Place; color?: string; label?: string; price?: number }[], selected?: string) {
    const f = ({ p, color, label, price }: (typeof list)[number], i: number) => point(p.at, { id: p.id, icon: `pin-${p.icon ?? 'marker'}:${color ?? '#C4006B'}`, c: color ?? '#C4006B', label: label ?? p.name, p: i, price: price ?? 99 });
    this.put('places', list.filter((x) => x.p.id !== selected).map(f));
    this.put('place-sel', list.filter((x) => x.p.id === selected).map(f));
  }

  /** Separa los sitios de un grupo acercando el mapa lo justo. */
  private async openGroup(id: number, at: LngLat) {
    const src = this.map.getSource('places') as GeoJSONSource | undefined;
    // El motor de los equipos sin WebGL 2 contesta con una función en lugar de una promesa
    const z = await new Promise<number>((ok) => { const r = (src as any)?.getClusterExpansionZoom(id, (e: unknown, v: number) => ok(e ? 0 : v)); if (r?.then) r.then(ok, () => ok(0)); });
    this.setFollow('none');
    this.map.easeTo({ center: at, zoom: Math.max(z + 0.2, this.map.getZoom() + 1), padding: this.pad(), duration: 500 } as any);
  }

  // --- rutas -----------------------------------------------------------------------------------------

  showRoutes(routes: Route[], sel: number, stops: { at: LngLat; icon: string }[] = []) {
    for (const m of this.marks) m.remove();
    this.marks = []; this.tags = [];
    const r = routes[sel];
    this.put('alts', routes.flatMap((x, i) => (i === sel ? [] : [line(x.line.coords, { i })])));
    this.drawRoute(r ?? null);
    if (routes.length > 1)
      routes.forEach((x, i) => {
        const el = document.createElement('button');
        el.className = `route-tag${i === sel ? ' on' : ''}`;
        el.textContent = fmtDur(x.duration);
        el.onclick = (e) => {
          e.stopPropagation();
          this.h.route(i);
        };
        const at = apart(x, routes.filter((_, k) => k !== i)), m = new Marker({ element: el, anchor: 'bottom', offset: [0, -6] }).setLngLat(at[0]).addTo(this.map);
        this.marks.push(m); this.tags[i === sel ? 'unshift' : 'push']({ m, at });
      });
    this.showStops(stops);
    this.spread();
  }

  /**
   * Que ninguna etiqueta tape a otra ni a los puntos de la ruta: en una pantalla pequeña, dos rutas que van juntas ponían las suyas una encima de la otra.
   * Cada una va encima de su punto más separado; si ahí no cabe, encima de otro, y si no, al lado o debajo.
   */
  private spread = () => {
    if (this.tags.length < 2 || this.covered) return;
    const box = (m: Marker, p: LngLat, [x, y]: number[]) => { const el = m.getElement(), s = this.map.project(p), w = el.offsetWidth / 2 + 2; return [s.x + x - w, s.y + y - el.offsetHeight - 2, s.x + x + w, s.y + y + 2]; };
    const pad = this.pad(), c = this.map.getContainer(), had = this.stopMarks.map((m) => box(m, m.getLngLat().toArray() as LngLat, [0, 0]));
    // Tampoco debajo de los paneles, de los botones de la derecha ni de la línea de créditos
    const out = (b: number[]) => (b[0] < pad.left + 4 || b[1] < pad.top + 2 || b[2] > c.clientWidth - pad.right - 66 || b[3] > c.clientHeight - pad.bottom - 26 ? 400 : 0);
    for (const t of this.tags) {
      const { offsetWidth: w, offsetHeight: h } = t.m.getElement(); let best = t.at[0], off = [0, -6], least = Infinity;
      for (const o of [[0, -6], [-w / 2 - 8, h / 2], [w / 2 + 8, h / 2], [0, h + 8]]) for (const p of t.at) {
        if (!least) break;
        const b = box(t.m, p, o), over = out(b) + had.reduce((a, q) => a + Math.max(0, Math.min(b[2], q[2]) - Math.max(b[0], q[0])) * Math.max(0, Math.min(b[3], q[3]) - Math.max(b[1], q[1])), 0);
        if (!over || over < least - 20) { least = over; best = p; off = o; }
      }
      t.m.setOffset(off as [number, number]).setLngLat(best); had.push(box(t.m, best, off));
    }
  };

  showStops(stops: { at: LngLat; icon: string }[]) {
    for (const m of this.stopMarks) m.remove();
    this.stopMarks = stops.map((s) => {
      const el = document.createElement('div');
      el.className = 'stop-pin';
      el.innerHTML = pinSvg(s.icon, '#16191B');
      return new Marker({ element: el, anchor: 'bottom' }).setLngLat(s.at).addTo(this.map);
    });
  }

  private car: Marker | null = null;
  /** Dónde se quedó aparcado el coche. */
  showCar(at: LngLat | null) {
    this.car?.remove();
    this.car = null;
    if (!at) return;
    const el = document.createElement('button');
    el.className = 'stop-pin';
    el.setAttribute('aria-label', 'Tu coche');
    el.innerHTML = pinSvg('car', '#1B4FA0');
    el.onclick = (e) => {
      e.stopPropagation();
      this.h.place('parked');
    };
    this.car = new Marker({ element: el, anchor: 'bottom' }).setLngLat(at).addTo(this.map);
  }

  private drawRoute(r: Route | null) {
    this.route = r;
    this.chunk = -1;
    this.cutAt = -1e9;
    const src = this.map.getSource('route');
    if (src) this.map.removeFeatureState({ source: 'route' });
    if (!r) {
      this.put('route', []);
      this.put('now', []);
      this.put('arrow', []);
      return;
    }
    const n = Math.max(1, Math.ceil(r.line.length / CHUNK)), walk = r.mode === 'foot' ? 1 : 0;
    this.put('route', Array.from({ length: n }, (_, i) => line(r.line.slice(i * CHUNK, (i + 1) * CHUNK), { walk }, i + 1)));
    this.put('now', []);
  }

  private markDone(k: number, force = false) {
    if (!this.route || (!force && k === this.chunk)) return;
    const n = Math.ceil(this.route.line.length / CHUNK);
    const from = force ? 0 : Math.max(0, Math.min(this.chunk, k) - 1);
    this.chunk = k;
    if (k < 0) return;
    for (let i = from; i < Math.min(n, force ? n : k + 4); i++) this.map.setFeatureState({ source: 'route', id: i + 1 }, { done: i < k, hide: i === k || i === k + 1 });
  }

  /**
   * Recorta la ruta por donde vamos: lo andado en gris, lo que falta en color. Cada recorte hace trabajar al mapa: se espera a haber
   * avanzado ocho puntos de la pantalla, que quedan debajo de la flecha.
   */
  private lastCut = 0;
  private cutAt = -1e9;
  private cut(d: number, t: number) {
    const r = this.route;
    if (!r || !this.ready || t - this.lastCut < 180) return;
    const px = (78271.5 * Math.cos(((this.pos?.[1] ?? 40) * Math.PI) / 180)) / 2 ** this.map.getZoom();
    if (Math.abs(d - this.cutAt) < 8 * px && t - this.lastCut < 2500) return;
    this.lastCut = t; this.cutAt = d;
    const k = Math.floor(d / CHUNK), walk = r.mode === 'foot' ? 1 : 0;
    this.put('now', [line(r.line.slice(k * CHUNK, d), { walk, done: 1 }), line(r.line.slice(d, (k + 2) * CHUNK), { walk, done: 0 })]);
    // El trozo fijo se oculta cuando el recortado ya está dibujado: así no parpadea
    if (k !== this.chunk) setTimeout(() => this.route === r && this.ready && this.markDone(k), 220);
  }

  private arrowFor = -1;
  private turnArrow(s: NavState) {
    const r = this.route, m = s.next;
    const show = r && m && s.status === 'going' && s.toNext < 420 && !['arrive', 'waypoint', 'merge', 'ferry', 'depart'].includes(m.type);
    const key = show ? m!.d : -1;
    if (key === this.arrowFor) return;
    this.arrowFor = key;
    if (!show) return this.put('arrow', []);
    let end = m!.d;
    const nx = r!.steps[s.nextIndex + 1];
    if (m!.type === 'roundabout' && nx?.type === 'exitroundabout') end = nx.d;
    const c = r!.line.slice(m!.d - 26, end + 24), tail = r!.line.slice(end + 16, end + 24);
    this.put('arrow', [line(c), point(c[c.length - 1], { brg: bearing(tail[0], tail[tail.length - 1]) })]);
  }

  // --- cámara ----------------------------------------------------------------------------------------

  bounds(b: BBox, o: { animate?: boolean; maxZoom?: number } = {}) {
    // Alrededor, lo que ocupa una chincheta (hacia arriba) con su rótulo (hacia abajo y a los lados): si no, la de la orilla salía cortada. Donde
    // queda poco mapa a la vista, menos: con más margen que hueco, MapLibre no se mueve
    const el = this.map.getContainer(), i = this.insets, some = (free: number, a: number, b: number) => { const k = Math.min(1, Math.max(0, free * 0.55) / (a + b)); return [a * k, b * k]; };
    const [t, d] = some(el.clientHeight - i.top - i.bottom, 50, 42), [l, r] = some(el.clientWidth - i.left - i.right, 46, 46);
    const pad = { top: i.top + t, right: i.right + r, bottom: i.bottom + d, left: i.left + l };
    this.setFollow('none');
    // El motor antiguo suma al margen pedido el que ya tiene el mapa: con el panel alto no cabía nada y se quedaba donde estaba
    if (__GL1__) { const p = this.map.getPadding() as typeof pad; for (const k of ['top', 'right', 'bottom', 'left'] as const) pad[k] -= p[k] ?? 0; }
    this.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad, absolutePadding: true, maxZoom: o.maxZoom ?? 16, pitch: 0, bearing: 0, duration: o.animate === false ? 0 : 700 } as any);
  }

  fitRoute(r: Route, from = 0) {
    this.bounds(bboxOf(simplify(r.line.slice(from, r.line.length), 80)));
  }

  go(at: LngLat, zoom?: number) {
    this.setFollow('none');
    this.map.easeTo({ center: at, zoom: Math.max(zoom ?? 0, this.map.getZoom()), padding: this.pad(), duration: 600 } as any);
  }

  private pad() {
    return { top: this.insets.top, right: this.insets.right, bottom: this.insets.bottom, left: this.insets.left };
  }

  setFollow(f: Follow) {
    if (f === this.follow) return;
    this.follow = f;
    this.settled = 0;
    this.onFollow(f);
    this.wake();
  }

  // Estado suavizado: el GPS habla una vez por segundo, la pantalla se dibuja sesenta
  /** aceleración de la simulación */
  rate = 1;
  private nav: { s: NavState; t: number; route: Route } | null = null;
  private me: { f: Fix; t: number } | null = null;
  private headingDeg: number | null = null;
  private d = 0;
  private pos: LngLat | null = null;
  private brg = 0;
  private cam = { zoom: 16, pitch: 0, brg: 0 };
  private settled = 0;
  private lastFrame = 0;
  private slow = 0;

  update(s: NavState | null, route: Route | null) {
    if (!s || !route) {
      this.nav = null;
      this.arrowFor = -2;
      this.guess(null);
      return;
    }
    const first = !this.nav || this.nav.route !== route;
    if (first) {
      this.d = s.d;
      this.arrowFor = -2;
      if (this.route !== route) {
        this.put('alts', []);
        this.drawRoute(route);
      }
    }
    this.nav = { s, t: performance.now(), route };
    this.turnArrow(s);
    this.guess(s.gps === 'ok' || s.status !== 'going' ? null : s);
    this.wake();
  }

  /** Posición calculada: el vehículo se dibuja hueco y se marca el trozo de ruta en el que puede estar. */
  private guess(s: NavState | null) {
    this.puckEl?.classList.toggle('guess', !!s);
    const u = s?.uncertainty ?? 0;
    if (s && u > 15) this.put('guess', [line(this.route!.line.slice(Math.max(0, s.d - u), Math.min(this.route!.line.length, s.d + u)), {})]);
    else if (this.data.guess?.features.length) this.put('guess', []);
  }

  fix(f: Fix) {
    this.me = { f, t: performance.now() };
    if (!this.pos) {
      this.pos = [f.lng, f.lat];
      this.puck.setLngLat(this.pos).addTo(this.map);
    }
    if (!this.nav) this.put('area', f.acc > 25 && f.acc < 3000 ? [circle([f.lng, f.lat], f.acc)] : []);
    else if (this.data.area?.features.length) this.put('area', []);
    this.wake();
  }

  heading(d: number | null) {
    this.headingDeg = d;
    this.wake();
  }

  /** Posición vieja o aproximada: el punto se ve distinto para no confundirla con una medida buena. */
  puckQuality(q: string) {
    this.puckEl.classList.toggle('old', q === 'old');
    this.puckEl.classList.toggle('approx', q === 'approx');
  }

  cursor(kind: 'dot' | 'arrow' | 'car') {
    this.puckEl.dataset.kind = kind;
  }

  /**
   * El bucle de animación solo corre mientras algo se mueve: navegando, mientras el punto alcanza
   * una posición nueva o mientras la cámara se asienta. Quieto, no gasta nada (en la 1.0 dibujaba
   * sin parar). Cualquier novedad (posición, brújula, ruta, seguimiento) lo despierta.
   */
  private loop = false;
  /** Hasta cuándo la cámara no sigue a nadie: se ha abierto una lista y va a encuadrar lo que salga. Moverla dos veces seguidas costaba el doble y mareaba. */
  private quietUntil = 0;
  private waker = 0;
  holdCamera(ms: number) { this.quietUntil = ms ? performance.now() + ms : 0; clearTimeout(this.waker); this.waker = window.setTimeout(this.wake, ms ? ms + 20 : 0); }
  private still = 0;
  wake = () => {
    this.still = 0;
    if (this.loop || document.hidden || !this.map || this.covered) return;
    this.loop = true;
    this.lastFrame = performance.now();
    requestAnimationFrame(this.frame);
  };

  private frame = (now: number) => {
    if (document.hidden || !this.me || this.covered) return void (this.loop = false);
    const dt = Math.min(0.25, (now - this.lastFrame) / 1000);
    // En móviles justos se dibuja un fotograma de cada dos: mejor 30 estables que 45 a tirones
    this.slow = this.slow * 0.95 + (dt > 0.024 ? 1 : 0) * 0.05;
    // Tope de imágenes por segundo del perfil (60 en pantallas de 120 Hz: la diferencia no se ve y la batería sí)
    // En recta y a velocidad constante bastan menos: solo al girar, al acercarse o al empezar hacen falta todas
    const cruise = this.follow === 'nav' && this.settled >= 1 && Math.abs(angDiff(this.cam.brg, this.brg)) < 2, fps = cruise ? this.q.cruiseFps : this.q.maxFps;
    // En un equipo justo el mapa se llevaba todo el procesador y los botones no contestaban: como mucho, dos tercios del tiempo
    const pace = Math.max(1 / fps, Math.min(0.2, (this.cpu * 1.5) / 1000));
    if ((this.slow > 0.6 && dt < 0.028) || dt < pace - 0.006) return void requestAnimationFrame(this.frame);
    this.lastFrame = now;
    const n = this.nav, k = (r: number) => 1 - Math.exp(-dt * r);
    const was = this.pos, wasBrg = this.brg;
    let moved = false;

    if (n && n.s.status !== 'off') {
      const v = n.s.speed * this.rate;
      const goal = Math.min(n.route.line.length, n.s.d + v * Math.min(1.8, (now - n.t) / 1000));
      const err = goal - this.d;
      if (Math.abs(err) > 150) this.d = goal;
      else this.d = Math.max(this.d - 4, this.d + v * dt + (err - v * dt) * k(2.6));
      this.d = Math.max(0, Math.min(n.route.line.length, this.d));
      this.pos = n.route.line.at(this.d).p;
      this.brg += angDiff(this.brg, n.route.line.heading(this.d, 10 + n.s.speed * 0.5)) * k(6);
      this.cut(this.d, now);
    } else {
      const f = this.me.f, age = (now - this.me.t) / 1000;
      const to: LngLat = f.speed && f.speed > 1.5 && f.brg !== null ? offset([f.lng, f.lat], f.brg, f.speed * Math.min(1.5, age)) : [f.lng, f.lat];
      const p = this.pos ?? to;
      this.pos = dist(p, to) > 400 ? to : [p[0] + (to[0] - p[0]) * k(4), p[1] + (to[1] - p[1]) * k(4)];
      const b = f.speed && f.speed > 1.2 && f.brg !== null ? f.brg : this.headingDeg;
      if (b !== null) this.brg += angDiff(this.brg, b) * k(6);
      this.puckEl.classList.toggle('aimed', b !== null);
    }
    // Menos de 5 cm o de una décima de grado no se ve: no se toca nada
    if (!was || dist(was, this.pos!) > 0.05 || Math.abs(angDiff(wasBrg, this.brg)) > 0.1) {
      this.puck.setLngLat(this.pos!).setRotation(this.brg);
      moved = true;
    }

    if (this.held || (now < this.quietUntil && this.follow !== 'nav')) {
      // Con un dedo en el mapa la cámara no se toca: moverla cancelaría el gesto
    } else if (this.follow === 'nav') {
      const v = (n?.s.speed ?? this.me.f.speed ?? 0) * 3.6, mode = n?.route.mode ?? 'car';
      let z = mode === 'foot' ? 17.9 : mode === 'bike' ? 17.2 : ramp(v, [0, 17.3, 35, 17.1, 60, 16.5, 90, 15.8, 125, 15.1]);
      if (n?.s.next && n.s.status === 'going' && mode !== 'foot' && n.s.toNext < 280) z = Math.max(z, 16.9 + (1 - n.s.toNext / 280) * 0.5);
      const pitch = mode === 'foot' ? 38 : mode === 'bike' ? 48 : 57;
      this.settled = Math.min(1, this.settled + dt * 1.4);
      const snap = this.settled < 1 ? 3.2 : 0.9, before = { ...this.cam };
      this.cam.zoom += (z - this.cam.zoom) * k(snap);
      this.cam.pitch += (pitch - this.cam.pitch) * k(snap);
      this.cam.brg += angDiff(this.cam.brg, this.brg) * k(this.settled < 1 ? 5 : 2.4);
      const camMoved = Math.abs(this.cam.zoom - before.zoom) > 0.0005 || Math.abs(this.cam.pitch - before.pitch) > 0.05 || Math.abs(angDiff(before.brg, this.cam.brg)) > 0.05;
      if (moved || camMoved || this.settled < 1) {
        const H = this.map.getContainer().clientHeight, i = this.insets;
        // El coche va en el tercio inferior: interesa lo que viene, no lo que queda atrás
        const free = H - i.top - i.bottom;
        this.map.jumpTo({ center: this.pos!, zoom: this.cam.zoom, bearing: this.cam.brg, pitch: this.cam.pitch, padding: { top: i.top + free * 0.46, bottom: i.bottom, left: i.left, right: i.right } });
        moved = true;
      }
    } else if (this.follow === 'center' || this.follow === 'heading') {
      this.settled = Math.min(1, this.settled + dt * 1.6);
      const c = this.map.getCenter(), e = this.settled < 1 ? k(6) : k(5);
      const goalB = this.follow === 'heading' ? this.brg : 0;
      this.cam.brg = this.map.getBearing() + angDiff(this.map.getBearing(), goalB) * e;
      const z0 = this.map.getZoom(), z = this.settled < 1 && z0 < 15 ? z0 + (16 - z0) * e : z0;
      const far = dist([c.lng, c.lat], this.pos!) > 60000;
      if (far) {
        this.map.jumpTo({ center: this.pos!, zoom: 15.5, padding: this.pad() });
        moved = true;
      } else if (this.settled < 1 || dist([c.lng, c.lat], this.pos!) > 0.4 || Math.abs(angDiff(this.map.getBearing(), goalB)) > 0.3) {
        this.map.jumpTo({ center: [c.lng + (this.pos![0] - c.lng) * e, c.lat + (this.pos![1] - c.lat) * e], zoom: z, bearing: this.cam.brg, pitch: this.map.getPitch() * (1 - e), padding: this.pad() });
        moved = true;
      }
    }
    // Unas pocas imágenes sin cambios y se duerme hasta la próxima novedad
    this.still = moved ? 0 : this.still + 1;
    if (this.still > 3) return void (this.loop = false);
    requestAnimationFrame(this.frame);
  };

  /** Entra en el seguimiento de navegación partiendo de donde esté la cámara, sin saltos. */
  /** Dónde queda el vehículo en la pantalla mientras se guía. */
  get spot(): { x: number; y: number } { const i = this.insets, b = this.map.getContainer().getBoundingClientRect(), free = b.height - i.top - i.bottom; return { x: b.left + i.left + (b.width - i.left - i.right) / 2, y: b.top + i.top + free * 0.73 }; }

  startFollow() {
    this.cam = { zoom: this.map.getZoom(), pitch: this.map.getPitch(), brg: this.map.getBearing() };
    this.follow = 'none';
    this.setFollow('nav');
  }

  overview() {
    if (!this.route) return;
    this.fitRoute(this.route, this.nav ? this.nav.s.d : 0);
    this.setFollow('overview');
  }

  // --- gestos ----------------------------------------------------------------------------------------

  private gestures() {
    const m = this.map;
    const byHand = (e: any) => {
      if (!e.originalEvent || this.resizing) return;
      this.h.moved();
      if (this.follow !== 'none') this.setFollow('none');
    };
    m.on('dragstart', byHand);
    m.on('rotatestart', byHand);
    m.on('pitchstart', byHand);
    m.on('zoomstart', (e: any) => {
      if (this.follow === 'nav' || this.follow === 'overview') byHand(e);
    });

    let timer = 0, held = false, start: { x: number; y: number } | null = null;
    const cancel = () => clearTimeout(timer);
    m.on('touchstart', (e) => {
      cancel();
      held = false;
      if (e.points.length > 1) return;
      start = e.point;
      timer = window.setTimeout(() => {
        held = true;
        this.h.hold([e.lngLat.lng, e.lngLat.lat]);
      }, 520);
    });
    m.on('touchmove', (e) => {
      if (start && Math.hypot(e.point.x - start.x, e.point.y - start.y) > 9) cancel();
    });
    m.on('touchend', cancel);
    m.on('touchcancel', cancel);
    m.on('movestart', cancel);
    m.on('contextmenu', (e) => {
      e.preventDefault();
      if (!held) this.h.hold([e.lngLat.lng, e.lngLat.lat]);
      held = true;
    });

    m.on('click', (e) => {
      if (held) return void (held = false);
      const { x, y } = e.point, r = 12;
      const layers = ['place-sel', 'places', 'places-dot', 'places-group', 'hz', 'cams', 'poi', 'alt'].filter((l) => m.getLayer(l));
      const hits = m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers });
      for (const l of layers) {
        const f = hits.find((h) => h.layer.id === l);
        if (!f) continue;
        const p = f.properties as any;
        if (l === 'place-sel' || l === 'places' || l === 'places-dot') return this.h.place(p.id);
        if (l === 'places-group') return void this.openGroup(p.cluster_id, (f.geometry as any).coordinates.slice(0, 2) as LngLat);
        if (l === 'hz') return this.h.hazard(p.id);
        if (l === 'cams') return this.h.camera(p.id);
        if (l === 'alt') return this.h.route(this.altIndex(p.i));
        if (l === 'poi') return this.h.poi({ name: nameOf(p), cls: p.class, at: (f.geometry as any).coordinates.slice(0, 2) as LngLat });
      }
      this.h.tap();
    });
  }

  private altIndex = (i: number) => i;

  get center(): LngLat {
    const c = this.map.getCenter();
    return [c.lng, c.lat];
  }
  get box(): BBox {
    const b = this.map.getBounds();
    return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  }
}

function ramp(x: number, s: number[]): number {
  if (x <= s[0]) return s[1];
  for (let i = 2; i < s.length; i += 2) if (x <= s[i]) return s[i - 1] + ((x - s[i - 2]) / (s[i] - s[i - 2])) * (s[i + 1] - s[i - 1]);
  return s[s.length - 1];
}

function circle(at: LngLat, r: number) {
  const ring = Array.from({ length: 49 }, (_, i) => offset(at, i * 7.5, r));
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

/** Los puntos de la ruta donde su etiqueta no se confunde con las demás, empezando por el más separado de ellas. */
function apart(r: Route, others: Route[]): LngLat[] {
  const l: { p: LngLat; d: number; far: number }[] = [];
  for (let i = 3; i <= 17; i++) {
    const p = r.line.at((r.line.length * i) / 20).p, far = Math.min(...others.map((o) => o.line.project(p)?.off ?? 0), 4000);
    l.push({ p, far, d: far - Math.abs(i - 10) * 4 });
  }
  l.sort((a, b) => b.d - a.d);
  const own = l.filter((x) => x.far >= l[0].far * 0.2 && x.far > 15);
  return (own.length ? own : l.slice(0, 1)).map((x) => x.p);
}

export const view = new MapView();

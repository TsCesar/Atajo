import { Map as GlMap, Marker, setWorkerUrl, type GeoJSONSource, type LayerSpecification, type StyleSpecification } from 'maplibre-gl';
import workerCode from 'inline:../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs';
import type { Camera, Fix, Hazard, HazardKind, Place, Route } from '../types.ts';
import type { NavState } from '../nav/engine.ts';
import { angDiff, bboxOf, bearing, dist, offset, simplify, type BBox, type LngLat } from '../util/geo.ts';
import { installProtocols } from '../offline/tiles.ts';
import { installImages, pinSvg } from './images.ts';
import { buildStyle, type StyleOptions } from './style.ts';
import { fmtDur } from '../nav/phrases.ts';
import { GL1 } from '../util/gl1.ts';
import { qualityFor, Smoothness, type Quality } from './quality.ts';

type FC = { type: 'FeatureCollection'; features: any[] };
const fc = (features: any[] = []): FC => ({ type: 'FeatureCollection', features });
const line = (coordinates: LngLat[], properties: object = {}, id?: number) => ({ type: 'Feature', id, properties, geometry: { type: 'LineString', coordinates } });
const point = (at: LngLat, properties: object = {}) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: at } });

export const ROUTE_COLOR = { day: '#C4006B', dayCase: '#7C0043', night: '#FF4DA3', nightCase: '#57002F' };
const CHUNK = 1000; // metros por trozo de ruta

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
  private h!: MapHandlers;
  private puck!: Marker;
  private puckEl!: HTMLElement;
  private marks: Marker[] = [];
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

  init(el: HTMLElement, opts: Partial<StyleOptions>, at: { center: LngLat; zoom: number }, h: MapHandlers, q?: Quality) {
    if (q) this.q = q;
    if (workerCode) setWorkerUrl(URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' })));
    installProtocols();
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
      fadeDuration: this.q.fade,
      dragRotate: GL1 ? (true as never) : { around: 'pointer' },
      // Más allá de 2,4 la nitidez extra no se aprecia y el coste se dispara (ver quality.ts)
      pixelRatio: this.q.pixelRatio,
      maxTileCacheZoomLevels: 4,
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
    // Fluidez real: intervalos entre imágenes mientras el mapa se dibuja seguido
    map.on('render', () => this.smooth.frame(performance.now()));
    document.addEventListener('visibilitychange', () => !document.hidden && this.wake());
    this.wake();
  }

  /** Cambia la calidad gráfica sin recargar el mapa (el estilo lo cambia set()). */
  setQuality(q: Quality) {
    const old = this.q;
    this.q = q;
    if (!this.map) return;
    if (q.pixelRatio !== old.pixelRatio) this.map.setPixelRatio(q.pixelRatio);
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
    return buildStyle(this.opts);
  }

  /** Cambia el aspecto. Si solo cambia el modo conducción se retocan capas sueltas, sin recargar. */
  set(o: Partial<StyleOptions>) {
    const n = { ...this.opts, ...o };
    const keys = (Object.keys(n) as (keyof StyleOptions)[]).filter((k) => n[k] !== this.opts[k]);
    if (!keys.length) return;
    this.opts = n;
    if (!this.map) return;
    if (keys.length === 1 && keys[0] === 'driving' && this.ready) {
      for (const l of this.style().layers as any[]) {
        if (!['path', 'house', 'poi', 'peak', 'building-3d'].includes(l.id) || !this.map.getLayer(l.id)) continue;
        if (l.filter) this.map.setFilter(l.id, l.filter);
        if (l.layout?.visibility) this.map.setLayoutProperty(l.id, 'visibility', l.layout.visibility);
        for (const k of ['line-opacity', 'fill-extrusion-opacity'] as const) if (l.paint?.[k] !== undefined) this.map.setPaintProperty(l.id, k as any, l.paint[k]);
      }
      return;
    }
    this.ready = false;
    this.map.setStyle(this.style(), { diff: false, validate: __DEV__ });
  }

  get dark() {
    return this.opts.dark;
  }

  // --- capas propias -------------------------------------------------------------------------------

  private ensure() {
    const m = this.map, night = this.opts.dark || this.opts.satellite;
    const main = night ? ROUTE_COLOR.night : ROUTE_COLOR.day, edge = night ? ROUTE_COLOR.nightCase : ROUTE_COLOR.dayCase;
    const gone = night ? '#5C6870' : '#A7AFB2', alt = night ? '#8C7A99' : '#A993B5', altEdge = night ? '#3E3347' : '#7C6889';
    const src = (id: string, extra: object = {}) => {
      if (!m.getSource(id)) m.addSource(id, { type: 'geojson', data: (this.data[id] ?? fc()) as any, ...extra } as any);
    };
    src('area');
    src('alts');
    src('route', { tolerance: 0.2 });
    src('now', { tolerance: 0 });
    src('arrow', { tolerance: 0 });
    src('hz-lines');
    src('hz');
    src('cams');
    src('places');
    const W: any = ['interpolate', ['exponential', 1.5], ['zoom'], 6, 3.2, 12, 5, 15, 7.5, 17, 14, 20, 44];
    const C: any = ['interpolate', ['exponential', 1.5], ['zoom'], 6, 5, 12, 7.2, 15, 10.5, 17, 18, 20, 52];
    const round = { 'line-join': 'round', 'line-cap': 'round' } as const;
    const state = (k: string): any => ['boolean', ['feature-state', k], false];
    const walk: any = ['==', ['get', 'walk'], 1], drive: any = ['!=', ['get', 'walk'], 1];
    const add = (l: LayerSpecification, before?: string) => {
      if (!m.getLayer(l.id)) m.addLayer(l, before && m.getLayer(before) ? before : undefined);
    };
    const slot = 'slot-route';
    add({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': main, 'fill-opacity': 0.12 } }, slot);
    add({ id: 'hz-lines', type: 'line', source: 'hz-lines', minzoom: 8, layout: round, paint: { 'line-color': ['match', ['get', 'kind'], 'closed', '#C8102E', 'jam', '#E4572E', 'accident', '#E4572E', '#F0A500'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2, 14, 5], 'line-offset': ['interpolate', ['linear'], ['zoom'], 8, 0, 14, 4], 'line-opacity': 0.85 } }, slot);
    add({ id: 'alt-case', type: 'line', source: 'alts', layout: round, paint: { 'line-color': altEdge, 'line-width': C } }, slot);
    add({ id: 'alt', type: 'line', source: 'alts', layout: round, paint: { 'line-color': alt, 'line-width': W } }, slot);
    for (const id of ['route', 'now']) {
      const hide: any = id === 'route' ? ['case', state('hide'), 0, 1] : 1;
      const done: any = id === 'route' ? state('done') : ['==', ['get', 'done'], 1];
      add({ id: `${id}-case`, type: 'line', source: id, filter: drive, layout: round, paint: { 'line-color': ['case', done, gone, edge], 'line-width': C, 'line-opacity': hide } }, slot);
      add({ id, type: 'line', source: id, filter: drive, layout: round, paint: { 'line-color': ['case', done, gone, main], 'line-width': W, 'line-opacity': hide } }, slot);
      add({ id: `${id}-walk`, type: 'line', source: id, filter: walk, layout: { 'line-cap': 'round' }, paint: { 'line-color': ['case', done, gone, main], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 4.5, 18, 8], 'line-dasharray': [0.01, 1.7], 'line-opacity': hide } }, slot);
    }
    add({ id: 'arrow-case', type: 'line', source: 'arrow', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': edge, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 14, 8, 17, 15, 20, 44] } }, slot);
    add({ id: 'arrow', type: 'line', source: 'arrow', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': '#FFFFFF', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 14, 5, 17, 10, 20, 32] } }, slot);
    add({ id: 'arrow-head', type: 'symbol', source: 'arrow', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'arrowhead', 'icon-rotate': ['get', 'brg'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['interpolate', ['exponential', 1.5], ['zoom'], 14, 0.42, 17, 0.85, 20, 2.4] } }, slot);
    add({ id: 'cams', type: 'symbol', source: 'cams', minzoom: 9, layout: { 'icon-image': 'cam', 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 14, 0.95], 'icon-padding': 4, 'symbol-sort-key': 9 } });
    add({ id: 'hz', type: 'symbol', source: 'hz', minzoom: 6.5, layout: { 'icon-image': ['get', 'icon'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.62, 11, 0.8, 15, 1.1], 'symbol-sort-key': ['get', 'p'], 'icon-padding': ['interpolate', ['linear'], ['zoom'], 7, 4, 13, 0], 'icon-allow-overlap': ['step', ['zoom'], false, 13, true] } });
    // Con muchos resultados juntos, los iconos se tapaban unos a otros: se ve el de los más importantes y un punto por
    // cada uno de los demás, que pasan a icono al acercar el mapa
    add({ id: 'places-dot', type: 'circle', source: 'places', paint: { 'circle-radius': 5, 'circle-color': ['get', 'c'], 'circle-stroke-width': 1.5, 'circle-stroke-color': night ? '#12181C' : '#FFFFFF' } });
    add({ id: 'places', type: 'symbol', source: 'places', layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-padding': 0, 'symbol-sort-key': ['get', 'p'], 'icon-size': ['case', ['==', ['get', 'sel'], 1], 1.15, 0.86], 'text-field': ['get', 'label'], 'text-font': ['bold'], 'text-size': 12.5, 'text-anchor': 'top', 'text-offset': [0, 0.15], 'text-max-width': 9, 'text-optional': true }, paint: { 'text-color': night ? '#FFFFFF' : '#1C2429', 'text-halo-color': night ? '#12181C' : '#FFFFFF', 'text-halo-width': 1.6 } });
    if (this.route) this.markDone(this.chunk, true);
  }

  private put(id: string, features: any[]) {
    this.data[id] = fc(features);
    (this.map?.getSource(id) as GeoJSONSource | undefined)?.setData(this.data[id] as any);
  }

  showHazards(list: Hazard[]) {
    this.put('hz', list.map((h) => point(h.at, { id: h.id, icon: `hz-${h.kind}${h.kind === 'radar' && h.limit ? ':' + h.limit : ''}`, p: PRIORITY[h.kind] ?? 9 })));
    this.put('hz-lines', list.filter((h) => h.to && h.kind !== 'tramo' && dist(h.at, h.to) < 40000).map((h) => line([h.at, h.to!], { kind: h.kind })));
  }

  showCameras(list: Camera[]) {
    this.put('cams', list.map((c) => point(c.at, { id: c.id })));
  }

  showPlaces(list: { p: Place; color?: string; label?: string }[], selected?: string) {
    this.put('places', list.map(({ p, color, label }, i) => point(p.at, { id: p.id, icon: `pin-${p.icon ?? 'marker'}:${color ?? '#C4006B'}`, c: color ?? '#C4006B', label: label ?? p.name, sel: p.id === selected ? 1 : 0, p: p.id === selected ? -1 : i })));
  }

  // --- rutas -----------------------------------------------------------------------------------------

  showRoutes(routes: Route[], sel: number, stops: { at: LngLat; icon: string }[] = []) {
    for (const m of this.marks) m.remove();
    this.marks = [];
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
        this.marks.push(new Marker({ element: el, anchor: 'bottom', offset: [0, -6] }).setLngLat(apart(x, routes.filter((_, k) => k !== i))).addTo(this.map));
      });
    this.showStops(stops);
  }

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

  /** Recorta la ruta por donde vamos: lo andado en gris, lo que falta en color. */
  private lastCut = 0;
  private cut(d: number, t: number) {
    const r = this.route;
    if (!r || !this.ready || t - this.lastCut < 180) return;
    this.lastCut = t;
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
    const pad = { top: this.insets.top + 34, right: this.insets.right + 30, bottom: this.insets.bottom + 26, left: this.insets.left + 30 };
    this.setFollow('none');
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
    this.wake();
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
  private still = 0;
  wake = () => {
    this.still = 0;
    if (this.loop || document.hidden || !this.map) return;
    this.loop = true;
    this.lastFrame = performance.now();
    requestAnimationFrame(this.frame);
  };

  private frame = (now: number) => {
    if (document.hidden || !this.me) return void (this.loop = false);
    const dt = Math.min(0.25, (now - this.lastFrame) / 1000);
    // En móviles justos se dibuja un fotograma de cada dos: mejor 30 estables que 45 a tirones
    this.slow = this.slow * 0.95 + (dt > 0.024 ? 1 : 0) * 0.05;
    // Tope de imágenes por segundo del perfil (60 en pantallas de 120 Hz: la diferencia no se ve y la batería sí)
    if ((this.slow > 0.6 && dt < 0.028) || dt < 1 / this.q.maxFps - 0.006) return void requestAnimationFrame(this.frame);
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

    if (this.follow === 'nav') {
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
      if (!e.originalEvent) return;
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
      const layers = ['places', 'places-dot', 'hz', 'cams', 'poi', 'alt'].filter((l) => m.getLayer(l));
      const hits = m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers });
      for (const l of layers) {
        const f = hits.find((h) => h.layer.id === l);
        if (!f) continue;
        const p = f.properties as any;
        if (l === 'places' || l === 'places-dot') return this.h.place(p.id);
        if (l === 'hz') return this.h.hazard(p.id);
        if (l === 'cams') return this.h.camera(p.id);
        if (l === 'alt') return this.h.route(this.altIndex(p.i));
        if (l === 'poi') return this.h.poi({ name: p['name:es'] ?? p.name, cls: p.class, at: (f.geometry as any).coordinates.slice(0, 2) as LngLat });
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

/** Punto de la ruta más separado de las demás: ahí su etiqueta no se confunde. */
function apart(r: Route, others: Route[]): LngLat {
  let best = r.line.at(r.line.length / 2).p, bd = -1;
  for (let i = 3; i <= 17; i++) {
    const p = r.line.at((r.line.length * i) / 20).p;
    const d = Math.min(...others.map((o) => o.line.project(p)?.off ?? 0), 4000) - Math.abs(i - 10) * 4;
    if (d > bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

export const view = new MapView();

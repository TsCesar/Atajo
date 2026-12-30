import { figures, msg } from '../i18n/index.ts';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

/**
 * Lo que la app dibuja encima del mapa: rutas, avisos, cámaras y resultados. Va dentro del estilo desde el principio:
 * añadirlo capa a capa hacía que MapLibre volviera a escribir y a comprobar el estilo entero veinticinco veces en cada
 * arranque. Que sea válido lo comprueba test/unit/style.test.ts.
 */
export type FC = { type: 'FeatureCollection'; features: any[] };
export const fc = (features: any[] = []): FC => ({ type: 'FeatureCollection', features });

export const ROUTE_COLOR = { day: '#C4006B', dayCase: '#7C0043', night: '#FF4DA3', nightCase: '#57002F' };
/**
 * Hasta qué zoom se trocea cada fuente. MapLibre lo hace hasta el 18, y conduciendo, con el mapa inclinado, eso son cincuenta trozos que se vuelven a hacer
 * cada vez que avanza la línea: tres veces por segundo, doscientos mensajes entre hilos. Hasta el 15 bastan cuatro o cinco y la línea sigue exacta: diez
 * centímetros (el 14, veinte).
 */
const NEAR = { maxzoom: 15 }, FAR = { maxzoom: 14 };
const SOURCES: Record<string, object> = { area: FAR, alts: FAR, route: { ...FAR, tolerance: 0.2 }, now: { ...NEAR, tolerance: 0 }, guess: NEAR, arrow: { ...NEAR, tolerance: 0 }, 'hz-lines': FAR, hz: FAR, cams: FAR,
  // Muchos resultados juntos van en un círculo con cuántos son (y el precio más bajo, en las gasolineras); al acercar el mapa se separan
  places: { ...NEAR, cluster: true, clusterRadius: 46, clusterMaxZoom: 14, clusterMinPoints: 6, clusterProperties: { min: ['min', ['get', 'price']] } }, 'place-sel': NEAR };

/** Qué capas dibujan cada fuente de datos. */
export const LAYERS_OF: Record<string, string[]> = {};

export function withOverlay(base: StyleSpecification, night: boolean, data: Record<string, FC>): StyleSpecification {
  const main = night ? ROUTE_COLOR.night : ROUTE_COLOR.day, edge = night ? ROUTE_COLOR.nightCase : ROUTE_COLOR.dayCase;
  const gone = night ? '#5C6870' : '#A7AFB2', alt = night ? '#8C7A99' : '#A993B5', altEdge = night ? '#3E3347' : '#7C6889';
  const W: any = ['interpolate', ['exponential', 1.5], ['zoom'], 6, 3.2, 12, 5, 15, 7.5, 17, 14, 20, 44];
  const C: any = ['interpolate', ['exponential', 1.5], ['zoom'], 6, 5, 12, 7.2, 15, 10.5, 17, 18, 20, 52];
  const round = { 'line-join': 'round', 'line-cap': 'round' } as const;
  const state = (k: string): any => ['boolean', ['feature-state', k], false];
  const walk: any = ['==', ['get', 'walk'], 1], drive: any = ['!=', ['get', 'walk'], 1];
  /** debajo de los rótulos del mapa y encima de ellos */
  const under: LayerSpecification[] = [], over: LayerSpecification[] = [];
  under.push({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': main, 'fill-opacity': 0.12 } });
  under.push({ id: 'hz-lines', type: 'line', source: 'hz-lines', minzoom: 8, layout: round, paint: { 'line-color': ['match', ['get', 'kind'], 'closed', '#C8102E', 'jam', '#E4572E', 'accident', '#E4572E', '#F0A500'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2, 14, 5], 'line-offset': ['interpolate', ['linear'], ['zoom'], 8, 0, 14, 4], 'line-opacity': 0.85 } });
  under.push({ id: 'alt-case', type: 'line', source: 'alts', layout: round, paint: { 'line-color': altEdge, 'line-width': C } });
  under.push({ id: 'alt', type: 'line', source: 'alts', layout: round, paint: { 'line-color': alt, 'line-width': W } });
  for (const id of ['route', 'now']) {
    const hide: any = id === 'route' ? ['case', state('hide'), 0, 1] : 1;
    const done: any = id === 'route' ? state('done') : ['==', ['get', 'done'], 1];
    under.push({ id: `${id}-case`, type: 'line', source: id, filter: drive, layout: round, paint: { 'line-color': ['case', done, gone, edge], 'line-width': C, 'line-opacity': hide } });
    under.push({ id, type: 'line', source: id, filter: drive, layout: round, paint: { 'line-color': ['case', done, gone, main], 'line-width': W, 'line-opacity': hide } });
    under.push({ id: `${id}-walk`, type: 'line', source: id, filter: walk, layout: { 'line-cap': 'round' }, paint: { 'line-color': ['case', done, gone, main], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 4.5, 18, 8], 'line-dasharray': [0.01, 1.7], 'line-opacity': hide } });
  }
  // Sin señal, el trozo de ruta en el que se puede estar: más largo cuanto más tiempo a ciegas
  under.push({ id: 'guess', type: 'line', source: 'guess', layout: round, paint: { 'line-color': '#F0A500', 'line-width': C, 'line-opacity': 0.55 } });
  under.push({ id: 'arrow-case', type: 'line', source: 'arrow', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': edge, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 14, 8, 17, 15, 20, 44] } });
  under.push({ id: 'arrow', type: 'line', source: 'arrow', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': '#FFFFFF', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 14, 5, 17, 10, 20, 32] } });
  under.push({ id: 'arrow-head', type: 'symbol', source: 'arrow', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'arrowhead', 'icon-rotate': ['get', 'brg'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['interpolate', ['exponential', 1.5], ['zoom'], 14, 0.42, 17, 0.85, 20, 2.4] } });
  over.push({ id: 'cams', type: 'symbol', source: 'cams', minzoom: 9, layout: { 'icon-image': 'cam', 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 14, 0.95], 'icon-padding': 4, 'symbol-sort-key': 9 } });
  over.push({ id: 'hz', type: 'symbol', source: 'hz', minzoom: 6.5, layout: { 'icon-image': ['get', 'icon'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.62, 11, 0.8, 15, 1.1], 'symbol-sort-key': ['get', 'p'], 'icon-padding': ['interpolate', ['linear'], ['zoom'], 7, 4, 13, 0], 'icon-allow-overlap': ['step', ['zoom'], false, 13, true] } });
  // Con muchos resultados juntos, los iconos se tapaban unos a otros: se ve el de los más importantes y un punto por
  // cada uno de los demás, que pasan a icono al acercar el mapa
  const text = { 'text-color': night ? '#FFFFFF' : '#1C2429', 'text-halo-color': night ? '#12181C' : '#FFFFFF', 'text-halo-width': 1.6 };
  const one: any = ['!', ['has', 'point_count']], group: any = ['has', 'point_count'];
  over.push({ id: 'places-dot', type: 'circle', source: 'places', filter: one, paint: { 'circle-radius': 5, 'circle-color': ['get', 'c'], 'circle-stroke-width': 1.5, 'circle-stroke-color': night ? '#12181C' : '#FFFFFF' } });
  over.push({ id: 'places', type: 'symbol', source: 'places', filter: one, layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-padding': 0, 'symbol-sort-key': ['get', 'p'], 'icon-size': 0.86, 'text-field': ['get', 'label'], 'text-font': ['bold'], 'text-size': 12.5, 'text-anchor': 'top', 'text-offset': [0, 0.15], 'text-max-width': 9, 'text-optional': true }, paint: text } as LayerSpecification);
  over.push({ id: 'places-group', type: 'circle', source: 'places', filter: group, paint: { 'circle-radius': ['step', ['get', 'point_count'], 16, 25, 20, 100, 25, 500, 30], 'circle-color': night ? '#FF4DA3' : '#C4006B', 'circle-stroke-width': 3, 'circle-stroke-color': night ? 'rgba(18,24,28,0.85)' : 'rgba(255,255,255,0.9)' } });
  over.push({ id: 'places-count', type: 'symbol', source: 'places', filter: group, layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['bold'], 'text-size': 14, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': night ? '#12181C' : '#FFFFFF' } });
  // Precio más bajo del grupo, debajo del círculo
  over.push({ id: 'places-min', type: 'symbol', source: 'places', filter: ['all', group, ['<', ['coalesce', ['get', 'min'], 99], 99]] as any, layout: { 'text-field': ['concat', `${msg('mapa.desde')} `, ['number-format', ['get', 'min'], { locale: figures, 'min-fraction-digits': 3, 'max-fraction-digits': 3 }]], 'text-font': ['bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 1.7], 'text-optional': true }, paint: text } as LayerSpecification);
  // El elegido, siempre a la vista y por encima de todo, aunque caiga dentro de un grupo
  over.push({ id: 'place-sel', type: 'symbol', source: 'place-sel', layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-size': 1.15, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'text-field': ['get', 'label'], 'text-font': ['bold'], 'text-size': 13.5, 'text-anchor': 'top', 'text-offset': [0, 0.15], 'text-max-width': 9, 'text-optional': true }, paint: text } as LayerSpecification);
  // Una capa sin nada que enseñar también costaba: el mapa recorta sus teselas igual, y con once fuentes vacías eran cuatro de cada diez
  // operaciones de dibujo. Se apagan, y MapView las enciende al poner datos
  for (const l of [...under, ...over] as { id: string; source: string; layout?: Record<string, unknown> }[]) {
    if (!(LAYERS_OF[l.source] ??= []).includes(l.id)) LAYERS_OF[l.source].push(l.id);
    if (!data[l.source]?.features.length) l.layout = { ...l.layout, visibility: 'none' };
  }
  const sources = Object.fromEntries(Object.entries(SOURCES).map(([id, extra]) => [id, { type: 'geojson', data: data[id] ?? fc(), ...extra }]));
  return {
    ...base,
    sources: { ...base.sources, ...(sources as StyleSpecification['sources']) },
    layers: [...base.layers.flatMap((l) => (l.id === 'slot-route' ? [...under, l] : [l])), ...over],
  };
}

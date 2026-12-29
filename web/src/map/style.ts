import type { ExpressionSpecification as Ex, FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

export interface StyleOptions {
  dark: boolean;
  satellite: boolean;
  /** la ortofoto del PNOA solo cubre España */
  spain: boolean;
  relief: boolean;
  buildings3d: boolean;
  /** en marcha se quitan comercios y números de portal: menos ruido */
  driving: boolean;
  /** perfiles Rendimiento y Ahorro: sin números de portal, menos iconos y caminos, edificios desde más cerca */
  lite?: boolean;
  trafficKey?: string;
}

const DAY = {
  land: '#EEF0EB', urban: '#E8EAE5', industry: '#E5E5E0', health: '#F4E6E5', school: '#F0ECDD', wood: '#C8DEBF', grass: '#D8E8CE', park: '#CFE5C4', farm: '#EBEEDF', sand: '#F2EBCF', pitch: '#C4DEB8', cemetery: '#D5DFCD',
  water: '#A3CEE2', waterText: '#33708F', building: '#DCDDD6', buildingLine: '#CACCC4', block: '#E3E4DE',
  minor: '#FFFFFF', minorCase: '#D3D7D1', service: '#F8F9F7', path: '#C8BDAA', pedestrian: '#F3F1EA',
  motorway: '#86AEE0', motorwayCase: '#5581BA', trunk: '#EE9C94', trunkCase: '#CF736A', primary: '#F6CB8E', primaryCase: '#DDA75E', secondary: '#E3EBB0', secondaryCase: '#BCC681', tertiary: '#FFFFFF', tertiaryCase: '#C3C8C0',
  rail: '#B1B6B6', transit: '#C6C2CE', border: '#97899C', aero: '#DDE0E2',
  text: '#3D474E', halo: '#FFFFFF', place: '#1C2429', suburb: '#66727A', house: '#8B9399',
  tunnelMix: 0.55,
};
const NIGHT: typeof DAY = {
  land: '#1A2126', urban: '#1E262B', industry: '#1F2629', health: '#2A2326', school: '#25261F', wood: '#1B2D25', grass: '#1E2F26', park: '#1E3328', farm: '#1D2523', sand: '#2C2B23', pitch: '#22382C', cemetery: '#202C27',
  water: '#0F2B3C', waterText: '#6FA6C2', building: '#273036', buildingLine: '#2F3940', block: '#303A41',
  minor: '#36424A', minorCase: '#151B1F', service: '#2B353B', path: '#5A5447', pedestrian: '#2A3136',
  motorway: '#4274B8', motorwayCase: '#142B49', trunk: '#A8534B', trunkCase: '#3B1B18', primary: '#A17138', primaryCase: '#3A2814', secondary: '#6B7138', secondaryCase: '#262914', tertiary: '#43505A', tertiaryCase: '#151B1F',
  rail: '#48545B', transit: '#453F55', border: '#8E7F98', aero: '#2A3339',
  text: '#C3CCD1', halo: '#12181C', place: '#F1F4F4', suburb: '#93A0A7', house: '#77838A',
  tunnelMix: 0.5,
};

/** Grupos de color de los puntos de interés. */
export const POI_COLOR: Record<string, [string, string]> = {
  food: ['#C9541C', '#F08A54'], shop: ['#8A4FB5', '#BE8FE0'], health: ['#C8102E', '#F2727F'], travel: ['#2A6FB5', '#7DB1E8'], leisure: ['#2E8443', '#74C389'], culture: ['#9A6A12', '#DDB055'], lodging: ['#B13A78', '#E784B6'], civic: ['#59666E', '#A3B0B8'], car: ['#0B4EA2', '#7DB1E8'],
};
const GROUP: [string, string[]][] = [
  ['food', ['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'ice_cream']],
  ['shop', ['shop', 'grocery', 'bakery', 'butcher', 'clothing_store', 'alcohol_shop', 'hairdresser', 'laundry', 'music']],
  ['health', ['hospital', 'pharmacy', 'dentist', 'doctors', 'veterinary']],
  ['travel', ['railway', 'bus', 'airport', 'ferry_terminal', 'aerialway', 'bicycle_rental', 'harbor']],
  ['leisure', ['park', 'garden', 'playground', 'stadium', 'pitch', 'sports_centre', 'swimming', 'swimming_pool', 'golf', 'zoo', 'campsite', 'picnic_site']],
  ['culture', ['museum', 'theatre', 'cinema', 'attraction', 'art_gallery', 'castle', 'monument', 'library', 'place_of_worship']],
  ['lodging', ['lodging']],
  ['car', ['fuel', 'parking', 'car', 'charging_station']],
];
export const groupOf = (cls: string) => GROUP.find(([, l]) => l.includes(cls))?.[0] ?? 'civic';

const z = (...stops: (number | Ex)[]): Ex => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as Ex;
const lin = (...stops: (number | string | Ex)[]): Ex => ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as Ex;
const byClass = (o: Record<string, unknown>, other: unknown): Ex => ['match', ['get', 'class'], ...Object.entries(o).flat(), other] as unknown as Ex;
const cls = (...c: string[]): Ex => ['match', ['get', 'class'], c, true, false] as unknown as Ex;

const RANK = byClass({ motorway: 8, trunk: 7, primary: 6, secondary: 5, tertiary: 4, minor: 3, service: 2 }, 1);
const ramp: Ex = ['==', ['get', 'ramp'], 1];
const w = (m: number, t: number, p: number, s: number, te: number, mi: number, se: number, r: number): Ex =>
  ['case', ramp, r, byClass({ motorway: m, trunk: t, primary: p, secondary: s, tertiary: te, minor: mi }, se)] as unknown as Ex;

const FILL_W = z(
  5, w(0.6, 0.4, 0, 0, 0, 0, 0, 0), 8, w(1.8, 1.5, 0.8, 0.4, 0, 0, 0, 0), 10, w(2.6, 2.2, 1.7, 1.1, 0.5, 0, 0, 0.6), 12, w(4, 3.6, 3, 2.3, 1.6, 0.7, 0, 1.4),
  14, w(7, 6.5, 5.6, 5, 4.2, 2.6, 1, 3), 16, w(15, 14, 13.5, 12.5, 11.5, 8.5, 3.8, 8), 18, w(36, 34, 33, 31, 29, 24, 11, 22), 20, w(96, 92, 90, 84, 78, 66, 34, 60),
);
const CASE_W = z(
  5, w(1.2, 0.8, 0, 0, 0, 0, 0, 0), 8, w(3, 2.6, 1.6, 0.9, 0, 0, 0, 0), 10, w(4.2, 3.6, 3, 2.1, 1.2, 0, 0, 1.4), 12, w(6, 5.4, 4.6, 3.8, 3, 1.6, 0, 2.6),
  14, w(9.4, 8.8, 7.8, 7, 6, 4, 2, 4.8), 16, w(18, 17, 16.4, 15.2, 14, 10.8, 5.4, 10.6), 18, w(40, 38, 37, 35, 33, 27.5, 13.5, 26), 20, w(102, 98, 96, 90, 84, 71, 38, 66),
);

const NAME: Ex = ['coalesce', ['get', 'name:es'], ['get', 'name']];
const MED = ['medium'], BOLD = ['bold'], ITAL = ['italic'];

export function buildStyle(o: StyleOptions): StyleSpecification {
  const c = o.dark ? NIGHT : DAY;
  const sat = o.satellite;
  const roadColor = byClass({ motorway: c.motorway, trunk: c.trunk, primary: c.primary, secondary: c.secondary, tertiary: c.tertiary, service: c.service }, c.minor);
  // De cerca manda la calle; los colores de carretera se suavizan para no teñir la ciudad
  const fill: Ex = o.dark
    ? roadColor
    : (['interpolate', ['linear'], ['zoom'], 12.5, roadColor, 15.5, byClass({ motorway: '#9DBDE6', trunk: '#F3B7B1', primary: '#FADDB4', secondary: '#EEF3CF', service: c.service }, '#FFFFFF')] as unknown as Ex);
  const casing = byClass({ motorway: c.motorwayCase, trunk: c.trunkCase, primary: c.primaryCase, secondary: c.secondaryCase, tertiary: c.tertiaryCase }, c.minorCase);
  const text = sat ? '#FFFFFF' : c.text, halo = sat ? 'rgba(0,0,0,0.75)' : c.halo;
  const DRIVE: Ex = cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service');
  const brunnel = (b: string): FilterSpecification => ['all', DRIVE, ['==', ['get', 'brunnel'], b]] as unknown as FilterSpecification;
  const ground: FilterSpecification = ['all', DRIVE, ['!=', ['get', 'brunnel'], 'bridge'], ['!=', ['get', 'brunnel'], 'tunnel']] as unknown as FilterSpecification;
  const vt = { source: 'osm' } as const;

  const road = (id: string, filter: FilterSpecification, tunnel = false): LayerSpecification[] => [
    {
      id: `${id}-case`, type: 'line', ...vt, 'source-layer': 'transportation', minzoom: 5, filter,
      layout: { 'line-join': 'round', 'line-cap': tunnel || id === 'bridge' ? 'butt' : 'round', 'line-sort-key': RANK },
      paint: { 'line-color': casing, 'line-width': CASE_W, 'line-opacity': sat ? 0.45 : tunnel ? 0.6 : 1, ...(tunnel ? { 'line-dasharray': [0.45, 0.3] } : {}) },
    },
    {
      id, type: 'line', ...vt, 'source-layer': 'transportation', minzoom: 5, filter,
      layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': RANK },
      paint: { 'line-color': fill, 'line-width': FILL_W, 'line-opacity': sat ? 0.5 : tunnel ? c.tunnelMix : 1 },
    },
  ];

  const layers: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': sat ? '#0C1216' : c.land } },
  ];

  if (sat) {
    layers.push({ id: 'sat-world', type: 'raster', source: 'sat-world', paint: { 'raster-fade-duration': 150 } });
    if (o.spain) layers.push({ id: 'sat-spain', type: 'raster', source: 'sat-spain', minzoom: 8, paint: { 'raster-fade-duration': 150 } });
  } else {
    layers.push(
      { id: 'landuse', type: 'fill', ...vt, 'source-layer': 'landuse', minzoom: 8, paint: { 'fill-color': byClass({ residential: c.urban, suburb: c.urban, commercial: c.industry, retail: c.industry, industrial: c.industry, railway: c.industry, hospital: c.health, school: c.school, university: c.school, college: c.school, kindergarten: c.school, pitch: c.pitch, stadium: c.pitch, track: c.pitch, playground: c.park, cemetery: c.cemetery, military: c.industry }, 'rgba(0,0,0,0)'), 'fill-antialias': false } },
      { id: 'landcover', type: 'fill', ...vt, 'source-layer': 'landcover', paint: { 'fill-color': ['case', ['==', ['get', 'subclass'], 'park'], c.park, byClass({ wood: c.wood, grass: c.grass, farmland: c.farm, sand: c.sand, ice: o.dark ? '#2B363D' : '#F8FBFC', wetland: c.grass, rock: c.industry }, 'rgba(0,0,0,0)')] as unknown as Ex, 'fill-antialias': false, 'fill-opacity': lin(6, 0.55, 11, 1) } },
      { id: 'park', type: 'fill', ...vt, 'source-layer': 'park', minzoom: 7, paint: { 'fill-antialias': false, 'fill-color': c.wood, 'fill-opacity': lin(8, 0.45, 13, 0.16) } },
    );
    if (o.relief)
      layers.push({ id: 'hills', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': lin(6, 0.45, 13, 0.28), 'hillshade-shadow-color': o.dark ? '#05080A' : '#6E7C6F', 'hillshade-highlight-color': o.dark ? '#3B474F' : '#FFFFFF', 'hillshade-accent-color': o.dark ? '#0A0F12' : '#8D9B8C' } });
    layers.push(
      { id: 'water', type: 'fill', ...vt, 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } },
      { id: 'waterway', type: 'line', ...vt, 'source-layer': 'waterway', minzoom: 8, filter: ['!=', ['get', 'brunnel'], 'tunnel'], layout: { 'line-cap': 'round' }, paint: { 'line-color': c.water, 'line-width': z(8, byClass({ river: 0.8 }, 0), 12, byClass({ river: 2.2, canal: 1.4 }, 0.6), 16, byClass({ river: 8, canal: 6 }, 2.4), 20, byClass({ river: 40, canal: 30 }, 12)) } },
      { id: 'aeroway', type: 'line', ...vt, 'source-layer': 'aeroway', minzoom: 11, filter: cls('runway', 'taxiway'), paint: { 'line-color': c.aero, 'line-width': z(11, byClass({ runway: 3 }, 0.6), 14, byClass({ runway: 14 }, 3), 17, byClass({ runway: 90 }, 22)) } },
      { id: 'building', type: 'fill', ...vt, 'source-layer': 'building', minzoom: o.lite ? 15 : 14, ...(o.buildings3d ? { maxzoom: 15.2 } : {}), paint: { 'fill-color': c.building, 'fill-outline-color': c.buildingLine, 'fill-opacity': lin(14, 0, 14.6, 1) } },
    );
  }

  layers.push(
    ...road('tunnel', brunnel('tunnel'), true),
    { id: 'pedestrian', type: 'fill', ...vt, 'source-layer': 'transportation', minzoom: 14, filter: ['all', ['==', ['geometry-type'], 'Polygon'], cls('path')] as unknown as FilterSpecification, paint: { 'fill-antialias': false, 'fill-color': c.pedestrian, 'fill-opacity': sat ? 0 : 1 } },
    { id: 'path', type: 'line', ...vt, 'source-layer': 'transportation', minzoom: o.lite ? 15.5 : 14.5, filter: ['all', ['==', ['geometry-type'], 'LineString'], cls('path', 'track')] as unknown as FilterSpecification, layout: { 'line-cap': 'round' }, paint: { 'line-color': c.path, 'line-width': z(14.5, 0.7, 17, 2, 20, 7), 'line-dasharray': [2, 1.6], 'line-opacity': lin(14.5, 0, 15.3, o.driving ? 0.35 : 0.85) } },
    ...road('road', ground),
    { id: 'rail', type: 'line', ...vt, 'source-layer': 'transportation', minzoom: 10, filter: ['all', cls('rail', 'transit'), ['!', ['has', 'service']], ['!=', ['get', 'brunnel'], 'tunnel']] as unknown as FilterSpecification, paint: { 'line-color': byClass({ transit: c.transit }, c.rail), 'line-width': z(10, 0.6, 14, byClass({ transit: 0.8 }, 1.4), 17, byClass({ transit: 1.6 }, 3)), 'line-opacity': sat ? 0.5 : (['interpolate', ['linear'], ['zoom'], 14, byClass({ transit: 0 }, 1), 15, byClass({ transit: 0.55 }, 1)] as unknown as Ex) } },
    { id: 'rail-ties', type: 'line', ...vt, 'source-layer': 'transportation', minzoom: o.lite ? 16 : 14, filter: ['all', cls('rail'), ['!', ['has', 'service']], ['!=', ['get', 'brunnel'], 'tunnel']] as unknown as FilterSpecification, paint: { 'line-color': c.rail, 'line-width': z(14, 3, 17, 8), 'line-dasharray': [0.18, 1.6], 'line-opacity': sat ? 0.4 : 1 } },
    ...road('bridge', brunnel('bridge')),
    { id: 'ferry', type: 'line', ...vt, 'source-layer': 'transportation', minzoom: 7, filter: cls('ferry'), paint: { 'line-color': c.waterText, 'line-width': 1.1, 'line-dasharray': [4, 3], 'line-opacity': 0.6 } },
    { id: 'border', type: 'line', ...vt, 'source-layer': 'boundary', filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]] as unknown as FilterSpecification, layout: { 'line-join': 'round' }, paint: { 'line-color': c.border, 'line-width': z(4, ['case', ['==', ['get', 'admin_level'], 2], 1, 0.3] as unknown as Ex, 10, ['case', ['==', ['get', 'admin_level'], 2], 2.4, 1] as unknown as Ex), 'line-dasharray': [3, 1.6], 'line-opacity': ['case', ['==', ['get', 'admin_level'], 2], 0.8, 0.45] as unknown as Ex } },
  );

  if (o.trafficKey) layers.push({ id: 'traffic', type: 'raster', source: 'traffic', minzoom: 6, paint: { 'raster-opacity': 0.75 } });

  // Aquí van las capas propias (ruta, avisos): por encima de las calles y por debajo de los edificios y rótulos
  layers.push({ id: 'slot-route', type: 'background', paint: { 'background-opacity': 0 } });

  if (o.buildings3d && !sat)
    layers.push({
      id: 'building-3d', type: 'fill-extrusion', ...vt, 'source-layer': 'building', minzoom: 15, filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': c.block, 'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, ['coalesce', ['get', 'render_height'], 6]] as unknown as Ex,
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] as unknown as Ex,
        'fill-extrusion-opacity': o.driving ? 0.55 : 0.78,
      },
    });

  const label = { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': sat ? 1.4 : 1.5, 'text-halo-blur': 0.3 };
  layers.push(
    { id: 'oneway', type: 'symbol', ...vt, 'source-layer': 'transportation', minzoom: 16, filter: ['all', cls('primary', 'secondary', 'tertiary', 'minor', 'service', 'trunk'), ['match', ['get', 'oneway'], [1, -1], true, false], ['!=', ['get', 'brunnel'], 'tunnel']] as unknown as FilterSpecification, layout: { 'symbol-placement': 'line', 'symbol-spacing': 170, 'icon-image': 'oneway', 'icon-rotate': ['case', ['==', ['get', 'oneway'], -1], 180, 0] as unknown as Ex, 'icon-rotation-alignment': 'map', 'icon-size': z(16, 0.55, 19, 1), 'icon-padding': 2 }, paint: { 'icon-opacity': 0.9 } },
    { id: 'house', type: 'symbol', ...vt, 'source-layer': 'housenumber', minzoom: 17.2, layout: { 'text-field': ['get', 'housenumber'], 'text-font': MED, 'text-size': 11, 'text-padding': 3, visibility: o.driving || o.lite ? 'none' : 'visible' }, paint: { 'text-color': sat ? '#fff' : c.house, 'text-halo-color': halo, 'text-halo-width': 1 } },
    {
      id: 'poi', type: 'symbol', ...vt, 'source-layer': 'poi', minzoom: 12,
      filter: o.driving
        ? (['all', ['has', 'name'], cls('fuel', 'hospital', 'railway', 'airport', 'parking', 'stadium'), ['<', ['get', 'rank'], 60]] as unknown as FilterSpecification)
        : o.lite
          ? (['all', ['has', 'name'], ['!=', ['get', 'class'], 'entrance'], ['step', ['zoom'], false, 14, ['<', ['get', 'rank'], 14], 15, ['<', ['get', 'rank'], 26], 16, ['<', ['get', 'rank'], 46], 17, ['<', ['get', 'rank'], 80]]] as unknown as FilterSpecification)
          : (['all', ['has', 'name'], ['!=', ['get', 'class'], 'entrance'], ['step', ['zoom'], ['<', ['get', 'rank'], 14], 14, ['<', ['get', 'rank'], 26], 15, ['<', ['get', 'rank'], 46], 16, ['<', ['get', 'rank'], 80], 17, true]] as unknown as FilterSpecification),
      layout: {
        'icon-image': ['concat', 'poi-', ['get', 'class']] as unknown as Ex, 'icon-size': lin(13, 0.82, 17, 1), 'symbol-sort-key': ['get', 'rank'],
        // El nombre, siempre debajo. Dejar que el motor busque a qué lado cabe (text-variable-anchor) obligaba a recalcular la posición de cada
        // uno en cada imagen: era el 40 % de lo que cuesta mover el mapa en una ciudad (docs/rendimiento.md)
        'text-field': NAME, 'text-font': MED, 'text-size': lin(14, 11, 18, 13), 'text-anchor': 'top', 'text-offset': [0, 0.95], 'text-max-width': 8, 'text-line-height': 1.1, 'text-optional': true, 'text-padding': 4, 'icon-padding': 3,
      },
      paint: { ...label, 'text-color': sat ? '#FFFFFF' : (['match', ['get', 'class'], ...GROUP.flatMap(([g, l]) => [l, POI_COLOR[g][o.dark ? 1 : 0]]), POI_COLOR.civic[o.dark ? 1 : 0]] as unknown as Ex) },
    },
    { id: 'peak', type: 'symbol', ...vt, 'source-layer': 'mountain_peak', minzoom: 10, filter: ['<=', ['get', 'rank'], 2], layout: { 'text-field': ['format', NAME, {}, ['case', ['has', 'ele'], ['concat', '\n', ['get', 'ele'], ' m'], ''], { 'font-scale': 0.85 }] as unknown as Ex, 'text-font': MED, 'text-size': 11, 'icon-image': 'poi-peak', 'icon-size': 0.8, 'text-anchor': 'top', 'text-offset': [0, 0.9], visibility: o.driving ? 'none' : 'visible' }, paint: label },
    { id: 'water-name', type: 'symbol', ...vt, 'source-layer': 'water_name', filter: ['==', ['geometry-type'], 'Point'], layout: { 'text-field': NAME, 'text-font': ITAL, 'text-size': lin(4, 11, 14, 14), 'text-max-width': 7 }, paint: { ...label, 'text-color': sat ? '#CFEBF8' : c.waterText } },
    { id: 'waterway-name', type: 'symbol', ...vt, 'source-layer': 'waterway', minzoom: 12, filter: ['!=', ['get', 'name'], ''], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': NAME, 'text-font': ITAL, 'text-size': 12 }, paint: { ...label, 'text-color': sat ? '#CFEBF8' : c.waterText } },
    { id: 'road-name', type: 'symbol', ...vt, 'source-layer': 'transportation_name', minzoom: 12.5, filter: ['all', ['has', 'name'], ['step', ['zoom'], cls('motorway', 'trunk', 'primary', 'secondary'), 14, cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary'), 15, true]] as unknown as FilterSpecification, layout: { 'symbol-placement': 'line', 'symbol-spacing': lin(13, 260, 17, 420), 'symbol-sort-key': ['-', 10, RANK] as unknown as Ex, 'text-field': NAME, 'text-font': MED, 'text-size': lin(13, byClass({ motorway: 11.5, trunk: 11.5, primary: 11.5 }, 10.5), 18, byClass({ motorway: 16, trunk: 16, primary: 16, secondary: 15.5 }, 14.5)), 'text-max-angle': 32, 'text-padding': 4, 'text-pitch-alignment': 'viewport', 'text-rotation-alignment': 'map' }, paint: label },
    {
      id: 'shield', type: 'symbol', ...vt, 'source-layer': 'transportation_name', minzoom: 7.5,
      filter: ['all', ['has', 'ref'], ['<=', ['length', ['get', 'ref']], 9], ['step', ['zoom'], cls('motorway', 'trunk'), 10, cls('motorway', 'trunk', 'primary'), 11.5, cls('motorway', 'trunk', 'primary', 'secondary'), 13, cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary')]] as unknown as FilterSpecification,
      layout: {
        'symbol-placement': ['step', ['zoom'], 'point', 10, 'line'] as unknown as 'line', 'symbol-spacing': 420, 'symbol-sort-key': ['-', 10, RANK] as unknown as Ex, 'icon-image': ['concat', 'shield-', shieldKind()] as unknown as Ex,
        'icon-text-fit': 'both', 'icon-text-fit-padding': [1.5, 4, 0.5, 4], 'icon-rotation-alignment': 'viewport', 'text-rotation-alignment': 'viewport', 'icon-pitch-alignment': 'viewport', 'text-pitch-alignment': 'viewport',
        'text-field': ['get', 'ref'], 'text-font': BOLD, 'text-size': lin(8, 10, 14, 11.5), 'text-padding': 12,
      },
      paint: { 'text-color': ['match', shieldKind(), ['orange', 'yellow'], '#16191B', '#FFFFFF'] as unknown as Ex },
    },
    { id: 'airport', type: 'symbol', ...vt, 'source-layer': 'aerodrome_label', minzoom: 9, filter: ['has', 'iata'], layout: { 'text-field': NAME, 'text-font': MED, 'text-size': 12, 'icon-image': 'poi-airport', 'text-anchor': 'top', 'text-offset': [0, 1], 'text-max-width': 9, 'text-optional': true }, paint: label },
    { id: 'place-minor', type: 'symbol', ...vt, 'source-layer': 'place', minzoom: 11.5, maxzoom: 16.5, filter: cls('suburb', 'quarter', 'neighbourhood', 'hamlet', 'isolated_dwelling'), layout: { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 30], 'text-field': NAME, 'text-font': BOLD, 'text-size': lin(12, byClass({ suburb: 12.5 }, 11), 16, byClass({ suburb: 16 }, 14)), 'text-max-width': 7, 'text-padding': 8 }, paint: { ...label, 'text-color': sat ? '#FFFFFF' : c.suburb, 'text-opacity': lin(15.6, 1, 16.5, 0) } },
    { id: 'place-town', type: 'symbol', ...vt, 'source-layer': 'place', minzoom: 7, maxzoom: 15, filter: ['step', ['zoom'], cls('town'), 9, cls('town', 'village')] as unknown as FilterSpecification, layout: { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 20], 'text-field': NAME, 'text-font': BOLD, 'text-size': lin(8, byClass({ town: 11.5 }, 10), 14, byClass({ town: 18 }, 15)), 'text-max-width': 8, 'text-padding': 6 }, paint: { ...label, 'text-color': sat ? '#FFFFFF' : c.place } },
    { id: 'place-city', type: 'symbol', ...vt, 'source-layer': 'place', minzoom: 3, maxzoom: 14, filter: cls('city'), layout: { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 10], 'text-field': NAME, 'text-font': BOLD, 'text-size': lin(4, ['case', ['<=', ['coalesce', ['get', 'rank'], 9], 4], 13, 11] as unknown as Ex, 10, ['case', ['<=', ['coalesce', ['get', 'rank'], 9], 6], 22, 17] as unknown as Ex, 13, 26), 'text-max-width': 8 }, paint: { ...label, 'text-color': sat ? '#FFFFFF' : c.place, 'text-halo-width': 1.8 } },
    { id: 'place-country', type: 'symbol', ...vt, 'source-layer': 'place', maxzoom: 7, filter: cls('country'), layout: { 'text-field': NAME, 'text-font': BOLD, 'text-size': lin(2, 11, 6, 17), 'text-max-width': 7, 'text-letter-spacing': 0.04 }, paint: { ...label, 'text-color': sat ? '#FFFFFF' : c.suburb } },
  );

  return {
    version: 8,
    glyphs: 'glyphs://{fontstack}/{range}',
    light: { anchor: 'viewport', color: o.dark ? '#B9C6CF' : '#FFFFFF', intensity: o.dark ? 0.28 : 0.32, position: [1.4, 200, 35] },
    sky: o.dark
      ? { 'sky-color': '#0D1419', 'horizon-color': '#243038', 'fog-color': '#1A2126', 'fog-ground-blend': 0.75, 'horizon-fog-blend': 0.7, 'sky-horizon-blend': 0.8 }
      : { 'sky-color': '#B9D8E8', 'horizon-color': '#F1F4F1', 'fog-color': '#EEF0EB', 'fog-ground-blend': 0.75, 'horizon-fog-blend': 0.7, 'sky-horizon-blend': 0.8 },
    sources: {
      osm: { type: 'vector', tiles: ['ofm://{z}/{x}/{y}'], minzoom: 0, maxzoom: 14, attribution: '© OpenMapTiles © OpenStreetMap' },
      ...(sat
        ? {
            'sat-world': { type: 'raster' as const, tiles: ['net://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'], tileSize: 256, maxzoom: 14, attribution: 'Sentinel-2 cloudless © EOX' },
            'sat-spain': { type: 'raster' as const, tiles: ['net://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'], tileSize: 256, maxzoom: 19, bounds: [-18.4, 27.4, 4.6, 43.9] as [number, number, number, number], attribution: 'PNOA © IGN' },
          }
        : {}),
      ...(o.relief ? { dem: { type: 'raster-dem' as const, tiles: ['net://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium' as const, tileSize: 256, maxzoom: 13, attribution: 'Relieve: Mapzen' } } : {}),
      ...(o.trafficKey ? { traffic: { type: 'raster' as const, tiles: [`net://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(o.trafficKey)}&thickness=6`], tileSize: 256, attribution: '© TomTom' } } : {}),
    },
    layers,
  } as StyleSpecification;
}

/** Mismo criterio que signOf(), como expresión del mapa. */
function shieldKind(): Ex {
  const two: Ex = ['slice', ['get', 'ref'], 0, 2];
  return ['case', ['==', two, 'N-'], 'red', ['==', two, 'E-'], 'euro', ['any', ['==', two, 'AP'], ['==', ['get', 'class'], 'motorway'], ['all', ['==', two, 'A-'], ['<=', ['length', ['get', 'ref']], 4]]], 'blue', byClass({ trunk: 'orange', primary: 'orange', secondary: 'green' }, 'yellow')] as unknown as Ex;
}

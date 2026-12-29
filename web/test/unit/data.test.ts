import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromCartoCiudad, fromNominatim, fromPhoton, parseCoords, rank } from '../../src/api/search.ts';
import { parseStations, title } from '../../src/api/fuel.ts';
import { openNow, openState, prettyHours } from '../../src/util/hours.ts';
import { sunAltitude, weatherOf } from '../../src/api/extras.ts';
import { cellsOf } from '../../src/util/cells.ts';

test('CartoCiudad: respuesta real', () => {
  const j = [
    { id: '13.PV.MUN_280790145206', province: 'Madrid', muni: 'Madrid', type: 'portal', address: 'CALLE MAYOR 10, Madrid', postalCode: '28013', poblacion: 'Madrid', tip_via: 'CALLE', lat: 40.416498230537115, lng: -3.7060387114745437, portalNumber: 10, extension: null, state: 0 },
    { id: '17.PV.MUN_260530042554', province: 'La Rioja', muni: 'Corera', type: 'portal', address: 'CALLE MAYOR 12 10, Corera', postalCode: '26144', poblacion: 'Corera', lat: 42.34, lng: -2.22, portalNumber: 12, extension: '10' },
    { id: 'x', type: 'callejero', address: 'CALLE MAYOR, Madrid', lat: 0, lng: 0 },
  ];
  const l = fromCartoCiudad(j);
  assert.deepEqual(l.map((p) => [p.name, p.address]), [['Calle Mayor, 10', '28013, Madrid'], ['Calle Mayor, 12 10', '26144, Corera, La Rioja']]);
});

test('Photon y Nominatim', () => {
  const [a, b] = fromPhoton({ features: [
    { geometry: { coordinates: [-3.692, 40.4138] }, properties: { osm_type: 'R', osm_id: 1, osm_key: 'tourism', osm_value: 'museum', name: 'Museo del Prado', street: 'Paseo del Prado', city: 'Madrid', state: 'Comunidad de Madrid', countrycode: 'ES', country: 'España' } },
    { geometry: { coordinates: [-3.7, 40.4] }, properties: { osm_type: 'W', osm_id: 2, osm_key: 'highway', osm_value: 'residential', type: 'street', name: 'Calle Mayor', city: 'Madrid', countrycode: 'ES' } },
  ] });
  assert.deepEqual([a.name, a.kind, a.address, a.osm], ['Museo del Prado', 'Museo', 'Paseo del Prado, Madrid, Comunidad de Madrid', 'r1']);
  assert.deepEqual([b.kind, b.icon], ['Calle', 'road']);
  const [n] = fromNominatim({ lat: '40.4', lon: '-3.7', osm_type: 'way', osm_id: 5, category: 'building', type: 'yes', name: '', address: { road: 'Calle de Goya', house_number: '12', city: 'Madrid', state: 'Comunidad de Madrid' } });
  assert.deepEqual([n.name, n.address, n.at], ['Calle de Goya, 12', 'Madrid, Comunidad de Madrid', [-3.7, 40.4]]);
});

test('coordenadas y enlaces pegados', () => {
  assert.deepEqual(parseCoords('40.4168, -3.7038'), [-3.7038, 40.4168]);
  assert.deepEqual(parseCoords('40,4168 -3,7038'), [-3.7038, 40.4168]);
  assert.deepEqual(parseCoords('https://www.google.com/maps/place/X/@40.41,-3.70,17z/data=!3m1!4b1!4m5!3m4!1s0x0!8m2!3d40.4138!4d-3.6921'), [-3.6921, 40.4138]);
  assert.deepEqual(parseCoords('https://maps.google.com/maps?q=40.4168%2C-3.7038&z=17'), [-3.7038, 40.4168]);
  assert.deepEqual(parseCoords('geo:40.4168,-3.7038?q=Sol'), [-3.7038, 40.4168]);
  // Con letras, como las copian Google Maps, Wikipedia o un GPS; en español, el oeste es O
  for (const [q, at] of [['48°50\'3.6"N 50°45\'35.2"W', [-50.759778, 48.834333]], ['58.91243N 119.39817E', [119.39817, 58.91243]], ['42°35′55″N, 5°34′01″O', [-5.566944, 42.598611]], ['N 42.5987 W 5.5671', [-5.5671, 42.5987]], ["42° 35,922' N 5° 34,026' W", [-5.5671, 42.5987]], ["31º35'54.5''S 0º43'16.5''W", [-0.72125, -31.598472]], ['42 35 55 N 5 34 1 W', [-5.566944, 42.598611]], ['5.5671W 42.5987N', [-5.5671, 42.5987]], ['40.4168° -3.7038°', [-3.7038, 40.4168]]] as [string, number[]][]) assert.deepEqual(parseCoords(q), at, q);
  for (const q of ['50 S 100 E', '91.5N 3.2W', '42°75\'N 3°10\'W', '42.5N 3.2N', 'N-120 km 12', 'calle 5 n 3', '12 E']) assert.equal(parseCoords(q), null, q);
  assert.equal(parseCoords('calle mayor 10'), null);
  assert.equal(parseCoords('28013'), null);
});

test('orden de resultados', () => {
  const sol: [number, number] = [-3.7038, 40.4168];
  const P = (name: string, kind: string, at: [number, number], address = '') => ({ id: name + at, name, kind, at, address });
  const l = rank('barcelona', [[P('Barcelona', 'Ciudad', [2.17, 41.38]), P('Calle de Barcelona', 'Calle', [-3.702, 40.4155], 'Madrid')]], sol);
  assert.equal(l[0].kind, 'Ciudad');
  const m = rank('calle mayor 10', [[P('Calle Mayor', 'Calle', [-3.707, 40.416], 'Madrid')], [P('Calle Mayor, 10', 'Dirección', [-3.706, 40.4165], 'Madrid'), P('Calle Mayor, 10', 'Dirección', [-2.2, 42.3], 'Corera')]], sol);
  assert.equal(m[0].at[0], -3.706);
});

test('gasolineras del Ministerio', () => {
  const [a] = parseStations({ ListaEESSPrecio: [
    { 'C.P.': '28013', 'Dirección': 'CALLE DE LA PRINCESA, 3', Horario: 'L-D: 24H', Latitud: '40,426', Localidad: 'MADRID', 'Longitud (WGS84)': '-3,712', Municipio: 'Madrid', 'Precio Gasoleo A': '1,429', 'Precio Gasolina 95 E5': '1,519', 'Precio Gasolina 95 E5 Premium': '1,600', 'Precio Gasolina 98 E5': '', 'Precio Gases licuados del petróleo': '0,949', 'Rótulo': 'ESTACION NORTE', 'Tipo Venta': 'P', IDEESS: '4375' },
    { Latitud: '40,4', 'Longitud (WGS84)': '-3,7', 'Precio Gasoleo A': '1,3', 'Rótulo': 'COOPERATIVA', 'Tipo Venta': 'R', IDEESS: '1' },
  ] });
  assert.deepEqual(a.prices, { diesel: 1.429, g95: 1.519, glp: 0.949 });
  assert.deepEqual([a.name, a.address, a.at], ['Estacion Norte', 'Calle de la Princesa, 3', [-3.712, 40.426]]);
  assert.equal(title('CR A-42 KM. 12'), 'Cr A-42 Km. 12');
});

test('horarios', () => {
  const wed = (h: number, m = 0) => new Date(2026, 11, 16, h, m);
  const oh = 'Mo-Fr 09:00-14:00,17:00-20:30; Sa 10:00-14:00; PH off';
  assert.equal(openState(oh, wed(10))!.text, 'Abierto, cierra a las 14:00');
  assert.equal(openState(oh, wed(15))!.text, 'Cerrado, abre hoy a las 17:00');
  assert.equal(openState(oh, new Date(2026, 11, 19, 15))!.text, 'Cerrado, abre el lunes a las 9:00');
  assert.equal(openState('Mo-Su 20:00-02:00', new Date(2026, 11, 17, 1))!.open, true);
  assert.equal(openState('24/7')!.text, 'Abierto 24 horas');
  // Meses, fechas, festivos, «primer domingo», reglas separadas por coma y hora de cierre sin decir
  const ES = { cc: 'ES', at: [-5.57, 42.6] as [number, number], off: 60 }, st = (h: string, d: Date) => openState(h, d, ES)!;
  assert.equal(st('Jan-Mar 10:00-12:00', wed(11)).open, false);
  assert.equal(st('Oct-Apr: Tu-Su 09:30-13:30,16:00-20:00; May-Sep: Mo-Su 09:30-21:00', wed(12)).text, 'Abierto, cierra a las 13:30');
  assert.equal(st('Oct-Apr: Tu-Su 09:30-13:30,16:00-20:00; May-Sep: Mo-Su 09:30-21:00', new Date(2026, 6, 15, 15)).text, 'Abierto, cierra a las 21:00');
  assert.equal(st('Jun 15-Sep 15 10:00-20:00; Sep 16-Jun 14 10:00-18:00', wed(19)).open, false);
  assert.equal(st(oh, new Date(2026, 11, 25, 11)).open, false, 'viernes 25 de diciembre: PH off');
  assert.equal(openState(oh, new Date(2026, 11, 25, 11))!.open, true, 'sin saber el país no se sabe que es fiesta');
  assert.equal(st('Mo-Fr 09:00-14:00', new Date(2026, 11, 25, 11)).holiday, 'Navidad', 'el horario no habla de festivos: se avisa');
  const xmas = st('Mo-Fr 09:00-14:00', new Date(2026, 11, 25, 11));
  assert.equal(xmas.text, 'Un día normal, abierto hasta las 14:00'); assert.equal(xmas.note, 'Hoy es festivo (Navidad): puede que no abra'); assert.equal(openNow(xmas), null, 'en fiesta no se da por abierto');
  assert.equal(st('Mo-Fr 09:00-14:00', new Date(2026, 11, 24, 18)).note, 'Mañana es festivo (Navidad): puede que no abra'); assert.equal(st('Mo-Fr 09:00-14:00; PH off', new Date(2026, 11, 24, 18)).text, 'Cerrado, abre el lunes a las 9:00');
  assert.equal(openNow(st('Mo-Fr 09:00-14:00', new Date(2026, 11, 23, 11))), true); assert.equal(openNow(st('Mo-Fr 09:00-14:00', new Date(2026, 11, 23, 15))), false); assert.equal(openNow(null), null); assert.equal(openNow(st('24/7', new Date(2026, 11, 25, 11))), true);
  assert.equal(st('Tu-Su 10:00-18:00; Dec 24,25,Jan 1,6 off', new Date(2026, 11, 24, 11)).open, false);
  assert.equal(st('Mo-Fr 08:00-20:00, Sa 09:00-14:00', new Date(2026, 11, 19, 10)).text, 'Abierto, cierra a las 14:00');
  assert.equal(st('Mo-Th 09:00-13:00, Mo-Th 16:00-19:00', wed(17)).open, true);
  assert.equal(st('Su[1] 10:00-14:00', new Date(2026, 11, 6, 11)).open, true); assert.equal(st('Su[1] 10:00-14:00', new Date(2026, 11, 13, 11)).open, false);
  assert.equal(st('Fr-Sa 20:00+', new Date(2026, 11, 18, 21)).text, 'Abierto desde las 20:00');
  assert.equal(st('sunrise-sunset', wed(12)).open, true); assert.equal(st('sunrise-sunset', wed(20)).open, false); assert.equal(openState('sunrise-sunset', wed(12)), null);
  assert.equal(openState('previa cita'), null); assert.equal(openState('week 1-20: Mo-Su 10:00-12:00'), null);
  assert.deepEqual(prettyHours('Oct-Apr: Tu-Su 09:30-13:30; Dec 25 off; Su[1] 10:00+'), ['oct-abr: M-D 9:30-13:30', '25 dic cerrado', 'primer domingo 10:00 en adelante']);
  assert.deepEqual(prettyHours(oh), ['L-V 9:00-14:00 y 17:00-20:30', 'S 10:00-14:00', 'festivos cerrado']);
});

test('sol, tiempo y celdas', () => {
  const m: [number, number] = [-3.7, 40.4];
  assert.ok(sunAltitude(m, Date.UTC(2026, 5, 21, 12, 15)) > 70);
  assert.ok(sunAltitude(m, Date.UTC(2026, 11, 16, 20)) < -20);
  assert.equal(weatherOf(0, 8.6, 0).icon, 'moon');
  assert.equal(weatherOf(71, -1, 1).bad, true);
  assert.deepEqual(cellsOf([[-3.7, 40.4], [-3.1, 40.9], [-2.9, 41.1]]), [[-4, 40], [-3, 41]]);
});

test('el color del cajetín sigue la señalización española', async () => {
  const { signOf } = await import('../../src/map/signs.ts');
  const is = (k: string, ...refs: string[]) => refs.forEach((r) => assert.equal(signOf(r), k, r));
  is('blue', 'A-7', 'AP-68', 'R-3', 'M-40', 'SE-30', 'V-30', 'B-20', 'AG-55');
  is('red', 'N-340', 'N-VI', 'N 2');
  is('orange', 'M-607', 'C-55', 'CV-500', 'Ma-10', 'CM-42');
  is('yellow', 'GI-2632');
  is('euro', 'E-15', 'E 5');
  assert.equal(signOf('C-32', true), 'blue');
});

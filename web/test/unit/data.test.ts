import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromCartoCiudad, fromNominatim, fromPhoton, parseCoords, rank } from '../../src/api/search.ts';
import { parseStations, title } from '../../src/api/fuel.ts';
import { openState, prettyHours } from '../../src/util/hours.ts';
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
  assert.equal(openState('Jan-Mar 10:00-12:00'), null);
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

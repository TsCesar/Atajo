import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCameras, parseIncidents, parseIncidentsV1, parseRadars } from '../../src/api/datex.ts';
import { inSpain, provinceAt, provincesAlong } from '../../src/api/spain.ts';

const pt = (tag: string, lat: number, lng: number, km: number) =>
  `<loc:${tag} xsi:type="loc:TpegNonJunctionPoint"><loc:pointCoordinates><loc:latitude>${lat}</loc:latitude><loc:longitude>${lng}</loc:longitude></loc:pointCoordinates><loc:_x><loc:e><lse:kilometerPoint>${km}</lse:kilometerPoint><lse:municipality>Ont&#xED;gola</lse:municipality><lse:province>Toledo</lse:province></loc:e></loc:_x></loc:${tag}>`;
const rec = (o: { cause: string; det?: string; loc: string; manage?: string; extra?: string; start?: string; end?: string }) =>
  `<sit:situation id="7"><sit:situationRecord xsi:type="sit:X" id="71" version="2"><sit:validity><com:validityTimeSpecification><com:overallStartTime>${o.start ?? '2025-12-12T08:05:19.000+01:00'}</com:overallStartTime>${o.end ? `<com:overallEndTime>${o.end}</com:overallEndTime>` : ''}</com:validityTimeSpecification></sit:validity><sit:cause><sit:causeType>${o.cause}</sit:causeType>${o.det ? `<sit:detailedCauseType>${o.det}</sit:detailedCauseType>` : ''}</sit:cause><sit:locationReference xsi:type="loc:L"><loc:supplementaryPositionalDescription><loc:roadInformation><loc:roadDestination>BURGOS</loc:roadDestination><loc:roadName>N-400</loc:roadName></loc:roadInformation></loc:supplementaryPositionalDescription>${o.loc}<lse:tpegDirectionRoad>negative</lse:tpegDirectionRoad></sit:locationReference>${o.extra ?? ''}${o.manage ? `<sit:roadOrCarriagewayOrLaneManagementType>${o.manage}</sit:roadOrCarriagewayOrLaneManagementType>` : ''}</sit:situationRecord></sit:situation>`;
const NOW = Date.parse('2026-12-16T12:00:00+01:00');

test('DGT v3: tramo con obras, corte, vehículo detenido y filtros', () => {
  const line = `<loc:tpegLinearLocation>${pt('to', 39.994446, -3.6054852, 37.3)}${pt('from', 39.99, -3.62, 36)}</loc:tpegLinearLocation>`;
  const one = `<loc:tpegPointLocation xsi:type="loc:TpegSimplePoint">${pt('point', 41.677166, -0.932278, 243.925)}</loc:tpegPointLocation>`;
  const [a] = parseIncidents(rec({ cause: 'roadMaintenance', det: '<sit:roadMaintenanceType>roadworks</sit:roadMaintenanceType>', loc: line, manage: 'narrowLanes' }), NOW);
  assert.deepEqual([a.kind, a.label, a.road, a.km, a.kmTo, a.dir], ['works', 'Obras', 'N-400', 36, 37.3, 'down']);
  assert.deepEqual(a.at, [-3.62, 39.99]);
  assert.deepEqual(a.to, [-3.6054852, 39.994446]);
  assert.equal(a.detail, 'Carriles estrechos, sentido Burgos');
  const [b] = parseIncidents(rec({ cause: 'roadMaintenance', loc: one, manage: 'roadClosed' }), NOW);
  assert.deepEqual([b.kind, b.label, b.to], ['closed', 'Carretera cortada', undefined]);
  assert.match(b.detail!, /^Motivo: obras/);
  const [c] = parseIncidents(rec({ cause: 'vehicleObstruction', det: '<sit:vehicleObstructionType>vehicleStuck</sit:vehicleObstructionType>', loc: one }), NOW);
  assert.deepEqual([c.kind, c.label, c.km], ['stopped', 'Vehículo detenido', 243.925]);
  // El tipo de gestión puede venir dentro de la causa detallada: no debe tomarse como corte
  const [d] = parseIncidents(rec({ cause: 'roadOrCarriagewayOrLaneManagement', det: '<sit:roadOrCarriagewayOrLaneManagementType>roadClosed</sit:roadOrCarriagewayOrLaneManagementType>', loc: one, manage: 'laneClosures' }), NOW);
  assert.deepEqual([d.kind, d.label], ['lane', 'Carril cortado']);
  assert.equal(parseIncidents(rec({ cause: 'accident', loc: one, end: '2026-12-16T09:00:00+01:00' }), NOW).length, 0);
  assert.equal(parseIncidents(rec({ cause: 'roadMaintenance', loc: one, start: '2027-01-10T09:00:00+01:00' }), NOW).length, 0);
  assert.equal(parseIncidents(rec({ cause: 'roadMaintenance', loc: one, manage: 'roadClosed', extra: '<com:grossWeightCharacteristic/>' }), NOW).length, 0);
});

test('Cataluña v1', () => {
  const xml = `<_0:situation id="GUID-1"><_0:situationRecord xsi:type="_0:MaintenanceWorks" id="GUID-1-1"><_0:validity><_0:validityTimeSpecification><_0:overallStartTime>2024-02-01T12:21:38+01:00</_0:overallStartTime></_0:validityTimeSpecification></_0:validity><_0:groupOfLocations><_0:locationContainedInGroup xsi:type="_0:Linear"><_0:tpeglinearLocation><_0:to><_0:pointCoordinates><_0:latitude>42.16261</_0:latitude><_0:longitude>1.8857243</_0:longitude></_0:pointCoordinates></_0:to><_0:from><_0:pointCoordinates><_0:latitude>42.16</_0:latitude><_0:longitude>1.88</_0:longitude></_0:pointCoordinates></_0:from></_0:tpeglinearLocation><_0:roadNumber>BV-4023</_0:roadNumber><_0:directionRelative>both</_0:directionRelative><_0:referencePointDistance>0.0</_0:referencePointDistance><_0:referencePointDistance>1000.0</_0:referencePointDistance></_0:locationContainedInGroup></_0:groupOfLocations><_0:effectOnRoadLayout>carriagewayClosures</_0:effectOnRoadLayout><_0:roadMaintenanceType>roadworks</_0:roadMaintenanceType></_0:situationRecord></_0:situation>`;
  const [a] = parseIncidentsV1(xml, NOW);
  assert.deepEqual([a.kind, a.label, a.detail, a.road, a.km, a.kmTo], ['closed', 'Carretera cortada', 'Motivo: obras', 'BV-4023', 0, 1]);
  assert.deepEqual(a.at, [1.88, 42.16]);
});

test('radares: punto y tramo, con etiquetas anidadas del mismo nombre', async () => {
  const { radars, cameras } = await import('./feeds.mjs' as string);
  const l = parseRadars(radars([{ at: { lat: 41.6088, lng: -0.9156 }, to: { lat: 41.6192, lng: -0.9496 }, road: 'Z-40', km: 26.6, kmTo: 29.7, rel: 'positive' }], [{ at: { lat: 40.582123, lng: -3.085497 }, road: 'N-320', km: 264.11, rel: 'negative' }, { at: { lat: 40.6, lng: -3 }, road: 'N-320', km: 260, rel: 'both' }]));
  assert.equal(l.length, 3);
  assert.deepEqual([l[0].kind, l[0].at, l[0].to, l[0].road, l[0].km, l[0].kmTo, l[0].dir], ['tramo', [-0.9156, 41.6088], [-0.9496, 41.6192], 'Z-40', 26.6, 29.7, 'up']);
  assert.deepEqual([l[1].kind, l[1].at, l[1].km, l[1].dir], ['radar', [-3.085497, 40.582123], 264.11, 'down']);
  assert.equal(l[0].since, undefined, 'sin fecha de publicación no se inventa');
  // El fichero real de la DGT (comprobado el 22/12/2026) dice publicationTime 2025-12-18: la fecha viaja con cada radar
  const dated = parseRadars(radars([], [{ at: { lat: 40.6, lng: -3 }, road: 'N-320', km: 260, rel: 'both' }]).replace('<payloadPublication lang="es" xsi:type="_0:PredefinedLocationsPublication">', '<payloadPublication lang="es" xsi:type="_0:PredefinedLocationsPublication"><_0:publicationTime>2025-12-18T09:56:52.406+01:00</_0:publicationTime>'));
  assert.equal(dated[0].since, Date.parse('2025-12-18T09:56:52.406+01:00'));
  const c = parseCameras(cameras([{ road: 'A-62', at: { lat: 42.2624, lng: -3.9403, km: 25.3 } }]));
  assert.deepEqual(c, [{ id: '1', at: [-3.9403, 42.2624], road: 'A-62', km: 25.3, img: 'https://etraffic.dgt.es/camarasEtraffic/1.jpg' }]);
});

test('un fichero de varios megas se lee deprisa', async () => {
  const { incidents } = await import('./feeds.mjs' as string);
  const xml = incidents(Array.from({ length: 1500 }, (_, i) => ({ start: '2026-12-16T07:12:22+01:00', cause: 'accident', road: 'A-' + (i % 9), at: { lat: 40 + i / 1000, lng: -3 }, to: { lat: 40.01, lng: -3 } })));
  const t = performance.now();
  assert.equal(parseIncidents(xml, NOW).length, 1500);
  assert.ok(performance.now() - t < 900, `${performance.now() - t} ms para ${(xml.length / 1e6).toFixed(1)} MB`);
});

test('provincias', () => {
  assert.equal(provinceAt([-3.7038, 40.4168])?.name, 'Madrid');
  assert.equal(provinceAt([2.17, 41.39])?.id, '08');
  assert.equal(provinceAt([-16.25, 28.46])?.id, '38');
  assert.equal(provinceAt([-9.14, 38.72]), null);
  assert.equal(inSpain([2.35, 48.85]), false);
  assert.deepEqual(provincesAlong([[-3.7, 40.4], [-3.4, 40.5], [-3.16, 40.63]]).sort(), ['19', '28']);
});

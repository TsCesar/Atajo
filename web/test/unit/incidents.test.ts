/**
 * Incidencias de otros países y ciudades. Los registros son reales, recortados: se pidieron a cada servicio el
 * 23 de diciembre de 2026 (tools/sondas/trafico*.py).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIncidentsX } from '../../src/api/datex.ts';
import { autobahn, euskadi, finland, london, madrid } from '../../src/api/incidents.ts';

const at = (s: string) => Date.parse(s);

test('Euskadi: tipo, carretera y punto kilométrico; lo antiguo sin hora de fin no se da por vigente', () => {
  const j = { incidences: [
    { incidenceId: '389151', incidenceType: 'Seguridad vial', cause: 'Caída de objetos', startDate: '2026-12-23T13:26:07', incidenceLevel: 'Amarillo', road: 'AP-68', pkStart: '27.0', direction: 'ZARAGOZA', latitude: '43.03225', longitude: '-2.91325' },
    { incidenceId: '389146', incidenceType: 'Accidente', cause: 'Alcance', startDate: '2026-12-23T12:04:41', incidenceLevel: 'Amarillo', road: 'N-633', pkStart: '10.0', direction: 'AEROPUERTO DE LOIU', latitude: '43.28849', longitude: '-2.88083' },
    { incidenceId: '1', incidenceType: 'Accidente', cause: 'Alcance', startDate: '2026-12-22T09:00:00', road: 'N-1', pkStart: '422.0', latitude: '43.05', longitude: '-2.17' },
  ] };
  const l = euskadi(j, at('2026-12-23T14:00:00'));
  assert.deepEqual(l.map((x) => [x.kind, x.road, x.km]), [['object', 'AP-68', 27], ['accident', 'N-633', 10]]);
  assert.deepEqual(l[0].at, [-2.91325, 43.03225]);
  assert.equal(l[0].src, 'oficial');
});

const mad = (o: { ini: string; fin: string; text: string; obras?: string; acc?: string }) => `<Incidencia><id_incidencia>46098</id_incidencia><fh_inicio>${o.ini}.0000000</fh_inicio><fh_final>${o.fin}.0000000</fh_final><descripcion>${o.text}</descripcion><longitud>-3.71335083332451</longitud><latitud>40.4073154531495</latitud><es_obras>${o.obras ?? 'S'}</es_obras><es_accidente>${o.acc ?? 'N'}</es_accidente></Incidencia>`;
test('Madrid: un corte nocturno previsto solo cuenta como corte a sus horas', () => {
  const x = mad({ ini: '2026-12-20T22:00:00', fin: '2026-12-24T06:00:00', text: 'Túnel de Puerta de Toledo. Previsión de corte total del túnel en horario nocturno de 22:00 a 6:00 horas por trabajos de mantenimiento.' });
  const night = madrid(x, new Date(2026, 11, 23, 23, 30).getTime())[0], early = madrid(x, new Date(2026, 11, 23, 5, 0).getTime())[0], day = madrid(x, new Date(2026, 11, 23, 12, 0).getTime())[0];
  assert.equal(night.kind, 'closed');
  assert.equal(early.kind, 'closed');
  assert.equal(day.kind, 'works');
  assert.match(day.label, /de 22:00 a 6:00/);
  assert.equal(madrid(x, new Date(2026, 11, 25, 12, 0).getTime()).length, 0, 'acabada');
});
test('Madrid: carriles cortados no es la calle cortada', () => {
  const x = mad({ ini: '2024-08-20T08:04:50', fin: '2024-08-20T08:04:50', text: 'PASEO DE LAS DELICIAS DOS CARRILES IZQUIERDOS CORTADOS ENTRE LA CALLE VIZCAYA Y LA CALLE CANARIAS. MOTIVO: OBRAS DE METRO.' });
  assert.equal(madrid(x, at('2026-12-23T12:00:00'))[0].kind, 'works');
});

test('Alemania: avisos con su tramo; lo futuro y los ramales no se enseñan', () => {
  const w = { warning: [{ identifier: 'NLSB_2026_004046--vi', isBlocked: 'false', future: false, extent: '48.85794921213514,12.862279286491239,48.74193246285907,13.109802555399359', display_type: 'WARNING', subtitle: ' Nürnberg -> Passau', title: 'A3 | Offenberg - Schwanenkirchen', startTimestamp: '2026-12-15T10:20:00+01:00', coordinate: { lat: 48.85794921213514, long: 12.862279286491239 }, description: ['Beginn: 15.12.26 um 10:20 Uhr'] }] };
  const [a] = autobahn(w, 'A3', at('2026-12-23T12:00:00Z'));
  assert.equal(a.road, 'A3');
  assert.deepEqual(a.to, [13.109802555399359, 48.74193246285907]);
  const c = { closure: [
    { identifier: 'f', isBlocked: 'false', future: true, display_type: 'CLOSURE_ENTRY_EXIT', title: 'BW AK Gremberg', coordinate: { lat: 50.919, long: 7.078 }, description: [] },
    { identifier: 'r', isBlocked: 'false', future: false, display_type: 'CLOSURE_ENTRY_EXIT', title: 'AD Köln-Heumar', coordinate: { lat: 50.919, long: 7.078 }, description: [] },
    { identifier: 'k', isBlocked: 'true', future: false, display_type: 'CLOSURE', title: 'A3 | Köln', coordinate: { lat: 50.9, long: 7.07 }, description: ['Unfall'] },
  ] };
  assert.deepEqual(autobahn(c, 'A3', at('2026-12-23T12:00:00Z')).map((x) => [x.id, x.kind, x.label]), [['de:k', 'closed', 'Autopista cortada']]);
});

test('Finlandia: transbordador parado, carretera cortada y avisos acabados', () => {
  const f = (type: string, names: string[]) => ({ geometry: { type: 'Point', coordinates: [28.1, 61.5] }, properties: { situationId: `GUID-${type}-${names[0]}`, trafficAnnouncementType: type, announcements: [{ language: 'FI', features: names.map((name) => ({ name })), timeAndDuration: { startTime: '2026-12-23T10:46:00Z' }, locationDetails: { roadAddressLocation: { primaryPoint: { roadAddress: { road: 15176 }, roadName: 'Kietäväläntie' } } } }] } });
  const l = finland({ features: [f('GENERAL', ['Lauttaliikenne keskeytetään huoltotyön ajaksi']), f('ACCIDENT_REPORT', ['Tie on suljettu liikenteeltä']), f('ENDED', ['x'])] });
  assert.deepEqual(l.map((x) => x.kind), ['other', 'closed']);
});

test('Londres: solo lo activo, con obras y cortes', () => {
  const x = (o: object) => ({ id: 'TIMS-1', point: '[-0.174278,51.520091]', category: 'Works', status: 'Active Long Term', corridorIds: ['a40'], startDateTime: '2026-06-24T23:04:00Z', hasClosures: false, ...o });
  const l = london([x({}), x({ id: 'TIMS-2', hasClosures: true, status: 'Active' }), x({ id: 'TIMS-3', status: 'Scheduled' })]);
  assert.deepEqual(l.map((h) => [h.id, h.kind, h.road]), [['tfl:TIMS-1', 'works', 'A40'], ['tfl:TIMS-2', 'closed', 'A40']]);
});

const fr = (o: { type: string; body?: string; end?: string }) => `<d2LogicalModel><ns2:publicationCreator><ns2:country>fr</ns2:country></ns2:publicationCreator><ns2:situation id="S"><ns2:situationRecord xsi:type="ns2:${o.type}" id="261203-000393-1" version="8"><ns2:validity><ns2:validityStatus>definedByValidityTimeSpec</ns2:validityStatus><ns2:validityTimeSpecification><ns2:overallStartTime>2026-12-03T07:33:00.000+01:00</ns2:overallStartTime>${o.end ? `<ns2:overallEndTime>${o.end}</ns2:overallEndTime>` : ''}</ns2:validityTimeSpecification></ns2:validity>${o.body ?? ''}<ns2:groupOfLocations xsi:type="ns2:Point"><ns2:tpegPointLocation xsi:type="ns2:TpegSimplePoint"><ns2:point xsi:type="ns2:TpegNonJunctionPoint"><ns2:pointCoordinates><ns2:latitude>47.206913</ns2:latitude><ns2:longitude>6.1145916</ns2:longitude></ns2:pointCoordinates><ns2:name><ns2:descriptor><ns2:values><ns2:value lang="fr">N57</ns2:value></ns2:values></ns2:descriptor><ns2:tpegOtherPointDescriptorType>linkName</ns2:tpegOtherPointDescriptorType></ns2:name></ns2:point></ns2:tpegPointLocation></ns2:groupOfLocations></ns2:situationRecord></ns2:situation></d2LogicalModel>`;
test('Francia (DATEX II v2): accidente con su carretera; lo caducado no sale', () => {
  const now = at('2026-12-03T08:00:00+01:00');
  const [a] = parseIncidentsX(fr({ type: 'Accident', end: '2026-12-03T09:30:00.000+01:00' }), now);
  assert.deepEqual([a.id, a.kind, a.road], ['fr:261203-000393-1', 'accident', 'N57']);
  assert.deepEqual(a.at, [6.1145916, 47.206913]);
  assert.equal(parseIncidentsX(fr({ type: 'Accident', end: '2026-12-03T09:30:00.000+01:00' }), at('2026-12-23T12:00:00Z')).length, 0);
  const [c] = parseIncidentsX(fr({ type: 'RoadOrCarriagewayOrLaneManagement', body: '<ns2:roadOrCarriagewayOrLaneManagementType>roadClosed</ns2:roadOrCarriagewayOrLaneManagementType>' }), now);
  assert.deepEqual([c.kind, c.label], ['closed', 'Carretera cortada']);
  // Un límite variable o un panel no es una incidencia para quien conduce
  assert.equal(parseIncidentsX(fr({ type: 'SpeedManagement' }), now).length, 0);
});
test('Países Bajos (DATEX II v3): obras previstas para otro día no se dan por actuales', () => {
  const nl = '<mc:country>nl</mc:country><sit:situation id="NDW03_661227"><sit:situationRecord xsi:type="sit:MaintenanceWorks" id="NDW03_661227_afa12_MAN" version="2"><sit:validity><com:validityStatus>definedByValidityTimeSpec</com:validityStatus><com:validityTimeSpecification><com:overallStartTime>2027-01-14T06:00:00Z</com:overallStartTime><com:overallEndTime>2027-01-14T11:00:00Z</com:overallEndTime></com:validityTimeSpecification></sit:validity><sit:locationReference xsi:type="loc:PointLocation"><loc:pointByCoordinates><loc:pointCoordinates><loc:latitude>52.068157</loc:latitude><loc:longitude>4.365232</loc:longitude></loc:pointCoordinates></loc:pointByCoordinates></sit:locationReference></sit:situationRecord></sit:situation>';
  assert.equal(parseIncidentsX(nl, at('2026-12-23T12:00:00Z')).length, 0);
  assert.deepEqual(parseIncidentsX(nl, at('2027-01-14T08:00:00Z')).map((x) => [x.kind, x.label]), [['works', 'Obras']]);
});

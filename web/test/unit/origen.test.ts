/** Los datos se pueden servir desde otro sitio sin tocar el código ni volver a generar los catálogos. */
import assert from 'node:assert/strict';
import test from 'node:test';
import '../ayuda/inline.mjs';
const { dataUrl, fromOrigin, hosted, originNow, setOrigins } = await import('../../src/api/origin.ts');
const HOME = 'https://github.com/TsCesar/Atajo/releases/download/', CDN = 'https://datos.ejemplo.test/atajo/';

test('origen: sin decir nada, el del proyecto; con otro, los catálogos antiguos siguen valiendo', () => {
  assert.equal(dataUrl('mapas/mapas.json'), `${HOME}mapas/mapas.json`);
  setOrigins(['https://datos.ejemplo.test/atajo']);
  assert.equal(dataUrl('mapas/mapas.json'), `${CDN}mapas/mapas.json`);
  // La ficha de un país publicada hoy lleva escrita la dirección de GitHub
  assert.equal(hosted(`${HOME}mapas-europa/es-leon-261228.atz`), `${CDN}mapas-europa/es-leon-261228.atz`);
  assert.equal(hosted('https://otra.cosa.test/x'), 'https://otra.cosa.test/x', 'lo que no es nuestro no se toca');
  setOrigins(['http://inseguro.test/', 'nada']); assert.equal(originNow(), HOME, 'solo https');
});
test('origen: si uno no contesta se sigue con el siguiente, y se queda en él', async () => {
  setOrigins([CDN, HOME]); const asked: string[] = [];
  const get = async (u: string) => { asked.push(u); if (u.startsWith(CDN)) throw new Error('caído'); return 'ok'; };
  assert.equal(await fromOrigin(dataUrl('lugares/lugares.json'), get), 'ok'); assert.deepEqual(asked, [`${CDN}lugares/lugares.json`, `${HOME}lugares/lugares.json`]);
  asked.length = 0; assert.equal(await fromOrigin(dataUrl('mapas/mapas.json'), get), 'ok'); assert.deepEqual(asked, [`${HOME}mapas/mapas.json`], 'vuelve a preguntar al que está caído');
  setOrigins([CDN]); await assert.rejects(fromOrigin(dataUrl('x'), get), /caído/);
  // Cancelar no es que esté caído
  setOrigins([CDN, HOME]); asked.length = 0; await assert.rejects(fromOrigin(dataUrl('x'), get, () => true)); assert.equal(asked.length, 1); setOrigins([]);
});
test('origen: una descarga pide los ficheros al origen en uso, con la huella de siempre', async () => {
  setOrigins([CDN]); const { offer } = await import('../../src/offline/world.ts');
  const sha = 'a'.repeat(64), zone: any = { id: 'ad-andorra', n: 'Andorra', b: [1.4, 42.4, 1.8, 42.7], v: '2026-12-28', f: 'ad-andorra-261228.atz', files: { 'map.pmtiles': [0, 10, sha], 'routing.bin.gz': [10, 5, sha] }, c: {} };
  const o = await offer({ v: 2, cc: 'AD', n: 'Andorra', k: 'Europa', datos: '2026-12-28', t: 15, b: zone.b, base: `${HOME}mapas-europa/`, zonas: [zone] } as any, undefined, { places: false });
  assert.equal(o.entries[0].files['map.pmtiles'].url, `${CDN}mapas-europa/ad-andorra-261228.atz`); assert.equal(o.entries[0].files['map.pmtiles'].sha256, sha); setOrigins([]);
});

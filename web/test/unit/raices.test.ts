/** Los certificados raíz que lleva la aplicación para los Android de antes del 14 (tools/raices): sin ellos, el callejero oficial no contesta en un Android 13. */
import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';

const app = (f: string) => fs.readFileSync(new URL(`../../../android/app/src/main/${f}`, import.meta.url), 'utf8');

test('certificados raíz: los que faltan en los Android antiguos, en vigor, y ninguno que no sea una raíz', () => {
  const pem = app('res/raw/raices.pem'), l = pem.match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----\n/g) ?? [];
  assert.equal(l.join(''), pem, 'Android no lee un PEM con algo más que certificados');
  const c = l.map((x) => new X509Certificate(x)), next = Date.now() + 365 * 864e5;
  assert.ok(c.length >= 20 && c.length <= 40, `${c.length}`); assert.equal(new Set(c.map((x) => x.fingerprint256)).size, c.length);
  for (const x of c) { assert.ok(x.ca && x.issuer === x.subject && x.verify(x.publicKey), x.subject); assert.ok(Date.parse(x.validTo) > next, `caduca pronto: ${x.subject} ${x.validTo}`); }
  // Los que hacen falta hoy: el del IGN (en todos hasta el 13), los de Let's Encrypt (en el 7.0) y el de la Generalitat (hasta el 9)
  const has = (f: string) => c.some((x) => x.fingerprint256.replace(/:/g, '').toLowerCase() === f);
  for (const f of ['d95d0e8eda79525bf9beb11b14d2100d3294985f0c62d9fabd9cd999eccb7b1d', '96bcec06264976f37460779acf28c5a7cfe8a3c0aae11a8ffcee05c0bddf08c6', '69729b8e15a86efc177a57afb7171dfc64add28c2fca8cf1507e34453ccb1470', '2cabeafe37d06ca22aba7391c0033d25982952c453647349763a3ab5ad6ccf69']) assert.ok(has(f), f);
});
test('certificados raíz: se usan en los Android que los necesitan, y nunca los que añade el usuario ni conexiones sin cifrar', () => {
  assert.match(app('AndroidManifest.xml'), /android:networkSecurityConfig="@xml\/red"/);
  const src = (f: string) => [...app(f).replace(/<!--[\s\S]*?-->/g, '').matchAll(/<certificates src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(src('res/xml/red.xml'), ['system', '@raw/raices']); assert.deepEqual(src('res/xml-v34/red.xml'), ['system']);
  for (const f of ['res/xml/red.xml', 'res/xml-v34/red.xml']) { assert.match(app(f), /<base-config cleartextTrafficPermitted="false">/); assert.doesNotMatch(app(f), /cleartextTrafficPermitted="true"|debug-overrides/); }
});

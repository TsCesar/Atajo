/**
 * Informe de cobertura turística, escrito desde lo publicado: qué enseña «Qué ver cerca» en León frente a la lista oficial de
 * la ciudad, cuánto hay en destinos de varios países y qué parte del patrimonio y de los museos oficiales está.
 *
 *   node --experimental-strip-types tools/informes/turismo.ts <cobertura.json> > docs/informe-turismo.md
 *
 * Lee los paquetes de la Release o los que diga PACKS (un JSON con {"ES": "fichero.atl"}). La lista oficial solo se usa para comparar: ningún sitio
 * está puesto a mano.
 */
import fs from 'node:fs';
import { fileOf, keyOf } from '../../web/src/atlas/layered.ts';
import { AtlasFile, type ByteSource } from '../../web/src/atlas/reader.ts';
import { AtlasSet } from '../../web/src/atlas/set.ts';
import { dedupe, sightOf } from '../../web/src/explore/sights.ts';
import { SECTIONS } from '../../web/src/explore/sections.ts';
import { classify, type Sight } from '../../web/src/api/explore.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
void classify;

const BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/';
const pointer = (await (await fetch(BASE + 'lugares.json')).json()).paises as Record<string, { f: string; v: string; size: number; mas?: { f: string } }>;
const local = process.env.PACKS ? JSON.parse(fs.readFileSync(process.env.PACKS, 'utf8')) as Record<string, string> : {};
const disk = (f: string): ByteSource => { const fd = fs.openSync(f, 'r'); return { read: async (off, len) => { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } }; };
const net = (f: string): ByteSource => {
  return { read: async (off, len) => { for (let k = 0; ; k++) { const r = await fetch(BASE + f, { headers: { Range: `bytes=${off}-${off + len - 1}` } }).catch(() => null); if (r?.ok) return new Uint8Array(await r.arrayBuffer()); if (k > 4) throw new Error(`${f}: ${r?.status}`); await new Promise((ok) => setTimeout(ok, 1500 * (k + 1))); } } };
};
const files = new Map<string, AtlasFile>(), file = (cc: string) => files.get(cc) ?? files.set(cc, local[cc] ? new AtlasFile(disk(local[cc])) : fileOf(keyOf(pointer[cc].f, pointer[cc].mas?.f), net)).get(cc)!;
const es = (x: number, d = 0) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: true });
const pct = (a: number, b: number) => (b ? `${es((100 * a) / b)} %` : '—');

async function city(cc: string, at: LngLat, km = 0): Promise<{ name: string; l: Sight[] }> {
  const f = file(cc), set = new AtlasSet(async (c) => (c === cc ? { cc, file: f, ver: '' } : null)), m = await set.muniAt(at), raw: Sight[] = [];
  const box = km ? [at[0] - km / 70, at[1] - km / 111, at[0] + km / 70, at[1] + km / 111] : m!.box;
  for (const c of await f.cellsIn('turismo', box as never)) for (const p of await f.cells('turismo', [c.i])) if (km ? dist(at, p.at) < km * 1000 : p.muni === m!.id) { const s = sightOf(p, cc, ''); if (s) raw.push(s); }
  return { name: m?.name ?? '', l: dedupe(raw).sort((a, b) => b.importance - a.importance) };
}
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Página oficial de turismo de León (leon.es, monumentos y museos), consultada el 24/12/2026. [nombre, cómo puede llamarse]
const OFICIAL: [string, string][] = [
  ['Catedral', 'catedral'], ['San Isidoro', 'san isidoro'], ['San Marcos', 'san marcos'], ['Casa Botines', 'botines'], ['Casa de la Poridad', 'poridad'], ['Plaza Mayor y Consistorio Viejo', 'plaza mayor|consistorio'],
  ['Palacio de los Guzmanes', 'guzmanes'], ['Palacio del Conde Luna', 'conde luna|condes de luna'], ['Murallas', 'muralla'], ['Cripta de Puerta Obispo', 'puerta obispo'], ['Iglesia de San Marcelo', 'san marcelo'], ['Iglesia de Santa Ana', 'santa ana'],
  ['Casa Museo Sierra-Pambley', 'sierra.?pambley'], ['Centro del León Romano', 'romano'], ['Centro del Reino de León', 'reino de leon'], ['Fundación Vela Zanetti', 'vela zanetti'], ['Museo Diocesano y de Semana Santa', 'diocesano|semana santa'],
  ['MUSAC', 'musac|arte contemporaneo'], ['Museo de la Emigración Leonesa', 'emigracion'], ['Museo de León', 'museo de leon'], ['Museo Liceo Egipcio', 'egipcio'],
  ['Plaza del Grano', 'grano'], ['Seminario Mayor', 'seminario'], ['Palacio de Gaviria', 'gaviria'], ['Paseo de Papalaguinda', 'papalagu?inda'], ['Farmacia Merino', 'merino'],
];
const DEST: [string, string, LngLat, number][] = [
  ['León', 'ES', [-5.5667, 42.5994], 0], ['Astorga', 'ES', [-6.0564, 42.4579], 0], ['Ponferrada', 'ES', [-6.5906, 42.5466], 0], ['Madrid', 'ES', [-3.7038, 40.4168], 0], ['Granada', 'ES', [-3.5986, 37.1773], 0], ['Santiago de Compostela', 'ES', [-8.5449, 42.8805], 0],
  ['Oporto', 'PT', [-8.6109, 41.1466], 0], ['París', 'FR', [2.3488, 48.8534], 0], ['Carcasona', 'FR', [2.3533, 43.2122], 0], ['Roma', 'IT', [12.4922, 41.8902], 6], ['Matera', 'IT', [16.6043, 40.6664], 0], ['Berlín', 'DE', [13.3777, 52.5163], 8],
  ['Edimburgo', 'GB', [-3.1883, 55.9533], 6], ['Praga', 'CZ', [14.4212, 50.0874], 5], ['Ámsterdam', 'NL', [4.8952, 52.3702], 5], ['Atenas', 'GR', [23.7257, 37.9715], 5], ['Estambul', 'TR', [28.9784, 41.0082], 6], ['Kioto', 'JP', [135.7681, 35.0116], 8], ['Marrakech', 'MA', [-7.9891, 31.6295], 4], ['Cuzco', 'PE', [-71.9785, -13.5164], 5],
];
const out: string[] = [], P = (s = '') => out.push(s);
const cob = process.argv[2] && fs.existsSync(process.argv[2]) ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : { registros: [] };
const leon = await city('ES', DEST[0][2]), around = await city('ES', DEST[0][2], 25);
const found = OFICIAL.map(([n, re]) => { const i = leon.l.findIndex((s) => new RegExp(re).test(fold(`${s.name} ${(s as { alt?: string }).alt ?? ''} ${s.tags?.alt_name ?? ''}`))); return { n, i, s: leon.l[i] }; });
P('# Cobertura turística de Atajo Explore\n');
P(`Informe generado el ${new Date().toLocaleDateString('es-ES')} con \`tools/informes/turismo.ts\` desde los datos publicados. Ningún sitio está puesto a mano: todo sale de\nOpenStreetMap, Wikidata, Overture y los registros oficiales, con las mismas reglas para cualquier ciudad.\n`);
P('## 1. León\n');
P(`**${leon.l.length} sitios en el municipio** y ${around.l.length} a menos de 25 km. La RC2 enseñaba unos pocos, sacados de Wikipedia.\n`);
P('| | |\n| --- | ---: |');
for (const [t, f] of [['Con foto', (s: Sight) => !!s.image], ['Con descripción o artículo', (s: Sight) => !!(s.description || s.summary || s.url)], ['Con horario', (s: Sight) => !!s.hours], ['Con precio o entrada libre confirmada', (s: Sight) => s.price !== undefined && s.price !== null || !!s.fee], ['Protegidos (BIC, Patrimonio Mundial…)', (s: Sight) => !!s.heritage]] as [string, (s: Sight) => boolean][]) P(`| ${t} | ${leon.l.filter(f).length} (${pct(leon.l.filter(f).length, leon.l.length)}) |`);
P('\n**Los veinte primeros**, tal como los ordena la app:\n');
P(leon.l.slice(0, 20).map((s, i) => `${i + 1}. ${s.name}`).join(' · ') + '.\n');
P('### Contraste con la lista oficial\n');
P(`La [página oficial de turismo de León](https://leon.es/en/what-to-see/monuments/) y sus [museos](https://leon.es/en/museums/), más la\nguía de la [Junta](https://www.turismocastillayleon.com), nombran estos ${OFICIAL.length} sitios. Están **${found.filter((x) => x.s).length}**.\n`);
P('| Lista oficial | En Atajo | Puesto |\n| --- | --- | ---: |');
for (const x of found) P(`| ${x.n} | ${x.s ? x.s.name : '**No sale**'} | ${x.s ? x.i + 1 : '—'} |`);
// Por qué faltan, mirado a mano el 25/12/2026. Si algún día faltan otros, no se dice nada
if (found.filter((x) => !x.s).map((x) => x.n).join() === 'Casa de la Poridad,Paseo de Papalaguinda,Farmacia Merino')
  P('\nLa Casa de la Poridad y la Farmacia Merino no están en ninguna fuente abierta. El paseo de Papalaguinda está como un parque más, sin nada\nque diga que merece la visita: sale al buscarlo, pero no en la guía.');
P('\nPor secciones en la app:\n');
P('| Sección | León | Qué recoge |\n| --- | ---: | --- |');
for (const s of SECTIONS) { const n = s.pick(leon.l).length; if (n) P(`| ${s.label} | ${n} | ${s.about} |`); }
P('\n## 2. Otros destinos\n');
P('| Destino | Sitios | Con foto | Con texto | Con horario | Los primeros |\n| --- | ---: | ---: | ---: | ---: | --- |');
for (const [n, cc, at, km] of DEST) {
  if (!pointer[cc]) { P(`| ${n} | — | — | — | — | País sin paquete publicado |`); continue; }
  const { l } = n === 'León' ? leon : await city(cc, at, km), c = (f: (s: Sight) => boolean) => pct(l.filter(f).length, l.length);
  P(`| ${n}${km ? ` (${km} km)` : ''} | ${es(l.length)} | ${c((s) => !!s.image)} | ${c((s) => !!(s.description || s.summary || s.url))} | ${c((s) => !!s.hours)} | ${l.slice(0, 5).map((s) => s.name.replace(/\|/g, '/')).join(', ')} |`);
  console.error(n, l.length);
}
P('\nDonde pone kilómetros, el recuento es de un círculo; en el resto, del municipio.\n');
const tour = cob.registros.filter((g: { en_la_guia?: number }) => g.en_la_guia !== undefined);
if (tour.length) {
  P('## 3. Frente a registros oficiales\n');
  P('Cuántos sitios de cada registro se encuentran por su nombre cerca de su posición y cuántos salen en la guía. Un nombre escrito de otra\nforma cuenta como que falta.\n');
  P('| Registro | Ámbito | Sitios | Están | Salen en la guía | Con foto | Con texto |\n| --- | --- | ---: | ---: | ---: | ---: | ---: |');
  for (const g of tour) P(`| ${g.registro} | ${g.pais} | ${es(g.comprobados)} | **${es(g.porcentaje, 1)} %** | ${es(g.porcentaje_guia, 1)} % | ${es(g.con_foto ?? 0)} % | ${es(g.con_texto ?? 0)} % |`);
  P();
  for (const g of tour) if (g.faltan?.length) P(`**No se encuentran**, ejemplos de ${g.registro}: ${g.faltan.slice(0, 10).join('; ')}.\n`);
}
P('## 4. Qué trae cada ficha\n');
P(`| Dato | De dónde sale | Si no se sabe |
| --- | --- | --- |
| Fotos | Wikimedia Commons, con autor y licencia | Sin foto: nunca una de otro sitio |
| Historia y curiosidades | Wikipedia y Wikidata, citadas | Solo los datos del registro |
| Por qué visitarlo | Protección oficial, año, estilo, arquitecto o visitantes | No se escribe nada |
| Horario | OpenStreetMap y registros | «No sabemos el horario» |
| Precio | Solo si consta. «Gratis», solo si está confirmado | «Precio sin confirmar» |
| Duración | Estimación por tipo de sitio y tamaño, y se dice | — |
| Accesibilidad | OpenStreetMap y registros | No consta |
| Aparcamiento y transporte | Los más cercanos, de Live Places | — |
| Web y teléfono | OpenStreetMap y registros | — |
| Valoraciones | Ninguna: no hay fuente autorizada gratuita | — |
`);
P('## 5. Lo que falta\n');
P(`1. **Eventos y agenda**: no hay una fuente abierta común. Hay agenda en Castilla y León, Cataluña, Euskadi, Madrid y Francia, de
   sus portales de datos; en el resto no sale, y la app no lo rellena con nada.
2. **Precios**: pocos sitios los publican en datos abiertos.
3. **Barrios con encanto y rutas**: están los que tienen nombre y ficha propia; el ambiente de una zona no es un dato.
4. **Lo conocido, a medias en 141 países y territorios**, entre ellos Países Bajos, Turquía, India, Estados Unidos, Brasil, Canadá o
   Suecia: allí solo tienen foto, texto y fama los sitios más conocidos del mundo. La consulta completa a Wikidata tarda horas, el servicio
   la limita, y se va completando con la tarea mensual ([lista](informe-live-places.md)).
5. **Fotos de sitios menores**: Commons tiene lo que alguien ha subido.`);
// La tabla la pone mundo_tabla.py, con lo que ha leído mundo.ts de todos los países
P('\n## 6. Todos los países publicados\n\n<!-- mundo -->\n<!-- /mundo -->');
console.log(out.join('\n'));

// Rutas de las pruebas, configurables por variables de entorno para que funcionen en cualquier máquina.
//   ATAJO_TESTDATA  carpeta con roads.json, pois.json y tiles/ (se genera con test/data/build.py)
//   CHROME_PATH     Chrome o Chromium para las pruebas de extremo a extremo
//   ATAJO_SIM       carpeta compilada del Android simulado (android/simulator/build.sh)
import fs from 'node:fs';
import path from 'node:path';
const here = import.meta.dirname;
export const WEB = path.resolve(here, '..');
export const ANDROID = path.resolve(WEB, '../android');
export const DATA = process.env.ATAJO_TESTDATA ?? path.join(here, 'data');
export const CHROME = process.env.CHROME_PATH ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((f) => fs.existsSync(f));
export const SIM = process.env.ATAJO_SIM ?? path.join(ANDROID, 'simulator/build');
/** Las pruebas que necesitan datos generados se saltan con un aviso claro si faltan. */
export function needData() {
  if (fs.existsSync(path.join(DATA, 'roads.json'))) return true;
  console.log(`Faltan los datos de prueba en ${DATA}. Genéralos con: python3 web/test/data/build.py <extracto.osm.pbf> (ver web/test/data/README.md)`);
  return false;
}

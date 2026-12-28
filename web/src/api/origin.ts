/**
 * De dónde se bajan los datos publicados (mapas, lugares, restricciones, zonas): la única pieza que sabe en qué servicio están.
 *
 * Todo lo demás los nombra por su sitio lógico, «lugares/lugares.json» o «mapas/mapas.json». Las direcciones se fijan al compilar
 * (ATAJO_DATOS, separadas por comas y por orden de preferencia; sin decir nada, las Releases del proyecto). Para pasar a otra
 * distribución basta con copiar allí las carpetas y poner su dirección delante: los catálogos ya publicados llevan escrita la dirección
 * con la que se generaron, y aquí se cambia por la del origen en uso, así que no hay que volver a generar nada.
 *
 * Si el origen en uso no contesta y hay otro, se sigue con el siguiente. Solo son datos: nada de lo que llega por aquí se ejecuta, y cada
 * fichero que se instala se comprueba con la huella SHA-256 de su catálogo.
 */
const HOME = 'https://github.com/TsCesar/Atajo/releases/download/';
const given = typeof __DATOS__ === 'string' ? __DATOS__ : '';
/** Orígenes de fuera de una compilación (pruebas). */
const clean = (l: string[]) => l.map((x) => x.trim()).filter((x) => /^https:\/\/[^\s]+$/.test(x)).map((x) => (x.endsWith('/') ? x : `${x}/`));
let origins = clean(given.split(',')), at = 0;
if (!origins.length) origins = [HOME];
export const setOrigins = (l: string[]) => { origins = clean(l); if (!origins.length) origins = [HOME]; at = 0; };
export const originNow = () => origins[at];

/** Dirección de un fichero publicado: «mapas/mapas.json» → dirección completa en el origen en uso. */
export const dataUrl = (path: string) => origins[at] + path;
/** La misma dirección en el origen en uso, venga de este, de otro o de la que llevan escrita los catálogos antiguos. */
export function hosted(url: string): string {
  for (const o of [HOME, ...origins]) if (url.startsWith(o)) return origins[at] + url.slice(o.length);
  return url;
}
/** Ese origen no contesta: si era el que se estaba usando y hay otro, se cambia. Devuelve si merece la pena repetir. */
export function originFailed(url: string): boolean {
  if (origins.length < 2 || !url.startsWith(origins[at])) return origins.length > 1;
  at = (at + 1) % origins.length;
  return true;
}
/** Hace algo con la dirección de un fichero y, si el origen no contesta, lo repite con los demás. */
export async function fromOrigin<T>(url: string, run: (u: string) => Promise<T>, aborted: () => boolean = () => false): Promise<T> {
  for (let n = 0; ; n++) {
    const u = hosted(url);
    try { return await run(u); } catch (e) { if (aborted() || n >= origins.length - 1 || !originFailed(u)) throw e; }
  }
}

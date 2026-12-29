import { HttpError } from '../api/http.ts';

/**
 * Un trozo de un fichero descargado en el teléfono. Va en la dirección («?trozo=0-99») y no en la cabecera Range: el WebView de Android
 * aplica esa cabecera por su cuenta a lo que le entrega la aplicación, y a un trozo ya cortado le vuelve a quitar el principio o lo rechaza.
 * Así, los mapas y los lugares descargados se leían bien en las pruebas y en un teléfono de verdad salían en blanco.
 */
export async function slice(url: string, off: number, len: number, signal?: AbortSignal): Promise<Uint8Array> {
  const r = await fetch(`${url}?trozo=${off}-${off + len - 1}`, { signal });
  if (!r.ok) throw new HttpError('http', r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  // Un servidor que no lo entienda da el fichero entero
  return b.length > len ? b.slice(off, off + len) : b;
}

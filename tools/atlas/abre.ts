/** Abre un paquete de lugares del disco y, si lo hay, lo que ha cambiado desde que se generó («mas»). */
import fs from 'node:fs';
import type { AtlasPlace } from '../../web/src/atlas/format.ts';
import { LayeredFile } from '../../web/src/atlas/layered.ts';
import { AtlasFile, type ByteSource } from '../../web/src/atlas/reader.ts';

export const fuente = (f: string): ByteSource => { const fd = fs.openSync(f, 'r'); return { read: async (off, len) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } }; };
export const abre = (f: string, mas = ''): AtlasFile => (mas ? new LayeredFile(fuente(f), fuente(mas)) : new AtlasFile(fuente(f)));
/** Sitio que ya no vale en el paquete grande: está en el pequeño, cambiado, o ha desaparecido. */
export const enBlanco = (p: AtlasPlace) => p.name === '' && p.state === 'cerrado';

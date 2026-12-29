/**
 * Puente con la parte nativa de Android (ver android/app/src/main/java/app/atajo/Bridge.java).
 * En un navegador normal `host` es null y cada función tiene su alternativa web, así que la
 * app entera se puede desarrollar y probar en Chrome.
 */
export interface NativeHost {
  info(): string;
  /** hora con la que van fechadas las posiciones; no salta con la del teléfono (RC5) */
  clock?(): number;
  ready(): void;
  /** la interfaz ya se ve: la animación de entrada se recoge en ese punto de la pantalla (píxeles físicos) */
  opened?(x: number, y: number): void;
  /** cuánto movimiento quiere la persona, para la próxima vez que se abra */
  motion?(level: string): void;
  /** idioma elegido y los del teléfono: «fr|es-ES,en-GB»; lo lee arranque.js (RC5) */
  locale?(): string;
  /** elige el idioma de la aplicación ('' = el del teléfono) */
  language?(tag: string): void;
  /** en qué idioma habla la página: el de la voz, el dictado y lo que se pide a los servidores; responde con el evento 'voicelang' (¿hay voz?) */
  speaks?(tag: string): void;
  requestLocation(): void;
  location(mode: string): void;
  compass(on: boolean): void;
  speak(text: string, flush: boolean, chime: string): void;
  hush(): void;
  voices(): string;
  setVoice(name: string, rate: number): void;
  navStart(json: string): void;
  navUpdate(json: string): void;
  navStop(): void;
  screenOn(on: boolean): void;
  bars(darkIcons: boolean): void;
  http(id: number, method: string, url: string, headers: string, body: string | null, timeout: number): void;
  httpCancel(id: number): void;
  share(title: string, text: string): void;
  dial(num: string): void;
  open(url: string): void;
  dictate(prompt: string): void;
  vibrate(ms: number): void;
  background(): void;
  /** ¿cerraría algo el gesto «atrás»? Si no, lo hace el sistema, con su animación (RC4) */
  backable?(something: boolean): void;
  /** abre ajustes del sistema: 'battery' | 'location' | 'tts' | 'notifications' | 'app' (2.0) */
  settings?(which: string): void;
  /** guarda texto en un fichero que elige el usuario (2.0); responde con el evento 'saved' */
  saveFile?(name: string, mime: string, text: string): void;
  /** abre un fichero que elige el usuario (2.0); responde con el evento 'opened' */
  openFile?(): void;
  /** regiones sin conexión instaladas (RC1): JSON con sus region.json y `disk` (bytes) */
  regions?(): string;
  /** borra una región instalada; avisa con el evento 'regions' */
  regionDelete?(id: string): boolean;
  /** comprueba los ficheros de una región (RC4); responde con el evento 'regioncheck' {id, bad: [ficheros dañados]} */
  regionCheck?(id: string): void;
  /** espacio de almacenamiento: JSON {free, total, regions, cache} en bytes */
  storage?(): string;
  /** vacía lo que la página guarda de paso: fotos y consultas (RC4) */
  clearCache?(): void;
  /** descarga (o reanuda) una región: JSON {id, name, manifest, files: [{url, name, size, sha256}], wifiOnly} */
  download?(json: string): void;
  downloadPause?(id: string): void;
  downloadCancel?(id: string): void;
  /** descargas en curso: JSON [{id, name, state, done, total, speed, eta, error}]; cambios con el evento 'download' */
  downloads?(): string;
}

type Win = { AtajoNative?: NativeHost; __atajo?: (ev: string, data: unknown) => void };
const win = (typeof window === 'undefined' ? {} : window) as unknown as Win;

export const host: NativeHost | null = win.AtajoNative ?? null;

type Handler = (data: any) => void;
const handlers = new Map<string, Set<Handler>>();

export function on(ev: string, fn: Handler): () => void {
  let s = handlers.get(ev);
  if (!s) handlers.set(ev, (s = new Set()));
  s.add(fn);
  return () => s!.delete(fn);
}

export function emit(ev: string, data: unknown) {
  for (const fn of handlers.get(ev) ?? []) {
    try {
      fn(data);
    } catch (e) {
      console.error('[nativo]', ev, e);
    }
  }
}

win.__atajo = emit;

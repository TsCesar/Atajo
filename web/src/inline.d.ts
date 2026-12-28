/** Código de un worker empaquetado como texto (ver build.mjs). */
declare module 'inline:*' {
  const code: string;
  export default code;
}
declare const __DEV__: boolean;
/** compilación para equipos sin WebGL 2 (MapLibre 5) */
declare const __GL1__: boolean;
/** versión de package.json, «2.0.0-RC3» */
declare const __VERSION__: string;
/** orígenes de los datos (ATAJO_DATOS); vacío = los del proyecto */
declare const __DATOS__: string;
declare module '*.css';

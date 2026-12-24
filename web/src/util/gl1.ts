/** Compilación para equipos sin WebGL 2, con MapLibre 5 (build.mjs). En las pruebas de Node no existe la constante. */
export const GL1 = typeof __GL1__ !== 'undefined' && __GL1__;

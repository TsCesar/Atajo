/** Hace algo cuando ya se ha pintado lo que hay en pantalla. Si la ventana no se ve y no se pinta nada, enseguida de todos modos. */
export function afterPaint(fn: () => void) {
  let done = false;
  const go = () => { if (!done) { done = true; fn(); } };
  requestAnimationFrame(() => setTimeout(go));
  setTimeout(go, 150);
}

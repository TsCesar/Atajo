// Elige el idioma y carga sus textos y, detrás, la app. En un equipo sin WebGL 2, la compilación con el motor de mapa anterior (lo apunta main.tsx
// al comprobarlo). build.mjs pone aquí la lista de idiomas que hay.
(function () {
  var HAY = [/*idiomas*/'es'], RTL = /^(ar|he|fa|ur|ps|ckb|sd|ug|yi|dv)\b|-XB$/;
  // Los códigos antiguos que todavía da Android y las variantes que comparten textos
  var IGUAL = { iw: 'he', 'in': 'id', ji: 'yi', no: 'nb', nn: 'nb', tl: 'fil', mo: 'ro', sh: 'hr', 'zh-tw': 'zh-Hant', 'zh-hk': 'zh-Hant', 'zh-mo': 'zh-Hant', 'zh-hant-tw': 'zh-Hant', 'zh-hant-hk': 'zh-Hant', zh: 'zh-Hans' };
  // Sin sus textos, el idioma que casi seguro se entiende antes que el inglés
  var CERCA = { ast: 'es', an: 'es', ext: 'es', eu: 'es', ca: 'es', gl: 'es', qu: 'es', gn: 'es', ay: 'es', nah: 'es', yua: 'es', oc: 'fr', br: 'fr', co: 'fr', wa: 'fr', ln: 'fr', wo: 'fr', bm: 'fr', mg: 'fr', ht: 'fr', lb: 'de', gsw: 'de', nds: 'de', hsb: 'de', dsb: 'de', bar: 'de', rm: 'de', fur: 'it', sc: 'it', scn: 'it', vec: 'it', lmo: 'it', nap: 'it', pms: 'it', mwl: 'pt', fy: 'nl', li: 'nl', csb: 'pl', szl: 'pl' };
  function hay(t) { t = String(t).toLowerCase(); for (var i = 0; i < HAY.length; i++) if (HAY[i].toLowerCase() === t) return HAY[i]; return null; }
  /** «pt-BR» → pt-BR si está; si no, pt. «zh-TW» → chino tradicional. */
  function de(t) {
    var p = String(t || '').replace(/_/g, '-').split('-');
    for (var n = p.length; n > 0; n--) { var x = p.slice(0, n).join('-'), y = hay(x) || (IGUAL[x.toLowerCase()] && hay(IGUAL[x.toLowerCase()])); if (y) return y; }
    return null;
  }
  // Lo elegido en Ajustes y los idiomas del teléfono, por orden. En Android los dice la parte nativa («fr|es-ES,en-GB»): desde Android 13 el idioma de
  // cada aplicación se puede cambiar también en los ajustes del sistema
  function pide() {
    var q = null, uno = 'auto';
    try { var N = self.AtajoNative; q = N && N.locale ? String(N.locale()).split('|') : null; } catch (e) { /* sin parte nativa */ }
    if (q) uno = q[0] || 'auto'; else try { uno = localStorage.getItem('idioma') || 'auto'; } catch (e) { /* sin almacenamiento: lo del teléfono */ }
    var suyos = q && q[1] ? q[1].split(',') : navigator.languages && navigator.languages.length ? [].slice.call(navigator.languages) : [navigator.language || 'es'];
    return uno !== 'auto' ? [uno].concat(suyos) : suyos;
  }
  function elige(p) {
    for (var i = 0; i < p.length; i++) { var y = de(p[i]); if (y) return y; }
    return hay(CERCA[String(p[0] || '').toLowerCase().split('-')[0]] || 'en') || hay('en') || 'es';
  }
  var old = false, p = pide(), l = elige(p);
  try { old = localStorage.getItem('motor') === 'gl1'; } catch (e) { /* sin almacenamiento: el motor normal */ }
  self.__idiomas = p;
  // El que tocaría ahora mismo: si el teléfono cambia de idioma con la aplicación abierta (state/language.ts)
  self.__elige = function () { return elige(pide()); };
  document.documentElement.lang = l;
  document.documentElement.dir = RTL.test(l) ? 'rtl' : 'ltr';
  // La misma hoja de estilos, del revés
  if (RTL.test(l)) document.querySelector('link[rel=stylesheet]').href = 'app.rtl.css';
  function pon(src) { var s = document.createElement('script'); s.src = src; document.body.appendChild(s); return s; }
  function app() { pon(old ? 'app-gl1.js' : 'app.js'); }
  // app.js ya se está leyendo (preload en index.html). Si faltaran los textos (un fichero dañado), los de origen
  var t = pon('i18n/' + l + '.js');
  t.onload = app;
  t.onerror = function () { if (l === 'es') return app(); var e = pon('i18n/es.js'); e.onload = e.onerror = app; };
})();

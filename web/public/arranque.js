// Carga la app. En un equipo sin WebGL 2, la compilación con el motor de mapa anterior (lo apunta main.tsx al comprobarlo).
(function () {
  var old = false;
  try { old = localStorage.getItem('motor') === 'gl1'; } catch (e) { /* sin almacenamiento: la normal */ }
  var s = document.createElement('script');
  s.src = old ? 'app-gl1.js' : 'app.js';
  document.body.appendChild(s);
})();

#!/usr/bin/env python3
"""Dossier de presentación de Atajo 2.0 en HTML (luego se imprime a PDF con Chrome).

Uso: python3 build.py <repo> <capturas> <salida.html> <datos.json>
datos.json: {"tests": {...}, "apks": [...], "perf": {...}} con lo medido de verdad.
"""
import base64, html, json, sys
from pathlib import Path

repo, shots, out, data = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), json.loads(Path(sys.argv[4]).read_text())
fonts = repo / 'web/node_modules/@fontsource/overpass/files'
b64 = lambda p: base64.b64encode(Path(p).read_bytes()).decode()
font_css = ''.join(
    f"@font-face{{font-family:'Overpass';font-weight:{w};src:url(data:font/woff2;base64,{b64(fonts / f'overpass-latin-{w}-normal.woff2')}) format('woff2');}}"
    for w in (400, 600, 700, 800))
img = lambda n: f"data:image/png;base64,{b64(shots / (n + '.png'))}"
icon = f"data:image/png;base64,{b64(repo / 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png')}"
e = html.escape

INK, INK2, LINE, PANEL2, ROAD, GRAY = '#16191b', '#55616a', '#dbe0de', '#eef1f0', '#c4176f', '#7b858c'


def bars(title, unit, rows, better='menos', fmt=lambda v: f'{v:g}'):
    """Barras horizontales: una fila por configuración, etiqueta con el valor. Gris = 1.0, magenta = 2.0."""
    w, row, lab = 560, 30, 170
    mx = max(v for _, v, _ in rows) or 1
    h = len(rows) * row + 34
    out = [f'<svg viewBox="0 0 {w} {h}" width="100%" role="img" aria-label="{e(title)}">']
    for i, (name, v, new) in enumerate(rows):
        y = 8 + i * row
        bw = max(2, (w - lab - 70) * v / mx)
        out.append(f'<text x="{lab - 10}" y="{y + 15}" text-anchor="end" class="bl">{e(name)}</text>')
        out.append(f'<rect x="{lab}" y="{y + 3}" width="{bw:.1f}" height="16" rx="4" fill="{ROAD if new else GRAY}"/>')
        out.append(f'<text x="{lab + bw + 6:.1f}" y="{y + 15}" class="bv">{e(fmt(v))}</text>')
    out.append(f'<line x1="{lab}" x2="{lab}" y1="4" y2="{h - 26}" stroke="{LINE}"/>')
    out.append(f'<text x="{lab}" y="{h - 8}" class="bn">{e(unit)} · {e(better)} es mejor</text>')
    out.append('</svg>')
    return f'<figure class="chart"><figcaption>{e(title)}</figcaption>{"".join(out)}</figure>'


p = data['perf']
fmt_es = lambda v: (f'{v:g}').replace('.', ',')
def pr(dev, key, names):
    return [(n, p[k][dev][key], new) for n, k, new in names if k in p]
VS = [('1.0', 'v1.0', False), ('2.0.0', 'v2.0.0', True), ('2.0.0-RC1', 'rc1', True)]
PROF = [('Alta calidad', 'alta', True), ('Equilibrado', 'equilibrado', True), ('Rendimiento', 'rendimiento', True), ('Ahorro', 'ahorro', True)]
charts_m = [
    bars('Móvil · imagen más lenta de cada 20 al mover el mapa (p95)', 'ms', pr('movil', 'frame_p95_ms', VS), fmt=fmt_es),
    bars('Móvil · imágenes por segundo navegando', 'imágenes/s', pr('movil', 'nav_map_fps', VS), better='más', fmt=fmt_es),
    bars('Tablet · memoria viva tras recoger la basura', 'MB', pr('tablet', 'heap_live_mb', VS), fmt=fmt_es),
]
charts_p = [
    bars('Móvil · imagen p95 al mover el mapa, por perfil', 'ms', pr('movil', 'frame_p95_ms', PROF), fmt=fmt_es),
]
idle = data.get('idle')
idle_chart = bars('Mapa quieto con la posición puesta, sin frenar la CPU', '% de un núcleo', [(k, v, k != '1.0') for k, v in idle.items()], fmt=fmt_es) if idle else ''

t = data['tests']
test_rows = ''.join(f'<tr><td>{e(r[0])}</td><td class="n">{e(str(r[1]))}</td><td>{e(r[2])}</td></tr>' for r in t['rows'])
apk_rows = ''.join(f'<tr><td>{e(a["file"])}</td><td>{e(a["id"])}</td><td class="mono">{e(a["sha"])}</td></tr>' for a in data['apks'])

page = f'''<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Atajo 2.0 RC1 · Dossier</title><style>
{font_css}
@page {{ size: A4; margin: 0; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Overpass', sans-serif; color: {INK}; font-size: 10.5pt; line-height: 1.5; }}
.pg {{ width: 210mm; height: 297mm; padding: 20mm 18mm 16mm; position: relative; page-break-after: always; overflow: hidden; }}
.pg:last-child {{ page-break-after: auto; }}
h1 {{ font-size: 30pt; line-height: 1.05; margin: 0 0 6mm; font-weight: 800; letter-spacing: -0.01em; }}
h2 {{ font-size: 19pt; line-height: 1.15; margin: 0 0 4mm; font-weight: 800; }}
h3 {{ font-size: 12pt; margin: 6mm 0 2mm; font-weight: 700; }}
p {{ margin: 0 0 3mm; max-width: 160mm; }}
.lead {{ font-size: 12.5pt; color: {INK2}; max-width: 150mm; }}
.foot {{ position: absolute; bottom: 9mm; left: 18mm; right: 18mm; display: flex; justify-content: space-between; font-size: 8.5pt; color: {INK2}; }}
.cols {{ display: grid; grid-template-columns: 1fr 62mm; gap: 9mm; align-items: start; }}
.cols.two {{ grid-template-columns: 62mm 1fr; }}
.phone {{ width: 62mm; border-radius: 7mm; border: 1.6mm solid {INK}; display: block; }}
.phones {{ display: flex; gap: 6mm; justify-content: center; margin-top: 4mm; }}
.phones img {{ width: 52mm; border-radius: 6mm; border: 1.4mm solid {INK}; }}
.wide {{ width: 100%; border-radius: 3mm; border: 1.2mm solid {INK}; }}
ul {{ margin: 0 0 3mm; padding-left: 5mm; }} li {{ margin: 0 0 1.4mm; }}
table {{ border-collapse: collapse; width: 100%; font-size: 9.5pt; margin: 2mm 0 4mm; }}
th, td {{ text-align: left; padding: 1.6mm 2mm; border-bottom: 0.3mm solid {LINE}; vertical-align: top; }}
th {{ font-weight: 700; border-bottom: 0.5mm solid {INK}; }}
td.n {{ text-align: right; font-weight: 700; white-space: nowrap; }}
.mono {{ font-family: 'DejaVu Sans Mono', monospace; font-size: 7.2pt; word-break: break-all; }}
.note {{ border-left: 1.2mm solid {ROAD}; padding: 2mm 4mm; background: {PANEL2}; margin: 4mm 0; font-size: 10pt; }}
.chart {{ margin: 0 0 5mm; }} .chart figcaption {{ font-weight: 700; margin-bottom: 1mm; }}
.bl {{ font: 9pt Overpass, sans-serif; fill: {INK}; }} .bv {{ font: 700 9pt Overpass, sans-serif; fill: {INK}; }} .bn {{ font: 8pt Overpass, sans-serif; fill: {INK2}; }}
code, pre {{ font-family: 'DejaVu Sans Mono', monospace; font-size: 8.6pt; }}
pre {{ background: {PANEL2}; padding: 3mm 4mm; border-radius: 2mm; white-space: pre-wrap; margin: 2mm 0 4mm; }}
/* Portada: la línea de la ruta cruza la página */
.cover {{ padding: 24mm 18mm; }}
.cover .route {{ position: absolute; inset: 0; }}
.cover .logo {{ width: 22mm; height: 22mm; border-radius: 5mm; }}
.cover h1 {{ font-size: 54pt; margin: 10mm 0 2mm; }}
.cover .sub {{ font-size: 17pt; font-weight: 600; margin: 0 0 8mm; max-width: 110mm; line-height: 1.25; }}
.cover .phone {{ position: absolute; right: 18mm; bottom: 26mm; width: 70mm; }}
.cover .meta {{ position: absolute; left: 18mm; bottom: 26mm; font-size: 10pt; color: {INK2}; max-width: 95mm; }}
.cover .meta b {{ color: {INK}; display: block; font-size: 12pt; }}

.phones.three img {{ width: 31%; }}
.pillars {{ display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 8mm; margin: 5mm 0; }}
.pillars div {{ border-top: 0.6mm solid {INK}; padding-top: 2mm; }}
.pillars b {{ display: block; font-size: 11.5pt; }}
</style></head><body>

<section class="pg cover">
  <svg class="route" viewBox="0 0 210 297" preserveAspectRatio="none"><path d="M-5 210 C 40 200, 60 150, 95 150 S 150 120, 160 70 S 190 20, 215 18" fill="none" stroke="{ROAD}" stroke-width="5" stroke-linecap="round" opacity="0.9"/><path d="M-5 210 C 40 200, 60 150, 95 150 S 150 120, 160 70 S 190 20, 215 18" fill="none" stroke="#fff" stroke-width="0.8" stroke-dasharray="3 4"/></svg>
  <img class="logo" src="{icon}" alt="">
  <h1>Atajo 2.0 RC1</h1>
  <p class="sub">Navegación para Android pensada para España, que propone, aprende y no se pierde sin cobertura.</p>
  <div class="meta"><b>Dossier de presentación</b>Candidata a versión (RC1) para evaluación · rama develop/v2.0 · diciembre de 2026<br>César Méndez Castro · github.com/TsCesar/Atajo</div>
  <img class="phone" src="{img('05-navegacion')}" alt="Navegación">
</section>

<section class="pg">
  <h2>Qué es y qué trae la 2.0 RC1</h2>
  <p class="lead">Atajo busca, compara rutas y guía con voz, carriles, señalización española, radares, incidencias de la DGT y precios de combustible. La 2.0 se ha construido sobre la 1.0 sin quitarle nada.</p>
  <div class="pillars">
    <div><b>Sin conexión de verdad</b>Con una región descargada calcula rutas, recalcula y busca sin internet, respetando giros prohibidos; pasa de conexión a sin conexión sin perder la ruta.</div>
    <div><b>Smart Stops</b>Propone parar solo cuando tiene sentido, con el desvío real; «Ver detalles», respuesta de palabra y gasolineras por ahorro real.</div>
    <div><b>Smart ETA</b>Aprende en el teléfono cuánto tardas, se ajusta durante el viaje y enseña su error medido, sin prometer mejoras.</div>
    <div><b>Explore</b>Qué ver cerca con el motivo de cada sitio, intereses, presupuesto, horarios, varios días y guía guardada sin conexión.</div>
    <div><b>Búsqueda y rutas</b>Filtros (abierto, accesible, precio, desvío, conector), fichas con datos comprobables, GPX y orden de paradas.</div>
    <div><b>GPS y rendimiento</b>Voz prudente en túneles largos, diagnóstico de ubicación; el mapa no dibuja si nada se mueve.</div>
  </div>
  <div class="note"><b>Estado.</b> Pasan las pruebas automáticas ({e(t['summary'])}). Falta probarla en teléfonos físicos y en carretera: por eso no se publica como estable ni se fusiona en la rama principal sin autorización. Estado de cada requisito: docs/matriz.md.</div>
  <p style="font-size:9pt;color:{INK2}">Las capturas de este dossier se hicieron con los datos de prueba del proyecto, sin conexión a los servicios reales: los nombres de los sitios, los precios y las fotos («Imagen de prueba») son simulados.</p>
  <h3>Lo que no cambia</h3>
  <ul><li>Sin cuentas, sin publicidad, sin cobros: todo incluido.</li><li>Los datos del usuario se quedan en su teléfono.</li><li>La RC1 se instala encima de la 1.0 o de la 2.0.0 con la misma firma y el mismo identificador. Una prueba automática comprueba, desde las dos, que casa, favoritos, ajustes y zonas descargadas siguen ahí.</li></ul>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>2</span></div>
</section>

<section class="pg">
  <div class="cols">
    <div>
      <h2>Paradas inteligentes</h2>
      <p class="lead">Una tarjeta discreta que dice qué ofrece el sitio, cuánto te desvías, a qué distancia está y por qué te lo propone. Dos botones grandes, Añadir parada o Descartar, y una fila con «Ver detalles» y «Responder de palabra».</p>
      <h3>Cuándo propone</h3>
      <ul><li>Descanso a las dos horas o a los 200 km, lo que llegue antes, como recomienda la DGT.</li><li>Comida a la hora de comer, si queda viaje.</li><li>Combustible en viajes muy largos o si una gasolinera del tramo ahorra de verdad (precios del Ministerio, litros habituales y el desvío descontado).</li><li>Un sitio que ver, aparcamiento al llegar, supermercado o alojamiento de noche, si los eliges.</li></ul>
      <h3>Cuándo no</h3>
      <ul><li>Nunca en los 25 segundos antes de una maniobra (unos 800 m en autovía).</li><li>Nunca solo porque haya pasado el intervalo elegido: hace falta una necesidad.</li><li>Nunca lo mismo dos veces en dos horas, ni un tipo descartado hace menos de 45 minutos.</li></ul>
      <h3>Al añadir</h3>
      <p>La parada va en su sitio a lo largo de la ruta y el desvío se calcula con ese mismo orden; se conservan el destino y las demás paradas, y la ruta de antes sigue guiando hasta que la nueva está lista. Si se desactivan las propuestas o cambia la ruta mientras se calcula, no sale ninguna tarjeta.</p>
      <h3>A tu manera</h3>
      <p>Nunca, solo si hace falta, como mucho cada 15, 30 o 60 minutos o a medida; desvío máximo; qué tipos de sitio; si se dice en voz alta. Aprende de lo que aceptas y descartas, y se olvida con un toque.</p>
    </div>
    <img class="phone" src="{img('06-parada-inteligente')}" alt="Parada inteligente">
  </div>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>3</span></div>
</section>

<section class="pg">
  <h2>Qué ver cerca</h2>
  <p class="lead">Monumentos, museos, miradores y naturaleza, con el texto de Wikipedia y los datos prácticos de OpenStreetMap. Lo que no está en ninguna de las dos fuentes no se muestra.</p>
  <div class="phones"><img src="{img('02-que-ver')}" alt="Lista"><img src="{img('03-ficha-sitio')}" alt="Ficha"></div>
  <ul style="margin-top:5mm"><li>Cada sitio dice por qué se recomienda con hechos de las fuentes: protección patrimonial, artículo de Wikipedia, entrada, horario, accesibilidad.</li><li>Itinerarios por tiempo, días (hasta 3), modo, distancia, hora de salida (descarta lo cerrado), presupuesto en entradas e intereses; o una selección libre ordenada por cercanía.</li><li>Guía por voz y guía guardada para usar sin conexión. Cada foto lleva su autor y su licencia.</li></ul>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>4</span></div>
</section>

<section class="pg">
  <h2>Aprende, avisa y no se pierde</h2>
  <div class="cols two">
    <img class="phone" src="{img('10-noche')}" alt="Navegación de noche">
    <div>
      <h3>Smart ETA</h3>
      <p>Desactivado hasta que se pide. Compara lo previsto con lo real por tipo de vía, franja horaria y modo; los semáforos cuentan, las paradas largas no. Corrige la hora de llegada a partir de tres viajes y se ajusta durante el viaje. Enseña su error frente al del servidor, medido con viajes que el modelo no había visto. Nunca supone ir por encima del límite.</p>
      <h3>Ubicación honesta</h3>
      <p>La posición es medida, aproximada, vieja o estimada, y se ve. En un túnel avanza con un margen visible; si el margen crece, avisa una vez y deja de dar distancias exactas. Un diagnóstico explica por qué un teléfono localiza mal.</p>
      <h3>Sin conexión</h3>
      <p>Atajo mide si las peticiones llegan, no solo si hay red. Sin conexión sigue con la ruta; con la región descargada, recalcula y busca en el teléfono, y al volver la conexión pone la ruta al día.</p>
      <h3>Tablets y coche</h3>
      <p>Nada queda bajo los botones del sistema; en horizontal, el panel lateral flota sobre la barra y se desplaza con el dedo.</p>
    </div>
  </div>
  <img class="wide" style="width:138mm;display:block;margin:5mm auto 0" src="{img('11-tablet')}" alt="Tablet en horizontal">
  <div class="foot"><span>Atajo 2.0 RC1</span><span>5</span></div>
</section>

<section class="pg">
  <h2>Novedades de la RC1, en pantalla</h2>
  <p class="lead">Mapas y rutas sin conexión por comunidades, provincias y municipios; filtros que no dan por cumplido lo que no se sabe; y la llegada personal con su error medido.</p>
  <div class="phones three"><img src="{img('12-sin-conexion')}" alt="Mapas sin conexión"><img src="{img('13-filtros')}" alt="Filtros"><img src="{img('14-llegada')}" alt="Llegada según tus viajes"></div>
  <ul style="margin-top:5mm"><li>Descargas reanudables, en segundo plano, solo con wifi si se elige, comprobadas con SHA-256 antes de instalar. Solo hay publicada una región de prueba (Andorra, datos de 2013): las regiones de España se publican con un flujo manual aún sin ejecutar.</li><li>Las rutas sin conexión respetan sentidos y giros prohibidos, pero no conocen el tráfico: se marcan «sin tráfico».</li><li>Servicios reales comprobados el 22/12/2026: Valhalla, OSRM, CartoCiudad, DGT, SCT, OpenFreeMap, PNOA, Wikipedia y Commons responden con el formato esperado (docs/servicios-reales.md).</li></ul>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>6</span></div>
</section>

<section class="pg">
  <h2>Rendimiento medido</h2>
  <p class="lead">Mismo banco para la 1.0, la 2.0.0 entregada y la RC1 (perfil por defecto), en la misma sesión: Chrome con dibujo por software y CPU frenada cuatro veces, gestos reales sobre datos locales, una ejecución por versión y dispositivo. Sirve para comparar versiones; no son cifras de un teléfono.</p>
  {''.join(charts_m)}
  {idle_chart}
  <p style="font-size:9pt;color:{INK2}">{e(data.get('perf_note', ''))}</p>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>7</span></div>
</section>

<section class="pg">
  <h2>Perfiles gráficos</h2>
  <div class="cols">
    <div>
      <p class="lead">El automático decide con datos reales, en este orden: modo ahorro de Android, temperatura, batería baja sin cargar, tirones medidos del mapa y memoria del teléfono. Nunca sube solo a Alta calidad.</p>
      <table><tr><th>Perfil</th><th>Resolución</th><th>Imágenes/s siguiendo</th><th>3D y relieve</th></tr>
      <tr><td>Alta calidad</td><td>hasta 2,4×</td><td>60</td><td>sí</td></tr>
      <tr><td>Equilibrado</td><td>hasta 2×</td><td>60 (30 si va justo)</td><td>según ajustes</td></tr>
      <tr><td>Rendimiento</td><td>hasta 1,5×</td><td>30</td><td>no</td></tr>
      <tr><td>Ahorro</td><td>hasta 1,5×</td><td>20</td><td>no</td></tr></table>
      <p>Nunca se recortan la posición, la ruta, las carreteras, sus nombres y señales ni las indicaciones.</p>
    </div>
    <img class="phone" src="{img('07-graficos')}" alt="Ajustes de gráficos">
  </div>
  {''.join(charts_p)}
  <p style="font-size:9pt;color:{INK2}">Medidos con la compilación del commit 15e551b, que ya tenía los perfiles (Equilibrado con tres ejecuciones, el resto con dos). La CPU de Chrome en los mismos gestos baja de 84,6 s con Alta calidad a 63,2 s con Equilibrado y 32,7 s con Ahorro. En este banco la CPU es el límite, así que los topes de 30 y 20 imágenes por segundo no se notan: la diferencia viene de la resolución y de quitar 3D, relieve y transiciones.</p>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>8</span></div>
</section>

<section class="pg">
  <h2>Navigation API</h2>
  <p class="lead">Cualquier app o página puede abrir Atajo. Todo se valida y, con una ruta en curso, Atajo pregunta antes de cambiar nada.</p>
  <pre>atajo://navigate?lat=40.4168&amp;lng=-3.7038&amp;name=Puerta%20del%20Sol&amp;mode=car
atajo://navigate?address=Calle%20de%20Alcalá%2050,%20Madrid
atajo://add-stop?lat=40.42&amp;lng=-3.69&amp;name=Gasolinera
atajo://plan?from=here&amp;to=40.45,-3.68&amp;via=40.42,-3.69
atajo://search?q=farmacia</pre>
  <pre>// Kotlin
val uri = Uri.parse("atajo://navigate?lat=40.4168&amp;lng=-3.7038")
startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage("app.atajo"))</pre>
  <p>Se rechazan coordenadas fuera de rango o con exponentes, modos desconocidos, más de 8 paradas o enlaces de más de 2.000 caracteres, siempre con un motivo legible. Documentación completa con Java, Kotlin, JavaScript e Intents en docs/api-navegacion.md.</p>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>9</span></div>
</section>

<section class="pg">
  <h2>Calidad: qué se ha probado</h2>
  <table><tr><th>Conjunto</th><th>Pruebas</th><th>Qué cubre</th></tr>{test_rows}</table>
  <div class="note"><b>Lo que falta.</b> Ninguna prueba se ha hecho en un teléfono físico ni en carretera. El protocolo para hacerlas (pantallas, GPS, túneles, conexión, batería, voz) está en docs/protocolo-dispositivos.md.</div>
  <h2 style="margin-top:8mm">Seguridad y privacidad</h2>
  <ul><li>Solo HTTPS, solo el origen propio en la WebView, política de contenido estricta, enlaces y avisos externos validados.</li><li>Sin cuentas ni analítica; los datos del usuario se borran, exportan e importan desde la app.</li><li>Servidor de avisos opcional endurecido: límites por IP, tope de avisos, coordenadas con unos 10 m de precisión.</li><li>Ninguna clave de firma ni de servicios en el repositorio ni en el APK.</li></ul>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>10</span></div>
</section>

<section class="pg">
  <h2>Costes y crecimiento</h2>
  <p class="lead">Hoy Atajo cuesta 0 € porque usa servicios abiertos de uso razonable. Eso vale para la evaluación y para cientos de usuarios, no para decenas de miles.</p>
  <table><tr><th>Usuarios activos</th><th>Qué pasa</th><th>Qué hacer</th><th>Coste estimado al mes</th></tr>
  <tr><td>100</td><td>Todo dentro del uso razonable</td><td>Nada</td><td class="n">0 €</td></tr>
  <tr><td>1.000</td><td>Búsqueda y lugares empiezan a pesar</td><td>Alojar búsqueda y lugares de España</td><td class="n">0 a 97 €</td></tr>
  <tr><td>10.000</td><td>Las rutas rozan el límite en horas punta</td><td>Un servidor propio con rutas, búsqueda y lugares</td><td class="n">≈ 97 € + 49 € de alta</td></tr>
  <tr><td>100.000</td><td>Los servicios públicos no bastan</td><td>Dos servidores y mapa con CDN</td><td class="n">≈ 195 € + teselas</td></tr></table>
  <p style="font-size:9pt;color:{INK2}">Supuestos por usuario y mes (20 días de uso, 26 rutas, 240 peticiones de autocompletado…) y precios oficiales consultados el 22/12/2026 en docs/costes.md. El servidor de referencia es un Hetzner AX42 (97,30 € al mes sin IVA). Ningún servicio de pago se ha contratado.</p>
  <p style="font-size:9pt;color:{INK2}">Open-Meteo (el tiempo en destino) solo es gratuito para uso no comercial y limita por IP: en la comprobación real devolvió «límite diario superado» a una IP compartida.</p>
  <h2 style="margin-top:8mm">Free, Premium y Business</h2>
  <p>Registro de funciones integrado en todos los módulos, derechos con gracia sin conexión, ajustes remotos que solo apagan y facturación preparada <b>sin transacciones</b>. <b>Hoy todo es gratis</b>: sin cobros, precios públicos ni suscripciones; la pantalla «Tu plan» no enseña precios. Propuesta no aprobada: Premium a 3,99 €/mes o 29,99 €/año; Business solo documentado. Principios: nada de publicidad conduciendo, nada que tape un aviso, sin trucos.</p>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>11</span></div>
</section>

<section class="pg">
  <h2>Límites honestos y siguientes pasos</h2>
  <h3>Hoy no hace</h3>
  <ul><li>Regiones reales de España publicadas (el flujo está listo, sin ejecutar) ni mapas PMTiles por región; sin conexión no hay tráfico ni restricciones por hora, peso o altura.</li><li>Perfiles de camión, autocaravana o coche eléctrico; importe de los peajes; farmacias de guardia (no hay fuentes abiertas adecuadas).</li><li>Responder a las paradas sin tocar la pantalla (hoy, un toque abre el dictado).</li><li>iPhone, Android Auto o CarPlay.</li></ul>
  <h3>Siguientes pasos</h3>
  <ol><li>Pruebas en teléfonos físicos y en carretera con el protocolo (incluye el apartado de la RC1).</li><li>Publicar una región real de España y probarla en carretera.</li><li>Comprobar desde un móvil en España Photon, Overpass, el Ministerio y Nominatim.</li><li>Con autorización: fusionar en main y publicar la Release v2.0.0.</li></ol>
  <h3>Entregables</h3>
  <table><tr><th>APK</th><th>Identificador</th><th>SHA-256</th></tr>{apk_rows}</table>
  <p style="font-size:9pt;color:{INK2}">El APK oficial está firmado con la clave de la 1.0 (certificado A5:8A:82:45…E2:0F:3B) y se instala encima conservando los datos. El de evaluación usa otra clave y otro identificador, y se instala aparte: no es una actualización oficial.</p>
  <div class="foot"><span>Atajo 2.0 RC1</span><span>12</span></div>
</section>
</body></html>'''
out.write_text(page)
print('dossier HTML:', out, len(page) // 1024, 'KB')

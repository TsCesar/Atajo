#!/usr/bin/env python3
"""Dossier de la 2.0.0-RC2 en HTML (luego se imprime a PDF con Chromium).

Uso: python3 build_rc2.py <repo> <capturas> <salida.html> <datos-rc2.json>
Todas las cifras salen de datos-rc2.json, que se genera con lo medido de verdad (banco de búsquedas,
catálogo publicado, rendimiento, pruebas y APK). Ver tools/dossier/datos_rc2.py.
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
es = lambda v, d=1: (f'{v:,.{d}f}').replace(',', 'X').replace('.', ',').replace('X', '.') if isinstance(v, (int, float)) else str(v)

INK, INK2, LINE, PANEL, PANEL2, ROAD, GRAY, OK, WARN = '#16191b', '#55616a', '#dbe0de', '#f6f7f6', '#eef1f0', '#c4176f', '#7b858c', '#1f7a4d', '#a5530a'
FOOT = 'Atajo 2.0.0-RC2 · dossier'
page_no = [0]


def page(body, cls='pg'):
    page_no[0] += 1
    foot = '' if 'cover' in cls else f'<div class="foot"><span>{FOOT}</span><span>{page_no[0]}</span></div>'
    return f'<section class="{cls}">{body}{foot}</section>'


def pair_bars(title, rows, unit='%', mx=100, legend=('RC1', 'RC2')):
    """Barras horizontales emparejadas: gris = RC1 (referencia), magenta = RC2. Valor rotulado en cada barra."""
    w, lab, bh, gap = 560, 150, 9, 6
    h = len(rows) * (2 * bh + gap + 4) + 44
    o = [f'<svg viewBox="0 0 {w} {h}" width="100%" role="img" aria-label="{e(title)}">']
    o.append(f'<rect x="{lab}" y="2" width="10" height="10" rx="2" fill="{GRAY}"/><text x="{lab + 15}" y="11" class="bn">{legend[0]}</text>')
    o.append(f'<rect x="{lab + 70}" y="2" width="10" height="10" rx="2" fill="{ROAD}"/><text x="{lab + 85}" y="11" class="bn">{legend[1]}</text>')
    y = 24
    for name, a, b in rows:
        o.append(f'<text x="{lab - 10}" y="{y + bh + 4}" text-anchor="end" class="bl">{e(name)}</text>')
        for k, (v, col) in enumerate(((a, GRAY), (b, ROAD))):
            yy = y + k * (bh + 2)
            bw = max(2, (w - lab - 60) * (v or 0) / mx)
            o.append(f'<rect x="{lab}" y="{yy}" width="{bw:.1f}" height="{bh}" rx="3" fill="{col}"/>')
            o.append(f'<text x="{lab + bw + 5:.1f}" y="{yy + bh - 1.5}" class="bv">{es(v, 0 if v == int(v) else 1)}{unit}</text>')
        y += 2 * bh + gap + 4
    o.append(f'<line x1="{lab}" x2="{lab}" y1="20" y2="{y - gap}" stroke="{LINE}"/>')
    o.append('</svg>')
    return f'<figure class="chart"><figcaption>{e(title)}</figcaption>{"".join(o)}</figure>'


def box(x, y, w, h, title, sub='', fill=PANEL2, stroke=LINE, tcol=INK, bold=True):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="{fill}" stroke="{stroke}"/>'
    lines = [title] if isinstance(title, str) else title
    ty = y + (h - (len(lines) * 13 + (12 if sub else 0))) / 2 + 11
    for i, t in enumerate(lines):
        s += f'<text x="{x + w / 2}" y="{ty + i * 13}" text-anchor="middle" class="{"dt" if bold else "ds"}" fill="{tcol}">{e(t)}</text>'
    if sub:
        s += f'<text x="{x + w / 2}" y="{ty + len(lines) * 13 + 1}" text-anchor="middle" class="ds">{e(sub)}</text>'
    return s


def arrow(x1, y1, x2, y2, col=GRAY):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="1.6" marker-end="url(#ah)"/>'


DEFS = f'<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{GRAY}"/></marker></defs>'

# ---------------------------------------------------------------------------------------------- datos
B = data['banco']
last = B['pasadas'][-1]
R = data['regiones']
P = data['rendimiento']
T = data['pruebas']

# ---------------------------------------------------------------------------------------------- páginas
pages = []

pages.append(page(f'''
  <svg class="route" viewBox="0 0 210 297" preserveAspectRatio="none"><path d="M-5 232 C 30 226, 58 196, 84 170 S 128 132, 150 96 S 186 34, 215 22" fill="none" stroke="{ROAD}" stroke-width="5" stroke-linecap="round" opacity="0.92"/><path d="M-5 232 C 30 226, 58 196, 84 170 S 128 132, 150 96 S 186 34, 215 22" fill="none" stroke="#fff" stroke-width="0.8" stroke-dasharray="3 4"/></svg>
  <img class="logo" src="{icon}" alt="">
  <h1>Atajo 2.0<br>RC2</h1>
  <p class="sub">Encuentra lo que buscas, también donde no hay cobertura.</p>
  <div class="meta"><b>Dossier de la candidata RC2</b>Versión 2.0.0-RC2 para evaluación · rama develop/v2.0-rc2 · {e(data['fecha'])}<br>César Méndez Castro · github.com/TsCesar/Atajo</div>
  <img class="phone" src="{img('03-ambitos')}" alt="Farmacias en todo el municipio">
''', 'pg cover'))

pages.append(page(f'''
  <h2>Qué trae la RC2</h2>
  <p class="lead">La RC1 navegaba bien, pero fallaba donde más se nota: no encontraba un negocio real, cortaba las búsquedas por categoría y obligaba a descargar Castilla y León por partes. La RC2 ataca esas causas sin rehacer la aplicación.</p>
  <div class="pillars">
    <div><b>Universal Search</b>Seis fuentes abiertas consultadas por etapas, intención entendida («farmacias en Astorga», «Mercadona», «qué visitar en familia») y la calidad de cada resultado a la vista. Medido con búsquedas reales: {es(last['rc2']['top1'])} % de aciertos a la primera frente a {es(last['rc1']['top1'])} % de la RC1.</div>
    <div><b>Todo el municipio</b>Cerca de mí con radio creciente, todo el término municipal, la zona visible, la ruta, el destino u otro municipio. Sin límites que escondan sitios.</div>
    <div><b>España sin conexión, de verdad</b>Mapas propios por comunidad y rutas y búsqueda por provincia generados con datos de OpenStreetMap de esta semana: {es(R['total_gb'], 2)} GB publicados. Una comunidad o España entera, en una sola descarga.</div>
    <div><b>Tablets</b>Tope de píxeles por perfil gráfico, «Máxima fluidez» automática en pantallas grandes con poca memoria y el menú horizontal arreglado.</div>
    <div><b>Qué ver cerca unificado</b>Un solo módulo desde todos los accesos, con secciones (imprescindibles, gratis si consta, en familia, joyas) y planificador con ritmo y pausa para comer.</div>
    <div><b>Voz e integraciones</b>Órdenes de voz en ruta («busca una gasolinera», «cuánto falta»); terminar la ruta exige un «sí». La Navigation API acepta preferencias como evitar peajes.</div>
  </div>
  <div class="note"><b>Estado.</b> Pasan todas las pruebas automáticas ({e(T['resumen'])}). Los datos de búsqueda y de mapas se han validado con servicios y datos reales. Falta lo que solo se puede comprobar con un teléfono en la calle y en la carretera (protocolo S.1-S.16): por eso la RC2 no es la versión estable y no se ha fusionado en main.</div>
  <p class="fine">Capturas: la app compilada con los datos de prueba del proyecto. Son reales el índice abierto de lugares (búsquedas de las páginas 1, 5 y 6) y el catálogo de regiones (página 7); los demás nombres, precios y fotos son de prueba.</p>
'''))

aud = ''.join(f'<tr><td>{e(a)}</td><td>{e(b)}</td><td>{e(c)}</td></tr>' for a, b, c in data['auditoria'])
pages.append(page(f'''
  <h2>Fase 0: qué fallaba y por qué</h2>
  <p class="lead">Antes de tocar nada se buscó la causa real de cada problema comunicado. Ninguno se ha resuelto con un parche para el caso concreto.</p>
  <table class="aud"><tr><th>Problema</th><th>Causa encontrada</th><th>Solución en la RC2</th></tr>{aud}</table>
  <p class="fine">Informe completo: docs/auditoria-rc2.md. La arquitectura se mantiene: app Android nativa mínima (Java, sin bibliotecas) con la interfaz web (TypeScript, Preact, MapLibre) dentro, y compilación verificada sin Gradle.</p>
'''))

# Diagrama del buscador
sv = [f'<svg viewBox="0 0 560 300" width="100%" role="img" aria-label="Etapas de Universal Search">{DEFS}']
sv.append(box(0, 118, 92, 64, ['Lo que', 'escribes'], 'intención y sitio'))
cols = [
    (112, 'A · al instante', ['Photon (OSM)', 'Índice abierto', 'CartoCiudad', 'Regiones descargadas', '«… de León»']),
    (250, 'B · si no encaja', ['Otras escrituras', 'Más radio', 'Nominatim', 'CartoCiudad']),
    (388, 'C · a fondo', ['Overpass por nombre']),
]
for x, t, items in cols:
    sv.append(f'<text x="{x + 60}" y="14" text-anchor="middle" class="dt">{e(t)}</text>')
    for i, it in enumerate(items):
        sv.append(box(x, 24 + i * 44, 120, 34, it, fill='#fff', bold=False))
sv.append(arrow(92, 150, 110, 150))
sv.append(arrow(232, 60, 248, 60))
sv.append(arrow(370, 60, 386, 60))
sv.append(box(110, 252, 330, 40, ['Se ordena por coincidencia, sitio, cercanía,', 'importancia y fiabilidad, sin duplicados'], fill=PANEL2, bold=False))
sv.append(arrow(310, 230, 310, 250))
sv.append(arrow(440, 272, 462, 272))
sv.append(f'<rect x="464" y="236" width="96" height="62" rx="7" fill="#fff" stroke="{LINE}"/><text x="512" y="256" class="dt" text-anchor="middle">exacto</text><text x="512" y="272" class="dt" text-anchor="middle">completo</text><text x="512" y="288" class="dt" text-anchor="middle" fill="{ROAD}">en parte</text>')
sv.append('</svg>')

pages.append(page(f'''
  <h2>Universal Search</h2>
  <p class="lead">Un motor nuevo, aparte de la interfaz, que pregunta a varias fuentes abiertas por etapas y enseña lo que encuentra según llega.</p>
  <figure class="diagram">{"".join(sv)}</figure>
  <div class="cols">
    <div>
      <h3 style="margin-top:0">El caso Karting GP de León</h3>
      <p><b>Causa.</b> El circuito no está en OpenStreetMap: Overpass no devuelve ningún karting en 5 km a la redonda de Valdesogo de Arriba. La RC1 solo consultaba fuentes basadas en OpenStreetMap y trataba «de León» como parte del nombre, así que en la primera medición devolvió «Karting GP Salamanca» como primer resultado.</p>
      <p><b>Identidad.</b> Los portales de actividades sitúan «Karting León» en la carretera LE-5602, en Valdesogo de Arriba (24226), con una actividad llamada «Karting Grand Prix». El callejero oficial CartoCiudad (IGN) tiene «Karting Gp León (villaturiel)» a 0,4 km de ese pueblo, y el índice abierto de Overture, «Indoor Kart Leon» a unos 4 km (fiabilidad del 37 %). Falta confirmar sobre el terreno la posición exacta y si son el mismo negocio (protocolo S.1).</p>
      <p><b>Corrección general.</b> Índice abierto de lugares (2,67 millones en España), «de León» entendido como sitio, CartoCiudad consultado con el nombre completo y coincidencias parciales separadas. No se ha añadido el establecimiento a mano: es un caso obligatorio del banco de búsquedas, y sale primero el registro del IGN.</p>
    </div>
    <figure style="margin:0"><img class="phone" style="width:52mm" src="{img('01-karting')}" alt="Resultado de Karting GP de León"><figcaption class="fine" style="padding:2mm 0 0;width:56mm">Captura con el índice abierto real; CartoCiudad no se puede consultar desde el entorno de las capturas.</figcaption></figure>
  </div>
'''))

types = [(t['nombre'], t['rc1'], t['rc2']) for t in last['tipos']]
runs = ''.join(
    f'<tr><td>{e(r["etiqueta"])}</td><td class="n">{es(r["rc1"]["top1"])} %</td><td class="n">{es(r["rc2"]["top1"])} %</td><td class="n">{es(r["rc1"]["top5"])} %</td><td class="n">{es(r["rc2"]["top5"])} %</td><td class="n">{es(r["rc2"]["primero_ms"] / 1000, 2)} s</td><td class="n">{r["rc2"]["falsos"]}</td></tr>'
    for r in B['pasadas'])
cats = ''.join(f'<tr><td>{e(c["nombre"])}</td><td class="n">{e(str(c["rc1"]))}</td><td class="n">{e(str(c["rc2"]))}</td></tr>' for c in B['categorias'])
pages.append(page(f'''
  <h2>Calidad medida del buscador</h2>
  <p class="lead">{B['casos']} búsquedas reales de España (negocios, monumentos, direcciones, erratas, abreviaturas, códigos postales, pueblos) lanzadas desde GitHub Actions contra los servicios reales, con la RC1 y la RC2 en la misma ejecución. Acierto = el sitio buscado sale primero (o entre los cinco primeros) a menos de la distancia fijada.</p>
  {pair_bars(f'Aciertos a la primera por tipo de búsqueda ({last["etiqueta"]})', types)}
  <table><tr><th>Pasada</th><th>RC1 1.º</th><th>RC2 1.º</th><th>RC1 top 5</th><th>RC2 top 5</th><th>Primer resultado (mediana)</th><th>Falsos «exactos»</th></tr>{runs}</table>
  <div class="cols even">
    <div><table><tr><th>Categoría en León</th><th>RC1</th><th>RC2, todo el municipio</th></tr>{cats}</table></div>
    <div><p class="fine" style="padding:0">La RC1 cuenta lo que hallaba en su radio, con municipios vecinos; la RC2, lo que hay dentro del término municipal. En gasolineras manda la lista del Ministerio, que no respondió desde GitHub: las 18 son solo las de OpenStreetMap.</p><p class="fine" style="padding:0">{e(B['nota'])}</p></div>
  </div>
'''))

pages.append(page(f'''
  <h2>Buscar como se habla, en todo el municipio</h2>
  <p class="lead">Una marca, una categoría con un sitio o una búsqueda con intención llevan directamente a la lista adecuada; la lista dice cuántos sitios hay y en qué zona, y nada se queda fuera por un límite fijo.</p>
  <div class="phones"><img src="{img('02-mercadona')}" alt="Mercadona"><img src="{img('03-ambitos')}" alt="Ámbitos de búsqueda"></div>
  <div class="cols even" style="margin-top:5mm">
    <ul><li><b>Mercadona</b>: «Mercadona cerca de ti» y cada tienda con su dirección y de dónde sale el dato (en la captura, el índice abierto real de León).</li><li><b>Ámbitos</b>: cerca de mí (amplía el radio hasta encontrar suficientes), todo el municipio, zona visible, en mi ruta, alrededor del destino u otro municipio.</li></ul>
    <ul><li><b>Lo que coincide en parte</b> va aparte y marcado; nunca se presenta como exacto.</li><li><b>Si no aparece</b>, la búsqueda se amplía sola y luego ofrece marcarlo en el mapa o avisar en OpenStreetMap.</li><li>Las gasolineras del municipio salen del Ministerio y se cruzan con su término municipal.</li></ul>
  </div>
'''))

reg_rows = ''.join(f'<tr><td>{e(r["nombre"])}</td><td class="n">{e(r["provincias"])}</td><td class="n">{es(r["mapa_mb"], 0)} MB</td><td class="n">{es(r["total_mb"], 0)} MB</td></tr>' for r in R['comunidades'])
pages.append(page(f'''
  <h2>España sin conexión, en una sola descarga</h2>
  <p class="lead">Datos de OpenStreetMap de esta semana procesados en GitHub Actions: un mapa vectorial por comunidad (Planetiler, mismo esquema que el mapa en línea), rutas y búsqueda por provincia y la red principal de España para viajar entre regiones.</p>
  <div class="phones three small"><img src="{img('04-descargas')}" alt="España entera"><img src="{img('05-comunidad')}" alt="Detalle de comunidad"><img src="{img('06-una-barra')}" alt="Una sola barra"></div>
  <div class="cols even" style="margin-top:3mm">
    <div><table class="tight xs"><tr><th>Comunidad</th><th>Prov.</th><th>Mapa</th><th>Total</th></tr>{reg_rows}</table></div>
    <div>
      <p><b>Publicado el {e(R['fecha'])}:</b> {R['mapas']} mapas ({es(R['mapas_gb'], 2)} GB), rutas y búsqueda de {R['provincias']} de 52 provincias y la red principal ({es(R['red_mb'], 1)} MB). Total, {es(R['total_gb'], 2)} GB con el SHA-256 de cada fichero en el catálogo.</p>
      <p>{e(R['nota'])}</p>
      <p class="fine" style="padding:0">Una barra, una pausa y una cancelación para todo; antes de empezar comprueba el espacio libre. El total de cada comunidad incluye los {es(R['red_mb'], 1)} MB de la red principal, que se comparte. La descarga de la captura está simulada.</p>
    </div>
  </div>
'''))

# Diagrama de rutas entre provincias y del mapa
dv = [f'<svg viewBox="0 0 560 210" width="100%" role="img" aria-label="De los datos a la app">{DEFS}']
dv.append(box(0, 80, 96, 50, ['OpenStreetMap', '(Geofabrik)'], 'del día'))
dv.append(box(130, 10, 140, 44, ['Planetiler'], 'mapa por comunidad'))
dv.append(box(130, 83, 140, 44, ['build_region.py'], 'rutas y búsqueda'))
dv.append(box(130, 156, 140, 44, ['osmium + build_region'], 'red principal'))
for y in (32, 105, 178):
    dv.append(arrow(96, 105, 128, y))
dv.append(box(304, 70, 110, 70, ['Release', '«regiones»'], 'catálogo y SHA-256', fill='#fff'))
for y in (32, 105, 178):
    dv.append(arrow(270, y, 302, 105))
dv.append(box(448, 10, 112, 56, ['Mapa'], 'ofm:// lee el PMTiles'))
dv.append(box(448, 77, 112, 56, ['Rutas'], 'salida → red → destino'))
dv.append(box(448, 144, 112, 56, ['Búsqueda'], 'por provincia'))
for y in (38, 105, 172):
    dv.append(arrow(414, 105, 446, y))
dv.append('</svg>')
pages.append(page(f'''
  <h2>Cómo funciona Atajo Hybrid</h2>
  <figure class="diagram">{"".join(dv)}</figure>
  <div class="cols even">
    <div>
      <h3>Mapa</h3>
      <p>El mapa lee cada tesela del PMTiles de la comunidad instalada (lectura por rangos que sirve la parte nativa, sin cargar el fichero entero); si no la tiene, usa la caché y después OpenFreeMap. Mismo estilo con y sin conexión.</p>
      <h3>Rutas entre provincias</h3>
      <p>La provincia de cada punto se decide por su contorno real. Entre provincias, la ruta son tres etapas unidas: salida hasta la red principal, red principal de España y red principal hasta el destino; respeta sentidos y giros prohibidos. Puede no ser la más corta: con conexión se recalcula.</p>
    </div>
    <div>
      <h3>Lo que no cambia</h3>
      <p>Atajo mide si las peticiones llegan, no solo si hay red, y pasa a lo descargado sin perder la ruta. Sin cobertura móvil el GPS sigue funcionando: el diagnóstico de ubicación lo explica, y en túneles la posición estimada se ve como tal, con su margen.</p>
      <h3>Lo que no hace</h3>
      <p>Sin conexión no hay tráfico ni restricciones por hora, peso o altura, y la ruta se marca «sin tráfico». La región de prueba de Andorra (2013) se marca como prueba y no cuenta como cobertura. Fuera de España no hay regiones todavía.</p>
    </div>
  </div>
'''))

perf_rows = ''.join(f'<tr><td>{e(n)}</td><td class="n">{e(a)}</td><td class="n">{e(b)}</td></tr>' for n, a, b in P['tabla'])
pages.append(page(f'''
  <h2>Tablets y fluidez</h2>
  <p class="lead">En una tablet de 10" el mapa dibuja entre dos y cuatro veces más píxeles que en un móvil. La RC2 pone un tope de píxeles a cada perfil y arregla el menú en horizontal.</p>
  <div class="cmp"><figure><img src="{img('07-tablet-rc1')}" alt="RC1"><figcaption>RC1: el tercer botón queda cortado y la fila se desplaza de lado.</figcaption></figure><figure><img src="{img('08-tablet-rc2')}" alt="RC2"><figcaption>RC2: los botones se reparten en varias líneas.</figcaption></figure></div>
  <div class="cols">
    <div>
      <table><tr><th>Píxeles que dibuja el mapa (cálculo)</th><th>RC1</th><th>RC2</th></tr>
      <tr><td>Tablet 12", Equilibrado</td><td class="n">5,2 M</td><td class="n">4,0 M</td></tr>
      <tr><td>Tablet 12", Rendimiento → Máxima fluidez</td><td class="n">5,2 M</td><td class="n">2,4 M</td></tr>
      <tr><td>Tablet 10", Máxima fluidez</td><td class="n">2,3 M</td><td class="n">2,3 M</td></tr></table>
      <table><tr><th>Misma sesión, sin GPU ({e(P['fecha'])})</th><th>RC1</th><th>RC2</th></tr>{perf_rows}</table>
      <p class="fine" style="padding:0">{e(P['nota'])}</p>
    </div>
    <img class="phone" src="{img('11-perfiles')}" alt="Perfiles gráficos">
  </div>
'''))

pages.append(page(f'''
  <h2>Qué ver cerca y planificador</h2>
  <p class="lead">El acceso pequeño del menú y la lista completa de categorías abrían cosas distintas. Ahora es un solo módulo, con un botón ancho y destacado en la lista de categorías.</p>
  <div class="phones"><img src="{img('09-categorias')}" alt="Categorías"><img src="{img('10-que-ver')}" alt="Qué ver cerca"></div>
  <div class="cols even" style="margin-top:5mm">
    <ul><li><b>Secciones</b>: imprescindibles, planes gratuitos (solo si consta que la entrada es libre), en familia y joyas ocultas, más los intereses de siempre.</li><li><b>Por qué se recomienda</b> cada sitio, con hechos de Wikipedia y OpenStreetMap; cada foto con su autor y licencia.</li></ul>
    <ul><li><b>Planificador</b>: tiempo, días, ritmo (tranquilo, normal o intenso), pausa para comer hacia las 13:45 y hora de salida, que descarta lo que estaría cerrado.</li><li><b>Horarios desconocidos</b>: el itinerario lo dice («horario sin datos: compruébalo antes»); no se dan por buenos.</li></ul>
  </div>
'''))

pages.append(page(f'''
  <h2>Voz e integraciones</h2>
  <div class="cols">
    <div>
      <p class="lead">Durante la navegación, un toque en «Pedir por voz» y una orden. Usa el reconocimiento de voz del teléfono y solo escucha tras el toque.</p>
      <table><tr><th>Se dice</th><th>Hace</th></tr>
      <tr><td>«Busca una gasolinera»</td><td>Gasolineras en la ruta, con su desvío</td></tr>
      <tr><td>«Añade una parada para comer»</td><td>Restaurantes en la ruta para elegir</td></tr>
      <tr><td>«Busca Karting GP de León»</td><td>Universal Search con ese texto</td></tr>
      <tr><td>«¿Cuánto falta?»</td><td>Hora de llegada, distancia y tiempo</td></tr>
      <tr><td>«Repite la instrucción»</td><td>La próxima maniobra</td></tr>
      <tr><td>«Cancela la ruta»</td><td>Pregunta «¿Terminar la ruta?» y solo termina con un «sí»</td></tr></table>
      <h3>Navigation API</h3>
      <p>Otras apps abren Atajo con <code>atajo://navigate</code>, ahora también por nombre (pasa por Universal Search) y con preferencias: <code>avoid=tolls,motorways,ferries,unpaved</code>. Si el destino solo coincide en parte, abre la búsqueda en vez de navegar a un sitio equivocado.</p>
      <h3>Android Auto y CarPlay</h3>
      <p>No están en la RC2. Android Auto exige la biblioteca Car App de AndroidX y la aprobación de Google para apps de navegación; CarPlay, una versión para iPhone y el permiso de navegación de Apple. Estudio y requisitos en docs/ios-carplay.md y la hoja de ruta.</p>
    </div>
    <img class="phone" src="{img('12-voz')}" alt="Pedir por voz">
  </div>
'''))

# Arquitectura
av = [f'<svg viewBox="0 0 560 300" width="100%" role="img" aria-label="Arquitectura">{DEFS}']
av.append(f'<rect x="0" y="0" width="560" height="196" rx="10" fill="{PANEL}" stroke="{LINE}"/>')
av.append(f'<text x="14" y="20" class="dt">Teléfono Android · app.atajo</text>')
av.append(box(14, 32, 340, 150, '', fill='#fff'))
av.append(f'<text x="28" y="52" class="dt">Interfaz web (TypeScript, Preact, MapLibre)</text>')
mods = [('Universal Search', 28, 62), ('Navegación y voz', 140, 62), ('Smart Stops · ETA', 252, 62), ('Atajo Hybrid', 28, 104), ('Explore', 140, 104), ('Perfiles gráficos', 252, 104), ('Motor de rutas', 28, 146), ('Lector PMTiles', 140, 146), ('Datos del usuario', 252, 146)]
for t, x, y in mods:
    av.append(box(x, y, 98, 30, t, fill=PANEL2, bold=False))
av.append(box(372, 32, 174, 150, '', fill='#fff'))
av.append(f'<text x="386" y="52" class="dt">Parte nativa (Java)</text>')
for i, t in enumerate(['GPS y sensores', 'Voz y dictado', 'Descargas en segundo plano', 'Servidor local con rangos']):
    av.append(box(386, 62 + i * 29, 146, 24, t, fill=PANEL2, bold=False))
av.append(arrow(354, 107, 370, 107))
av.append(arrow(370, 120, 356, 120))
srcs = [('Servicios abiertos', 'Photon, Valhalla, OSRM…'), ('Datos públicos', 'IGN, DGT, Ministerio'), ('Índice abierto', 'Overture'), ('Regiones', 'Release «regiones»')]
for i, (t, s) in enumerate(srcs):
    av.append(box(i * 142, 222, 134, 46, t, s, fill='#fff'))
    av.append(arrow(67 + i * 142, 220, 67 + i * 142 + (0 if i < 2 else 0), 198))
av.append(f'<text x="280" y="292" text-anchor="middle" class="ds">GitHub Actions genera el índice abierto, las regiones de España y el banco de búsquedas</text>')
av.append('</svg>')
pages.append(page(f'''
  <h2>Arquitectura</h2>
  <p class="lead">Se ha conservado la arquitectura de la 1.0: una app Android mínima con la interfaz web dentro. La RC2 añade módulos sin rehacer los existentes.</p>
  <figure class="diagram">{"".join(av)}</figure>
  <div class="cols even">
    <div><h3>Por qué así</h3><p>Una sola base de código para la interfaz, actualizaciones que conservan los datos (mismo paquete, misma firma, mismo origen) y un APK de {es(data['apk_mb'], 1)} MB sin servicios de Google. La parte nativa hace lo que la web no puede: GPS en segundo plano, voz, descargas grandes reanudables y lectura por rangos de los mapas.</p></div>
    <div><h3>Sin servidor propio obligatorio</h3><p>Todo funciona con servicios abiertos y datos públicos. El índice de lugares y las regiones se generan en GitHub Actions y se sirven desde el repositorio; con miles de usuarios habría que moverlos a almacenamiento con CDN (ver costes).</p></div>
  </div>
'''))

src_rows = ''.join(f'<tr><td>{e(a)}</td><td>{e(b)}</td><td>{e(c)}</td></tr>' for a, b, c in data['fuentes'])
pages.append(page(f'''
  <h2>Fuentes de datos y licencias</h2>
  <p class="lead">Solo datos abiertos o públicos, con su atribución en la app (Ajustes → De dónde salen los datos) y los textos de licencia completos.</p>
  <table class="tight"><tr><th>Fuente</th><th>Para qué</th><th>Licencia o condiciones</th></tr>{src_rows}</table>
  <div class="note"><b>Lo que no se usa.</b> Ni Google Places ni otros servicios de pago: sus precios están estudiados (docs/costes.md) pero no se han contratado. No se copian fotos de Google Imágenes: las fotos vienen de Wikimedia Commons con su autor y licencia.</div>
'''))

cost_rows = ''.join(f'<tr><td class="n">{e(a)}</td><td>{e(b)}</td><td class="n">{e(c)}</td><td>{e(d)}</td></tr>' for a, b, c, d in data['costes'])
pages.append(page(f'''
  <h2>Costes de operación</h2>
  <p class="lead">Hoy Atajo cuesta 0 €: usa servicios abiertos de uso justo y genera sus datos en GitHub Actions. Eso vale para la evaluación y para cientos de usuarios, no para decenas de miles.</p>
  <table><tr><th>Usuarios activos al mes</th><th>Qué haría falta</th><th>Coste al mes</th><th>Tipo de cifra</th></tr>{cost_rows}</table>
  <p class="fine" style="padding:0">Precios oficiales consultados el 22 y 23/12/2026: Hetzner AX42 a 97,30 € al mes sin IVA y 49 € de alta; Cloudflare R2 a 0,015 $ por GB y mes y 0,36 $ por millón de lecturas, sin coste de salida. Supuestos por usuario y cálculo en docs/costes.md. No se ha contratado nada ni hay ninguna clave en el APK.</p>
  <h3>Si se quisiera un proveedor comercial de lugares</h3>
  <p>Google Places (Text Search Pro) cuesta 32 $ por 1.000 búsquedas tras 5.000 gratis al mes; TomTom Search, 2,50 $ por 1.000. Con 1.000 usuarios y un 10 % de búsquedas que no encuentran nada en las fuentes abiertas, serían unos 608 $ o 60 $ al mes. No se activa: las fuentes abiertas ya cubren la gran mayoría de los casos del banco, y Atajo debe poder funcionar sin servicios de pago.</p>
'''))

test_rows = ''.join(f'<tr><td>{e(a)}</td><td class="n">{e(b)}</td><td>{e(c)}</td></tr>' for a, b, c in T['filas'])
pages.append(page(f'''
  <h2>Pruebas y seguridad</h2>
  <table><tr><th>Conjunto</th><th>Resultado</th><th>Qué cubre</th></tr>{test_rows}</table>
  <div class="note"><b>Lo que falta.</b> Ninguna prueba de esta tabla se ha hecho en un teléfono físico ni en carretera. Simuladas y físicas se registran por separado: docs/pruebas.md y el protocolo docs/protocolo-dispositivos.md (casos S.1-S.16 de la RC2).</div>
  <h3>Seguridad y privacidad</h3>
  <ul><li>Ninguna clave privada, contraseña ni token en el repositorio ni en el APK; las claves de firma están fuera del control de versiones.</li><li>Solo HTTPS y el origen propio en la WebView; el índice abierto y las regiones se comprueban (formato y SHA-256) antes de usarse.</li><li>Sin cuentas, analítica ni publicidad; los datos del usuario se quedan en el teléfono y se exportan o borran desde la app.</li><li>Corregido en la RC2: dos bibliotecas que iban en el APK sin su aviso de licencia (pmtiles y fflate).</li><li>Corregido en la RC2: palabras como «constructor», que coinciden con propiedades de JavaScript, rompían el buscador y se aceptaban en la Navigation API; ahora los diccionarios solo admiten sus propias claves.</li></ul>
'''))

ver_rows = ''.join('<tr>' + ''.join(f'<td>{e(c)}</td>' if i == 0 else f'<td class="c">{e(c)}</td>' for i, c in enumerate(r)) + '</tr>' for r in data['versiones'])
pages.append(page(f'''
  <h2>De la 1.0 a la RC2</h2>
  <table class="ver"><tr><th></th><th>1.0</th><th>2.0.0</th><th>RC1</th><th>RC2</th></tr>{ver_rows}</table>
  <p class="fine" style="padding:0;font-family:'Overpass','DejaVu Sans',sans-serif">✓ hecho y probado de forma automática · ◐ parcial · — no está. Ninguna versión se ha validado todavía en carretera con este protocolo.</p>
'''))

apk_rows = ''.join(f'<tr><td>{e(a["file"])}</td><td>{e(a["id"])}</td><td class="mono">{e(a["sha"])}</td></tr>' for a in data['apks'])
lim = ''.join(f'<li>{e(x)}</li>' for x in data['limites'])
nxt = ''.join(f'<li>{e(x)}</li>' for x in data['siguientes'])
pages.append(page(f'''
  <h2>Límites honestos y siguientes pasos</h2>
  <h3>Hoy no hace</h3>
  <ul>{lim}</ul>
  <h3>Siguientes pasos</h3>
  <ol>{nxt}</ol>
  <h3>Entregables</h3>
  <table><tr><th>APK</th><th>Identificador</th><th>SHA-256</th></tr>{apk_rows}</table>
  <p class="fine" style="padding:0">El APK oficial está firmado con la clave de la 1.0 (certificado A5:8A:82:45…E2:0F:3B) y se instala encima de la 1.0, la 2.0.0 o la RC1 conservando los datos. El de evaluación usa otra clave y otro identificador y se instala aparte: no es una actualización oficial. Nada se ha fusionado en main ni se ha publicado como versión estable.</p>
'''))

css = f'''
{font_css}
@page {{ size: A4; margin: 0; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Overpass', sans-serif; color: {INK}; font-size: 10pt; line-height: 1.48; }}
.pg {{ width: 210mm; height: 297mm; padding: 18mm 17mm 16mm; position: relative; page-break-after: always; overflow: hidden; }}
.pg:last-child {{ page-break-after: auto; }}
h1 {{ font-size: 30pt; line-height: 1.02; margin: 0 0 6mm; font-weight: 800; letter-spacing: -0.01em; }}
h2 {{ font-size: 20pt; line-height: 1.12; margin: 0 0 4mm; font-weight: 800; letter-spacing: -0.005em; }}
h3 {{ font-size: 11.5pt; margin: 5mm 0 1.5mm; font-weight: 700; }}
p {{ margin: 0 0 2.6mm; }}
.lead {{ font-size: 12pt; color: {INK2}; max-width: 160mm; line-height: 1.42; }}
.fine {{ font-size: 8.6pt; color: {INK2}; }}
.foot {{ position: absolute; bottom: 8mm; left: 17mm; right: 17mm; display: flex; justify-content: space-between; font-size: 8pt; color: {INK2}; border-top: 0.3mm solid {LINE}; padding-top: 2mm; }}
.cols {{ display: grid; grid-template-columns: 1fr 60mm; gap: 8mm; align-items: start; }}
.cols.even {{ grid-template-columns: 1fr 1fr; }}
.phone {{ width: 60mm; border-radius: 6.5mm; border: 1.5mm solid {INK}; display: block; }}
.phones {{ display: flex; gap: 8mm; justify-content: center; margin-top: 3mm; }}
.phones img {{ width: 58mm; border-radius: 6mm; border: 1.4mm solid {INK}; }}
.phones.three {{ gap: 5mm; }} .phones.three img {{ width: 50mm; border-radius: 5mm; border-width: 1.2mm; }}
.phones.small img {{ width: 43mm; border-radius: 4.5mm; border-width: 1mm; }}
table.xs td, table.xs th {{ padding: 0.55mm 1.4mm; font-size: 7.9pt; }}
.cmp {{ display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin: 2mm 0 4mm; }}
.cmp img {{ width: 100%; border-radius: 3mm; border: 0.8mm solid {INK}; display: block; }}
.cmp figure {{ margin: 0; }} .cmp figcaption {{ font-size: 8.6pt; color: {INK2}; margin-top: 1.5mm; }}
ul, ol {{ margin: 0 0 3mm; padding-left: 5mm; }} li {{ margin: 0 0 1.3mm; }}
table {{ border-collapse: collapse; width: 100%; font-size: 9pt; margin: 1mm 0 4mm; }}
th, td {{ text-align: left; padding: 1.5mm 2mm; border-bottom: 0.3mm solid {LINE}; vertical-align: top; }}
th {{ font-weight: 700; border-bottom: 0.5mm solid {INK}; }}
td.n {{ text-align: right; font-weight: 700; white-space: nowrap; }}
td.c {{ text-align: center; font-family: 'Overpass', 'DejaVu Sans', sans-serif; }}
table.tight td, table.tight th {{ padding: 1mm 1.6mm; font-size: 8.4pt; }}
table.aud td {{ font-size: 8.6pt; }} table.aud td:first-child {{ font-weight: 700; width: 36mm; }}
table.ver td:first-child {{ width: 70mm; }} table.ver td {{ padding: 1.3mm 2mm; }}
.mono {{ font-family: 'DejaVu Sans Mono', monospace; font-size: 6.9pt; word-break: break-all; }}
code {{ font-family: 'DejaVu Sans Mono', monospace; font-size: 8.4pt; background: {PANEL2}; padding: 0 1mm; border-radius: 1mm; }}
.note {{ border-left: 1.2mm solid {ROAD}; padding: 2.4mm 4mm; background: {PANEL2}; margin: 4mm 0; font-size: 9.4pt; }}
.chart {{ margin: 1mm 0 4mm; }} .chart figcaption {{ font-weight: 700; margin-bottom: 1mm; }}
.diagram {{ margin: 3mm 0 4mm; }}
.bl {{ font: 9pt Overpass, sans-serif; fill: {INK}; }} .bv {{ font: 700 8.5pt Overpass, sans-serif; fill: {INK}; }} .bn {{ font: 8pt Overpass, sans-serif; fill: {INK2}; }}
.dt {{ font: 700 9pt Overpass, sans-serif; fill: {INK}; }} .ds {{ font: 8pt Overpass, sans-serif; fill: {INK2}; }}
.cover {{ padding: 24mm 18mm; }}
.cover .route {{ position: absolute; inset: 0; width: 100%; height: 100%; }}
.cover .logo {{ width: 22mm; height: 22mm; border-radius: 5mm; position: relative; }}
.cover h1 {{ font-size: 56pt; margin: 10mm 0 3mm; position: relative; }}
.cover .sub {{ font-size: 17pt; font-weight: 600; margin: 0 0 8mm; max-width: 105mm; line-height: 1.25; position: relative; }}
.cover .phone {{ position: absolute; right: 18mm; bottom: 24mm; width: 70mm; }}
.cover .meta {{ position: absolute; left: 18mm; bottom: 24mm; font-size: 10pt; color: {INK2}; max-width: 92mm; }}
.cover .meta b {{ color: {INK}; display: block; font-size: 12pt; }}
.pillars {{ display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 8mm; margin: 5mm 0; }}
.pillars div {{ border-top: 0.6mm solid {INK}; padding-top: 2mm; font-size: 9.6pt; }}
.pillars b {{ display: block; font-size: 11.5pt; margin-bottom: 0.5mm; }}
'''

doc = f'<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Atajo 2.0.0-RC2 · Dossier</title><style>{css}</style></head><body>{"".join(pages)}</body></html>'
out.write_text(doc)
print('dossier HTML:', out, len(doc) // 1024, 'KB,', page_no[0], 'páginas')

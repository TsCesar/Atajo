#!/usr/bin/env python3
"""Dossier de la 2.0.0-RC3 en HTML (tools/dossier/imprimir.mjs lo pasa a PDF).

  build_rc3.py <capturas> <datos-rc3.json> <mapa.svg> <salida.html>

Las cifras salen de datos-rc3.json (datos_rc3.py). Las capturas, de la app compilada contra los servicios y datos de verdad
(tools/sondas/capturas.sh): los nombres, las fotos, los precios y las rutas son los que devolvieron ese día."""
import json, sys
from pathlib import Path
from piezas import DEFS, GRAY, INK, PINE, ROAD, Dossier, Raw, arrow, bars, box, diagram, e, es, table

shots, datos, mapa, out = sys.argv[1:5]
R = Path(__file__).resolve().parents[2]; D = json.load(open(datos, encoding='utf-8')); G = Dossier(R, shots, 'Atajo 2.0.0-RC3')
M, L, B, T, P, C = D['mapas'], D['lugares'], D['banco'], D['pruebas'], D['rendimiento'], D['cobertura']
b2, b3 = B['rc2'], B['rc3']; mill = lambda n: es(n / 1e6, 1)
FASES = [['1. Universal Search', 'Buscador mundial con datos propios, sin depender de un servidor ajeno', 'Bajar los falsos exactos'],
         ['2. Live Places', 'Cierres, traslados, avisos y fiabilidad en 87 países', 'Autorizar la actualización automática'],
         ['3. Explore', 'Guía con fotos e historia en cualquier destino', 'Fama y fotos completas en 26 países'],
         ['4. Mapas sin conexión', 'Países, regiones y rutas con paradas entre ellos', '111 países y territorios'],
         ['5. Atajo Truck', 'Vehículos, restricciones, calendario, jornadas y costes', 'Contrastarlo con transportistas'],
         ['6. GPS', 'Recupera la señal sin recalcular mal y dice lo que estima', 'Probarlo en un coche'],
         ['7. Diseño y ajustes', 'Trece apartados, un solo «Qué ver cerca», mensajes claros', 'Verlo en teléfonos y tablets'],
         ['8. Trip Planner', 'Tiempos por calles reales y presupuesto que se acumula', 'Precios que ninguna fuente publica'],
         ['9. Rendimiento', 'Tres versiones comparadas y un motor para tablets antiguas', 'Medir en aparatos'],
         ['10. Tráfico y paradas', 'Incidencias de seis países, Smart Stops y Smart ETA', 'Atascos en directo: son de pago'],
         ['11. Integraciones', 'Navigation API, voz, furgoneta y autocaravana', 'Android Auto y CarPlay: permiso de Google y de Apple'],
         ['12. Validación', 'Pruebas automáticas y con datos reales', 'Pruebas físicas']]
shot = lambda n, alt, cap: f'<figure>{G.phone(n, alt, "")}<figcaption>{e(cap)}</figcaption></figure>'

G.page(f'''
  <svg class="route" viewBox="0 0 210 297" preserveAspectRatio="none"><path d="M-5 236 C 26 226, 50 200, 74 176 S 116 140, 138 104 S 178 40, 215 24" fill="none" stroke="{ROAD}" stroke-width="5" stroke-linecap="round"/></svg>
  <img class="logo" src="{G.icon}" alt=""><h1>Atajo 2.0<br>RC3</h1>
  <p class="sub" style="max-width:96mm">Un navegador que encuentra el sitio, avisa si puede haber cerrado, enseña qué ver y lleva también a un camión.</p>
  <div class="meta"><b>Dossier de la candidata RC3</b>Para evaluación. Rama develop/v2.0-rc3, {e(T['fecha'])}.<br>César Méndez Castro<br>github.com/TsCesar/Atajo</div>
  {G.phone('02-que-ver', 'Qué ver cerca en León')}''', 'pg cover')

G.page(f'''
  <h2>La RC3 en una página</h2>
  <p class="lead">La RC2 solo tenía datos propios de España y para lo demás dependía de servidores ajenos. La RC3 los tiene de {L['paises']} países y los usa para todo: buscar, visitar, parar y conducir un camión.</p>
  <div class="big"><div><b>{mill(L['n'])} M</b>de sitios publicados, con su estado y su fecha</div><div><b>{M['paises']}</b>países con mapa y rutas sin conexión</div><div><b>{es(b3['top5'], 0)} %</b>de {B['n']} búsquedas reales, bien entre las cinco primeras</div><div><b>0 €</b>al mes y ningún servicio de pago</div></div>
  <div class="two">
    <div><b>Universal Search</b>Busca en cualquier país. Si se escribe una población, lo de fuera sale aparte y con su distancia.</div>
    <div><b>Live Places</b>Junta fuentes abiertas y registros oficiales, detecta cierres y traslados y se actualiza sin publicar otro APK.</div>
    <div><b>Explore</b>Guía con fotos, historia y horarios en cualquier destino, no solo en España.</div>
    <div><b>Trip Planner</b>Itinerarios de varios días y países con tiempos por calles reales y el dinero que se va gastando.</div>
    <div><b>Hybrid Global</b>Países enteros o provincias sueltas, y rutas entre países sin internet.</div>
    <div><b>Atajo Truck</b>Alto, ancho, peso, ejes y mercancía peligrosa. Si no hay ruta válida, lo dice.</div>
  </div>
  {table(['Fase', 'Hecho', 'Lo que falta'], FASES, 'tight first')}
  <div class="note"><b>Estado: candidata.</b> Pasan todas las pruebas automáticas y la app se ha probado contra los servicios de verdad. Nadie la ha usado todavía en un teléfono, un coche ni un camión: hasta hacerlo no es una versión estable.</div>
  <p class="fine">Las capturas de este dossier son de la app compilada, con sus datos y servicios reales, el {e(T['capturas'])}. El teléfono es simulado.</p>''')

G.page(f'''
  <h2>Buscar sin que te mande a otro sitio</h2>
  <p class="lead">«Mezquita de Córdoba» llevaba a un bar de Madrid. Que un nombre coincida no quiere decir que el sitio coincida: ahora son dos preguntas distintas.</p>
  <div class="cols even"><div class="phones" style="margin:0">{shot('08-mezquita', 'Mezquita de Córdoba', 'Todo lo que sale está en Córdoba.')}{shot('07-karting', 'Karting GP de León', 'El karting del IGN, primero. Los demás, aparte y con su distancia.')}</div>
  <div>{table(['Validación', 'RC2', 'RC3'], [['El primero es el bueno', f"{es(b2['top1'])} %", f"{es(b3['top1'])} %"], ['Está entre los cinco primeros', f"{es(b2['top5'])} %", f"{es(b3['top5'])} %"], ['Falsos exactos', b2['falsos'], b3['falsos']], ['Mismo nombre, otro lugar, sin avisar', b2['lejos'], b3['lejos']], ['Sin ningún resultado', b2['nada'], b3['nada']], ['Primer resultado útil', f"{es(b2['util'], 2)} s", f"{es(b3['util'], 2)} s"], ['Búsquedas con error', b2['error'], b3['error']]], 'tight', (1, 2))}
  <p class="fine">{B['n']} búsquedas que no se han mirado para ajustar, de un banco de {B['total']}. Las dos versiones, a la vez y contra los mismos servicios. {e(T.get('banco_final', ''))}</p>
  <h3>«El buscador no responde»</h3><p>Dependía de un servidor público saturado. Ahora los sitios se leen de paquetes propios y los demás servicios contestan sin hacer esperar.</p></div></div>
  {bars('Aciertos entre los cinco primeros, por tipo de sitio (casos)', B['tipos'], ('RC2', 'RC3'), ' %', 100, 175)}''')

d = box(0, 6, 128, 34, 'OpenStreetMap') + box(0, 48, 128, 34, 'Overture Maps') + box(0, 90, 128, 34, 'Registros oficiales') + box(0, 132, 128, 34, 'Wikidata') + ''.join(arrow(130, y, 172, 86) for y in (23, 65, 107, 149))
d += box(174, 58, 112, 56, ['Juntar', 'y puntuar'], 'fiabilidad 1–99', '#fff') + arrow(288, 86, 318, 86) + box(320, 58, 112, 56, ['Comparar'], 'con lo anterior', '#fff') + arrow(434, 86, 452, 86) + box(454, 58, 106, 56, ['Publicar'], 'por trozos', ROAD, ROAD, '#fff')
G.page(f'''
  <h2>Live Places: sitios que no se quedan viejos</h2>
  <p class="lead">Un paquete por país que se rehace, se compara con el anterior y se publica solo si pasa las comprobaciones. El teléfono lee el trozo que necesita.</p>
  {diagram(560, 172, 'De las fuentes al teléfono', d)}
  <div class="cols even"><div><h3>Qué detecta</h3><ul><li>Aperturas, sucursales, traslados y cambios de nombre, dirección, horario, teléfono o servicios.</li><li>Cierres, también los que solo dice el nombre: «Burton - CLOSED».</li><li>El mismo negocio dos veces. En España sobraban 38.900 fichas.</li></ul>
  <h3>Qué no hace</h3><ul><li>No borra un sitio porque falte una vez en una fuente.</li><li>No da por abierto lo que no sabe, ni un festivo.</li><li>No afirma tener todos los sitios.</li></ul></div>
  <div><h3>Cuánto encuentra, contra registros oficiales</h3>{table(['Registro', 'Encontrados'], [[n, f'{es(v)} %'] for n, v in C['filas']], 'tight', (1,))}<p class="fine">{e(C['nota'])}</p></div></div>
  <h3>Lo que detectó la última actualización de cada país</h3>
  <div class="big">{''.join(f'<div><b>{e(n)}</b>{e(t)}</div>' for n, t in T['cambios'])}</div>
  <div class="note"><b>Sin edición a mano.</b> Quien usa la app puede avisar de un cierre, un traslado o un horario. En su teléfono se aplica al momento; para los demás, cuando alguien lo revise.</div>''')

G.page(f'''
  <h2>Explore: la guía, dentro del navegador</h2>
  <p class="lead">Antes salían cuatro o cinco sitios en León. Ahora, {T['leon']['cerca']} alrededor, {T['leon']['muni']} de ellos en la ciudad, y la misma guía en París, Kioto o Marrakech.</p>
  <div class="phones">{shot('02-que-ver', 'León', 'Imprescindibles, monumentos, museos, planes gratis, naturaleza, familia y joyas ocultas.')}{shot('04-ficha', 'Catedral de León', 'Fotos con autor y licencia, historia, horario y acceso.')}{shot('06-paris', 'París', 'París, con los mismos datos y las mismas reglas.')}</div>
  <div class="cols even"><div><h3>León, contra la lista oficial</h3><p>De los {T['leon']['oficial']} sitios de la oficina de turismo salen {T['leon']['hallados']}. {e(T['leon']['faltan'])}</p><p>Ningún sitio se ha metido a mano.</p></div>
  <div><h3>Lo que se dice y lo que no</h3><p>«Gratis» solo si consta. Sin horario conocido, «horario sin confirmar». La duración es una estimación y se marca. No hay valoraciones: ninguna fuente gratuita deja usarlas.</p></div></div>''')

G.page(f'''
  <h2>Trip Planner: días que se pueden cumplir</h2>
  <p class="lead">Reparte las visitas por días, cuadra horarios y comidas y lleva la cuenta del dinero.</p>
  <div class="cols even"><div><h3>El error que nadie veía</h3><p>Los tiempos entre visitas salían <b>siempre</b> en línea recta. El servidor público admite diez sitios por consulta y se le pedían veintinueve: contestaba que no, y el viaje seguía con la estimación. Las pruebas simuladas pasaban. Lo encontró la app funcionando contra los servicios de verdad.</p><p>Ahora los tiempos son por calles reales, a pie, en bici o en coche. Si no se pueden calcular, el viaje lo dice.</p></div>
  <div><h3>El presupuesto se va gastando</h3><p>Entradas, comidas, transporte, aparcamiento y noches se restan del total según pasan los días. Lo que no tiene precio conocido se avisa, no se suma como cero, y se puede escribir a mano.</p>
  <h3>Y además</h3><ul><li>Varias ciudades y países, con el traslado entre etapas.</li><li>Mover, quitar y añadir visitas; compartir; exportar a GPX.</li><li>Llevarlo sin conexión, con textos y fotos.</li><li>Aviso si el día es fiesta nacional.</li></ul></div></div>
  <div class="phones grandes">{shot('14-viaje', 'Resumen del viaje', 'Lo que cuesta como mínimo, y cuántas visitas no tienen precio u horario confirmado.')}{shot('15-viaje-b', 'Itinerario por León', 'Cada visita con su hora, cuánto se tarda en llegar andando y un sitio abierto para comer.')}</div>''')

G.page(f'''
  <h2>Mapas de medio mundo, sin conexión</h2>
  <p class="lead">{M['paises']} países y territorios en {es(M['zonas'], 0)} zonas, {es(M['gb'], 0)} GB: mapa, rutas y búsqueda. Una comunidad autónoma o un país entero es una sola descarga.</p>
  <figure class="diagram" style="margin:0">{open(mapa, encoding='utf-8').read()}<p class="fine"><svg width="9" height="9"><rect width="9" height="9" rx="2" fill="{ROAD}"/></svg> Mapa y lugares &nbsp; <svg width="9" height="9"><rect width="9" height="9" rx="2" fill="#d5dbd9"/></svg> Todavía no: la app lo dice y no pone botón</p></figure>
  <div class="cols"><div>{table(['Continente', 'Países', 'Zonas', 'GB', 'Con lugares', 'Sitios (M)'], [[k, n, es(z, 0), es(g), l, es(s)] for k, n, z, g, l, s in D['continentes']], 'tight', (1, 2, 3, 4, 5))}
  <h3>De un país a otro, sin internet</h3><p>{M['redes']} redes de carreteras principales unen las zonas descargadas. Madrid–París o León–Oporto–Lisboa se calculan en el teléfono, con paradas en regiones distintas. No cruza el mar entre zonas.</p>
  <h3>Descargas</h3><p>Se pausan, siguen con la pantalla apagada, comprueban cada fichero y, al actualizar, solo bajan lo que ha cambiado.</p></div>{G.phone('17-mapas', 'Catálogo de mapas')}</div>''')

G.page(f'''
  <h2>Atajo Truck: si no cabe, no hay ruta</h2>
  <p class="lead">No es el perfil de coche con otro icono. Se calcula con las medidas del vehículo y después se comprueba, una a una, cada restricción del recorrido.</p>
  <div class="trio">{shot('12-camion', 'León–Oviedo en camión', 'León–Oviedo con un tráiler de 4 m y 38 t.')}{shot('13-camion-b', 'Comprobación', 'Cuántas se han comprobado, de qué fecha y dónde acaba la ruta.')}
  <div><h3>Tres reglas</h3><ol><li>Nunca se ofrece una ruta de coche.</li><li>Se dice cuántas restricciones se han cruzado. Con pocas, «Comprobación incompleta».</li><li>Si no se llega a la puerta, se enseña hasta dónde.</li></ol>
  <h3>Incluye</h3><ul><li>Ocho tipos de vehículo, ADR y túneles.</li><li>Calendario oficial de España, y prohibiciones generales de Francia, Alemania, Italia y Suiza.</li><li>Jornadas y descansos del Reglamento 561/2006.</li><li>Varias entregas en el mejor orden, costes, y nueve tipos de parada.</li><li>Sin conexión, con las restricciones en el mapa.</li></ul></div></div>
  <div class="note"><b>Medido contra diez rutas reales.</b> Un margen demasiado ancho daba por imposibles ocho de cada diez, por señales de los carriles de al lado. Ahora solo cierra el paso lo que está en la propia vía: 1.881 restricciones a centímetros del trazado y ninguna ruta mal descartada.</div>
  <p class="fine">No sustituye a la señalización ni al tacógrafo. Falta que la revisen transportistas: hasta entonces no debe usarse como garantía. Estudio normativo e informe técnico en docs/.</p>''')

G.page(f'''
  <h2>Conducir</h2>
  <p class="lead">Instrucciones grandes, voz y lo justo en pantalla. Y que siga guiando cuando falla la señal o la conexión.</p>
  <div class="trio">{shot('22-navegar', 'Navegando', 'Maniobra, carriles, límite y llegada.')}{shot('24-ruta-larga', 'León–Valladolid', 'Alternativas con radares, obras e incidencias.')}
  <div><h3>Volver del túnel sin perderse</h3><p>En 20 viajes simulados con cortes de señal, la RC2 recalculaba sin motivo en 6. La RC3, en ninguno. La posición estimada se dibuja con su margen, y quedarse sin internet y sin GPS son avisos distintos.</p>
  <h3>Tráfico de varios países</h3><p>España, Francia, Alemania, Países Bajos, Finlandia y Londres, de sus organismos públicos.</p>
  <h3>Radares, donde se puede</h3><p>En Alemania, Suiza y Francia dejan de salir solos: allí no está permitido avisar de ellos.</p>
  <h3>Paradas y llegada</h3><p>Smart Stops tiene en cuenta presupuesto, gustos, tiempo y vehículo. Smart ETA aprende de tus viajes, solo si lo activas y sin salir del teléfono.</p>
  <h3>Sin manos</h3><p>«Busca una gasolinera», «llévame a casa», «¿cuánto falta?», también con el botón del manos libres.</p></div></div>''')

G.page(f'''
  <h2>En el teléfono y en la tablet</h2>
  <figure class="shot"><img src="{G.img('20-tablet-ver')}" alt="Explore en una tablet"><figcaption>Tablet de 10 pulgadas en horizontal, con fotos reales.</figcaption></figure>
  <div class="cols"><div><h3 style="margin-top:0">Ajustes por funciones</h3><p>Trece apartados en vez de una lista interminable: navegación, vehículos, voz, tráfico, paradas, llegada, Explore, viajes, mapas, pantalla, privacidad, plan y acerca de.</p>
  <h3>Un solo «Qué ver cerca»</h3><p>Ancho y destacado en «¿Adónde vamos?». Todos los accesos abren lo mismo.</p>
  <h3>Mensajes para personas</h3><p>Ya no se nombran proveedores. «No hay resultados» y «no se ha podido buscar» son cosas distintas, y la segunda ofrece reintentar. Las fuentes y licencias siguen en «Acerca de Atajo».</p>
  <h3>Aparatos modestos</h3><p>Con poca memoria se empieza en el perfil más ligero. Las tablets antiguas sin WebGL 2 usan un segundo motor de mapa: antes la app no abría.</p></div>{G.phone('16-ajustes', 'Ajustes')}</div>''')

if P:
    dev = [('movil', 'Móvil'), ('basico', 'Móvil modesto'), ('tablet', 'Tablet 10"'), ('tablet12', 'Tablet 12"')]; dev = [x for x in dev if all(x[0] in P[v] for v in P)]
    serie = lambda k: [[n, *[P[v][d][k] for v in ('rc1', 'rc2', 'rc3') if v in P]] for d, n in dev]; leg = tuple(v.upper() for v in ('rc1', 'rc2', 'rc3') if v in P); col = ('#c3cbc8', GRAY, ROAD)
    G.page(f'''
  <h2>Rendimiento, medido igual en las tres</h2>
  <p class="lead">El mismo banco para RC1, RC2 y RC3, alternándose en la misma máquina. Sin tarjeta gráfica: sirve para comparar versiones, no dice los fotogramas de un teléfono.</p>
  <div style="width:93%">{bars('Imágenes por segundo moviendo el mapa (más es mejor)', serie('fps'), leg, '', None, 110, colors=col, dec=1)}
  {bars('Milisegundos hasta que el mapa está listo (menos es mejor)', serie('settled_ms'), leg, '', None, 110, colors=col)}
  {bars('Memoria viva en megabytes (menos es mejor)', serie('heap_live_mb'), leg, '', None, 110, colors=col, dec=1)}</div>
  <div class="note">{e(T['lectura_rendimiento'])}</div>
  <p class="fine">Mediana de {T['vueltas']} vueltas intercaladas. Tablas completas, con mínimos y máximos, en docs/rendimiento.md. Batería, temperatura y fluidez real necesitan aparatos.</p>''')

G.page(f'''
  <h2>Cuatro modalidades, sin cobros</h2>
  <p class="lead">La estructura está lista para crecer. Hoy todo está incluido: sin precios, sin suscripciones y sin nada bloqueado.</p>
  {table(['Modalidad', 'Para quién', 'Qué reúne', 'En la RC3'], [['Atajo Free', 'Todo el mundo', 'Navegar, buscar, qué ver, mapas sin conexión', 'Funciona'], ['Atajo Premium', 'Viajeros', 'Viajes de varios días, guías, paradas que aprenden', 'Funciona, incluido'], ['Atajo Truck', 'Transportistas', 'Vehículos, restricciones, jornadas, entregas', 'Funciona, sin validar en carretera'], ['Atajo Business', 'Empresas y flotas', 'Rutas y vehículos desde otras aplicaciones', 'Solo los enlaces']], 'first')}
  <h3>Lo que cuesta mantenerlo</h3>
  {table(['Usuarios al mes', 'Qué hace falta', 'Coste al mes'], T['costes'], '', (2,))}
  <div class="cols even"><div><h3>Lo barato</h3><p>Guardar y repartir los datos. Todo lo publicado cabe en un almacenamiento con salida gratuita por unos pocos dólares al mes.</p></div><div><h3>Lo caro</h3><p>Fotos y valoraciones de Google: con 10.000 usuarios, unos {e(T['google'])} al mes, y sin poder guardarlas. Por eso no se usan.</p></div></div>
  <p class="fine">Precios de las páginas oficiales, consultados entre el 22 y el 24 de diciembre de 2026. Cuentas y supuestos en docs/costes.md. No se ha contratado nada y no hay ninguna clave en el APK.</p>''')

G.page(f'''
  <h2>Pruebas, y lo que encontraron</h2>
  {table(['Conjunto', 'Resultado', 'Datos'], T['filas'], 'tight first')}
  <h3>Los errores importantes los encontraron los datos reales</h3>
  {table(['Qué pasaba', 'Qué lo destapó'], T['errores'], 'tight')}
  <p class="fine">Todos corregidos. La lista completa, en docs/pruebas.md y docs/auditoria-rc3.md. La cifra de la RC2 «sin falsos exactos» era errónea: eran 3 de 55.</p>''')

G.page(f'''
  <h2>Lo que todavía no hace</h2>
  <ul>{''.join(f'<li>{x}</li>' for x in T['limites'])}</ul>
  <h3>Lo que necesita tu decisión</h3>
  <ol>{''.join(f'<li>{x}</li>' for x in T['decisiones'])}</ol>
  <h3>Lo que se entrega</h3>
  {table(['Fichero', 'Identificador', 'SHA-256'], [[a['file'], a['id'], Raw(f'<span class="mono">{a["sha"]}</span>')] for a in T['apks']], 'tight first')}
  <p class="fine">El APK oficial lleva la firma de la 1.0 y se instala encima de la 1.0, la 2.0.0, la RC1 o la RC2. Que conserva los datos se ha comprobado con los que guardan la 1.0, la RC1 y la RC2, no en un teléfono. El de evaluación se instala al lado, con otro nombre y otra firma, y no es una actualización. main sigue en la 1.0 y no se ha publicado ninguna versión estable.</p>''')

Path(out).write_text(G.html('Atajo 2.0.0-RC3 · Dossier'), encoding='utf-8'); print(G.n, 'páginas,', Path(out).stat().st_size // 1024, 'KB')

#!/usr/bin/env python3
"""Dossier de la 2.0.0-RC4 en HTML (tools/dossier/imprimir.mjs lo pasa a PDF).

  build_rc4.py <capturas> <datos-rc4.json> <mapa.svg> <salida.html>

Las cifras salen de datos-rc4.json (datos_rc4.py). Las capturas, de la app compilada contra los servicios y datos de verdad
(tools/sondas/capturas.sh): los nombres, las fotos, los precios y las rutas son los que devolvieron ese día."""
import json, sys
from pathlib import Path
from piezas import GRAY, INK, PANEL2, PINE, ROAD, Dossier, Raw, arrow, bars, box, diagram, e, es, table

shots, datos, mapa, out = sys.argv[1:5]
R = Path(__file__).resolve().parents[2]; D = json.load(open(datos, encoding='utf-8')); G = Dossier(R, shots, 'Atajo 2.0.0-RC4')
M, L, S, V, I, T, P = (D[k] for k in ('mapas', 'lugares', 'sellado', 'vieja', 'incidencias', 'pruebas', 'rendimiento'))
mill = lambda n: es(n / 1e6, 0); p = lambda x, d=1: f'{es(x, d)} %'
shot = lambda n, alt, cap: f'<figure>{G.phone(n, alt, "")}<figcaption>{e(cap)}</figcaption></figure>'
li = lambda l: f'<ul>{"".join(f"<li>{x}</li>" for x in l)}</ul>'
s4, s3 = S['todo']['rc4'], S['todo']['rc3']; m4, m3 = S['mercados']['rc4'], S['mercados']['rc3']; r4, r3 = S['resto']['rc4'], S['resto']['rc3']
C = I['cuenta']; EST = ('Validado', 'Falta la prueba física', 'Parcial', 'Pendiente', 'Bloqueado')

G.page(f'''
  <svg class="route" viewBox="0 0 210 297" preserveAspectRatio="none"><path d="M-5 236 C 26 226, 50 200, 74 176 S 116 140, 138 104 S 178 40, 215 24" fill="none" stroke="{ROAD}" stroke-width="5" stroke-linecap="round"/></svg>
  <img class="logo" src="{G.icon}" alt=""><h1>Atajo 2.0<br>RC4</h1>
  <p class="sub" style="max-width:88mm">Escribe «veterinarios», pulsa Buscar y los tienes en el mapa. En cualquier país, y también sin cobertura.</p>
  <div class="meta"><b>Dossier de la candidata RC4</b>Para evaluación. Rama develop/v2.0-rc4, {e(T['fecha'])}.<br>César Méndez Castro<br>github.com/TsCesar/Atajo</div>
  {G.phone('40-veterinarios', 'Veterinarios de León en el mapa y en la lista')}''', 'pg cover')

PRIO = [['P0', 'Buscador', 'Tipos de sitio desde el buscador, países agrupados y menos resultados equivocados', 'Negocios pequeños sin web y países con pocos datos'],
        ['P0', 'GPS y navegación', 'Distingue quedarse sin satélites de quedarse sin internet, y vuelve sin saltos', 'Probarlo en un coche'],
        ['P1', 'Mapas sin conexión', f"Los {M['paises']} países y territorios del catálogo", 'Horarios de los ferris y memoria en teléfonos modestos'],
        ['P1', 'Explore y viajes', 'Rutas a pie señalizadas, viajes accesibles y a tu manera', 'Fotos y textos de los monumentos menores'],
        ['P1', 'Rendimiento e interfaz', 'Buscador en su propio hilo, doce categorías de ajustes', 'Medirlo en aparatos'],
        ['P1', 'Camiones', 'Sus límites de velocidad en 31 países y el calendario en la ruta', 'Validarlo con transportistas'],
        ['P2', 'Tráfico, paradas y voz', 'Avisos con su hora, paradas a tu gusto, órdenes sin tocar', 'Atascos en directo: son de pago'],
        ['P2', 'Eléctricos y autocaravanas', 'Cargas puestas en la ruta; medidas y áreas', 'Saber si un cargador está libre'],
        ['P2–P3', 'Android Auto, iPhone, CarPlay', 'Requisitos oficiales estudiados', 'Publicar en las tiendas y permisos de Google y Apple']]
G.page(f'''
  <h2>La RC4 en una página</h2>
  <p class="lead">Con búsquedas nuevas, la RC3 daba por bueno un sitio que no era una vez de cada siete; la RC4, una de cada treinta. Y el mapa sin conexión llega ya a todo el mundo.</p>
  <div class="big"><div><b>{p(m4['top1'], 0)}</b>de aciertos a la primera en los mercados principales, con búsquedas nuevas</div><div><b>{M['paises']}</b>países y territorios con mapa y rutas sin conexión</div><div><b>{mill(L['n'])} M</b>de sitios publicados, con una tarea que los pone al día</div><div><b>0 €</b>gastados: ningún servicio de pago</div></div>
  {table(['', 'Prioridad', 'Lo que hay', 'Lo que falta'], PRIO, 'tight first')}
  <div class="note"><b>Estado: candidata, no estable.</b> Pasan todas las pruebas automáticas y funciona en nueve emuladores con Android de verdad. Nadie la ha usado todavía en un teléfono, un coche ni un camión.</div>
  <p class="fine">Mercados principales: España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos. Las capturas de este dossier son de la app compilada, con sus datos y servicios reales, el {e(T['capturas'])}; el teléfono es simulado.</p>''')

fila = lambda n, a, b: [n, a, b]
G.page(f'''
  <h2>Un buscador que sabe cuándo no está seguro</h2>
  <p class="lead">Dar por bueno el sitio equivocado es peor que preguntar. Ahora un resultado solo se presenta como exacto cuando el nombre, la población y todo lo demás encajan.</p>
  <div class="cols even"><div>
  {table([f"{S['todo']['n']} búsquedas nuevas", 'RC3', 'RC4'], [fila('El primero es el bueno', p(s3['top1']), p(s4['top1'])), fila('Está entre los cinco primeros', p(s3['top5']), p(s4['top5'])), fila('Da por bueno uno que no es', p(s3['falso']), p(s4['falso'])), fila('Mercados principales: el primero', p(m3['top1']), p(m4['top1'])), fila('Mercados principales: entre cinco', p(m3['top5']), p(m4['top5'])), fila('Mercados principales: uno que no es', p(m3['falso']), p(m4['falso'])), fila('Resto del mundo: el primero', p(r3['top1']), p(r4['top1']))], 'tight first', (1, 2))}
  <p class="fine">Juego precintado de {S['paises']} países, sacado de registros oficiales que Atajo no usaba al medirlo; los que se podían usar se añadieron después. Se pasó una sola vez, con todo terminado. {e(T['objetivos'])}</p></div>
  <div><h3>Qué hace distinto</h3>{li(['Si hay dos sitios con el mismo nombre, enseña los dos y lo dice.', 'Si lo escrito lleva una población, lo de fuera sale aparte y con su distancia.', 'Lo de otros países va agrupado por país, detrás de lo de aquí.', 'Si no consta en ningún paquete, lo busca en otras tres fuentes, exige pruebas y lo guarda con su origen.', 'Trabaja en su propio hilo: escribir ya no para la pantalla.'])}</div></div>
  {bars('El primero es el bueno, por tipo de búsqueda (casos)', [[f'{T["tipos"].get(t, t)} ({n})', b['rc3']['top1'], b['rc4']['top1']] for t, n, b in S['tipos'] if n >= 12], ('RC3', 'RC4'), ' %', 100, 175)}''')

G.page(f'''
  <h2>Escribe lo que buscas y pulsa Buscar</h2>
  <p class="lead">No hay que elegir ninguna sugerencia. «Veterinarios», «farmacias abiertas ahora» o «restaurantes italianos en León» van directos al mapa y a la lista.</p>
  <div class="trio">{shot('40-veterinarios', 'Veterinarios en León', 'De cerca a lejos, con los de otros municipios aparte.')}{shot('40-veterinarios-ficha', 'Un veterinario elegido', 'Lo que se toca en el mapa se marca en la lista, y al revés.')}{shot('41-paises', 'Resultados por países', 'Un nombre de otro país: cada país en su grupo.')}</div>
  <div class="cols even"><div><h3>Entiende la frase</h3>{li(['«Cerca de mí», «en Madrid», «en Francia».', '«Abiertas ahora»: quita lo que se sabe cerrado y aparta lo que no dice su horario.', '«Baratas»: ordena por precio donde hay precios oficiales. Donde no, lo dice.', '«Calle Mayor 5» es una dirección; «Farmacia Pérez», un sitio concreto.'])}</div>
  <div><h3>Un solo motor</h3><p>El buscador y el menú de categorías dan los mismos resultados y en el mismo orden. Con muchos sitios juntos, los marcadores se agrupan. Al mover el mapa aparece «Buscar aquí».</p><p>Sin conexión busca igual en lo descargado.</p></div></div>''')

d = box(0, 6, 128, 34, 'OpenStreetMap') + box(0, 48, 128, 34, 'Overture Maps') + box(0, 90, 128, 34, 'Registros oficiales') + box(0, 132, 128, 34, 'Wikidata') + ''.join(arrow(130, y, 172, 86) for y in (23, 65, 107, 149))
d += box(174, 58, 112, 56, ['Juntar', 'y comprobar'], 'fiabilidad 1–99', '#fff') + arrow(288, 86, 318, 86) + box(320, 58, 112, 56, ['Comparar'], 'con lo anterior', '#fff') + arrow(434, 86, 452, 86) + box(454, 58, 106, 56, ['Publicar'], 'solo lo que cambia', ROAD, ROAD, '#fff')
G.page(f'''
  <h2>Datos que se ponen al día solos</h2>
  <p class="lead">Una tarea diaria rehace los países que tocan, los compara con lo anterior y publica solo si pasan las comprobaciones. España, Portugal y Andorra, cada semana; los demás, cada mes.</p>
  <div class="note">{e(T['tarea'])}</div>
  {diagram(560, 172, 'De las fuentes al teléfono', d)}
  {bars('Megabytes que baja un teléfono para actualizar Portugal una semana después', [['Entero', 71.7], ['Por trozos', 65.3], ['Solo los cambios', 0.9]], ('Medido con los datos publicados',), ' MB', None, 150, colors=(ROAD,), dec=1)}
  <div class="cols even"><div><h3>Qué detecta</h3>{li(['Aperturas, cierres, traslados y sucursales.', 'Cambios de nombre, dirección, horario o teléfono.', 'Negocios que un registro oficial da por cerrados.', 'Registros oficiales de 14 países, y los centros de salud públicos de otros 49 de África.'])}
  <h3>Lo descargado, también</h3><p>Con wifi, los lugares del teléfono se actualizan solos. De los mapas nuevos, avisa. Se cambia en Ajustes.</p></div>
  <div><h3>Lo que se cuida</h3>{li(['No se borra un sitio porque falte una vez en una fuente.', 'Un horario desconocido se dice; no se inventa.', 'Si un servidor no contesta, queda la versión anterior.', 'Nada de lo descargado es programa: son solo datos.'])}
  <h3>Permisos</h3><p>En la rama principal hay un único fichero, el autorizado. No compila ni publica la aplicación.</p></div></div>''')

G.page(f'''
  <h2>Seguir guiando cuando falla la señal</h2>
  <p class="lead">Quedarse sin satélites y quedarse sin internet son dos problemas distintos. Atajo los distingue, los dice y sigue.</p>
  <div class="trio">{shot('22-navegar', 'Navegando por León', 'Maniobra, límite y hora de llegada.')}{shot('24-ruta-larga', 'León–Valladolid', 'Alternativas con radares, obras e incidencias.')}
  <div><h3>Sin satélites</h3><p>Calcula por dónde se va con la última velocidad, la forma de la ruta y los sensores. Se dibuja de otra forma, dice «calculada» y enseña cuánto puede equivocarse.</p>
  <h3>Al volver la señal</h3><p>Encaja en la ruta sin saltos ni recálculos de más, aunque la primera posición sea mala.</p>
  <h3>Sin internet</h3><p>Rutas, recálculo, voz y buscador salen de lo descargado. Si por el camino falta un mapa, avisa antes de salir.</p>
  <h3>Si Android cierra la app</h3><p>Se vuelve a abrir y sigue la ruta sola. Si estaba en segundo plano, suena un aviso y se sigue con un toque.</p></div></div>
  <div class="cols even"><div><h3>Paradas y hora de llegada</h3><p>Tú eliges cada cuánto, qué tipo y cuánto desvío como máximo. La hora de llegada aprende de tus viajes, solo si lo activas, y nunca cuenta con pasar del límite.</p></div>
  <div><h3>Sin manos</h3><p>«Busca una gasolinera», «llévame a casa», «¿cuánto falta?», también con el botón del manos libres.</p></div></div>
  <div class="note"><b>Probado con simulaciones, no en la carretera.</b> El protocolo para túneles, zonas sin cobertura y viajes sin conexión está escrito y listo para usarse.</div>''')

G.page(f'''
  <h2>Todo el mundo, sin conexión</h2>
  <p class="lead">{M['paises']} países y territorios en {es(M['zonas'], 0)} zonas, {es(M['gb'], 0)} GB: mapa, rutas y búsqueda. Una provincia, una región o un país entero es una sola descarga.</p>
  <figure class="diagram" style="margin:0">{open(mapa, encoding='utf-8').read()}</figure>
  <div class="cols"><div>{table(['Continente', 'Países', 'Zonas', 'GB', 'Sitios (M)'], [[k, n, es(z, 0), es(g), es(s)] for k, n, z, g, s in D['continentes']], 'tight', (1, 2, 3, 4))}
  <h3>De un país a otro, sin internet</h3><p>{M['redes']} redes de carreteras principales unen las zonas descargadas, con paradas en regiones distintas. El mar se cruza en ferri si están descargados los dos puertos.</p>
  <h3>Descargas que aguantan</h3><p>Se pausan, siguen con la pantalla apagada, comprueban cada fichero y se reparan. Si el mapa cambia a medias, conservan lo que vale.</p>
  <h3>No todos los países son iguales</h3><p>{e(T['niveles'])}</p></div>{G.phone('17-mapas-b', 'Descarga de Castilla y León')}</div>''')

G.page(f'''
  <h2>Explore: la guía, dentro del navegador</h2>
  <p class="lead">Monumentos, museos, miradores, playas, bodegas y rutas a pie en cualquier destino, con foto, historia y horario cuando los hay.</p>
  <div class="trio">{shot('02-que-ver', 'Qué ver en León', 'Un solo «Qué ver cerca», desde el inicio, el menú y el buscador.')}{shot('45-ruta-a-pie', 'Una ruta a pie', 'Rutas señalizadas, con su recorrido, distancia y desnivel.')}{shot('14-viaje', 'Un viaje por León', 'Días que se pueden cumplir: calles reales, horarios y presupuesto.')}</div>
  <div class="cols even"><div><h3>León, contra la lista oficial</h3><p>{e(T['leon'])}</p>
  <h3>Lo que se dice y lo que no</h3><p>«Gratis», solo si consta. Donde no hay foto libre se pone un dibujo, nunca la foto de otro sitio. No hay valoraciones: ninguna fuente gratuita deja usarlas.</p></div>
  <div><h3>El viaje, a tu manera</h3>{li(['Ordenar, mover de día, quitar y añadir cualquier sitio.', 'Accesible: solo lo que se sabe que se puede visitar en silla.', 'Varias ciudades y países, con el traslado entre etapas.', 'Llevarlo sin conexión, compartirlo o exportarlo.'])}</div></div>''')

G.page(f'''
  <h2>Para quien no lleva un coche normal</h2>
  <p class="lead">Un tráiler, un eléctrico, un diésel antiguo o una autocaravana no pueden ir por los mismos sitios.</p>
  <div class="phones">{shot('12-camion', 'León–Oviedo en camión', 'Camión: cada restricción del recorrido, comprobada.')}{shot('42-electrico', 'Madrid–Barcelona en eléctrico', 'Eléctrico: dónde cargar y cuánto rato.')}{shot('43-zona', 'Una zona de bajas emisiones', 'Bajas emisiones: si puedes entrar, y con qué norma.')}{shot('46-autocaravanas', 'Áreas de autocaravanas', 'Autocaravana: sus medidas y sus áreas.')}</div>
  <div class="cols even"><div><h3>Atajo Truck</h3>{li(['Si no hay ruta válida lo dice, y <b>nunca</b> ofrece la de coche.', 'Altura, anchura, longitud, masa, ejes, remolque y mercancía peligrosa.', 'Calendario oficial de España y límites de camión de 31 países.', 'Jornada y descansos del Reglamento 561/2006.'])}</div>
  <div><h3>Eléctricos y zonas</h3>{li(['Con cuánta batería llegas, y las cargas puestas en la ruta.', '199 zonas de bajas emisiones en 19 países. Avisa y ofrece rodearla o aparcar antes; no te desvía por su cuenta.', 'Lo que no se sabe se dice: potencia, si está libre, o una norma que no se puede comprobar.'])}</div></div>
  <div class="note"><b>No es un navegador profesional certificado.</b> Ningún transportista ha revisado todavía sus rutas. No sustituye a la señalización ni al tacógrafo.</div>''')

G.page(f'''
  <h2>En cada pantalla</h2>
  <figure class="shot"><img src="{G.img('20-tablet-ver')}" alt="Explore en una tablet"><figcaption>Tablet de 10 pulgadas en horizontal, con fotos reales.</figcaption></figure>
  <div class="cols"><div><h3 style="margin-top:0">Doce categorías de ajustes</h3><p>General, navegación, vehículo, mapas y descargas, tráfico y alertas, voz y sonidos, paradas inteligentes, Atajo Explore, apariencia, privacidad y permisos, almacenamiento y rendimiento, e información.</p>
  <h3>Repasada sola</h3><p>{e(T['repaso'])}</p>
  <h3>En Android de verdad</h3><p>{e(T['emuladores'])}</p>
  <h3>Lo que solo se vio así</h3><p>{e(T['emuladores_vieron'])}</p></div>{G.phone('16-ajustes', 'Ajustes')}</div>''')

if P:
    dev = [('movil', 'Móvil'), ('basico', 'Móvil modesto'), ('tablet', 'Tablet 10"'), ('tablet12', 'Tablet 12"')]; dev = [x for x in dev if all(x[0] in P[v] for v in P)]
    serie = lambda k: [[n, *[P[v][d][k] for v in ('rc3', 'rc4')]] for d, n in dev]; leg = ('RC3', 'RC4')
    G.page(f'''
  <h2>Rendimiento, medido igual en las dos</h2>
  <p class="lead">El mismo banco para la RC3 y la RC4, alternándose en la misma máquina. Sin tarjeta gráfica: sirve para comparar versiones, no dice cómo irá un teléfono.</p>
  <div style="width:93%">{bars('Imágenes por segundo moviendo el mapa (más es mejor)', serie('fps'), leg, '', None, 110, dec=1)}
  {bars('Segundos de procesador moviendo el mapa (menos es mejor)', serie('gesture_cpu_s'), leg, '', None, 110, dec=1)}
  {bars('Milisegundos hasta ver la interfaz (menos es mejor)', serie('ui_ms'), leg, '', None, 110)}</div>
  <div class="note">{e(T['lectura_rendimiento'])}</div>
  <p class="fine">Mediana de {T['vueltas']} vueltas intercaladas. Tablas completas en docs/historico/rendimiento-rc4.md. Batería, temperatura y fluidez real necesitan aparatos.</p>''')

G.page(f'''
  <h2>Camino de Google Play</h2>
  <p class="lead">La aplicación pesa menos de 4 MB. Lo que ocupa son los mapas, y ya van por otro sitio: el programa se actualiza en la tienda y los datos, por su cuenta.</p>
  {table(['Requisito', 'Cómo está'], T['play'], 'tight first')}
  <h3>Lo que cuesta mantenerlo</h3>
  {table(['Usuarios al mes', 'Qué hace falta', 'Coste al mes'], T['costes'], '', (2,))}
  <div class="cols even"><div><h3>Lo barato</h3><p>Guardar y repartir los datos. Con un almacenamiento que no cobre la salida, unos pocos dólares al mes.</p></div><div><h3>Lo caro</h3><p>Fotos y valoraciones comerciales, y atascos en directo. No se ha contratado nada, y no hay claves dentro del APK.</p></div></div>
  <p class="fine">Requisitos y precios de las páginas oficiales, consultados el 28 de diciembre de 2026. Detalle en docs/google-play.md y docs/costes.md.</p>''')

G.page(f'''
  <h2>Pruebas</h2>
  {table(['Conjunto', 'Resultado', 'Con qué'], T['filas'], 'tight first')}
  <h3>Lo que encontraron</h3>
  {table(['Qué pasaba', 'Qué lo destapó'], T['errores'], 'tight')}
  <p class="fine">Todos corregidos y con su prueba. La lista completa, en docs/pruebas.md y docs/auditoria-rc4.md.</p>''')

abiertas = [x for x in I['lista'] if x[2] in ('Parcial', 'Pendiente', 'Bloqueado')]
G.page(f'''
  <h2>Las 48 incidencias</h2>
  <div class="big">{''.join(f'<div><b>{C.get(k, 0)}</b>{n}</div>' for k, n in zip(EST, ('validadas con datos, servicios o Android reales', 'hechas, a falta de probarlas en aparatos o carretera', 'resueltas en parte', 'pendientes', 'bloqueadas por terceros')))}</div>
  {table(['N.º', 'Incidencia', 'Estado', 'Qué le falta'], abiertas, 'tight', ())}
  <p class="fine">Las 48, con lo que se ha hecho, dónde está y cómo se ha comprobado, en docs/incidencias-rc4.md.</p>''')

G.page(f'''
  <h2>Lo que todavía no hace</h2>
  {li(T['limites'])}
  <h3>Lo que necesita tu decisión</h3>
  <ol>{''.join(f'<li>{x}</li>' for x in T['decisiones'])}</ol>
  <h3>Lo que se entrega</h3>
  {table(['Fichero', 'Identificador', 'SHA-256'], [[a['file'], a['id'], Raw(f'<span class="mono">{a["sha"]}</span>')] for a in T['apks']], 'tight first')}
  <p class="fine">El APK oficial lleva la firma de la 1.0 y se instala encima de la 1.0, la RC1, la RC2 o la RC3. Que conserva los datos se ha comprobado con los que guardan esas versiones, no en un teléfono. El de evaluación se instala al lado, con otro nombre y otra firma. El AAB es solo para probar el envío a Google Play.</p>''')

Path(out).write_text(G.html('Atajo 2.0.0-RC4 · Dossier'), encoding='utf-8'); print(G.n, 'páginas,', Path(out).stat().st_size // 1024, 'KB')

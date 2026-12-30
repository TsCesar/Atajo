#!/usr/bin/env python3
"""Dossier de la 2.0.0-RC5 en HTML (tools/dossier/imprimir.mjs lo pasa a PDF).

  build_rc5.py <capturas> <datos-rc5.json> <mapa.svg> <salida.html>

Las cifras salen de datos-rc5.json (datos_rc5.py). Las capturas, de la app compilada contra los servicios y datos de verdad (tools/sondas/capturas.sh) y de
los emuladores de Android (tools/emulador): los nombres, las fotos y las rutas son los que devolvieron ese día."""
import json, sys
from pathlib import Path
from piezas import GRAY, PINE, ROAD, Dossier, Raw, arrow, bars, box, diagram, e, es, table

shots, datos, mapa, out = sys.argv[1:5]
R = Path(__file__).resolve().parents[2]; D = json.load(open(datos, encoding='utf-8')); G = Dossier(R, shots, 'Atajo 2.0.0-RC5')
M, L, S, Q, I, V, T = D['mapas'], D['lugares'], D['sellado'], D['conocidas'], D['i33'], D['i48'], D['pruebas']
mill = lambda n: es(n / 1e6, 0); p = lambda x, d=1: f'{es(x, d)} %'
shot = lambda n, alt, cap: f'<figure>{G.phone(n, alt, "")}<figcaption>{e(cap)}</figcaption></figure>'
li = lambda l: f'<ul>{"".join(f"<li>{x}</li>" for x in l)}</ul>'
TRES, DOS = ('RC3', 'RC4', 'RC5'), ('RC4', 'RC5'); C3, C2 = ('#c9d0d3', GRAY, ROAD), (GRAY, ROAD)
s4, s5 = S['todo']['rc4'], S['todo']['rc5']; m4, m5 = S['mercados']['rc4'], S['mercados']['rc5']; q4, q5 = Q['todo']['rc4'], Q['todo']['rc5']
C = I['cuenta']

G.page(f'''
  <svg class="route" viewBox="0 0 210 297" preserveAspectRatio="none"><path d="M-5 236 C 26 226, 50 200, 74 176 S 116 140, 138 104 S 178 40, 215 24" fill="none" stroke="{ROAD}" stroke-width="5" stroke-linecap="round"/></svg>
  <img class="logo" src="{G.icon}" alt=""><h1>Atajo 2.0<br>RC5</h1>
  <p class="sub" style="max-width:88mm">El mapa vuelve a ir pegado al dedo. Y el buscador entiende lo que quieres decir, en 66 idiomas.</p>
  <div class="meta"><b>Dossier de la candidata RC5</b>Para evaluación. Rama develop/v2.0-rc5, {e(T['fecha'])}.<br>César Méndez Castro<br>github.com/TsCesar/Atajo</div>
  {G.phone('50-chinos', 'Restaurantes chinos y bazares de León, por separado')}''', 'pg cover')

G.page(f'''
  <h2>La RC5 en una página</h2>
  <p class="lead">La RC4 se probó por fin en un aparato de verdad, una tablet, y falló en lo más básico. Esta versión empieza por ahí.</p>
  <div class="big"><div><b>33</b>incidencias encontradas en la tablet: {C.get('Corregida', 0)} corregidas, {C.get('A confirmar en un aparato', 0)} a falta de confirmarlas en un aparato y {C.get('Parcial', 0)} resueltas en parte</div><div><b>9</b>idiomas en la aplicación y 66 en el buscador</div><div><b>{M['paises']}</b>países y territorios con mapa sin conexión, que ahora se renuevan solos</div><div><b>0 €</b>gastados: ningún servicio de pago</div></div>
  {table(['Lo que falló', 'Por qué', 'Ahora'], T['pagina'], 'tight first')}
  <div class="note"><b>Estado: candidata, no estable.</b> Pasa todas las pruebas automáticas y funciona en diez emuladores con Android de verdad. Las de la RC4 también pasaban, así que se han cambiado las pruebas, y no solo el programa. <b>Nadie ha usado todavía la RC5 en un aparato.</b></div>
  <p class="fine">Las capturas de este dossier son de la app compilada, con sus datos y servicios reales, el {e(T['capturas'])}; el teléfono es simulado, salvo donde se dice.</p>''')

G.page(f'''
  <h2>El mapa, pegado al dedo</h2>
  <p class="lead">Para ir más fluida, la RC4 cambiaba la resolución del mapa al tocarlo. Eso cancela el gesto: el dedo se movía y el mapa no.</p>
  {bars('De lo que recorre el dedo, cuánto lo sigue el mapa', T['dedo'], TRES, ' %', 160, 120, colors=C3)}
  <p class="fine">Con un programa que toca la pantalla al ritmo de una mano. Pasa del 100 % porque el mapa se desliza al soltar. En las tablets, la RC3 se quedaba corta: este ordenador, sin tarjeta gráfica, las dibuja a tres o cuatro imágenes por segundo. La RC5 llega porque cada imagen le cuesta menos.</p>
  <div class="cols even"><div><h3>Una regla</h3><p>Con un dedo en el mapa no cambian ni la resolución, ni el estilo, ni la cámara. La nitidez se decide con el mapa quieto y se queda.</p>
  <h3>Por qué no se vio</h3><p>La prueba de la RC4 movía el mapa con el ratón. Ahora hay seis pruebas con toques, y la RC4 las falla.</p></div>
  <div>{table(['Un emulador con Android de verdad', 'Dedo', 'Mapa'], T['emudedo'], 'tight first', (1, 2))}</div></div>
  {bars('Milisegundos de procesador por cada imagen al mover el mapa (menos es mejor)', T['hilo'], TRES, ' ms', None, 120, colors=C3, dec=1)}''')

G.page(f'''
  <h2>Escribe como hablas</h2>
  <p class="lead">Antes se comparaban letras. Ahora se pregunta primero qué se busca, dónde y cómo. Y si puede ser dos cosas, se enseñan las dos.</p>
  <div class="phones">{shot('50-chinos', 'Chinos', '«chinos»: restaurantes y bazares, por separado.')}{shot('51-barrillos', 'Bar de Barrillos', '«bar de barrillos del curueño»: una aldea sin ayuntamiento.')}{shot('52-valdesogo', 'Karting de Valdesogo', '«karting de valdesogo»: el que hay al lado.')}{shot('53-a6', 'Gasolineras de la A-6', '«gasolinera de la a-6»: las que están a pie de ella.')}</div>
  {bars('Negocios de aquí al lado escritos con una errata: ¿sale el primero?', T['erratas'], DOS, ' %', 100, 175, colors=C2, dec=0)}
  <div class="cols even"><div>{table([f"{S['todo']['n']} búsquedas nuevas", 'RC4', 'RC5'], [['El primero es el bueno', p(s4['top1']), p(s5['top1'])], ['Está entre los cinco primeros', p(s4['top5']), p(s5['top5'])], ['Da por bueno uno que no es', p(s4['falso']), p(s5['falso'])], ['Mercados principales: el primero', p(m4['top1']), p(m5['top1'])]], 'tight first', (1, 2))}</div>
  <div>{li(T['buscador'])}</div></div>
  <p class="fine">{e(T['sellado'])}</p>''')

G.page(f'''
  <h2>En nueve idiomas, y en el tuyo para buscar</h2>
  <p class="lead">Textos, voz, órdenes, avisos, fechas, unidades y nombres del mapa. La aplicación sale en el idioma del teléfono y se puede cambiar.</p>
  <div class="phones">{shot('60-de-lista', 'Farmacias en Berlín, en alemán', 'Alemán, en Berlín.')}{shot('62-en-lista', 'Pubs en Londres, en inglés', 'Inglés, en Londres, con millas.')}{shot('66-eu-lista', 'Farmacias en Bilbao, en euskera', 'Euskera, en Bilbao.')}{shot('55-farmacia-japones', 'Farmacias buscadas en japonés', '«薬局» desde León, con la aplicación en español.')}</div>
  <div class="cols even"><div><h3>La aplicación</h3>{li(['Español, inglés (y el de Estados Unidos), francés, alemán, italiano, portugués, catalán, gallego y euskera.', 'Kilómetros o millas según las señales de cada país.', 'Lista para los que se escriben de derecha a izquierda. Aún no hay ninguno traducido.', 'Añadir uno es añadir un fichero.'])}</div>
  <div><h3>El buscador</h3>{li(['32.600 palabras en 66 idiomas, sea cual sea el de la aplicación.', 'De 192 búsquedas en 40 idiomas, la RC4 entendía 23 enteras y la RC5, 187.', '47.000 ciudades por su nombre en cualquier alfabeto.'])}</div></div>
  <div class="note"><b>Solo el español está revisado.</b> Las demás traducciones se han hecho con inteligencia artificial, y la aplicación lo dice. Hace falta que las lea alguien que hable cada idioma, empezando por lo que se dice al volante.</div>''')

G.page(f'''
  <h2>Qué ver, en cualquier país</h2>
  <p class="lead">Desde León se busca «museos de Roma» o «qué ver en Kioto» y se abre su guía. Lo ya visto sale al momento, también sin conexión.</p>
  <div class="trio">{shot('02-que-ver', 'Qué ver en León', 'León, con la foto de cada sitio y su autor.')}{shot('74-kioto', 'Qué ver en Kioto', 'Kioto, sin salir de casa.')}{shot('78-viaje', 'Un día en León', 'Un día con calles, horarios y presupuesto de verdad.')}</div>
  <div class="cols even"><div><h3>El viaje, a tu manera</h3>{li(['Mientras se prepara se ve lo que se está haciendo, y se puede cancelar.', 'Las visitas se arrastran. Quitar una se puede deshacer.', 'Al llegar a cada sitio la ruta espera y te lo enseña: qué es, su historia y el horario.'])}</div>
  <div>{table(['Con el procesador frenado', 'RC4', 'RC5'], T['explore'], 'tight first', (1, 2))}
  <p>{e(T['turismo'])}</p></div></div>''')

G.page(f'''
  <h2>Sin conexión, de verdad</h2>
  <p class="lead">En un Android real el mapa descargado salía en blanco desde la RC2. Se vio mirando las capturas de los emuladores, y la causa era una rareza de Android que nuestro simulador no imitaba.</p>
  <div class="trio">{shot('emu-sin-conexion', 'Ruta sin conexión en un emulador', 'Un emulador en modo avión: mapa, ruta y radares, de lo descargado.')}{shot('17-mapas-b', 'Descarga de una comunidad', 'Una comunidad entera es una sola descarga.')}
  <div>{table(['León–Astorga, sin internet', 'RC4', 'RC5'], T['sinred'], 'tight first', (1, 2))}
  <h3>El GPS no necesita internet</h3><p>La RC4 decía «Sin señal GPS» a los dos segundos sin posición. Ahora espera lo normal, distingue siete causas y no reinicia el receptor al empezar una ruta.</p>
  <h3>Una hora en modo avión</h3><p>{e(T['hora'])}</p></div></div>
  <div class="note"><b>Falta confirmarlo en la calle.</b> No se ha podido reproducir la pérdida larga de señal que se sospechaba. La aplicación apunta ahora cuántas posiciones llegan, cuánto se espera y cuántos satélites ve, sin guardar dónde has estado: con eso se sabrá si vuelve a pasar.</div>''')

d = box(0, 60, 116, 52, ['Tarea diaria'], 'en main, sin cambios', '#fff') + arrow(118, 86, 146, 86) + box(148, 60, 124, 52, ['¿Qué es lo', 'más viejo?'], '', '#fff')
d += ''.join(arrow(274, 86, 302, y) for y in (17, 52, 87, 122, 157)) + ''.join(box(304, y - 14, 150, 28, t) for y, t in ((17, 'Lugares'), (52, 'Mapas y rutas'), (87, 'Redes entre países'), (122, 'Camiones'), (157, 'Palabras')))
d += ''.join(arrow(456, y, 482, 86) for y in (17, 52, 87, 122, 157)) + box(484, 58, 76, 56, ['Comprobar'], 'y publicar', ROAD, ROAD, '#fff')
G.page(f'''
  <h2>Los mapas también se renuevan solos</h2>
  <p class="lead">En la RC4 se actualizaban los negocios. Los mapas, las carreteras y lo demás se hacían a mano: ya no.</p>
  {diagram(560, 176, 'Qué rehace la tarea diaria', d)}
  <figure class="diagram" style="margin:0">{open(mapa, encoding='utf-8').read()}</figure>
  <div class="cols even"><div><h3>Cómo se reparte</h3>{li(['Hasta seis países al día, en las máquinas gratuitas de GitHub.', 'España, Portugal y Andorra, cada tres semanas; los demás, cada mes y medio.', 'Si un día no salta, lo que tocaba sale al siguiente.', T['ensayo']])}</div>
  <div><h3>Qué se comprueba antes</h3>{li(['Que cada fichero está entero y con su huella.', 'Que el país no ha encogido ni va hacia atrás en el tiempo.', 'Si algo no cuadra, se queda el que había. Se guardan tres generaciones.', 'Nada de lo que se descarga es programa.'])}</div></div>
  <div class="note">{mill(L['n'])} millones de sitios y {es(M['gb'], 0)} GB de mapas de {M['paises']} países y territorios. {e(T['registros'])}</div>''')

G.page(f'''
  <h2>Volver, y seguir donde estabas</h2>
  <p class="lead">Al salir de una pantalla se perdía el sitio, y al volver de otra aplicación se empezaba de nuevo.</p>
  <div class="trio">{shot('76-ajustes', 'Ajustes', 'Las tarjetas de la RC3 con el orden de la RC4.')}{shot('75-menu', 'Menú completo', 'Los mapas sin conexión, también en el menú completo.')}
  <div><h3>Dentro de la aplicación</h3><p>La pantalla anterior se queda debajo, quieta. Al volver está igual: por donde ibas y con lo que tenías abierto.</p>
  <h3>Al volver de otra</h3><p>La misma lista, la misma ficha o la misma ruta, aunque Android la haya cerrado por detrás.</p>
  <h3>En ventana</h3><p>Flotante, partida o libre, el mapa se ajusta sin tocarlo. En la flotante se ve la ruta, y no un ajuste que se quedó abierto.</p></div></div>
  {table(['En emuladores, segundos hasta que el mapa ocupa bien su sitio', 'RC4', 'RC5'], T['ventanas'], 'tight first', (1, 2))}
  <p class="fine">{e(T['ventanas_nota'])}</p>''')

G.page(f'''
  <h2>Rendimiento de las tres versiones</h2>
  <p class="lead">Las mismas pruebas, los mismos datos y por turnos en la misma máquina, sin tarjeta gráfica. Compara versiones: no dice cómo irá un teléfono.</p>
  <div style="width:93%">{''.join(bars(t, f, TRES if len(f[0]) == 4 else DOS, u, None, 130, colors=C3 if len(f[0]) == 4 else C2, dec=k) for t, f, u, k in T['rendimiento'])}</div>
  <div class="note">{e(T['lectura_rendimiento'])}</div>
  <p class="fine">Todo, con lo que ha empeorado, en docs/optimizacion-rc5.md y docs/comparativa-rc3-rc4-rc5.md. La batería y la temperatura necesitan un aparato.</p>''')

G.page(f'''
  <h2>Pruebas</h2>
  {table(['Conjunto', 'Resultado', 'Con qué'], T['filas'], 'tight first')}
  <h3>Lo que encontraron</h3>
  {table(['Qué pasaba', 'Qué lo destapó'], T['errores'], 'tight')}
  <p class="fine">Todos corregidos y con su prueba. La lista completa, en docs/pruebas.md y docs/auditoria-rc5.md.</p>''')

G.page(f'''
  <h2>Las 33 incidencias</h2>
  {table(['', 'Incidencia', 'Prioridad', 'Estado'], [[x[0].replace('RC4-', ''), x[1], x[2].split(',')[0], x[3]] for x in I['lista']], 'tight', ())}
  <p class="fine">Con la causa, el arreglo y cómo se ha comprobado, en docs/incidencias-rc5.md. De las 48 originales: {e(', '.join(f"{n} {k[0].lower() + k[1:]}" for k, n in V['cuenta'].items()))}.</p>''')

G.page(f'''
  <h2>Lo que todavía no hace</h2>
  {li(T['limites'])}
  <h3>Lo que necesita tu decisión</h3>
  <ol>{''.join(f'<li>{x}</li>' for x in T['decisiones'])}</ol>
  <h3>Lo que se entrega</h3>
  {table(['Fichero', 'Identificador', 'SHA-256'], [[a['file'], a['id'], Raw(f'<span class="mono">{a["sha"]}</span>')] for a in T['apks']], 'tight first')}
  <p class="fine">El APK oficial lleva la firma de la 1.0 y se instala encima de la 1.0 y de cualquier candidata. Que conserva los datos se ha comprobado con los que guardan esas versiones y, desde la RC4, instalándolo en emuladores. El de evaluación se instala al lado, con otro nombre y otra firma. El AAB es solo para probar el envío a Google Play.</p>''')

Path(out).write_text(G.html('Atajo 2.0.0-RC5 · Dossier'), encoding='utf-8'); print(G.n, 'páginas,', Path(out).stat().st_size // 1024, 'KB')

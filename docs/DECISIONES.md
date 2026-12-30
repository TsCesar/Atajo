# Decisiones técnicas de Atajo 2.0

Registro de las decisiones tomadas durante el desarrollo de la 2.0, con su motivo. Cada entrada dice qué se decidió, por qué y qué alternativa se descartó. Las más recientes van al final.

## D1 · Rama de trabajo y publicación

Todo el trabajo de la 2.0 va en `develop/v2.0`. `main` sigue apuntando a la 1.0 (`v1.0.0`) y no se toca. No se fusiona en `main`, no se crea la Release v2.0.0 y no se publica nada como estable hasta que el autor lo autorice y haya pruebas en dispositivos físicos.

## D2 · Se mantiene la arquitectura WebView + TypeScript

**Decisión.** Se conserva la arquitectura de la 1.0: Android en Java sin dependencias (solo el framework) que aloja una WebView con la app en TypeScript, Preact y MapLibre GL JS.

**Motivo.** La auditoría (ver `historico/auditoria-1.0.md`) muestra que el cuello de botella medido es el dibujo del mapa (≈ 90 % del tiempo del hilo principal esperando al dibujo; el JavaScript propio, ≈ 4 %). Eso se ataca con menos píxeles, menos capas y menos imágenes por segundo (perfiles gráficos), no cambiando de lenguaje. El motor de navegación (más de 800 líneas) está probado con recorridos simulados y se puede probar sin teléfono.

**Alternativa descartada por ahora.** MapLibre Native para Android dibujaría más rápido, pero obliga a reescribir el mapa y la interfaz (unas 6.000 líneas), añade bibliotecas nativas de varios MB por arquitectura y necesita Gradle con AndroidX, que no está disponible en el entorno de compilación actual. Queda documentada como opción para una 3.0, junto con Android Auto (que exige plantillas nativas de todos modos).

## D3 · Origen web fijo para conservar los datos

La página se sirve siempre desde `https://appassets.androidplatform.net/`. Favoritos, casa y trabajo, historial, ajustes y zonas descargadas viven en `localStorage` e IndexedDB de ese origen, así que una 2.0 instalada encima de la 1.0 (misma firma, mismo `app.atajo`) los conserva sin migración. Las claves nuevas de ajustes tienen valor por defecto (`graphics: 'auto'`), de modo que los ajustes guardados por la 1.0 se leen tal cual.

## D4 · Firma y versión

- La clave de firma original de la 1.0 está disponible en el entorno de compilación (su certificado coincide con el del APK publicado). El APK oficial 2.0 se firma con ella para que se instale como actualización. La clave nunca entra en Git (`.gitignore` ya excluye `*.keystore`, `*.p12` y `keystore.properties`).
- `versionName` 2.0.0 y `versionCode` 20000 (mayor × 10000 + menor × 100 + parche), que deja sitio para 2.0.1, 2.1.0, etc.
- El APK de evaluación usa otro identificador (`app.atajo.eval`), otro nombre visible y otra clave de pruebas: se instala junto a la versión normal y nunca se presenta como actualización de la 1.0.

## D5 · La posición estimada nunca se presenta como exacta

La posición tiene cuatro estados visibles: medida, aproximada (permiso aproximado, antenas o más de 100 m de error), vieja (sin novedades en 45 s o la última conocida de Android) y estimada (túnel o GPS perdido, con margen de error que crece y se muestra). El punto del mapa y la etiqueta cambian en cada caso.

## D6 · Acelerómetro solo navegando

El acelerómetro se usa para saber si el coche está parado cuando no hay GPS (atascos dentro de túneles). Solo se enciende durante la navegación, para no gastar batería el resto del tiempo. Los umbrales (desviación típica > 0,22 m/s² en marcha, < 0,07 m/s² parado, dos ventanas seguidas de 48 muestras) necesitan calibración en carretera: un coche muy suave a velocidad constante podría parecer parado. Está en el protocolo de pruebas físicas.

## D7 · Panel lateral en horizontal

Se usa panel lateral cuando la pantalla está en horizontal y mide menos de 620 dp de alto (móviles y tablets de 7-8") o al menos 960 dp de ancho (tablets de 10" y pantallas de coche). El panel flota por encima de la barra del sistema y su contenido se desplaza siempre con el dedo.

## D8 · Perfiles gráficos y modo automático

Cinco opciones: Automático (por defecto), Alta calidad, Equilibrado, Rendimiento y Ahorro de batería. Nunca se recortan la posición, la ruta, las carreteras, sus nombres y señales ni las indicaciones. El automático va en este orden: modo ahorro de Android → Ahorro; estado térmico grave → Ahorro; batería ≤ 15 % sin cargar → Ahorro; estado térmico moderado → Rendimiento; tirones medidos (p90 > 50 ms durante el dibujo continuo; una vez detectados se mantienen hasta reiniciar la app, para no ir y venir entre perfiles) → Rendimiento; teléfono con ≤ 2 GB o ≤ 4 núcleos → Rendimiento; si no, Equilibrado. **Nunca sube solo a Alta calidad**: más calor y gasto en un móvil sujeto en el parabrisas no compensa.

## D9 · Batería y temperatura por consulta, no por receptores

`PowerWatch` consulta el modo ahorro, la batería, la carga y el estado térmico una vez por minuto, solo con la app a la vista. Es más barato y sencillo que registrar receptores de difusión, no necesita permisos y basta para decidir el perfil gráfico.

## D10 · El bucle de animación se duerme

En la 1.0 el mapa pedía 60 imágenes por segundo sin parar aunque nada se moviera. Ahora el bucle solo corre mientras algo cambia y, navegando, no redibuja el mapa si ni el coche ni la cámara se mueven (por ejemplo, en un semáforo).

## D11 · Pruebas táctiles con toques reales

`Input.synthesizeScrollGesture` no desplaza nada en Chrome sin pantalla. Las pruebas de desplazamiento usan `Input.dispatchTouchEvent` (toques reales que pasan por el compositor), comprobado primero con una página mínima.

## D12 · Cómo se mide el rendimiento

El banco (`web/test/perf/measure.mjs`) usa Chrome con dibujo por software (SwiftShader) y la CPU frenada 4 veces, con datos de prueba locales y gestos reales. Las cifras sirven para comparar versiones y perfiles **en la misma máquina**; no son las de un teléfono y no se publican como tales. La CPU se mide sumando todos los procesos de Chrome, porque con SwiftShader el dibujo ocurre en el proceso de GPU y el hilo de la página no lo refleja.

## D13 · Errores de un servicio frente a falta de conexión

Una respuesta HTTP, aunque sea un 5xx o un 429, demuestra que la red funciona: solo hace descansar un minuto a ese servicio (y se prueba antes el alternativo, si lo hay). Únicamente la falta de respuesta (sin red, tiempo agotado) cuenta para decidir que no hay conexión. Así un Overpass saturado no muestra un falso «Sin conexión».

## D14 · WebGL 2 sin contexto de prueba

La 1.0 solo comprobaba que el navegador conociera WebGL 2. Un primer intento de la 2.0 creaba un contexto de prueba al arrancar, pero eso añade un contexto gráfico completo en cada arranque (medido con el banco: el arranque empeoraba). Ahora se comprueba el API y, si MapLibre no puede crear su contexto, se muestra el mensaje de equipo no compatible (prueba de navegador con la GPU desactivada).

## D15 · La distancia también cuenta para descansar

Las paradas inteligentes proponen descansar a las dos horas **o** a los 200 km, lo que llegue antes, como recomienda la DGT.

## D16 · Tarjeta de parada sin «Ver detalles» (sustituida por D23 en la RC1)

El documento de requisitos pedía tres botones (Añadir parada, Descartar, Ver detalles). La tarjeta se queda con dos y lleva los detalles dentro: qué ofrece el sitio, el desvío (real si se pudo calcular, «unos» si es estimado), la distancia y el motivo («Llevas 2 h al volante», «Es hora de comer»). Abrir una ficha completa mientras se conduce obliga a leer y a tocar más, justo lo que la tarjeta intenta evitar. Se puede revisar tras las pruebas en carretera; el botón queda anotado en la hoja de ruta.

## D17 · Desvío máximo en minutos, no en kilómetros

Los requisitos pedían a la vez distancia máxima de desvío y tiempo máximo adicional. La búsqueda de candidatos ya se limita a sitios a menos de 600 m de la ruta, así que la distancia no necesita ajuste propio; lo que de verdad cambia de un sitio a otro es el tiempo. El ajuste «Desvío máximo» (según el sitio, 2, 5 o 10 minutos) se aplica a la estimación al elegir y al desvío real calculado antes de enseñar la tarjeta.

## D18 · Regiones propias en lugar de un servidor de rutas sin conexión

Para navegar sin conexión hace falta el grafo en el teléfono. Las opciones eran incrustar Valhalla o GraphHopper (código nativo de varios megas, compilación con NDK o JVM, ficheros de decenas o cientos de MB por región) o un formato propio pequeño. Se eligió un **formato binario propio** generado con pyosmium (`tools/regiones/build_region.py`) y un **motor en TypeScript** (`web/src/offline/`) que devuelve rutas en el formato OSRM que ya entiende la app. Ventajas: sin código nativo nuevo, sin servidor, el mismo navegador, la misma voz y las mismas paradas; región de Andorra en 388 KB. Inconvenientes: sin tráfico ni restricciones por hora, peso o altura (se avisa), y el tiempo de cálculo crece con el tamaño (medido: ~70 ms de media en 64.000 nodos en el entorno de desarrollo).

## D19 · Las restricciones que no se entienden se cuentan, no se inventan

Un giro prohibido mal leído produce una ruta ilegal. El generador aplica las restricciones `no_*` y `only_*` por nodo y por vía con sus excepciones por modo; las que no puede interpretar (sin vía de entrada, con formas raras) se cuentan en `region.json` y no se aplican. Antes de publicar una región se revisan esos números.

## D20 · Motor de rutas sin conexión: A* por tramos

El estado de la búsqueda es el tramo (no el nodo) para poder aplicar giros prohibidos, impedir cambios de sentido a mitad de calle (salvo en calles sin salida) y penalizar giros. Las islas (zonas sin salida para un modo) se marcan al generar la región y se evitan al buscar el punto de partida.

## D21 · Descargas en la parte nativa

Las regiones pesan megas: se descargan en Java (no en la WebView) para poder seguir con la pantalla apagada (servicio en primer plano de tipo `dataSync`), reanudar con Range, esperar a la wifi si se pide y comprobar el SHA-256 antes de instalar. La página solo lee la región ya instalada a través de una ruta local (`/regiones/…`) servida por la propia app.

## D22 · Se queda la WebView

Se estudió pasar el mapa a nativo (MapLibre Native para Android). La memoria viva medida de la 2.0 no supera a la 1.0, los fotogramas del mapa quieto ya no se dibujan y la WebView permite compartir todo el código con las pruebas de navegador. Migrar exigiría Gradle y el SDK nativo (decenas de MB) y reescribir la interfaz. No se justifica sin medidas en teléfonos reales que lo pidan.

## D23 · «Ver detalles» en la tarjeta de parada

En la 2.0 se dejó fuera para no distraer (D16). El encargo de la RC1 lo pide: se añade en una fila secundaria, con letra grande y pocas líneas, y la tarjeta se queda más tiempo abierta mientras se mira. Las dos respuestas principales siguen siendo los botones grandes.

## D24 · Responder de palabra con un toque

El reconocimiento continuo (sin tocar) obliga a mantener el micrófono abierto mientras se conduce y a convivir con la voz de las indicaciones. Se usa el dictado del sistema, que se abre con un toque y solo acepta respuestas claras («añadir», «sí», «descartar», «no»): si hay duda, no se hace nada.

## D25 · Ajustes remotos que solo pueden apagar

`flags.json` permite retirar una función con problemas o desplegarla poco a poco sin publicar otra versión. Por seguridad, solo puede cambiar `on` y `rollout` de funciones que la app ya conoce, nunca el plan de una función ni activar cobros, y se aplica en el arranque siguiente para que nada cambie en mitad de un viaje.

## D26 · Universal Search como módulo puro y con varias fuentes

La búsqueda de la RC1 dependía de una sola familia de datos (OpenStreetMap, por Photon y Nominatim). El
caso «Karting GP de León» demostró que ningún ajuste del orden lo arreglaba: el sitio no está en OSM.
La RC2 consulta varias fuentes a la vez (OSM, CartoCiudad, índice abierto de Overture, Overpass y lo
descargado), une duplicados sin juntar sucursales y marca la calidad de cada resultado. El motor no
toca el teléfono: la red se inyecta, así que el mismo código se mide con servicios reales en Actions
(banco de búsquedas) y serviría en otra plataforma.

## D27 · Índice abierto de lugares propio y estático, sin servidor

Para cubrir comercios que no están en OSM sin contratar nada: el tema *places* de Overture (CDLA-
Permissive-2.0 y Apache-2.0, sin obligación de compartir igual) se reparte en 3.329 celdas de hasta
2.500 lugares y se sirve como ficheros estáticos. La app baja solo las celdas de alrededor. Ventajas:
coste cero, sin claves y reutilizable sin conexión. Límite: en el centro de una gran ciudad el radio
útil es de pocos kilómetros; para eso haría falta un índice por nombre en servidor (hoja de ruta). Los
lugares de este índice nunca se presentan como verificados: llevan fuente y fiabilidad.

## D28 · Proveedores comerciales de lugares: preparados en la arquitectura, no activados

Google Places y TomTom cubrirían más negocios, pero cuestan (precios en docs/costes.md), tienen
condiciones de uso propias y su clave no puede ir en el APK. No se activan sin autorización; si se
autorizan, irán detrás de un servidor propio con tope de gasto.

## D29 · Mapas sin conexión propios en PMTiles y descargas agrupadas

OpenFreeMap solo permite descargas pequeñas empezadas por la persona: una comunidad eran decenas de
partes. Se genera el mapa de España con Planetiler (mismo esquema que OpenFreeMap, así que el estilo no
cambia) y se recorta por comunidad; con las rutas por provincia y la red principal forman grupos que se
descargan en una sola operación. La parte nativa no cambia: ya descargaba paquetes de varios ficheros
con reanudación y SHA-256 y servía ficheros por rangos.

## D30 · Rutas entre regiones por la red principal

Cargar dos provincias enteras y unirlas por identificadores de OSM obligaba a cambiar el formato. Con
la red principal de España (autopistas a carreteras principales) como paquete aparte, una ruta entre
provincias son tres etapas de grafos ya existentes unidas en una respuesta OSRM. Es una aproximación
(el enlace es el punto de la red principal más cercano), se dice en la documentación y con conexión se
recalcula. Solo coche y moto.

## D31 · Voz en ruta con un toque y órdenes cerradas

Como en D24: dictado del sistema tras un toque, sin escucha continua. Las órdenes son pocas y claras;
lo que no se entiende se dice en vez de adivinarlo.

Terminar la ruta por voz pide un «sí» (un error del reconocimiento no debe dejar a nadie sin
indicaciones en plena carretera); lo que se espera del dictado caduca a los 20 s.

## D32 · Nombres iguales: desempata lo conocido, no solo lo cercano

El banco de búsquedas reales mostró que, desde Madrid, «Alhambra» daba un bar de Madrid y «Albarracín»
una parada de autobús: el nombre coincide exactamente y la cercanía pesaba más. Se usa la importancia que
Nominatim calcula con Wikipedia (sin ella, los negocios y las cadenas siguen ordenados por cercanía) y,
en la búsqueda a fondo, un nombre suelto se pide además sin caja de proximidad (5 resultados). Coste: una
petición más a Nominatim, en su turno de 1 por segundo, solo en búsquedas a fondo. Alternativa
descartada: cambiar la ponderación de Photon sin poder medirla (desde GitHub Photon apenas responde).

## D33 · Diccionarios solo por claves propias

Las tablas de abreviaturas, alias, tipos de CartoCiudad, causas de la DGT y valores de `avoid` son
objetos literales; consultarlos con `DICC[x]` devuelve funciones heredadas para «constructor» o
«toString». Se consulta con `own()` (`web/src/util/own.ts`) en todo lo que recibe texto de fuera, en vez
de convertir las tablas a `Map` (más cambios, mismo resultado).

# Decisiones de la RC3

## D34 · Lugares en un fichero por país, leído por trozos

El índice de la RC2 eran miles de celdas en una rama de Git: solo España y una fuente. La RC3 publica un fichero por país
(`.atl`) con celdas por capa, índice de nombres y municipios, y la app pide con `Range` solo lo que necesita. Un mismo fichero
sirve en línea y descargado. Descartado: SQLite en el teléfono (no se puede leer por trozos desde un servidor sin programa) y
una API propia (obliga a mantener un servidor para que Atajo funcione).

## D35 · Primero lo publicado, después los servicios públicos

«El buscador de sitios no responde» salía porque la búsqueda por tipo dependía de Overpass. Ahora los lugares salen de los
paquetes y los servicios públicos (Photon, Nominatim, CartoCiudad, Overpass) completan sin hacer esperar. Consecuencia
buscada: si caen todos, se sigue encontrando lo publicado.

## D36 · Coincidir en el texto no es coincidir en el sitio

La población escrita se reconoce sin red y manda. Un resultado fuera de ella, o al que le falta una palabra que distingue, nunca
es «exacto» y dice a qué distancia está. Se prefiere decir «no estoy seguro» a llevar a alguien a otra ciudad: por eso algún
acierto se enseña como aproximado.

## D37 · Desaparecer de una fuente no es cerrar

Un sitio que falta en una generación se conserva dos más, con menos fiabilidad y marcado como antiguo. Solo se da por cerrado
con una prueba: el censo, OpenStreetMap o el propio proveedor, y sin nadie más reciente que lo desmienta.

## D38 · En las categorías críticas, el nombre también cuenta

En los datos abiertos, «hospital» incluye consultas de fisioterapia y «fire_station», tiendas de extintores. Para hospital,
bomberos, policía, estaciones, aeropuertos, correos y cajeros, la clase de origen no basta: el nombre tiene que llevar la palabra
que toca, en el idioma que sea. Lo que no la lleva pasa a una clase más prudente. Se pierde algún sitio con nombre raro; los de
verdad suelen estar en OpenStreetMap, que no pasa por este filtro.

## D39 · Mapas del mundo por zonas que un móvil pueda cargar

Un país se parte por sus regiones oficiales hasta 560.000 cruces por zona. Es más complejo que un fichero por país, pero un
grafo entero de Alemania no cabe en la memoria de un teléfono. Para quien descarga sigue siendo una sola operación.

## D40 · Redes internacionales pequeñas y por grupos

Una red europea única pesa cientos de megas. Se publican varias por grupos de vecinos y la app elige la más pequeña que tenga
la salida y la llegada.

## D41 · El camión no hereda nada del coche

Ruta propia (Valhalla `truck` en línea, motor propio sin conexión) y, encima, una comprobación que no depende de quién calcule.
Si no hay ruta válida, no hay ruta: no se ofrece la de coche ni como último recurso. Con pocos datos en la zona se dice
«Comprobación incompleta».

## D42 · Un servidor que dice que no, se respeta

Wikidata y Geofabrik limitan a quien pregunta demasiado. Las consultas se agrupan en una sola, con esperas, y si el servidor no
atiende, el país se queda con lo publicado hasta la siguiente generación. No se reparte el trabajo entre máquinas para seguir
preguntando.

## D43 · Correcciones de la gente: en su teléfono al momento, en el de los demás cuando alguien las revise

Aplicarlas a todos sin revisar abre la puerta a borrar la competencia. Aplicarlas solo cuando se revisen deja a quien avisa
viendo el error. Se hacen las dos cosas.

## D44 · Festivos calculados

Los horarios («PH off») necesitan saber si hoy es festivo. Se calculan los nacionales de cada país (los móviles, desde la
Pascua) en vez de depender de otro servicio. Los autonómicos y locales no se saben y la ficha lo avisa en los días dudosos.

## D45 · Sin tareas programadas hasta tener autorización

GitHub solo ejecuta tareas periódicas desde la rama principal, y añadir algo a `main` es decisión del propietario, así que hoy la
actualización se lanza a mano. En `main` está el código de la 1.0, sin las herramientas de datos: por eso la tarea es un único fichero
que llama a los flujos de la rama de la RC3, y no una copia de ellos.

**RC4:** autorizada el 28/12/2026 con condiciones. Ver D75.

## D46 · Un segundo motor de mapa para los equipos sin WebGL 2

MapLibre 6 exige WebGL 2 y sin él la app no pasaba de un aviso. Se estudiaron tres salidas: teselas de imagen (otro proveedor,
sin mapas descargados, sin girar ni inclinar), quedarse en MapLibre 5 para todos (perder las mejoras de la 6 en los equipos
que sí pueden) y llevar los dos. Se eligió la tercera: el mismo código compilado dos veces, y al arrancar se usa el que el
equipo admite. Cuesta 0,75 MB de APK y nada en el resto de equipos, que no llegan a cargar ese fichero. Los recorridos
automáticos se pasan con los dos motores.

## D47 · El municipio se reconoce por el nombre de la ciudad, no por el nivel administrativo

Ningún nivel de Overture es «el municipio» en todos los países. Hacer una tabla con el nivel bueno de cada uno no basta: dentro
de un mismo país cambia (Viena es una región y Linz un condado). El nomenclátor que la app ya lleva sabe cómo se llaman las
ciudades y dónde están; el contorno que coincide con las dos cosas es la ciudad. En España manda el mapa municipal del IGN.

## D48 · Una restricción solo cierra el paso si es de la vía por la que se va

La comprobación de camiones aceptaba lo que hubiera a menos de 9 m, por prudencia. Medido con rutas reales, lo de la propia vía
está a centímetros y lo de al lado, a más de dos metros. Bloquear por lo de al lado dejaba sin ruta a ocho de cada diez camiones;
callarlo sería peor. Lo propio bloquea y lo de al lado se avisa.

## D49 · Los tiempos entre visitas salen de un servicio de tablas, no de Valhalla

El servidor público de Valhalla admite cien parejas por consulta y un viaje de un día compara 29 sitios. La app probada contra los
servicios de verdad enseñó que contestaba siempre que no y que los itinerarios se hacían en línea recta. El servicio de tablas de
OpenStreetMap Alemania (OSRM) admite ochenta sitios y más, con tiempos y distancias a pie, en bici y en coche. Los camiones siguen
con Valhalla, por bloques de diez, porque es el único que conoce sus medidas.

## D50 · Lo que dice el nombre también es un dato

«Burton - CLOSED» es un cierre escrito por quien estuvo allí, aunque la ficha diga que opera. Se lee en más de veinte idiomas con
frases cerradas, no con palabras sueltas: una *ferme* es una granja y la Cerrada de los Valles es un paraje. Un «cerrado
temporalmente» de hace más de un año no dice nada de hoy y pasa a información antigua.

## D51 · Dos fichas son el mismo negocio si comparten nombre y portal

El límite de 150 m para juntar fichas dejaba fuera a los que cada proveedor coloca con su propio callejero. Subirlo sin más
juntaría sucursales. Con el nombre idéntico, el portal (o el teléfono y la calle) distingue los dos casos.

## D52 · Los radares se callan donde la ley lo exige, sin preguntar

Hasta ahora era un consejo en Ajustes. La ley alemana (StVO, § 23, 1c) prohíbe usar esa función aunque la app sirva para más
cosas, y la suiza (LCR, art. 98a) incluso avisar en público. Con Atajo en todo el mundo, quien cruza la frontera no tiene por qué
saberlo: allí y en Francia (código de la ruta, R413-15) no se enseñan, no se cantan y no se pueden marcar. Los textos alemán y
suizo se han leído en su fuente oficial el 24/12/2026; la francesa no admite lectura automática y conviene que la revise un
abogado.

## D53 · En una fiesta nacional nada se da por abierto

Un horario de lunes a viernes no dice si ese viernes es Navidad. Si no habla de festivos, ese día el estado es «no se sabe»: la
ficha enseña el horario normal y avisa, y el filtro «Abierto ahora» no lo cuenta.

## D54 · Un censo municipal corrige a las demás fuentes, salvo que se contradiga a sí mismo

El censo de Madrid sabe qué locales han cerrado y las demás fuentes no. Lo que da por cerrado se cierra también en las otras, con
tres frenos medidos: si el mismo censo tiene abierto otro local que se llama igual a menos de 60 m, no se toca; si dos fuentes más
o una edición reciente de OpenStreetMap lo dan por abierto, sale con el aviso de que puede haber cerrado; y lo que el censo tiene
abierto no lo cierra nadie. De los 9.530 cerrados con rótulo, siguen saliendo como abiertos 164; antes, 322.

## D55 · A quien no contesta no se le espera

En la segunda pasada del banco, Photon dejó sin respuesta el 97,6 % de las peticiones y cada búsqueda aguantaba siete segundos
antes de probar otra cosa. Acortar el plazo castigaría a quien tiene mala cobertura. En su lugar: cuando los demás ya han
contestado, se le dan 2,5 segundos (llegan antes 95 de cada 100 respuestas suyas) y se sigue sin él; lo que traiga más tarde se
añade a la lista. Tras tres fallos seguidos descansa un minuto, igual que cualquier otro servidor.

## D56 · Lo que la app dibuja va dentro del estilo del mapa

Rutas, avisos y resultados se añadían capa a capa al terminar de cargar el mapa, y MapLibre volvía a escribir y a comprobar el
estilo entero en cada una: 25 veces por arranque. Ahora se le entrega el estilo completo (`map/overlay.ts`) y no se comprueba en el
teléfono: que sea válido en todas sus combinaciones lo asegura una prueba unitaria.

## D57 · Los contornos se guardan plegados

La app lleva los límites de países y provincias para saber dónde está sin preguntar a nadie. Desplegarlos todos al abrir costaba
30 ms y 6 MB. Ahora solo se leen los recuadros, y el contorno de un país se despliega la primera vez que hace falta. El resultado
es idéntico en 60.000 puntos al azar.

## D58 · Primero la interfaz, después el mapa

Crear el mapa ocupa la mitad del arranque y no deja pintar nada mientras tanto. Ahora se pinta la pantalla de inicio y el mapa se
crea en cuanto se ha visto. La parte nativa no envía posiciones ni enlaces hasta que hay mapa, así que nada llega antes de tiempo.
La cámara, el estilo y los datos son los mismos: solo cambia el orden.

## D59 · Otros alfabetos: se convierte lo que se puede y lo demás se compara tal cual

Al comparar nombres se tiraba todo lo que no fuera de la «a» a la «z». «東大寺» quedaba en nada, no entraba en el índice de los
paquetes y dos templos vecinos parecían el mismo. Ahora el griego y el cirílico pasan a nuestras letras, y también ø, ł, đ, ı, æ u œ.
Chino, japonés, coreano, árabe, hebreo, tailandés y las escrituras de la India se comparan con sus propias letras. Ahí no se
perdonan erratas: con un signo distinto (東大寺, 西大寺) es otro templo. Los paquetes se han rehecho con las mismas reglas.

Si el nombre no lleva ni una letra latina, se enseña otro de los suyos, primero en español, y al lado el del cartel. No se traduce
ni se inventa: donde los datos no traen otro, se queda el que hay. El destino sale así con un nombre que la voz sabe leer.

## D60 · El país de un punto: contornos, islas y, en el mar, el más cercano

Los contornos de Natural Earth se quedan cortos en tres sitios. Los trozos de Rusia y de Fiyi que llegan al antimeridiano traían su
borde como -180 y su recuadro daba la vuelta al mundo: se cuentan en grados este. No traen las islas pequeñas: 2.437 recuadros de
municipios isleños (`tools/mundo/islas.ts`, 35 kB) dicen de quién es cada una. Y Ceuta, Melilla, Llívia y Büsingen van con su propio
contorno. Fuera de todo eso vale el país más cercano. Donde el país no tiene paquete de lugares se abren los de los vecinos, que a
veces traen ese territorio: así la app no tiene que decidir de quién es uno en disputa.

## D61 · Lo que es una urgencia o una estación lo confirma el nombre, en la lengua de cada país

En hospitales, bomberos, policía, estaciones, aeropuertos y correos no basta con la clase que traen los datos abiertos: hace falta
que lo diga el nombre. Las palabras cubrían Europa occidental y poco más. Mirando en cada país qué nombres se quedaban fuera salieron
3.401 oficinas de correos polacas («Placówka pocztowa»), 751 parques de bomberos voluntarios («OSP»), 1.442 comisarías tailandesas,
603 turcas y casi todas las suecas. Ahora van por lenguas en `search/critical.ts`, con 200 nombres reales de prueba, y también lo
que no lo es en cada una: la parada de autobús, el hospital de animales o la sala VIP del aeropuerto.

En Colombia, «droguería» es la farmacia; en España, no. La comprobación previa a publicar lo vio: con la regla española, el país
perdía una de cada cuatro. Esas palabras de un solo país se resuelven al preparar los datos (`tools/atlas/limpieza.ts`).

## D62 · El nomenclátor se completa con lo publicado

La lista de poblaciones que la app reconoce sin red salía solo de Wikidata, pidiendo «asentamientos humanos». Los municipios de
Francia, Italia, Portugal, Brasil o Colombia no están en esa clase, y los de los Países Bajos no tienen código de país: faltaban
7.821 poblaciones de más de 15.000 habitantes, entre ellas Bolonia, Nantes, Coímbra, Managua y Ámsterdam. «Farmacias en Ámsterdam»
buscaba en el estado de Nueva York. Se añaden desde los paquetes de lugares (`tools/mundo/ciudades_osm.ts`), y en cuántas Wikipedias
está cada una, de Wikidata. Salen 2.356 que no son poblaciones (áreas metropolitanas, distritos de Roma o Milán, cuadrículas del
catastro de Illinois) y 203 repetidas («Ciudad de Cádiz», «Gran Londres»), y se corrige el país de 78 (Leópolis constaba en la Unión
Soviética; San Juan de Puerto Rico, en Estados Unidos).

El punto de cada ciudad es el que alguien puso en su centro en OpenStreetMap, y no el de Wikidata, que a veces es el centro del
término: el de Ciudad de México caía a nueve kilómetros del Zócalo, y el de Tokio, a siete de la estación. Se corrigen 5.848.

Con más ciudades hay más nombres repetidos. Dos reglas lo ordenan: «Calle Toledo» es una calle, porque delante de la ciudad no hay
más que «calle», y «Playa de Bolonia», desde España, es la de Tarifa, porque en la Bolonia italiana no hay ninguna playa.

## D63 · Un municipio se llama como lo llama la gente

Los contornos oficiales traen nombres de registro: «Municipio de Sintra», «Communauté rurale de Fimela», «Majlis Bandaraya Subang
Jaya». Y donde nadie los ha traducido, el del cartel: «Δήμος Ρόδου», «الخليج التجاري». Un millón de sitios de diecisiete países (tres de
cada cuatro de Grecia y de Túnez) tenían una dirección que quien viaja desde España no puede leer; en Catar, un número.

- Fuera lo que el traductor puso delante. En Venezuela se deja, porque allí se dice «el municipio Libertador», y en Estados Unidos
  también: «Town of Islip» y el pueblo de Islip son dos.
- Un nombre en otro alfabeto se cambia por el de la población que se llama igual dentro del municipio o, si no hay, por la más
  importante; un barrio sin población propia toma el de su ciudad (Business Bay es Dubái) y cuenta con ella. El nombre del cartel queda
  como otro nombre, para buscarlo.
- La ciudad y el concejo que se llaman igual son un solo municipio. Guarda, Coímbra o Setúbal eran dos, y «farmacias en Guarda» daba
  las de uno.
- La división mayor se llama «provincia» donde se llama así y «región» en los demás países; si no se puede leer, no se enseña.

No se traduce ni se translitera nada: todos los nombres salen de los datos.

## D64 · La fama es del sitio, no del negocio que toma su nombre

Wikidata dice en cuántas Wikipedias está algo, y con eso se ordena la guía y se desempata en el buscador. Al unirlo a los lugares por
nombre y cercanía, una ficha con el nombre más largo pasaba por buena: «Wall Street» era «63 Wall Street Apartments», «Saint-Tropez»,
un entrenador personal, y «Siracusa», un club de piragüismo, los tres con la fama entera.

- Un negocio solo recibe el artículo si se llama igual, quitando «hotel», «museo» o la ciudad. Lo demás, si se parece mucho y no lleva
  otro número ni una palabra de oficio de más.
- Cuando varias partes de un monumento apuntan al mismo artículo, manda la que se llama como él: la CN Tower, y no el paseo por su
  cornisa.
- Los que ya estaban mal pegados se sueltan al rehacer los datos (286 en España, 1.806 en el Reino Unido): el negocio se queda con lo
  suyo y el artículo pasa a tener ficha propia si habla de algo que se visita y nadie más la tenía.

- El artículo de una población tampoco es de su biblioteca, su plaza o su oficina de turismo: la de Cham pasaba por lo más destacado de
  Suiza. Una población solo sale en la guía si es Patrimonio Mundial; para lo demás está el mapa.

En lo que ya venía de OpenStreetMap con su código de Wikidata no se toca nada más: lo puso una persona.

La guía deja fuera, además, lo que Wikidata pone en un punto sin que se pueda ir a verlo: una lengua, una región, una carretera, una base
militar o un barco hundido. Y «Fallen Astronaut», que está en la Luna y con sus coordenadas lunares caía en Argelia.

## D65 · «Exacto» es que no haya duda

En la RC3 una de cada doce búsquedas daba por bueno un sitio que no era. El parecido del nombre no basta para decir que es ese: también tiene que
encajar con la población escrita, no puede haber otro que se llame igual y el nombre no puede traer palabras que nadie ha escrito y que dicen que es otra
cosa. Cuando falla algo de eso el resultado sale igual, pero sin darlo por bueno y diciendo por qué: «hay varios que se llaman así», «lo más parecido»,
«en otro sitio». Solo se abre la ficha sola si no hay duda. Se prefiere preguntar de más a llevar a alguien a otro lugar.

## D66 · Dejar de esperar una lectura no se la quita a los demás

El texto a medio escribir, la lista y el mapa piden a menudo los mismos trozos. Al cancelar una búsqueda se cortaba la lectura para todos, y la lista salía a
medias sin que nada fallara. Una lectura compartida se corta solo cuando se han ido todos los que la esperaban ([`shared.ts`](../web/src/util/shared.ts)).

## D67 · El buscador, en su propio hilo

Comparar miles de nombres mientras se escribe paraba el teclado y el mapa. El motor corre en un *worker* y le pide a la interfaz la red y lo guardado, que ya
sabe de permisos, turnos y servicios caídos. Si el hilo no se puede abrir o se para, se busca en la interfaz, como antes.

## D68 · Un índice de palabras para no preguntar a 235 países

Los paquetes van por países y no se sabe en cuál está «Lion Crep». Abrirlos todos es imposible y preguntar a un buscador ajeno es lo que se quería evitar. Un
fichero de 65 MB, que se lee por trozos de unos kB, dice en qué países hay algún sitio con cada palabra y cuántos: manda la palabra más rara. Después se abren
solo los dos o tres países que quedan.

## D69 · Lo que no consta se recupera con pruebas

Que algo se llame como lo escrito no demuestra que exista ahí. Un sitio recuperado necesita un punto, en el país y la población que tocan, y un registro oficial u
otra fuente que lo confirme. Se guarda con su origen, licencia, fecha y confianza, en el teléfono de quien lo buscó. Lo dudoso espera en una cola y no se
enseña como bueno. Nada pasa solo a los paquetes de todos.

## D70 · Los lugares se actualizan por cambios, y los mapas por trozos

Partir un fichero en trozos por su contenido y bajar los distintos funciona cuando los datos no se mueven de sitio. En los lugares un alta corre las
posiciones de los demás y cambiaba el 91 % en una semana. Ordenarlos de otra forma obligaba a cambiar el formato que leen las versiones ya instaladas. Se
publica un paquete pequeño con lo nuevo y lo cambiado, que se lee encima del último entero, y se comprueba que juntos dan lo mismo que el país nuevo
([números](live-places.md#actualizar-bajando-solo-lo-que-cambia)).

## D71 · En una zona de bajas emisiones se avisa y no se desvía

La norma depende del vehículo, de la hora, de permisos que Atajo no conoce y de datos que pueden faltar. La aplicación dice si se puede entrar, con la norma y su
enlace, y ofrece rodearla o aparcar antes. No cambia la ruta por su cuenta ni da por prohibido lo que no puede comprobar. Por rondas y vías rápidas, que a menudo
quedan fuera de la norma, no afirma nada.

## D72 · El coche eléctrico, con una cuenta sencilla y dicha

El consumo sale de lo que escribe cada uno, corregido por la velocidad. No se cuentan cuestas, viento ni frío, y se dice. Un cargador sin potencia publicada sirve
como último recurso y se avisa. Es preferible una cuenta que se entiende a una que parece exacta.

## D73 · Los datos se piden a un sitio lógico

La aplicación nombra los ficheros por su sitio («lugares/lugares.json») y solo una pieza sabe en qué servidor están
([`origin.ts`](../web/src/api/origin.ts)). Los catálogos ya publicados llevan escrita la dirección con la que se generaron, y se cambia al leerlos. Mudarse a otra
distribución es copiar las carpetas y compilar con otra dirección. Por ahí solo llegan datos: nada de lo que se descarga se ejecuta.

## D74 · Emuladores de Android en cada tanda, con una clave de usar y tirar

Un Android imitado permite provocar fallos, pero no enseña lo que hace el sistema de verdad. Las pruebas en emuladores compilan la versión de evaluación con una
clave que se crea y se pierde en la propia máquina, y es depurable para poder mirarla por dentro. Ese APK no sale de allí. Encontraron lo que en el navegador del
ordenador no se veía: diez segundos hasta el primer resultado.

## D75 · La tarea programada vive en `main` y no sabe hacer nada sola

GitHub solo ejecuta tareas periódicas desde la rama principal. Lo que hay en `main` es un fichero que dice a qué hora y con qué permisos, y llama a las
herramientas de la rama `datos/estable`: así cambiar una herramienta no toca la rama estable. Rehace los países a los que les toca, los comprueba y los publica en
las Releases de datos. No compila ni publica la aplicación, y cada trabajo tiene solo el permiso de escribir ficheros en esas Releases. Un servidor que dice que no se
respeta: ese país se queda como estaba hasta la vez siguiente.

## D76 · Un juego precintado que se abre deja de medir

El primer juego de 624 búsquedas nuevas quedó lejos de los objetivos. Sin mirar los casos no se podía saber por qué, y al mirarlos dejaba de ser independiente. Se
abrió, se corrigió con reglas que no nombran ningún caso y se sacó otro con la misma receta y distinta semilla, que se pasó una sola vez con el buscador ya
terminado. Los dos resultados están en [`busqueda.md`](busqueda.md), también el que no gustó.

## D77 · Dudar antes que llevar a otro sitio

El encargo pone la fiabilidad por delante. Si hay varios que se llaman igual, si el nombre solo se parece o si el único está lejos y casi nadie lo conoce, se enseña
la lista y se dice por qué, en vez de abrir el primero. Cuesta una pulsación más en búsquedas que ya acertaban, y a cambio los falsos exactos bajan.

## D78 · El mar se cruza con los ferris de las dos orillas

Las redes entre países son de carreteras y no llevan barcos. En vez de rehacerlas, la ruta busca en la zona de salida, o en la del puerto que le toque, un ferri que
acabe en la zona de llegada, y une las dos mitades. Solo sirve con las dos zonas descargadas, y no sabe de horarios: el aviso lo dice en la propia ruta.

## D79 · En una frontera, el mapa descargado se enseña ya y se completa después

Los mapas se generan país a país, así que la tesela que coge dos tiene en blanco el lado del otro; y de lejos, casi todas cogen dos. Hacer el mapa de cada país con
una franja del vecino obligaría a rehacer 139 GB y no arreglaría lo que se ve de lejos. En vez de eso, el teléfono sabe qué países toca cada tesela. Si los tiene
todos, junta las suyas ([`mvt.ts`](../web/src/offline/mvt.ts)); si le falta alguno, enseña lo que hay sin esperar y pide la tesela entera a la red.

## D80 · Los horarios, con la hora del sitio, y sin preguntar a nadie

«Lu-Vi 9:00-19:00» son las horas de allí. Preguntar la hora de cada sitio a un servicio no vale sin conexión y le diría a otro qué se está mirando. El teléfono ya sabe en
qué país está un punto, y casi todos los países tienen una sola hora: con la lista oficial de husos (7 KB) basta. Para España, Portugal, Estados Unidos y los otros 19 que
tienen varias se usa una tabla pequeña (72 KB) que falla cerca de los límites, y por eso el país manda sobre ella ([`zone.ts`](../web/src/util/zone.ts)). Comparado con los límites
exactos, que ocupan decenas de megas, acierta en 46.921 de las 46.972 poblaciones que conoce la aplicación.

## D81 · El mapa viejo se enseña ya y se cambia por el nuevo

Una tesela de hace un mes vale casi siempre para no perderse. Esperar a la red para no enseñarla dejaba la pantalla en blanco justo con mala cobertura, que es cuando hace falta.
Se dibuja lo guardado y, si llega algo más nuevo, se cambia.

## D82 · Con un dedo en el mapa no cambia nada

La biblioteca del mapa cancela el gesto en marcha al cambiar de tamaño, de estilo o de cámara. La RC4 bajaba la resolución al empezar a mover y el mapa se quedaba quieto (RC4-002). La resolución, el estilo y la cámara esperan a
que se levante el dedo. La resolución se decide una vez, con el mapa quieto, y se recuerda por perfil: que suba y baje en cada gesto se ve peor que quedarse en un punto medio.

## D83 · Las pruebas imitan el aparato, no lo cómodo

Mover el mapa con el ratón, dar una posición exacta por segundo o servir ficheros sin las rarezas de la WebView hizo que la RC4 pasara sus pruebas sin funcionar. Los gestos se prueban con toques al ritmo de una mano, el Android simulado
corta los ficheros como el de verdad y cada arreglo lleva una prueba que falla con la versión anterior.

## D84 · Los trozos de lo descargado se piden por la dirección

La WebView aplica la cabecera `Range` sobre lo que le da la aplicación, aunque ya vaya cortado. En vez de adivinar qué hace cada versión, el trozo va en la dirección (`?trozo=a-b`) y la respuesta es un fichero entero y pequeño.

## D85 · Un hueco corto no es perder la señal

Se sigue calculando la posición desde el primer segundo sin datos, pero no se avisa hasta los seis: antes de eso es lo normal en un receptor sencillo. Las posiciones se fechan con un reloj que no salta aunque cambie la hora.

## D86 · La aplicación apunta cómo ha ido la señal, sin apuntar dónde

La pérdida larga de GPS sin internet no se reproduce en un emulador. Se guardan las horas, las esperas, la precisión y los satélites de los últimos días, en el teléfono y sin ninguna posición, para que quien la sufra pueda enseñarla.

## D87 · Primero qué se pide y después cómo se llama

El buscador lee tipo, lugar y condiciones antes de comparar nombres. Si hay dos lecturas posibles, enseña las dos. Un nombre que no consta se dice: no se cambia por el más parecido en silencio.

## D88 · Una errata se corrige con lo que hay al lado

De un nombre mal escrito valen antes los de cerca que los que se llaman así en otro país. Solo si cerca no hay nada parecido se mira más lejos.

## D89 · Textos fuera del código, con ICU y sin biblioteca

Los mensajes están en un JSON por idioma con la sintaxis ICU, que entienden las herramientas de traducción. La lee un módulo propio de unas doscientas líneas con las reglas de plural del teléfono: las bibliotecas que hay pesan más que todos los textos
de un idioma. Se carga solo el idioma elegido, antes que la aplicación. Cambiar de idioma vuelve a cargar la página en la misma pantalla.

## D90 · Las traducciones sin revisar se dicen

No hay presupuesto para traductores. Se han hecho con inteligencia artificial y la aplicación lo dice junto al selector de idioma. Es mejor que no tenerlas y peor que tenerlas revisadas. No se han hecho más de nueve porque nadie las iba a leer
antes de publicarlas.

## D91 · Kilómetros o millas, según las señales

Las unidades son las del país por el que se circula y no las del idioma: en el Reino Unido las señales van en millas aunque el teléfono esté en español. Se puede elegir otra cosa.

## D92 · Las animaciones no hacen esperar

Se mueven solo la posición y la transparencia, que las lleva la gráfica. Ninguna retrasa un dato: se cortan en cuanto está listo lo que tapan. La de entrada la dibuja el sistema, en su propio proceso, para no quitarle tiempo a la carga. En Ahorro o
si el teléfono pide menos movimiento, no hay.

## D93 · Las cuentas sin conexión, en su propio hilo

Una ruta larga sin red ocupaba la página segundos enteros. Rutas, direcciones y búsqueda en lo descargado van en un hilo aparte, que además conserva lo leído. La ruta se busca desde los dos extremos a la vez.

## D94 · Los mapas se rehacen por su edad y no por el calendario

GitHub no garantiza que una tarea programada salga a su hora ni que salga. Cada día se mira qué es lo más viejo y se rehace lo que quepa en unas horas de máquina gratuita. Si un día falla, sale al siguiente. Lo que encoge, va hacia atrás o no
está entero no se anuncia, y se guardan tres generaciones.

## D95 · Lo que solo tiene dirección se publica diciendo que es aproximado

Un bar del registro oficial sin coordenadas existe igual. Se sitúa en su portal, en su calle o en su pueblo con el callejero abierto, y la ficha dice cuál. Si no se sabe ni el pueblo, no se publica.

## D96 · Un tipo de sitio y una ciudad pueden ser un nombre

«Hotel Roma», «China Bar» o «Lleida airport» se buscan primero por su nombre; si nada se llama así, salen los hoteles de Roma. Con un «en», en plural o con un «abierto ahora» se da por hecho que es un tipo de sitio. Entender cuarenta lenguas a la vez
hacía que «Hotel Central» se leyese en estonio como los hoteles de Centro, así que una lengua que no es la de aquí tiene que poner algo suyo para que cuente. Se comprueba con 19.000 nombres de establecimientos reales de 47 países.

## D97 · «El centro» no es un sitio que se llame Centro

«Parking en el centro de Burgos» busca en Burgos, empezando por el centro. Sin decir cuál, es el de la población en la que se está. Lo mismo con el casco antiguo o el *city centre*.

## D98 · Un tipo de sitio se sabe en el acto

Entender cualquier cosa en 66 idiomas necesita cargar poblaciones y vocabularios, y en un aparato lento eso son segundos. «Farmacias», «bares abiertos» o «Apotheken» en alemán no necesitan nada de eso, así que se reconocen antes de cargarlo. Lo demás se
prepara por partes y cediendo el turno a lo que se haya pedido. Se comprobó que da lo mismo que entenderlo entero con todas las formas de pedir, en los diez idiomas de la interfaz y en doce países.

## D99 · La hora que pone el receptor se comprueba

Hay receptores que fechan sus posiciones en el futuro, y otros con un reloj que se para mientras el equipo duerme. Creerlos al pie de la letra dejaba fuera posiciones buenas. Pero ponerles siempre la hora de llegada sería dar por
actual una posición guardada que Android repite. Un atraso solo se corrige si dos posiciones seguidas están separadas lo mismo en su reloj que en el del teléfono: así llegan las que son en directo, y no las guardadas.

## D100 · Al callejero oficial se le pregunta también por tipo

El mapa topográfico del IGN tiene circuitos, piscinas, campings, cementerios, cuevas y castillos que no están en ningún otro dato abierto. En una muestra de seis municipios y sus provincias añade 3 kartings de 16, 8 polideportivos
de 26 y 18 campos de fútbol de 33. No deja preguntar por una zona y contesta con cuatro como mucho, así que se le pregunta por el municipio y por la provincia, solo si en los paquetes hay menos de tres a diez kilómetros y solo por los
diecisiete tipos que ese mapa tiene. Cuenta la clase que le da él, no solo el nombre: «Cortijo de la Cueva» es una casa.

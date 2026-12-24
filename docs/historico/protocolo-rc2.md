# Protocolo de pruebas en dispositivos físicos

Lo que no se puede probar sin un teléfono y una carretera. Cada prueba indica cómo hacerla y qué se espera; apunta el resultado (✓, ✗ o «no aplica») junto al modelo de teléfono y la versión de Android. **Ninguna de estas pruebas se ha hecho todavía.**

## Equipos recomendados

| Tipo | Ejemplo de perfil | Por qué |
| --- | --- | --- |
| Móvil de gama media reciente | Android 14-16, 6-8 GB | Caso principal |
| Móvil modesto | Android 9-11, 2-3 GB, 4-8 núcleos lentos | Perfil Rendimiento automático, WebGL2 justo |
| Móvil antiguo | Android 7.0-8.1 | Versión mínima |
| Tablet de 8" y de 10" | Horizontal y vertical | Panel lateral y desplazamiento |
| Radio de coche Android o tablet en el salpicadero | 1024×600 o similar | Pantallas de coche, barras del sistema |
| Fabricantes con ahorro agresivo | Xiaomi, Huawei, Samsung | Navegación con pantalla apagada |

Prepara: `Atajo-2.0.0-eval.apk` (se instala aparte) o `Atajo-2.0.0.apk` sobre la 1.0, un soporte para el coche, cargador y otra persona que conduzca mientras tú anotas.

## 1. Instalación y datos

| # | Prueba | Esperado |
| --- | --- | --- |
| 1.1 | Instalar `Atajo-2.0.0.apk` sobre la 1.0 con favoritos y una zona descargada | Instala sin desinstalar; favoritos, casa, trabajo, ajustes y zona siguen ahí |
| 1.2 | Instalar `Atajo-2.0.0-eval.apk` | Aparece «Atajo Eval» aparte; no ve los datos de la normal |
| 1.3 | Primer arranque sin permiso de ubicación | Pide permiso; si se deniega, la app funciona y lo explica |

## 2. Pantalla y barras del sistema

| # | Prueba | Esperado |
| --- | --- | --- |
| 2.1 | Navegación con 3 botones, vertical: abrir ficha, planificador, navegación, ajustes al final | Ningún botón queda bajo la barra |
| 2.2 | Lo mismo en horizontal (botones a la derecha) | Igual |
| 2.3 | Navegación por gestos | Igual; la barra de gestos no tapa nada |
| 2.4 | Tablet en horizontal: abrir gasolineras y desplazar la lista con el dedo | La lista se desplaza; el panel no llega bajo la barra |
| 2.5 | Girar el teléfono con la ficha abierta y navegando | Se recoloca sin perder el estado |
| 2.6 | Teclado abierto en la búsqueda | El campo y los resultados quedan visibles |
| 2.7 | Ventana flotante (PiP) navegando, Android 8+ | Se ve la maniobra; al volver, todo sigue |
| 2.8 | Pantalla con muesca o cámara perforada | Nada importante tapado |

## 3. Ubicación

| # | Prueba | Esperado |
| --- | --- | --- |
| 3.1 | Arrancar al aire libre | Posición en pocos segundos; punto azul normal |
| 3.2 | Arrancar en interior | «Buscando satélites» o posición aproximada marcada como tal, nunca como exacta |
| 3.3 | Conceder solo ubicación aproximada (Android 12+) | Aviso «Ubicación aproximada» con botón para la precisa |
| 3.4 | Desactivar la ubicación del sistema durante la navegación | Aviso claro; al reactivarla, sigue |
| 3.5 | Dejar la app 2 minutos en segundo plano sin navegar y volver | Posición vieja marcada como antigua hasta que llega una nueva |
| 3.6 | Túnel largo (> 1 km) con tráfico fluido | «Posición estimada ±N m»; la posición avanza; al salir se corrige sola |
| 3.7 | Atasco dentro de un túnel | La estimación se detiene cuando el coche para (calibración del acelerómetro) |
| 3.8 | Salida dentro de un túnel (por ejemplo, M-30) | La indicación llega a tiempo o lo más cerca posible |
| 3.9 | Ciudad con edificios altos | Sin saltos de calle a calle; si hay un salto, se corrige con las siguientes posiciones |
| 3.10 | Navegar 30 minutos con la pantalla apagada (fabricante con ahorro agresivo) | La voz sigue; si no, el aviso de ahorro de batería lleva al ajuste correcto |

## 4. Rendimiento y batería

| # | Prueba | Esperado |
| --- | --- | --- |
| 4.1 | Gráficos en Automático en cada teléfono | Ajustes indica el perfil elegido y el motivo |
| 4.2 | Activar el ahorro de batería de Android | En menos de un minuto pasa a Ahorro |
| 4.3 | Mover y acercar el mapa en cada perfil | Fluidez aceptable; Rendimiento y Ahorro más ágiles |
| 4.4 | 30 minutos navegando en Equilibrado y en Ahorro, mismo trayecto, brillo fijo | Apuntar el % de batería gastado en cada uno |
| 4.5 | Mapa quieto 10 minutos sin navegar, pantalla encendida | Gasto de batería y temperatura apreciablemente menores que en la 1.0 |
| 4.6 | Arranque en frío | Tiempo hasta ver el mapa (cronómetro) |

## 5. Conexión (Hybrid)

| # | Prueba | Esperado |
| --- | --- | --- |
| 5.1 | Modo avión navegando | «Sin conexión: sigo con la ruta…»; voz e indicaciones siguen; mapa guardado de la ruta visible |
| 5.2 | Salirse de la ruta sin conexión | Lo indica y guía hacia la ruta; no se bloquea |
| 5.3 | Volver a tener conexión | Se quita el aviso; tráfico al día; recalcula si hacía falta |
| 5.4 | Zona con una raya de cobertura | «Conexión débil» sin bloquear nada |
| 5.5 | Descargar una zona con datos móviles | Pregunta antes |
| 5.6 | Comprobar y actualizar una zona en modo avión | Dice cuántas partes faltan sin borrar nada |

## 6. Funciones nuevas

| # | Prueba | Esperado |
| --- | --- | --- |
| 6.1 | Viaje de más de 2 h por autovía con «Proponer paradas: Solo si hace falta» | Propone un área de descanso tras unas 2 h, nunca en una maniobra; «Añadir parada» la inserta y sigue guiando |
| 6.2 | Descartar una propuesta | No vuelve a proponer ese tipo en 45 minutos |
| 6.3 | Activar Smart ETA y hacer 3 viajes conocidos | A partir del tercero, la hora de llegada lleva el destello y se acerca más a la real |
| 6.4 | Qué ver cerca en una ciudad con monumentos | Lista con fotos; la ficha muestra autor y licencia; la guía por voz se pausa con una indicación de conducir |
| 6.5 | Enlace `atajo://navigate?...` desde otra app con la app cerrada y abierta | Empieza a guiar; con una ruta en curso, pregunta |
| 6.6 | Exportar mis datos e importar favoritos en otro teléfono | El archivo se guarda donde se elige; los favoritos aparecen |

## 6 bis. Novedades de la RC1

| # | Prueba | Esperado |
| --- | --- | --- |
| R.1 | Descargar una región (cuando haya una real publicada) con wifi, apagar la pantalla 5 minutos | Sigue descargando (notificación con progreso); al acabar, «instalada» |
| R.2 | Pausar, reanudar, cancelar; descargar con «solo wifi» estando con datos móviles | Pausa y reanuda donde iba; con datos móviles espera la wifi y lo dice |
| R.3 | Modo avión con la región descargada: buscar una calle de la región y calcular una ruta | Encuentra la calle; la ruta se marca «Sin conexión · sin tráfico» |
| R.4 | Modo avión navegando dentro de la región y salirse de la ruta | Recalcula sin red en unos segundos; voz correcta; sin giros prohibidos ni sentidos contrarios (anotar cualquier maniobra ilegal con la hora) |
| R.5 | Volver a tener conexión tras R.4 | «Conexión recuperada: ruta puesta al día» |
| R.6 | Perder y recuperar la conexión tres veces en un mismo viaje | Nunca se pierde la ruta ni las paradas |
| R.7 | Túnel largo (más de 1 km) | Un aviso «Sin señal GPS…»; sin distancias exactas en las indicaciones; al salir, posición correcta en segundos |
| R.8 | Ajustes › Diagnóstico de ubicación dentro de un edificio y al aire libre | Dentro: wifi o antenas y pocos satélites, con consejos; fuera: satélites y precisión de pocos metros |
| R.9 | Propuesta de parada: «Ver detalles», micrófono («añadir», «descartar», algo confuso) | Detalles legibles con el coche parado; la voz solo actúa con respuestas claras |
| R.10 | Pausar las propuestas en el menú del viaje mientras se calcula una | No aparece ninguna tarjeta después |
| R.11 | Filtros en gasolineras de noche («Abierto ahora», precio) | Solo abiertas con horario conocido; precios coherentes con el Ministerio |
| R.12 | Qué ver: elegir 4 sitios, «Ordenar por cercanía», empezar la ruta; guardar la guía y abrirla en modo avión | Orden razonable a pie; la guía guardada aparece sin conexión |
| R.13 | Abrir un GPX de otra app (Wikiloc, OsmAnd…) y guardar una ruta de Atajo como GPX y abrirla en otra app | Paradas correctas; la otra app lee el archivo |
| R.14 | Enviar dos enlaces `atajo://navigate` seguidos desde una automatización | Se queda el segundo |
| R.15 | Desde un móvil en España: buscar una dirección, una farmacia, ver precios y «qué hay aquí» | Responden Photon, Overpass, el Ministerio y Nominatim (no se pudieron comprobar desde el entorno de desarrollo) |
| R.16 | Tablets de 7" y 8" en vertical y horizontal, con el teclado abierto en la búsqueda; móvil con muesca y con gestos o tres botones | Nada tapado; la tarjeta de parada y los filtros caben |
| R.17 | Actualizar desde la 2.0.0 instalada (oficial) a la RC1 oficial | Se conservan casa, favoritos, ajustes, zonas y lo aprendido; el APK de evaluación se instala aparte y no actualiza la oficial |

## 7. Voz

| # | Prueba | Esperado |
| --- | --- | --- |
| 7.1 | Llamada telefónica durante una indicación | No habla encima de la llamada |
| 7.2 | Música sonando | Baja la música para hablar y la recupera |
| 7.3 | Bluetooth del coche | La voz sale por el coche |

## Cómo informar

Por cada ✗: teléfono, Android, perfil gráfico, qué se hizo, qué pasó, captura o vídeo y hora (para cruzarla con el registro). Para fallos de posición, una captura de pantalla del aviso de ubicación ayuda mucho.

## RC2: casos nuevos (S.1-S.16)

Antes de empezar: Atajo 2.0.0-RC2 instalado como actualización de la RC1 (debe conservar favoritos,
historial, ajustes y regiones), conexión wifi y datos, y la ubicación activada. Anotar en cada caso:
dispositivo, versión de Android, resultado (bien / mal / a medias) y, si falla, captura y hora.

| Caso | Pasos | Resultado esperado |
| --- | --- | --- |
| S.1 Karting GP de León | En León, buscar «Karting GP de León», luego «Karting León» y «Karting Leom»; ir al primer resultado | Primero «Karting Gp León (villaturiel)» (CartoCiudad) y, después, «Indoor Kart Leon» (índice abierto, fiabilidad 37 %); la ciudad de León no sale como si fuera el karting. En el sitio: anotar si la posición de cada uno es la del circuito (y la distancia si no) y si «Indoor Kart Leon» es el mismo negocio |
| S.2 Negocios pequeños | Buscar tres comercios del barrio que conozcas (nombre exacto, incompleto y con una errata) | Salen; lo que coincide solo en parte va bajo «Coinciden solo en parte» |
| S.3 Direcciones y portales | «Calle Ancha 1, León», «Avda. Ordoño II 10 León», un código postal | La dirección o el código postal correcto, primero |
| S.4 Todo el municipio | Gasolineras → «Todo el municipio» en León; luego farmacias y restaurantes | Aparecen todas las del término municipal (contar las del Ministerio en geoportalgasolineras.es para León y comparar); «Mostrar más» enseña el resto |
| S.5 Otro municipio y zona visible | «Otro municipio» → Ponferrada; mover el mapa y «Buscar aquí» | Resultados de Ponferrada; luego de la zona visible |
| S.6 Búsqueda con intención | «Mercadona cerca de mí», «Restaurante italiano abierto», «Parking cerca de la catedral», «Qué visitar con niños cerca de mí» | Fila de acción adecuada en cada caso; abiertos solo si hay horario |
| S.7 Castilla y León en una descarga | Mapas sin conexión → «Castilla y León» → descargar con wifi; pausar a mitad y reanudar; cortar la wifi y volver | Una sola barra; la pausa y la reanudación afectan a todo; al terminar, el mapa, las rutas y la búsqueda funcionan en modo avión |
| S.8 España | Ver el tamaño de «España entera» y el aviso de espacio (no hace falta descargarla entera) | Tamaño total y aviso si no cabe |
| S.9 Ruta entre provincias sin conexión | Con Castilla y León descargada y en modo avión: León → Valladolid y León → Zamora | Calcula la ruta por la red principal y navega; si falta una región, dice cuál |
| S.10 Tablet horizontal | Tablet de 8-11" en horizontal: abrir el menú, tocar los botones de la fila (Casa, Trabajo, Conducir sin destino), arrastrar y hacer zoom en la ciudad durante un minuto | Todos los botones visibles sin desplazar de lado; mapa fluido; en Ajustes → Pantalla, el perfil que ha elegido Automático y su motivo |
| S.11 Qué ver cerca | Entrar desde el menú pequeño y desde Categorías (botón ancho arriba) | Misma pantalla, mismos sitios y misma selección; secciones Imprescindibles, Gratis (solo si consta), En familia |
| S.12 Itinerario | Crear un itinerario de un día saliendo a las 11:00 con ritmo tranquilo | Pausa para comer hacia las 14:00; los sitios sin horario avisan |
| S.13 Voz en ruta | En navegación, «Pedir por voz»: «busca una gasolinera», «¿cuánto falta?», «repite la instrucción», «cancela la ruta» (contestar primero «no» y luego repetir y contestar «sí») | Cada orden hace lo que dice; lo que no entiende lo dice. «Cancela la ruta» pregunta «¿Terminar la ruta?»: con «no» sigue guiando, con «sí» termina |
| S.14 Navigation API | Abrir `atajo://navigate?q=Karting%20GP%20de%20Le%C3%B3n&avoid=tolls` desde otra app o un atajo | Busca con Universal Search, evita peajes y pide confirmación si ya hay una ruta |
| S.15 Memoria con provincias grandes | Teléfono de 3-4 GB: instalar Castilla y León; en modo avión, ruta Burgos → Soria y luego León → Salamanca; abrir Ajustes → Diagnóstico | Calcula sin cerrarse la app; anotar el tiempo de cálculo y si Android cierra la app en segundo plano |
| S.16 Comunidad incompleta | Mapas sin conexión → Cataluña (mientras el catálogo diga que faltan sus provincias) | Antes de descargar avisa de qué provincias no tienen rutas sin conexión; con la descarga, el mapa se ve en modo avión y no promete rutas nuevas |

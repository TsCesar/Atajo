# Pruebas de Atajo 2.0.0-RC4

Qué se ha ejecutado, con qué resultado y qué no demuestra. Las de la RC3 están en [`historico/pruebas-rc3.md`](pruebas-rc3.md); los casos
obligatorios, uno a uno, en [`casos-obligatorios.md`](../casos-obligatorios.md), y el estado de cada incidencia en
[`incidencias-rc4.md`](incidencias-rc4.md).

**Ninguna de estas pruebas es física.** Nadie ha usado la RC4 en un teléfono, una tablet, un coche ni un camión. Los protocolos de
[aparatos](../protocolo-dispositivos.md) y de [carretera](../protocolo-carretera.md) están **sin ejecutar**. Por eso es una candidata y no una versión estable.

## 1. Resumen

Compilación final: `versionCode` 20004, 29/12/2026, rama `develop/v2.0-rc4`, Node.js 22 y Chromium.

| Conjunto | Qué ejecuta | RC3 | RC4 | Con qué datos |
| --- | --- | ---: | ---: | --- |
| Tipos | `npx tsc --noEmit` | Sin errores | Sin errores | — |
| Unitarias | `npm test` | 279 de 279 | 456 de 456 | De prueba, con muestras reales de cada fuente |
| Servidor de avisos | `node --test` en `server/` | 11 de 11 | 11 de 11 | De prueba |
| Generación de datos | `python3 -m unittest` en `tools/atlas/` y `tools/mundo/` | 8 de 8 | 44 de 44 | De prueba |
| Navegador | [`flows.mjs`](../../web/test/e2e/flows.mjs): la aplicación compilada, con toques reales | 58 de 58 recorridos | 91 de 91 | Simulados |
| Navegador, sin WebGL 2 | Los mismos recorridos con el motor de mapa anterior | 58 de 58 | 91 de 91 | Simulados |
| Navegador, con España publicada en dos partes | Los mismos, leyendo el país de hace un mes y, encima, lo que ha cambiado | — | 91 de 91 | Simulados |
| Todas las pantallas | [`pantallas.mjs`](../../web/test/e2e/pantallas.mjs): nada cortado, tapado, encima de otra cosa ni que se mueva de lado, en siete aparatos, de pie y tumbados | — | 301, sin problemas | Simulados |
| Android simulado | [`native.mjs`](../../web/test/e2e/native.mjs): las clases Java del APK en diez versiones, de Android 7 a 16 | 33 de 33 | 97 de 97 | Simulados |
| Actualizar sin perder nada | Desde la 1.0, la RC1, la RC2 y la RC3 | 12 de 12 | 20 de 20 | Guardados por cada versión de verdad |
| **Emuladores de Android** | [`probar.mjs`](../../tools/emulador/probar.mjs): el APK instalado en nueve aparatos virtuales con Android 7 a 16 | — | 136 de 136 | **Servicios reales**, GPS del emulador |
| **Banco del buscador** | 500 búsquedas conocidas y 1.204 precintadas, RC3 y RC4 a la vez | [RC3](busqueda-rc3.md) | [`busqueda.md`](busqueda-rc4.md) | **Reales** |
| **Casos obligatorios** | [`casos.ts`](../../tools/informes/casos.ts) con los ficheros publicados | 130 de 130 | 313 de 313 | **Reales** |
| **Carreteras entre países** | [`parejas_redes.ts`](../../tools/informes/parejas_redes.ts): si en las redes publicadas se puede ir y volver de un país a otro | — | 1.251 parejas, 18 de ellas en ferri | **Reales** |
| **Cargas, camiones y zonas** | [`electrico.ts`](../../tools/sondas/electrico.ts): rutas, cargadores, límites y zonas de verdad | — | [`integraciones.md`](../integraciones.md) | **Reales** |
| Rendimiento | RC3 y RC4 alternadas en la misma máquina | — | [`rendimiento.md`](rendimiento-rc4.md) | Simulados |
| APK y App Bundle | Paquete, versión, permisos, firma y código | Correcto | Correcto | — |
| Teléfonos, tablets, coche y camión | [Aparatos](../protocolo-dispositivos.md), [carretera](../protocolo-carretera.md) | **Sin ejecutar** | **Sin ejecutar** | Físicas |

## 2. Qué demuestra cada una y qué no

**Unitarias.** Las piezas que deciden, sin pantalla ni red: nombres y poblaciones, cuándo un resultado es seguro, fusión de fuentes, cierres y traslados,
horarios y festivos, itinerarios, restricciones de camión, cargas, zonas de bajas emisiones, GPS, avisos y enlaces.

**Navegador.** La aplicación de verdad, la misma que va dentro del APK, en Chromium sin pantalla y con el dibujo por programa. Los servicios están
imitados y con sus límites reales. No demuestran la fluidez de un teléfono.

**Android simulado.** El código Java del APK sobre un Android imitado (GPS, voz, notificaciones, descargas, WebView). Permite provocar lo que en un
teléfono no se puede ordenar: que el sistema cierre la página en plena ruta, que un proveedor dé una posición mala o que falte espacio.

**Emuladores de Android.** Android de verdad, el de Google, con su WebView, sus permisos, su GPS simulado, sus gestos y sus tres botones, y la aplicación
contra los servicios reales. Es lo más parecido a un teléfono que se puede ejecutar sin uno. **No dicen nada** de la señal en un túnel, de la batería, del
calor, de las capas de cada fabricante ni de la fluidez, porque dibujan con el procesador.

**Con datos publicados.** Lo mismo que descarga quien usa la aplicación: búsquedas, municipios, rutas entre países, camiones e itinerarios.

## 3. Los emuladores, uno a uno

| Aparato | Android | WebView | Pantalla | RAM | Comprobaciones | «Farmacias», primera | Recién abierta | Por su nombre | Memoria propia |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Móvil | 7 | 53 | 720 × 1280, 320 ppp | 1,5 GB | 1 de 1 | — | — | — | — |
| Móvil | 11 | 83 | 1080 × 1920, 420 ppp | 1,9 GB | 1 de 1 | — | — | — | — |
| Móvil pequeño y modesto | 13 | 109 | 720 × 1280, 320 ppp | 1,9 GB | 19 de 19 | 6,2 s | 3,4 s | 3,1 s | 83 MB |
| Móvil | 15 | 124 | 1080 × 2400, 420 ppp | 2,9 GB | 19 de 19 | 10,5 s | 3,8 s | 2,4 s | 109 MB |
| Móvil grande | 16 | 133 | 1344 × 2992, 480 ppp | 3,8 GB | 19 de 19 | 5,4 s | 3,0 s | 2,1 s | 145 MB |
| Tablet de 7 pulgadas | 14 | 113 | 1200 × 1920, 320 ppp | 2,9 GB | 20 de 20 | 7,8 s | 4,4 s | 1,8 s | 97 MB |
| Tablet de 8 pulgadas | 14 | 113 | 1200 × 1920, 240 ppp | 2,9 GB | 19 de 19 | 5,8 s | 4,0 s | 2,1 s | 103 MB |
| Tablet de 10 pulgadas | 15 | 124 | 1920 × 1200, 240 ppp | 2,9 GB | 19 de 19 | 6,7 s | 1,3 s | 2,0 s | 110 MB |
| Tablet de 13 pulgadas | 16 | 133 | 2560 × 1600, 320 ppp | 3,8 GB | 19 de 19 | 6,0 s | 4,6 s | 4,5 s | 128 MB |

En total, 136 de 136 comprobaciones en 9 aparatos.

Los dos primeros llevan de fábrica un WebView de 2016 y de 2020, más viejo que el que necesita Atajo: lo que se comprueba es que lo explica en vez de quedarse
en blanco. En un teléfono lo pone al día la tienda.

En los otros siete, en cada uno: se instala encima de la RC3 y conserva lo guardado; primer arranque; permiso y posición; «farmacias» e Intro; otra búsqueda con
la aplicación recién abierta; un sitio por su nombre; qué ver cerca; un enlace de otra aplicación, la ruta y empezar a navegar; navegar con el GPS del
emulador y con la notificación; girar el aparato en plena ruta; apagar la pantalla; quitar la red y devolverla; cerrar la aplicación y retomar la ruta; matar el proceso con
la ruta en marcha, con la pantalla encendida y apagada; el
botón atrás; los ajustes de pie y tumbados; descargar Andorra y usarla sin red (buscar y calcular una ruta); memoria y fallos en el registro. En la tablet de 7
pulgadas, además, descargar sin sitio en el aparato.

**Lo que se repite.** Recién encendido, el emulador actualiza los servicios de Google, y Android cierra entonces las aplicaciones que los usan. Si pasa en mitad de
una comprobación, se hace otra vez, una sola, y se apunta en el resultado. Así se descubrió que Atajo desaparecía en plena ruta. También se repite si el
programa de pruebas pierde la conexión con la página y la aplicación sigue abierta: pasó una vez, en la tablet de 10 pulgadas, con «Qué ver cerca» en pantalla.

**Tiempos.** En estos emuladores, que dibujan el mapa con el procesador, la primera búsqueda pasó de 10–14 s a unos 7 s (la mediana de cada una de las ocho últimas pasadas va de 6,0 a 7,7 s; el peor aparato, 16,8 s). De una pasada a otra cambia sin que
cambie la aplicación: son máquinas compartidas. En un teléfono será otra cosa, y hay que medirla.

## 4. Lo que han encontrado

| Error | Quién lo encontró | Qué pasaba | Arreglo |
| --- | --- | --- | --- |
| **Una de cada tres listas salía a medias** | Repetir la misma búsqueda muchas veces | Al pulsar Buscar deprisa se cancelaba lo que había pedido el texto a medio escribir, y con ello lecturas que la lista compartía. También en la RC3 | Una lectura se corta solo cuando no la espera nadie; prueba que falla con el código viejo |
| **Diez segundos hasta la primera farmacia** | Emuladores, con cada petición cronometrada | Siete lecturas seguidas y cálculo entre medias. En el navegador del ordenador no se notaba | Lo que hace falta se prepara al abrir el buscador, y se lee de una vez |
| **Android cerraba la aplicación** al terminar una ruta nada más empezarla | Repasar qué pasa si un servicio se para antes de arrancar | El sistema lo castiga con un cierre. También en la RC3 | El servicio arranca, avisa y se para; prueba nativa que falla con el código viejo |
| **Una descarga a medias no se podía seguir nunca** | Republicar mapas mientras se bajaban | El fichero viejo ya no estaba. También en la RC3 | Sigue sola con el nuevo y conserva lo que no ha cambiado |
| **Actualizar los lugares de un país bajaba el 91 % otra vez** | Dos generaciones reales, separadas una semana | Al entrar un sitio nuevo se corrían los demás y casi todos los trozos cambiaban | Sale solo lo que ha cambiado: 0,9 MB en vez de 71,7 en Portugal |
| **«Solo con wifi» no se cumplía** en las fotos y en los trozos de mapa | Una prueba nativa de la puesta al día automática | Android dice qué red hay antes de que exista la página, y no lo repite. También en la RC3 | La página lo pregunta al empezar; prueba que falla con el código viejo |
| **Sin conexión no se llegaba a Sarajevo, Podgorica, Karachi o Cancún** desde otro país | Contar a cuántas ciudades llega cada red publicada | Esas redes solo llevaban autopistas y autovías. También en la RC3 | Entran las carreteras de primer orden donde hacen falta |
| **Había ciudades e islas sin mapa en países dados por completos**: Ceuta, Melilla, Åland, San Andrés, medio archipiélago de las Maldivas | Buscar en las zonas publicadas las 39.464 poblaciones de más de 10.000 habitantes | En los datos de límites con los que se reparte cada país, algunas regiones no tienen contorno, y nadie las echaba en falta. También en la RC3 | Lo que se queda fuera tiene su zona; países rehechos y vueltos a comprobar |
| **Con España descargada, Portugal y Francia se veían vacíos** al alejar el mapa y junto a la frontera, aunque hubiera conexión | Leer las teselas publicadas de Zamora y de Braganza y contar de qué país era cada cosa | El mapa de cada país solo trae lo suyo, y se usaba tal cual en las teselas que cogen dos. También en la RC3 | Se juntan las de los dos o se completa con la de la red; pruebas con esas teselas de verdad |
| **En plena ruta, la aplicación desaparecía sin decir nada** | Un emulador con Android 14: se actualizaron los servicios de Google y el sistema cerró Atajo, que tenía abierto su proveedor de letras a través del WebView | Le pasa a cualquier aplicación con WebView, y no se puede evitar. También en la RC3 | Android la vuelve a abrir y sigue la ruta sola. Si estaba en segundo plano, lo avisa con sonido y sigue al tocar el aviso. Pruebas nativas y en siete emuladores, matando el proceso |
| **Había montes de Marte, de la Luna y de Ío en el mapa de la Tierra**: el «Mons Piton», en un pueblo de Teruel, y un segundo «Mont Blanc», cerca de Angulema, con su foto lunar y dados por confirmados | Mirar una por una las capturas hechas con los servicios reales, y tirar del hilo de un título raro | En Wikidata también tienen posición los sitios de otros astros, y se leía sin mirar de cuál era. Eran 88 en la lista de lo más conocido del mundo, y quince países los habían heredado. También en la RC3 | Se descartan al consultar, y los publicados se han quitado, con sus copias de otras fuentes; pruebas con un servicio imitado |
| **«Torre Eiffel» salía bajo el título «ZZ»**, y no «Francia» | Lo mismo | Lo más conocido del mundo va en un paquete común, con ese código. El programa que repasa los casos del encargo calculaba el país por su cuenta, y lo tapaba | El país sale de dónde está el sitio, y el repaso usa la misma función que la aplicación; recorrido que falla con el código viejo |
| **Un sitio de al lado podía no salir** en los países publicados en dos partes | Repetir las 500 búsquedas conocidas con los datos nuevos: una dejó de acertar | Lo que cambia en todo un país va en un paquete pequeño, cuyas celdas abarcan regiones enteras y pasaban siempre por ser las más cercanas | No cuentan entre las más cercanas: van además; prueba que falla con el código viejo |
| **Al entrar un municipio nuevo, Francia entera habría vuelto a bajarse**: 639 MB de «cambios» para 615 MB de país | Leer el registro de los países rehechos y ver que dos habían salido enteros | Los municipios van numerados por su orden; con uno más se corrían todos y siete millones de sitios constaban como cambiados | Cada uno conserva su número y los nuevos van detrás: con los mismos ficheros, 15 MB; prueba que falla con la herramienta de antes |
| **A veces no se enteraba de que se había quedado sin red** | Un emulador, una vez de cada muchas: modo avión en plena ruta y ni una palabra | Android avisa una sola vez, y al preguntarle en ese momento aún puede dar la red de antes como activa. También en la RC3 | Vale lo que trae el aviso, sin volver a preguntar; prueba nativa con esa misma carrera, que falla con el código viejo |
| **Al volver la cobertura, el mapa seguía en blanco** justo donde estás | Un recorrido nuevo: sin red, moverse a una zona sin ver y volver a tener red | El mapa no vuelve a pedir una tesela que ha fallado mientras siga a la vista. También en la RC3 | Se piden otra vez al volver la conexión o en cuanto llega otra; el recorrido falla con el código viejo |
| **Una farmacia de Lisboa salía cerrada una hora antes de cerrar**, y un restaurante de Nueva York, abierto de madrugada | Leer cómo se decide «abierto ahora» | Todos los horarios se leían con el reloj del teléfono, también para las paradas, los festivos, las zonas de bajas emisiones y las prohibiciones a camiones. También en la RC3 | Cada sitio, con su hora: 46.921 de las 46.972 poblaciones la tienen bien (99,89 %; las otras 51 están pegadas a un límite), comprobado con los límites exactos. Las pruebas unitarias se pasan con el teléfono en la hora de Madrid, la universal, la de Nueva York y la de Tokio |
| Un trozo de mapa guardado hacía más de tres semanas no se veía si la red tardaba | Leer el código al arreglar lo anterior | Se esperaba al nuevo para enseñar el viejo. También en la RC3 | Se ve al momento y se cambia al llegar el nuevo; recorrido con una red que no contesta |
| **«Lo que se ve en el mapa» se descargaba con huecos** | Comparar, con el catálogo publicado, las zonas que entran en una vista con las que se bajaban | Se miraban las esquinas y el centro: de una vista de Madrid salían 5 zonas de 15. También en la RC3 | Se mira toda la vista |
| Al empezar una ruta se bajaba otra vez el mapa del camino | Leer el código al arreglar lo anterior | Hasta 1.600 teselas por la red aunque la zona estuviera descargada. También en la RC3 | Lo que ya está no se pide |
| **En Majuro, la capital de las Islas Marshall, la búsqueda no daba nada**, y los hoteles «en Hong Kong» se buscaban en China | Buscar los sitios de referencia de los 235 países y territorios publicados | Los atolones no salían en los contornos con los que la aplicación sabe en qué país está, y 28 poblaciones constaban en otro país que sus datos. También en la RC3 | Ninguna de las 46.972 poblaciones se queda sin país ni con otro; prueba con los casos que fallaban |
| **De Barcelona a Palma no había ruta sin conexión**, ni con las dos zonas descargadas | Pedir rutas entre islas con los ficheros publicados | Los ferris de cada zona llegaban hasta su borde y no se unían con los de la otra. También en la RC3 | La ruta cruza en barco de una zona a otra |
| **Con el motor de mapa anterior, la ruta entera ocupaba 65 × 33 puntos** de la pantalla del móvil | Los recorridos, con los dos motores | El margen de los paneles se restaba dos veces. También en la RC3 | Se resta una; recorrido que mide el hueco en móvil y en tablet y falla con el código viejo |
| Una descarga se quedaba esperando la wifi sin decir qué hacer | Un emulador que volvió de estar sin red solo con datos móviles | Solo decía que esperaba | Lo dice y ofrece «Usar datos móviles» |
| Al pulsar Intro deprisa se preguntaba dos veces a los servicios | Un recorrido que cuenta las peticiones | La búsqueda del texto a medio escribir seguía adelante | Intro la para |
| Un centenar de estaciones de tren (Atocha, Colonia, Múnich, Berlín) figuraban como «Aeropuerto» | El banco de búsquedas: «estación de Pozuelo» daba Atocha | Las líneas aéreas les dan código de tres letras, y la lista mundial tomaba por aeropuerto a todo el que lo tuviera. También en la RC3 | Se mira qué es; prueba que falla con el código viejo |
| Un dentista o un área de autocaravanas salían como «Lugar», con el dibujo de otra cosa | La aplicación contra los servicios de verdad | A 130 tipos de sitio les faltaba su nombre | Cada tipo del catálogo tiene nombre y dibujo; prueba que lo exige |
| «Lion Crep» traía la Rue du Lion de Crépy-en-Valois | La aplicación contra los servicios de verdad | «Crep» valía como principio de «Crépy» | Si hay sitios que se llaman justo así, lo que encaja a medias y está lejos va con los parecidos |
| La interfaz tardaba más en verse que en la RC3 | Comparar las dos versiones alternadas | Un cambio reciente preguntaba el alto de una tarjeta y obligaba a colocar la pantalla dos veces | Lo dice el navegador cuando ya lo sabe |
| El aviso de «Sin conexión», cortado y encima de «Buscar aquí» | Repaso de pantallas con estados ocasionales | En móviles estrechos no cabía. También en la RC3 | Se ajusta a su texto y aparta lo demás |
| «Andorra la Vieja» antes que Andorra al descargar | Emuladores | Los municipios salían antes que los países | El país que empieza por lo escrito va delante |
| El mapa del mundo se pedía dos veces, y el de León empezaba por Francia | Emuladores, con cada petición cronometrada | Dos partes de la pantalla lo pedían a la vez, y el recuadro de Francia, con ultramar, abarca León | Una sola petición, y primero el país donde se está |
| «Estación Osorno», desde Madrid, llevaba a Chile; «Castellón», «Jerez» o «Talavera» no eran ciudades; «40.41N 3.70W» no era un punto | El primer juego precintado, al abrirlo ([`busqueda.md`](busqueda-rc4.md#5-lo-que-enseñó-el-primer-juego)) | El buscador no conocía las ciudades por su nombre corriente ni prefería lo de aquí | Reglas generales, y otro juego nuevo para medirlas |
| Las cifras de la RC3 estaban mal citadas en la auditoría | Volver a leer su informe | Se decía que la RC3 no había contado sus falsos exactos, y sí: el 8 % | Corregido |

## 5. Lista de recorridos

**Navegador** (los mismos con los dos motores de mapa):

- navegar con GPS hasta llegar
- salirse recalcula una sola vez y sigue guiando
- parar por el camino y compartir la llegada
- la ruta entera se ve en el hueco que deja el panel, de pie, tumbado y en tablet
- corte de carretera: propone una ruta que lo esquiva
- conducir sin destino avisa de radares y muestra el límite
- sin destino se puede buscar, volver y elegir ruta
- un enlace en plena ruta pregunta si parar o ir
- avisar de un radar móvil y deshacer
- dos móviles comparten un aviso por el servidor propio
- si la versión semanal del mapa ya no existe, busca la nueva
- sin conexión: el mapa visto sigue y la búsqueda lo explica
- botón atrás y enlaces de otras apps
- guardar casa desde la búsqueda y ruta a pie
- la ruta a medias se puede retomar, y terminarla la olvida
- sin señal GPS y sin internet: se dicen por separado, y la posición calculada no parece medida
- ubicación apagada a mitad de ruta: se dice y se enciende desde ahí
- empezar una ruta sin señal: se espera, sin dar por buena ninguna posición
- tablet 8" horizontal: el panel lateral se desplaza con el dedo
- tablet 10" horizontal: el panel lateral se desplaza con el dedo
- vertical: se sube la hoja con el dedo y luego se desplaza la lista
- nada queda bajo las barras del sistema: móvil, tres botones
- nada queda bajo las barras del sistema: móvil horizontal, botones a la derecha
- nada queda bajo las barras del sistema: tablet horizontal, barra abajo
- nada queda bajo las barras del sistema: coche 1024×600
- el mapa quieto no gasta: sin bucle de animación con la posición puesta
- perfiles gráficos: ahorro baja la resolución, quita el 3D y se explica en ajustes
- qué ver cerca: el mismo botón en el inicio y en el menú; carruseles, ficha con autor de la foto y guía por voz
- Navigation API: navigate arranca, en ruta pregunta, y lo inválido se rechaza
- Navigation API: peticiones seguidas, gana la última; un plan no arranca solo; add-stop sin ruta enseña el sitio
- rutas: abrir un GPX, reordenar y ordenar paradas y guardar como GPX
- sin conexión: aviso al perderla y se quita al volver
- privacidad: copia con todo lo tuyo, se restaura en otro teléfono y se borra con confirmación
- todas las categorías por grupos, con las nuevas
- paradas inteligentes: tras horas al volante propone un sitio y lo añade como parada
- paradas inteligentes: contestar sin tocar la pantalla, solo si se ha activado
- paradas inteligentes: frecuencia a medida en una lista que cabe en el móvil
- paradas inteligentes: pausarlas mientras se calcula el desvío no deja ninguna tarjeta
- paradas inteligentes: el desvío se calcula con el mismo orden de paradas que al aceptarla
- paradas inteligentes: «Ver detalles» enseña lo que se sabe y permite añadirla
- diagnóstico de ubicación: proveedor, satélites y la red aparte del GPS
- filtros de búsqueda: precio máximo y abierto ahora; lo que no se sabe no pasa
- llegada según tus viajes: gráficos por vía y hora, viaje a viaje y borrar uno
- qué ver: elegir sitios, itinerario por días con horas y presupuesto, y guía guardada para usarla sin conexión
- tu plan: todo incluido y sin precios; un ajuste remoto apaga una función en el arranque siguiente
- sin WebGL 2: arranca con el motor de mapa anterior, dibuja, busca y navega
- sin ningún WebGL: lo explica en vez de quedarse en blanco
- sin conexión: busca, calcula la ruta y navega con la región descargada
- se va y vuelve la conexión tres veces en plena ruta: sigue guiando, recalcula sin red y se pone al día
- mapas del mundo: un país entero es una sola descarga, con pausa, reanudación y borrado
- mapas del mundo: una región con sus provincias, y varios países a la vez
- mapas del mundo: una comunidad por su nombre es una sola descarga; se comprueba, se repara y se borra entera
- mapas del mundo: un catálogo de otra versión se explica, y lo descargado para otra versión se puede borrar
- mapas del mundo: lo que no está publicado se dice, y sin conexión se ve la última lista
- lo descargado se pone al día solo, con wifi: los lugares; los mapas se avisan, y con datos móviles o a mano no se baja nada
- en la frontera, con un solo país descargado: se ve lo que hay y, con conexión, se completa el otro lado
- al volver la conexión aparece el mapa que faltaba, sin tener que moverlo
- el mapa guardado hace un mes se ve al momento, aunque la red no conteste, y se cambia por el nuevo
- otro huso: la llegada se dice en los dos relojes y el horario se lee con el de allí
- descargar lo que se ve en una frontera guarda los dos lados
- mapa por partes: respeta 4 peticiones a la vez y descarga la parte elegida
- descargar una zona del mapa y borrarla
- pedir por voz en ruta: busca en la ruta y terminar la ruta pide un sí
- lugares publicados: todo el municipio, sin cerrados, lo dudoso aparte y «Buscar aquí»
- «veterinarios» e Intro, sin elegir nada: mapa y lista a la vez, de cerca a lejos y con los de al lado distinguidos
- categorías del buscador: el botón Buscar, el menú y la voz dan lo mismo
- categorías con matices: abiertas ahora, cocina y ciudad, baratas y otro país
- un nombre, una dirección o un sitio concreto no se toman por una categoría
- muchos sitios juntos se agrupan en el mapa y se separan al tocar el grupo
- categorías sin conexión: con lo que ya se ha consultado, y dicho
- resultados por países: los de aquí primero y los de fuera, en su país
- lo más conocido del mundo sale en su país, no en el del paquete común
- el buscador corre en su propio hilo; si no se puede leer o se para, se busca igual
- un sitio de otro país sale desde Madrid al pulsar Buscar, sin buscadores ajenos: se dice que está lejos y no se abre solo
- dos sitios que se llaman igual: no se elige por ti, se dice
- lo que no está en ningún paquete se recupera, se comprueba y la próxima vez sale sin conexión
- «qué ver en Córdoba» desde Madrid abre la guía de Córdoba; por tipos, con dibujo si no hay foto
- una ruta a pie: ficha con su distancia y su tiempo, recorrido en el mapa y seguirla andando
- la ficha de un monumento del buscador lleva a su ficha de la guía
- viaje accesible: fuera lo que no lo es, aviso de lo que no se sabe; añadir cualquier sitio, ordenar y cambiar de día
- sitio nuevo y sugerir un cambio: se aplica en este móvil al momento y se puede retirar
- «Mezquita de Córdoba»: la de Córdoba primero, y el bar de Madrid nunca como exacto
- camión: ruta propia; la que pasa por un puente bajo sale como no apta, detrás, y no se puede empezar
- camión: si la única ruta pasa por el puente, se pide otra que lo evite
- camión: si no hay ruta válida lo dice y no ofrece la de coche
- zonas de bajas emisiones: avisa de la que no deja entrar, la rodea si se pide y en marcha lo dice
- zonas de bajas emisiones: si el vehículo puede, no molesta; si no se sabe, dice qué falta
- eléctrico: dice con cuánta batería se llega, busca dónde cargar y pone la carga en la ruta
- camión: el calendario oficial y su velocidad llegan a la ruta que se ve y se sigue
- ajustes: doce categorías, cada una abre lo suyo, y volver no se pierde
- ajustes: permisos y espacio tal como los da el teléfono; vaciar lo guardado de paso no toca lo tuyo

**Android simulado**:

- primer arranque, permiso y posición (Android 7, 8, 9, 10, 11, 12, 13, 14, 15 y 16)
- denegar el permiso dos veces lleva a los ajustes de la app (Android 15)
- navegar: voz, notificación, pantalla apagada y terminar (Android 7, 8, 9, 10, 11, 12, 13, 14, 15 y 16)
- terminar la ruta, o que falle una descarga, antes de que arranque su servicio: ni se cierra la app ni queda el aviso (Android 7, 13 y 16)
- de conducir sin destino a una ruta, sin cortes (Android 7, 12 y 15)
- solo ubicación aproximada: avisa y pide la precisa (Android 12 y 15)
- WebView anticuado o ausente: lo explica en pantalla (Android 7 y 15)
- sin WebView: lo explica en pantalla (Android 15)
- satélites y movimiento: sin señal se sabe, y parado en un túnel también (Android 7 y 15)
- posición guardada antigua: se avisa como antigua; Android 11+ pide una nueva al momento (Android 7, 11 y 15)
- red, ficheros, batería y enlaces atajo:// (Android 7, 8 y 15)
- batería y temperatura para los gráficos automáticos (Android 7, 9, 10 y 15)
- simular sin permiso de ubicación no rompe nada (Android 7, 14, 15 y 16)
- arranque desde un acceso directo y desde un enlace compartido (Android 7, 11 y 15)
- botón de voz del manos libres: abre el dictado, con la app cerrada y con ella delante (Android 7, 11 y 15)
- el sistema cierra la página en plena ruta: sigue sola, con el servicio y el GPS en marcha (Android 8, 9, 11, 12, 13, 14, 15 y 16)
- el sistema cierra la página y no queda viaje que seguir: se para el servicio (Android 9 y 15)
- Android cierra la aplicación entera en plena ruta: la vuelve a abrir y sigue sola, sin repetir el enlace (Android 7, 11 y 16)
- Android cierra la aplicación en segundo plano y en ruta: lo avisa, y al tocar el aviso sigue (Android 7, 11 y 16)
- si la cerró la persona, o hace rato, no sigue sola: pregunta (Android 11 y 16)
- la posición buena manda aunque el proveedor combinado dé una mala, y se pide ayuda si tarda (Android 7, 12 y 15)
- giro del coche en ruta, permiso que llega con la ruta empezada y ahorro de batería que apaga el GPS (Android 7, 9 y 15)
- voces, dictado, teclado y llamadas (Android 7, 10 y 15)
- regiones: descarga reanudable, solo con wifi, comprobación SHA-256, servir a la página y borrar (Android 7 y 15)
- mapas del mundo: una zona por tramos de un solo fichero, con pausa y sin volver a bajar lo que no cambia (Android 7 y 15)
- una descarga a medias de un mapa que se ha vuelto a publicar sigue sola con el nuevo y conserva lo que no ha cambiado (Android 7 y 16)
- compilada con otro servidor de datos (ATAJO_DATOS): baja de él y de GitHub, y de nadie más (Android 15)
- actualizar un mapa: baja solo los trozos que han cambiado, aguanta una pausa y, si el índice está mal, lo baja entero (Android 7 y 15)
- actualizar los lugares de un país: baja solo lo que ha cambiado, y sin conexión se leen juntos (Android 7 y 16)
- una descarga que espera a la wifi lo dice, y se puede seguir con datos móviles sin tocar el ajuste (Android 7 y 16)
- lo que se pone al día solo va sin servicio ni aviso; si la persona lo para, no sigue por su cuenta (Android 7 y 16)
- sin motor de voz sigue funcionando (Android 15)

## 6. APK y App Bundle

| Fichero | Identificador | Firma | Tamaño | SHA-256 |
| --- | --- | --- | ---: | --- |
| `Atajo-2.0.0-RC4.apk` | `app.atajo` | La de la 1.0 | 3,83 MB | `aa5da8c0635cde62077d0816dc5209a84a91dfa2c7cb8722c7426cb7a52b032f` |
| `Atajo-2.0.0-RC4-eval.apk` | `app.atajo.eval` | De evaluación | 3,83 MB | `6b300928a2046906c954b08a425b00e9cb6fa3d0cc9043c3297775a8f5110269` |
| `Atajo-2.0.0-RC4-eval.aab` | `app.atajo.eval` | De evaluación | 3,84 MB | `af159222e9422afb7390ba06d99699a3279dad684ac1baf1a5aa6334ea43a509` |

Los tres llevan el mismo código, el de los recorridos de arriba. Dentro no hay claves de firma, contraseñas ni credenciales de ningún servicio.

## 7. Actualización desde versiones anteriores

Cada versión anterior, compilada de verdad, guarda con su propia interfaz casa, favoritos, ajustes, mapas o viajes. Después se abre la RC4 sobre ese mismo
almacenamiento, como al actualizar en el teléfono, y se comprueba que todo sigue ahí. En los emuladores se hace además con la instalación de verdad: el APK de
la RC4 encima del de la RC3.

## 8. Repetirlas

```bash
cd web && npm ci && npx tsc --noEmit -p . && npm test    # TZ=America/New_York npm test: con el teléfono en otro huso
npm run build && node test/e2e/flows.mjs                 # MOTOR=gl1 para el motor anterior; LUGARES_MAS=1 para España en dos partes
node test/e2e/pantallas.mjs                              # todas las pantallas
bash ../android/build.sh && bash ../android/simulator/build.sh && node test/e2e/native.mjs 24,26,28,29,30,31,33,34,35,36
cd ../server && node --test server.test.mjs
cd .. && for t in publicar oficiales turnos informe_dia palabras registros ciudades; do python3 -m unittest tools/atlas/test_$t.py; done
python3 -m unittest tools/mundo/test_zonas.py
```

Los emuladores se lanzan cambiando [`tools/emulador/lote.txt`](../../tools/emulador/lote.txt) en la rama de desarrollo; el banco del buscador, con
[`tools/search-bench/pasada.txt`](../../tools/search-bench/pasada.txt).

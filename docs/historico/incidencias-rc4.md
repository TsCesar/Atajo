# Las 48 incidencias de la RC4

Estado de cada punto de la lista del encargo, con lo que se ha hecho, dónde está, cómo se ha comprobado y qué le falta.

| Estado | Significa | Cuántas |
| --- | --- | ---: |
| **Validado** | Solucionado y comprobado con datos, servicios o sistemas Android reales, además de las pruebas automáticas | 17 |
| **Falta la prueba física** | Solucionado, con pruebas automáticas y simulaciones que pasan; no se da por bueno hasta probarlo en un aparato o en la carretera | 16 |
| **Parcial** | Una parte funciona y se dice cuál no | 12 |
| **Pendiente** | Sin hacer | 1 |
| **Bloqueado** | Depende de un tercero, un pago o una autorización; se dice cuál | 2 |

**Nadie ha usado esta versión en un teléfono, un coche ni un camión de verdad.** «Emuladores» son nueve aparatos virtuales con Android de
verdad, de la versión 7 a la 16 ([`pruebas.md`](pruebas-rc4.md)); no dicen nada de la señal en un túnel, de la batería ni de la fluidez.

## Buscador

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 1 | Ubicaciones desconocidas | Parcial | Un índice de palabras de todo el mundo dice en qué países hay algo con ese nombre ([`worldwords.ts`](../../web/src/atlas/worldwords.ts)). Si no consta en ningún paquete, se pregunta a Wikipedia y a dos registros oficiales, se comprueba y se guarda con su origen, licencia, fecha y confianza; lo dudoso va a una cola ([`discover.ts`](../../web/src/search/discover.ts), [`found.ts`](../../web/src/state/found.ts)) | `descubrir.test.ts`, `mundo-palabras.test.ts`; recorridos «un sitio de otro país sale desde Madrid…» y «lo que no está en ningún paquete se recupera…»; banco | Lo que no está en ningún dato abierto no se encuentra. Los registros que se consultan en vivo son de Francia y del Reino Unido |
| 2 | Resultados exactos incorrectos | Parcial | «Exacto» solo cuando no hay duda: coincide el nombre, el sitio encaja con la población escrita y no hay otro igual. Si hay dudas se dice cuál es, y se ven todos ([`engine.ts`](../../web/src/search/engine.ts)) | Dos juegos de búsquedas nuevas: 4,6 % y 3,3 % de falsos exactos, y 1,7 % en los mercados principales del segundo. La RC3, con las mismas, 15,2 y 15,1 % ([`busqueda.md`](busqueda-rc4.md)) | **El objetivo era menos del 1 %.** Más de la mitad son sitios que no están en los datos, y otro que se llama igual ocupa su lugar |
| 3 | Errores del buscador | Validado | Al pulsar Buscar deprisa se cancelaban las lecturas que otra búsqueda compartía: 1 de cada 3 listas salía a medias. Corregido ([`shared.ts`](../../web/src/util/shared.ts)). El buscador corre en su propio hilo ([`remote.ts`](../../web/src/search/remote.ts)). La primera búsqueda ya no encadena siete lecturas ([`warm.ts`](../../web/src/state/warm.ts)) | `shared.test.ts` (falla con el código de la RC3), `aparte.test.ts`, `preparado.test.ts`; emuladores | — |
| 4 | Cobertura municipal incompleta | Validado | Se busca en todo el municipio, con su límite real y sin tope de resultados; los de al lado van detrás y con su nombre ([`nearby.ts`](../../web/src/state/nearby.ts)) | `municipios.test.ts`, `ask.test.ts`; recorrido «lugares publicados: todo el municipio…»; siete municipios con los datos publicados ([casos](../casos-obligatorios.md)) | Tantos como haya en los datos |
| 5 | Ordenación por cercanía | Validado | De cerca a lejos. La lista dice que es en línea recta, y en ruta usa los kilómetros que faltan por carretera | Recorridos «veterinarios e Intro…» y «parar por el camino…» | — |
| 6 | Establecimientos desactualizados | Parcial | Se detectan aperturas, cierres, traslados y cambios al comparar generaciones; cada ficha dice de cuándo es lo que se sabe ([`estado.ts`](../../tools/atlas/estado.ts)) | `atlas.test.ts`; generaciones reales de España, Portugal y Luxemburgo | Un cierre reciente tarda en verse donde no hay un censo al día. En Madrid lo hay |
| 7 | Mensajes técnicos de búsqueda | Validado | «Buscando lugares…», «No se han encontrado coincidencias»… Ningún nombre de proveedor fuera de las atribuciones | Repaso de todas las pantallas; `search.test.ts` | — |
| 15 | Mensajes incorrectos sin resultados | Validado | Se distingue no encontrar nada, no tener conexión y no poder buscar | Recorridos «sin conexión: el mapa visto sigue…» y «categorías sin conexión…» | — |
| 36 | Exposición innecesaria de detalles técnicos | Validado | Fuera de los ajustes corrientes los nombres de servidores, códigos y ficheros; los errores de descarga dicen qué hacer. Las atribuciones están en su sitio | Recorrido «ajustes: doce categorías…»; pruebas nativas de descargas | — |
| 47 | Actualización automática de establecimientos | Parcial | Una tarea diaria en `main` rehace España, Portugal y Andorra cada semana y los demás países una vez al mes, los comprueba y los publica. De una semana a otra sale solo lo que ha cambiado: 0,9 MB en vez de 71,7 en Portugal ([`live-places.md`](../live-places.md)). Lo descargado se pone al día solo con wifi ([`updates.ts`](../../web/src/state/updates.ts)) | `test_turnos.py`, `test_publicar.py`; el mismo fichero, lanzado con Andorra desde la rama de ensayo; generaciones reales de España, Portugal y Luxemburgo comparadas entre sí | Ya salta sola (29/12, sin países que tocaran). **Falta verla rehacer países por su cuenta**: España, Portugal y Andorra, el 4 de enero ([cómo mirarlo](../cambios-github.md#2-la-tarea-programada)). Si un servidor de datos falla, ese país se queda como estaba |

## Turismo

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 8 | Cobertura turística insuficiente | Parcial | Monumentos, castillos, museos, miradores, ruinas, playas, bodegas, parques, rutas a pie señalizadas y sitios poco conocidos, sin tope ([`sights.ts`](../../web/src/explore/sights.ts), [`trails.ts`](../../web/src/explore/trails.ts)) | León: los 151 monumentos del catálogo oficial de la Junta están en la guía. De 1.219 sitios del Patrimonio Mundial en 166 países están 1.002; de los museos de Castilla y León, el 96 % ([`informe-turismo.md`](../informe-turismo.md)) | Fuera de los países con más datos abiertos hay menos |
| 9 | Diferencias entre menús turísticos | Validado | Un solo módulo: el inicio, el menú y el buscador («qué ver en Córdoba») abren lo mismo | Recorridos «qué ver cerca: el mismo botón…» y «qué ver en Córdoba desde Madrid…» | — |
| 10 | Fotografías ausentes | Parcial | Fotos de Wikimedia Commons, con autor y licencia. Donde no hay, un dibujo propio que cambia con el tipo de sitio, y nunca la foto de otro ([`scene.tsx`](../../web/src/ui/scene.tsx), [`media.ts`](../../web/src/explore/media.ts)) | `sights.test.ts`; [`informe-turismo.md`](../informe-turismo.md) | Tienen foto el 68 % de los sitios del Patrimonio Mundial, el 78 % de los monumentos de Madrid y el 45 % de los museos de Castilla y León. Los demás llevan dibujo |
| 11 | Descripciones turísticas ausentes | Parcial | Descripción e historia de Wikipedia o de Wikidata, y motivos para ir sacados de datos comprobables: patrimonio, antigüedad, visitas | `facts.test.ts`, `explore.test.ts` | Los monumentos menores no suelen tener texto. Se dice |
| 12 | Itinerarios automáticos incoherentes | Validado | Orden por calles de verdad, horarios de apertura, comidas, descansos, presupuesto y accesibilidad; se puede ordenar, mover de día, quitar y añadir cualquier sitio ([`planner.ts`](../../web/src/explore/planner.ts)) | `planner.test.ts`; tres itinerarios en León con calles y horarios publicados ([casos](../casos-obligatorios.md)) | El tiempo de cada visita es una estimación, y se marca como tal |
| 13 | Interacción y diseño turístico | Validado | Carruseles por tipos, ficha con lo importante arriba, pendientes y visitados, guías y viajes guardados que se abren sin conexión | Recorridos de Explore; repaso de pantallas de pie y tumbadas | — |
| 14 | Botón principal «Qué ver cerca» | Validado | Grande y alargado, encima del resto, en el inicio y en el menú de categorías | Recorrido «qué ver cerca: el mismo botón…» | — |
| 46 | Fotografías y valoraciones | Parcial | Fotos con licencia de reutilización y su autor | `sights.test.ts` | **Bloqueadas las valoraciones y las fotos de negocios**: ninguna fuente gratuita permite reutilizarlas |

## Mapas y navegación sin conexión

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 16 | Descargas fragmentadas visibles | Validado | Un país, una comunidad o un municipio es una descarga: una barra, un tamaño y unos botones ([`downloads.ts`](../../web/src/state/downloads.ts)) | Cinco recorridos «mapas del mundo…»; descarga de Andorra en emuladores | — |
| 17 | Descarga mundial de países | Validado | Publicados los 235 países y territorios del catálogo, 139 GB. En la RC3 había 87 | Tamaño y huella de cada fichero publicado; [`cobertura-mundial.md`](../cobertura-mundial.md) | Los datos de cada país valen lo que valga OpenStreetMap allí |
| 18 | Navegación sin conexión entre regiones | Falta la prueba física | 30 redes de carreteras unen países vecinos; dentro de un país, su propia red. En la frontera se juntan los mapas de los dos países | Rutas entre provincias, regiones y países calculadas con los ficheros publicados y el código de la app ([casos](../casos-obligatorios.md)) | El mar se cruza en ferri con las zonas de los dos puertos, sin horarios ni esperas. Un viaje por países que no comparten red no se calcula, y se dice |
| 19 | Conmutación entre con y sin conexión | Falta la prueba física | Pasa sola a lo descargado y vuelve; distingue quedarse sin internet de quedarse sin satélites ([`net.ts`](../../web/src/state/net.ts), [`NetWatch.java`](../../android/app/src/main/java/app/atajo/NetWatch.java)). Al volver la red, el mapa que faltaba se pide solo ([`tiles.ts`](../../web/src/offline/tiles.ts)) | Recorridos «se va y vuelve la conexión tres veces en plena ruta…» y «al volver la conexión aparece el mapa que faltaba…»; modo avión en emuladores | — |
| 20 | Actualización automática de mapas | Parcial | La app mira dos veces al día si hay algo más nuevo. Los lugares se ponen al día solos con wifi; de los mapas avisa, o los baja también solos si se elige. Baja solo lo que cambia ([`updates.ts`](../../web/src/state/updates.ts)) | Recorrido «lo descargado se pone al día solo…»; prueba nativa «actualizar los lugares de un país…» | **Los mapas publicados se rehacen a mano**: son 139 GB y muchas horas de servidores gratuitos |

## GPS y navegación

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 21 | Fallos de detección de la ubicación | Falta la prueba física | Usa a la vez el GPS, la red y el proveedor combinado, y se queda con la mejor; pide ayuda si tarda; dice si falta el permiso, si está apagada o si la corta el ahorro de batería ([`Locator.java`](../../android/app/src/main/java/app/atajo/Locator.java)) | Pruebas nativas de permisos, proveedores y segundo plano en Android 7 a 16 simulado; emuladores | Marcas que cortan las aplicaciones en segundo plano |
| 22 | Imprecisión | Falta la prueba física | Descarta posiciones viejas, inválidas e imposibles y las ajusta a la carretera; se ve el margen de error ([`fixes.ts`](../../web/src/nav/fixes.ts)) | `gps.test.ts`, `location.test.ts` | Ajustado con simulaciones |
| 23 | Túneles | Falta la prueba física | Calcula por dónde se va con la última velocidad, la forma de la ruta y los sensores. Se dibuja distinta, dice «calculada» y su margen crece ([`engine.ts`](../../web/src/nav/engine.ts)) | `gps.test.ts`; recorrido «sin señal GPS y sin internet…» | En un túnel con salidas dentro no se sabe por cuál se ha ido |
| 24 | Recuperación de la señal | Falta la prueba física | Vuelve sin saltos ni recálculos de más. Si Android cierra la aplicación entera en plena ruta, se vuelve a abrir y sigue sola, o lo avisa si no estaba a la vista ([`Trip.java`](../../android/app/src/main/java/app/atajo/Trip.java)) | Pruebas nativas «el sistema cierra la página…» y «Android cierra la aplicación entera…»; en emuladores, matando el proceso y cerrándola | — |
| 25 | Hora de llegada que aprende | Falta la prueba física | Aprende la velocidad de cada tipo de vía y hora, solo si se activa y sin salir del teléfono; nunca cuenta con ir por encima del límite ([`eta.ts`](../../web/src/nav/eta.ts)) | `eta.test.ts`; recorrido «llegada según tus viajes…» | Hacen falta tres viajes en cada tipo de vía |
| 26 | Recomendaciones de paradas | Falta la prueba física | Frecuencia, tipos y desvío máximo a elegir, o ninguna; propone por horas al volante, comida, combustible o batería y no repite ([`smartstops.ts`](../../web/src/nav/smartstops.ts)) | `smartstops.test.ts`; seis recorridos | — |
| 27 | Recálculo al añadir paradas | Validado | Al aceptarla se añade en el orden que menos alarga, y se recalcula una vez | Recorridos «el desvío se calcula con el mismo orden…» y «parar por el camino…» | — |
| 28 | Tráfico en tiempo real | Parcial | Incidencias, obras y cortes de fuentes oficiales, con su hora; lo viejo no pasa por actual ([`feeds.ts`](../../web/src/api/feeds.ts)). Los atascos, con una clave propia de TomTom | `trafico.test.ts`, `datex.test.ts`, `feeds`; consultas reales | **Los atascos no tienen fuente gratuita que permita usarla en la app.** Sin clave, la hora de llegada no los cuenta |
| 43 | Asistente de voz | Falta la prueba física | Pedir sitios, paradas y rutas sin tocar la pantalla, también con el botón del manos libres ([`voicecmd.ts`](../../web/src/nav/voicecmd.ts)) | `voicecmd.test.ts`; recorrido «pedir por voz en ruta…»; prueba nativa del botón | Depende del reconocimiento de voz del teléfono |

## Rendimiento e interfaz

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 29 | Tirones al hacer zoom | Falta la prueba física | Menos trabajo por fotograma, detalle que se adapta y teselas que se reutilizan al ampliar ([`view.ts`](../../web/src/map/view.ts), [`quality.ts`](../../web/src/map/quality.ts)) | Con el mapa en movimiento, de la RC3 a la RC4: teléfono, de 31 a 36 imágenes por segundo; tablet de 10 pulgadas, de 11 a 15; de 12, de 10 a 12 ([`rendimiento.md`](rendimiento-rc4.md)) | Medido en un ordenador sin tarjeta gráfica: compara versiones, no dice los fotogramas de un teléfono |
| 30 | Rendimiento en aparatos poco potentes | Falta la prueba física | Perfiles gráficos automáticos, buscador en su propio hilo, primera búsqueda sin lecturas en cadena | Teléfono modesto: de 15,4 a 13,7 s de procesador en el mismo recorrido. Al escribir una búsqueda, la pantalla pasa de pararse 558 ms a no pararse (mediana) | Lo mismo |
| 31 | Desplazamiento horizontal del menú | Validado | Ninguna pantalla se mueve de lado | Repaso automático de 301 pantallas y emuladores | — |
| 32 | Botones tapados por los de Android | Falta la prueba física | Márgenes del sistema en cada pantalla, con gestos y con tres botones | El mismo repaso; emuladores con gestos y con tres botones | Capas propias de cada fabricante |
| 33 | Adaptación a tamaños de pantalla | Falta la prueba física | De 320 px de ancho a tablets de 13 pulgadas, de pie, tumbadas y con la letra grande | El mismo repaso; emuladores de 7, 8, 10 y 13 pulgadas | — |
| 34 | Rediseño visual | Validado | Una sola identidad en todas las pantallas, con tema de día y de noche | Repaso de pantallas | — |
| 35 | Organización de ajustes | Validado | Doce categorías, las del encargo; volver no pierde el sitio ([`settings.tsx`](../../web/src/ui/settings.tsx)) | Recorrido «ajustes: doce categorías…» | — |

## Camiones

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 37 | Restricciones físicas | Falta la prueba física | Altura, anchura, longitud, masa, eje, remolque y ADR en el cálculo, y una segunda comprobación del recorrido ya hecho ([`check.ts`](../../web/src/truck/check.ts)) | `truck.test.ts`; rutas reales de 4 y 4,5 m, 44 t y ADR; 61 destinos de León con prohibición o gálibo bajo ([casos](../casos-obligatorios.md)) | Vale lo que valgan los datos: con pocos, dice «Comprobación incompleta» |
| 38 | Restricciones de circulación | Parcial | Calendario oficial de España de 2026 por tramos y horas, prohibiciones generales de otros países, zonas de bajas emisiones ([`calendar.ts`](../../web/src/truck/calendar.ts), [`abroad.ts`](../../web/src/truck/abroad.ts)) | `truck.test.ts`, `zonas.test.ts`; recorrido «el calendario oficial y su velocidad…» | El calendario de 2027 aún no se ha publicado. Falta Cataluña por tramos |
| 39 | Rutas alternativas | Falta la prueba física | Si la ruta pasa por donde no cabe, pide otra que lo evite; la que no vale se enseña detrás y no se puede empezar | Recorridos «camión: ruta propia…» y «si la única ruta pasa por el puente…» | — |
| 40 | Rechazo de rutas de coche | Validado | Si no hay ruta de camión lo dice, y no ofrece la de coche | Recorrido «camión: si no hay ruta válida lo dice…» | — |
| 41 | Validación con transportistas | Pendiente | El protocolo está listo: rutas, qué mirar y cómo apuntarlo ([`protocolo-carretera.md`](../protocolo-carretera.md)) | — | **Hacen falta conductores profesionales.** Hasta entonces la app no se presenta como navegador certificado |

## Otros vehículos y plataformas

| Nº | Incidencia | Estado | Qué se ha hecho | Cómo se ha comprobado | Qué le falta |
| ---: | --- | --- | --- | --- | --- |
| 44 | Vehículos eléctricos | Parcial | Batería, consumo y potencia; con cuánta se llega, dónde cargar y cuánto rato, con las cargas puestas en la ruta ([`ev.ts`](../../web/src/nav/ev.ts)) | `electrico.test.ts`; seis viajes con cargadores y rutas reales, antes y después de añadir los registros de Francia y Alemania ([medidas](../integraciones.md#coche-eléctrico)); recorrido «eléctrico…» | En España pocos cargadores dicen su potencia, y ninguno dice si está libre. No cuenta cuestas ni frío |
| 45 | Autocaravanas | Falta la prueba física | Perfil con sus medidas: se aplican los mismos pasos y límites que a un camión; áreas de autocaravanas con sus servicios ([`profiles.ts`](../../web/src/truck/profiles.ts)) | `truck.test.ts` | Normas de pernocta de cada municipio |
| 42 | Android Auto | Bloqueado | Estudio con los requisitos oficiales y lo que habría que hacer ([`plataformas.md`](../plataformas.md)) | — | Google solo admite en el coche navegadores publicados en Google Play que pasen su revisión. **Necesita autorización para publicar** |
| 48 | iPhone y CarPlay | Bloqueado | Estudio: qué se aprovecha, qué hay que hacer de nuevo y qué pide Apple ([`plataformas.md`](../plataformas.md)) | — | Programa de desarrolladores de Apple (99 $ al año), un Mac y el permiso de Apple para CarPlay. **El presupuesto de esta fase es 0 €** |

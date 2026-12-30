# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones según [SemVer](https://semver.org/lang/es/).

## [2.0.0-RC5] — 30/12/2026 (candidata, rama `develop/v2.0-rc5`, sin publicar)

Sale de probar la RC4 en una tablet de verdad, donde fallaron 33 cosas, seis de ellas graves. Pasa sus pruebas automáticas, también en diez emuladores de Android 7 a 16.
**Todavía no se ha usado en ningún aparato** ([qué comprobar](docs/protocolo-rc5.md)). `versionCode` 20005, firmada con la clave de la 1.0. El estado de cada incidencia, en el
[registro](docs/incidencias-rc5.md).

### Corregido

- **El mapa no se movía con el dedo ni ampliaba con dos**, y los iconos se veían borrosos: la RC4 cambiaba la resolución al tocarlo, y eso cancelaba el gesto. Ahora nada cambia mientras hay un
  dedo en el mapa.
- **El mapa descargado se veía en blanco sin conexión**, y la búsqueda sin conexión leía datos cortados, en cualquier Android de verdad. También en la RC2, la RC3 y la RC4.
- **«Sin señal GPS» sin haberla perdido.** Avisaba a los dos segundos sin posición, tiraba las buenas si cambiaba la hora del teléfono y reiniciaba el receptor al empezar una ruta. Un receptor
  colgado se quedaba en «Buscando satélites» si no había ruta, y los que atrasan su reloj o no dicen su error no servían.
- Cerrar el aviso del permiso de ubicación sin contestar contaba como un «no», y la siguiente vez mandaba a los ajustes del teléfono.
- La aplicación iba más lenta que la RC3: menos trabajo en cada imagen del mapa, y rutas, direcciones y búsquedas sin conexión fuera del hilo de la pantalla.
- En ventana flotante o al minimizar, la pantalla no se ajustaba hasta tocarla.
- Al volver de una opción de Ajustes, de una ficha o de otra aplicación, se empezaba desde arriba. Ahora se sigue donde se estaba.
- Tabla desalineada en «Cómo aciertan tus viajes».
- «Karting de Valdesogo» o «bar de Barrillos del Curueño» daban cualquier cosa que se pareciera en las letras. «Karting GP León», que solo está en el mapa del IGN, sale el primero por su nombre y por
  lo que es.
- Una errata en el nombre de un negocio de al lado llevaba a otro país.

### Añadido

- **Nueve idiomas**: español, inglés (también el de Estados Unidos), francés, alemán, italiano, portugués, catalán, gallego y euskera, en textos, voz, órdenes y avisos. Preparado para los que se
  escriben de derecha a izquierda. Salvo el español, sin revisar por nadie que lo hable ([inventario](docs/idiomas.md)).
- **Buscar como se habla, en 66 idiomas**: tipo, lugar y condiciones; palabras de la calle; aldeas y carreteras; y si puede ser dos cosas, las dos.
- **Turismo de cualquier país** desde donde estés: monumentos, ciudades, regiones y tipos.
- **Itinerarios que se arrastran**, con papelera y deshacer, y **modo de llegada**: al llegar a cada visita, la ruta espera y enseña el sitio.
- **Mapas sin conexión también en el menú completo**, con la descarga a la vista. Los territorios se encuentran por su nombre en cualquier idioma. Cuatro más, 239 en total.
- **Animación de entrada**: la línea del icono se dibuja y forma el icono. Y al cambiar de pantalla, al preparar un viaje, al empezar a navegar y al abrir la guía. No hacen esperar, y se pueden quitar.
- **Cómo ha ido la señal**: horas, esperas y satélites de los últimos días, sin posiciones, para copiar y pedir ayuda.
- Kilómetros o millas, según las señales de cada país.

### Cambiado

- **Ajustes** con las tarjetas de la RC3 y las doce categorías de la RC4.
- Calcular una ruta sin conexión, entre tres y seis veces más rápido.
- La guía ya vista se abre al momento.
- Si se cierra una ruta a medias se conserva su camino, también tras cerrar la aplicación.

### Datos publicados

- **Los mapas, las carreteras, las redes entre países, las restricciones de camión y las palabras del buscador se rehacen solos**, sin servidores de pago ([cómo](docs/live-places.md#lo-demás-que-se-actualiza-solo)).
- Diez registros más de España. Los establecimientos de los que solo se sabe la dirección se sitúan con el callejero abierto, y la ficha dice que es aproximado.

## [2.0.0-RC4] — 29/12/2026 (candidata, rama `develop/v2.0-rc4`, sin publicar)

Candidata: compilada y probada con pruebas automáticas, en un Android simulado, en nueve emuladores de Android 7 a 16 y con datos reales.
**Pendiente de pruebas en teléfonos, coches y camiones** ([aparatos](docs/protocolo-dispositivos.md), [carretera](docs/protocolo-carretera.md)).
`versionCode` 20004, firmada con la clave de la 1.0. APK de evaluación aparte (`app.atajo.eval`). No se cobra nada. El estado de las 48
incidencias del encargo, en [`incidencias-rc4.md`](docs/historico/incidencias-rc4.md).

### Datos publicados (Releases de datos, aparte de la app)

- **Mapas y rutas sin conexión**: los 235 países y territorios del catálogo (en la RC3, 87), en 2.224 zonas, 139 GB, y 30 redes de carreteras que
  unen países vecinos.
- **Lugares**: 118 millones de sitios de 235 países y territorios (en la RC3, 102 millones de 87), y un índice de palabras de todo el mundo.
- **Se actualizan solos**: España, Portugal y Andorra cada semana y los demás una vez al mes, con una tarea autorizada en `main`. De una semana a
  otra sale solo lo que ha cambiado: en Portugal, 0,9 MB en vez de 71,7.

### Añadido

- **Tipos de sitio desde el buscador principal**: «veterinarios», «farmacias abiertas ahora», «restaurantes italianos en León» o «cargadores
  eléctricos en Francia» y pulsar Buscar abre a la vez el mapa y la lista, sin elegir ninguna sugerencia. Marcadores agrupados, selección sincronizada y
  los municipios de al lado, detrás y con su nombre. Con y sin conexión, y es el mismo motor que el menú de categorías.
- **Cualquier sitio del mundo desde donde estés**: un índice dice en qué países hay algo con ese nombre. Los resultados de fuera salen agrupados por
  país.
- **Lo que no consta en ningún paquete** se pregunta a fuentes que lo permiten, se comprueba y se guarda con su origen, licencia, fecha y confianza.
- **Zonas de bajas emisiones**: 199 de 19 países, comparadas con el motor y la norma Euro de cada uno; ruta que no entra o aparcar antes.
- **Coche eléctrico**: con cuánta batería se llega, dónde cargar y cuánto rato, con las cargas como paradas.
- **Rutas a pie señalizadas** en la guía, con recorrido, distancia y desnivel; viajes accesibles; añadir cualquier sitio y ordenar el día.
- **Camiones**: límites de velocidad de cada tipo en 31 países y aviso cuando la señal pasa de ellos.
- **Rutas sin conexión a las islas, en ferri**: si están descargadas las dos orillas, la ruta cruza de una zona a otra. Sin horarios ni esperas, y lo avisa.
- **Lo descargado se pone al día solo** con wifi (los lugares; de los mapas avisa).
- **Registros oficiales de 13 países más**: comercios y restaurantes de una docena de ciudades, puntos de recarga de Francia y Alemania, gasolineras de Italia,
  permisos de alimentación de Japón y centros públicos de salud de 49 países de África.
- Diagnóstico de ubicación y más órdenes de voz.
- **Preparación para Google Play**: Android 16 como versión objetivo, App Bundle de evaluación, capa de distribución de datos que se puede cambiar de
  servidor, borradores de privacidad y de declaraciones ([`google-play.md`](docs/google-play.md)).

### Cambiado

- **«Exacto» solo cuando no hay duda.** Si hay varios que se llaman igual, o solo se parecen, se dice y se elige.
- El buscador corre en su propio hilo: escribir ya no para la pantalla.
- La primera búsqueda ya no encadena siete lecturas: lo que hace falta se prepara al abrir el buscador.
- **Ajustes** en las doce categorías del encargo.
- El mapa dibuja menos: capas vacías apagadas, menos teselas y nada debajo de una pantalla opaca.
- Al actualizar un mapa se bajan solo los trozos que han cambiado, y de los lugares, solo los cambios.
- Buscar «Andorra» para descargar pone antes el país que «Andorra la Vieja».

### Corregido

- Al pulsar Buscar deprisa, una de cada tres listas salía a medias: cancelar una búsqueda cortaba lecturas que otra compartía (también en la RC3).
- Android cerraba la aplicación si una ruta terminaba nada más empezar, y una descarga cancelada dejaba su aviso puesto (también en la RC3).
- Una descarga a medias de un mapa que se había vuelto a publicar no se podía seguir nunca (también en la RC3).
- El aviso de «Sin conexión» se cortaba en móviles estrechos y pisaba «Buscar aquí», y la tarjeta de la ubicación tapaba botones (también en la RC3).
- «Solo con wifi» no se cumplía en las fotos de la guía ni en los trozos de mapa: al abrir la aplicación no se sabía qué red había (también en la
  RC3).
- Sin conexión no se llegaba desde otro país a Sarajevo, Podgorica, Karachi o Cancún: las redes entre países solo llevaban autopistas y autovías
  (también en la RC3).
- Ceuta, Melilla, Åland, San Andrés y las islas de una treintena de países no tenían mapa sin conexión aunque el país constara como completo (también
  en la RC3).
- En Majuro no se encontraba nada: la aplicación no sabía en qué país estaba. Y 28 poblaciones constaban en otro país que sus datos, como Hong Kong,
  Saint-Denis de la Reunión o Simferópol (también en la RC3).
- Con un país descargado, el de al lado se veía vacío: junto a la frontera y, al alejar el mapa, entero, aunque hubiera conexión. Con Zamora descargada no salía
  Bragança. Ahora se completa, y si están los dos descargados se juntan (también en la RC3).
- **Si Android cierra la aplicación entera en plena ruta, vuelve a abrirse y sigue guiando.** Lo hace al actualizarse el WebView o los servicios de Google, y
  Atajo desaparecía sin decir nada. Con la pantalla apagada u otra aplicación delante lo avisa con sonido, y al tocar el aviso sigue (también en la RC3).
- **Había montes de Marte, de la Luna y de Ío puestos en la Tierra.** El «Mons Piton» lunar salía entre lo que hay que ver en la provincia de Teruel, y un
  «Mont Blanc» de la Luna, cerca de Angulema. Se han quitado de los datos de los quince países que los tenían y ya no se recogen (también en la RC3).
- A veces, al quedarse sin red, la aplicación seguía creyendo que había: Android avisa una sola vez, y en ese momento aún puede dar la red de antes como activa
  (también en la RC3).
- Al recuperar la cobertura, el mapa que no había llegado seguía en blanco hasta salir de esa zona. Ahora se vuelve a pedir solo (también en la RC3).
- **Los horarios se leían con el reloj del teléfono.** Desde León, una farmacia de Lisboa salía cerrada una hora antes de cerrar, y un restaurante de Nueva
  York, abierto a las cuatro de la madrugada de allí. Cada sitio se lee ya con su hora, y con ella las paradas, los festivos, los viajes por etapas, las zonas
  de bajas emisiones y las prohibiciones a camiones. Si el destino va con otra hora, la llegada se dice en los dos relojes (también en la RC3).
- Un trozo de mapa guardado hacía más de tres semanas no se veía hasta que contestaba la red. Ahora se enseña al momento y se cambia cuando llega el nuevo
  (también en la RC3).
- «Lo que se ve en el mapa» se descargaba a trozos: solo las zonas de las esquinas y del centro. De una vista de Madrid faltaban Toledo, Segovia y Ávila (también
  en la RC3).
- Al empezar una ruta se bajaba por la red el mapa del camino aunque ya estuviera descargado (también en la RC3).
- En los aparatos sin WebGL 2 la ruta calculada se veía diminuta, y en las tablets el panel tapaba una parte (también en la RC3).
- «Castellón», «Jerez», «Talavera» o «Santiago» se entienden como lo que son; «Granada» es la ciudad y no el país; una estación, una farmacia o un hotel
  de aquí van antes que los de una ciudad lejana que se llama igual; y las coordenadas valen también con letras (40.41N 3.70W).
- Unas cien estaciones de tren salían como «Aeropuerto» porque las líneas aéreas les dan código: Atocha, Colonia, Múnich o Berlín (también en la RC3).
- «burgerking» y «Burger King», juntas o separadas, son las mismas palabras.
- Una errata en una palabra que nadie lleva («Aabntos») o en una ciudad de otro país («New Orlens») ya no deja la lista vacía.
- Una descarga que espera la wifi lo dice y ofrece usar los datos móviles.
- 130 tipos de sitio salían como «Lugar» o «Tienda», con un dibujo que no era el suyo.
- En la búsqueda de otra ciudad las distancias se contaban desde donde estás («246 km» en todas); ahora, desde su centro.
- Los departamentos franceses de ultramar tienen su propio código y su propio mapa.
- Con el teléfono en América, la fecha de los datos salía un día antes (también en la RC3).

### Retirado

- Las herramientas del banco de la RC2 (`bench.ts`, `rc1.ts`, `stations.ts`), sustituidas por `banco.ts`.

## [2.0.0-RC3] — 24/12/2026 (candidata, rama `develop/v2.0-rc3`, sin publicar)

Candidata: compilada y probada con pruebas automáticas, en un Android simulado y con datos reales. **Pendiente de pruebas en
teléfonos, coches y camiones** ([protocolo](docs/protocolo-dispositivos.md)). `versionCode` 20003, firmada con la clave de la
1.0. APK de evaluación aparte (`app.atajo.eval`). No se cobra nada.

### Datos publicados (Releases de datos, aparte de la app)

- **Lugares**: 87 países, 102 millones de sitios, 9,3 GB, más un paquete con lo más conocido del mundo y 8.900 aeropuertos.
- **Mapas y rutas sin conexión**: 87 países y territorios en 1.502 zonas, 107 GB, y 18 redes internacionales.

### Añadido

- **Atajo Live Places**: paquetes de lugares por país que juntan OpenStreetMap, Overture, registros oficiales y Wikidata, con
  fiabilidad medida, estado (contrastado, sin confirmar, antiguo, puede haber cerrado, cerrado) y detección de aperturas,
  sucursales nuevas, cierres, traslados, cambios de nombre, dirección, horario, teléfono y servicios. Se actualizan sin publicar
  un APK, por trozos, con comprobación y vuelta atrás.
- **Buscador mundial**: 47.000 poblaciones reconocidas sin red, direcciones oficiales de seis países, sitios conocidos de todo el
  mundo y ámbitos nuevos (provincia y otro país). Los tipos de sitio se pueden pedir en la lengua de allí («Apotheke», «gas
  station») y en catalán, gallego y euskera.
- **Sugerir un cambio** en cualquier sitio (ocho tipos), con moderación en el servidor opcional.
- **Explore** como guía turística: ámbitos, secciones, fotos con autor y licencia, historia, horarios, precio, aparcamiento y
  transporte, pendientes, visitados, colecciones y guías con fotos para llevar sin conexión, en cualquier país.
- **Trip Planner**: varias ciudades y países, tiempos reales entre visitas, horarios y festivos, comidas, descansos, alojamiento y
  presupuesto que se va gastando; cambiar, mover, compartir y llevar sin conexión.
- **Mapas de otros países**: catálogo por continentes, varios países a la vez, regiones, municipios, recuadros y corredores;
  rutas internacionales sin conexión con paradas en regiones distintas.
- **Atajo Truck**: ocho tipos de vehículo, rutas con altura, anchura, longitud, peso, ejes, mercancías peligrosas y túneles,
  comprobación propia de cada restricción, calendario oficial de España, prohibiciones de Francia, Alemania, Italia y Suiza,
  jornadas y descansos, costes, reparto con varias entregas y paradas para camiones. También furgoneta y autocaravana.
- **Tráfico** de Francia, Alemania, Países Bajos, Finlandia, Londres, País Vasco y Madrid.
- **Voz**: botón del manos libres, contestar a una parada sin tocar la pantalla (opcional), «llévame a casa» y «silencio».
- **Smart Stops**: presupuesto, tiempo disponible y preferencias de comida.
- **Precio de la entrada escrito a mano** en el viaje, porque en los datos abiertos casi ninguna está.
- **Navigation API**: vehículo con sus medidas y paradas con nombre o dirección.
- **Equipos sin WebGL 2**: el mapa arranca con un motor anterior y perfil sencillo, en vez de no abrir la app.
- **Modalidades** Free, Premium, Truck y Business preparadas y todas incluidas, sin cobros.

### Cambiado

- El buscador enseña primero lo publicado. A un servidor de terceros que no contesta no se le espera: descansa un minuto y se usa
  otro.
- **Ajustes** en trece apartados por función en lugar de una lista larga.
- «Qué ver cerca» es un botón ancho en la pantalla de inicio; todos los accesos abren lo mismo.
- Los mensajes ya no nombran proveedores. «No hay resultados» y «no se ha podido buscar» son mensajes distintos y se puede
  reintentar.
- Las listas por tipo apartan los sitios sin confirmar y los enseñan si se piden.
- «Qué ver cerca» pone antes lo que está al lado que algo un poco más conocido a 20 km.
- En Grecia, Japón o Marruecos el buscador y la guía enseñan un nombre que se pueda leer, en español si lo hay, y también el del
  cartel («Micenas», Μυκήνες; «Tōdai-ji», 東大寺).
- **Radares y controles**: en Alemania, Suiza y Francia dejan de salir solos, porque allí no está permitido avisar de ellos.
- Overpass queda como respaldo, en dos servidores de la Unión Europea (se retira el de `maps.mail.ru`).
- «Farmacias León» es la lista de León, aunque falte «en». «Hospital», «museo» o «aeropuerto» sueltos son un tipo de sitio.
- Entre dos direcciones del mismo sitio se enseña la que lleva número.
- «Mapas sin conexión» pone primero tu continente y tu país.
- Al abrir la app se ve antes la pantalla de inicio: el mapa se crea justo después de pintarla.

### Corregido

- **«El buscador de sitios no responde»**: dependía de un servidor público saturado.
- **«Mezquita de Córdoba»** y otros nombres con población: lo que está fuera de ella sale aparte y con su distancia.
- **Clases equivocadas en los datos abiertos**: 3.300 residencias de mayores salían entre los talleres; consultas de
  fisioterapia, entre los hospitales; tiendas de extintores, entre los bomberos; empresas de autocares, entre las estaciones.
- **«Todo el municipio»** en el sitio que toca: Alicante, Murcia, Málaga o Vigo salían en su comarca, y Berlín, Viena o Londres
  eran un barrio. En España cambió de municipio el 19 % de los sitios.
- **Trip Planner**: los tiempos entre visitas eran siempre aproximados, porque el servidor público no admite tantos sitios en una
  consulta. Ahora salen de otro que sí, por calles reales.
- **Negocios cerrados que lo dicen en su nombre** («Burton - CLOSED», «Bar X (cerrado)») salían como abiertos.
- **El mismo negocio dos veces** con el punto en dos sitios: 220.000 en los 87 países, 38.900 de ellos en España.
- **Buscar con otras letras**: «Μυκήνες», «東大寺» o «ساحة جامع الفنا» no encontraban nada, ni «Lodz», «Tromso», «Da Nang» o «Sacre
  Coeur» escritos sin sus letras especiales; tampoco las calles, sin conexión. Además, dos sitios vecinos con el nombre en griego o
  en japonés se tomaban por uno.
- **En qué país está cada sitio**: el norte de Noruega, Suecia, Finlandia y Alaska salía ruso y el norte de Australia, de Fiyi. En
  Capri, Lampedusa, Sérifos, Isla Mujeres o Cayo Hueso no salía ninguno, y Melilla caía en Marruecos: se buscaba en los lugares de
  otro país.
- **7.821 ciudades que la app no conocía**: Bolonia, Nantes, Coímbra, Managua, todas las neerlandesas… «Farmacias en Ámsterdam»
  buscaba en el Amsterdam de Nueva York.
- **Municipios con el nombre de siempre**: «Rodas», no «Δήμος Ρόδου»; «Sintra», no «Municipio de Sintra». Un millón de direcciones de
  Grecia, Túnez, Bulgaria, Ucrania, Israel… no se podían leer. Y la ciudad y el concejo que se llaman igual ya no son dos listas.
- **La fama, en su sitio**: buscando Wall Street salía un edificio de apartamentos, y buscando Siracusa, un club de piragüismo, porque
  llevaban pegado el artículo de Wikipedia. Más fotos: también las de Wikimedia Commons escritas como dirección.
- **«H&M» y «C&A»** no encontraban sus tiendas, y «Calle Toledo», en Madrid, buscaba en Toledo.
- **Policía, bomberos, hospitales, estaciones y correos fuera de Europa occidental**: se exigía que lo dijera el nombre, pero en pocas
  lenguas. Faltaban 3.500 oficinas de correos en Polonia, 1.400 comisarías en Tailandia y 600 en Turquía, entre otras.
- «Qué ver» ya no empieza por un club de fútbol o una academia famosos.
- **En una fiesta nacional** nada se da por abierto si el horario no habla de festivos.
- Nombres y direcciones con las tildes rotas o con códigos de página web.
- Huecos en el mapa el día que cambia la versión semanal.
- **Camiones**: la comprobación daba por imposible una ruta por los carriles de peaje o las rampas de al lado (ocho de diez rutas
  reales). Ahora cierra el paso lo de la propia vía y avisa de lo de al lado.
- La tecla Buscar del teclado abre la categoría escrita («farmacias») sin esperar a las sugerencias.
- **Droguerías y tiendas de cosmética entre las farmacias**: en Alemania, casi una de cada cuatro que no venían de OpenStreetMap.
- **Colegios profesionales, ópticas y clínicas entre las farmacias y los colegios**: en Ceuta la primera farmacia era el Colegio Oficial
  de Aparejadores, y en España había más de 300 colegios profesionales como centros de enseñanza.
- Lo conocido de Ámsterdam, Estambul, Delhi, Bogotá, Kiev o Estocolmo salía detrás de cualquier sitio menor.
- Monumentos que salían «gratis» por el precio de otro sitio, y negocios absorbidos por el vecino de nombre parecido.
- Horarios con temporadas, festivos y puesta de sol que no se entendían.
- **GPS**: tras una parada larga sin señal recalculaba sin que el coche se hubiera movido de la ruta (6 de 20 simulaciones; ahora,
  ninguna).
- El orden de las paradas es el mejor posible hasta nueve; antes era aproximado.
- Rutas sin conexión entre provincias: ahora admiten paradas intermedias.

### Seguridad

- Las descargas solo se aceptan de los servidores donde publica Atajo.
- Sin claves en el APK ni en el repositorio. Informe en [`docs/seguridad.md`](docs/seguridad.md).

### Medidas

Buscador, cobertura, rendimiento y pruebas, con sus errores, en los informes de [`docs/`](docs/). La cifra de la RC2 «sin falsos
exactos» era errónea: eran 3 de 55.

## [2.0.0-RC2] — 23/12/2026 (candidata, rama `develop/v2.0-rc2`, sin publicar)

Candidata: compilada y probada en navegador y Android simulado, con un banco de búsquedas reales en
servicios reales y los datos de España generados y publicados; **pendiente de pruebas en dispositivos
físicos** (protocolo S.1-S.16). `versionCode` 20002, firmada con la clave de la 1.0. APK de evaluación
aparte (`app.atajo.eval`).

### Datos publicados

- **España sin conexión** (23/12/2026, Release preliminar «regiones»): 19 mapas de comunidad (1,51 GB),
  rutas y búsqueda de las 52 provincias (1,0 GB) y la red principal (39,5 MB); 2,54 GB en total. Una
  comunidad ocupa de 41 a 408 MB (Castilla y León, 377 MB).
- **Índice abierto de lugares** (rama `datos-lugares`): 2.673.415 lugares de España de Overture
  2026-12-16.0 en 3.329 celdas.

### Añadido

- **Universal Search**: varias fuentes a la vez (OpenStreetMap por Photon y Nominatim, CartoCiudad,
  índice abierto de lugares de Overture, Overpass y lo descargado), intención (categoría, marca, cocina,
  «abierto», «cerca de mí», «de camino a…», «cerca de la catedral», código postal, coordenadas y «… de
  León» como lugar), tolerancia a tildes, erratas al oído, abreviaturas y siglas, resultados que llegan
  según contestan las fuentes, cancelables, sin duplicados (sin juntar sucursales) y con su calidad:
  lo que coincide solo en parte va aparte y marcado. Si algo no está en ninguna fuente, se dice y se
  ofrece marcarlo en el mapa o avisar a OpenStreetMap.
- **Índice abierto de lugares de España** (Overture Maps, 2,67 M lugares) generado por GitHub Actions y
  servido como ficheros estáticos: encuentra comercios que no están en OpenStreetMap, como el karting de
  Villaturiel («Karting GP de León»).
- **Búsqueda por categoría con ámbito**: cerca de mí (el radio crece hasta encontrar suficientes), todo
  el municipio (límite real; gasolineras del Ministerio del municipio), zona visible («Buscar aquí»), en
  mi ruta, alrededor del destino y otro municipio; lista paginada sin ocultar resultados y avisos de
  cobertura. Nuevas categorías: bancos, deporte, kartings y colegios.
- **Mapas de España generados por Atajo** (Planetiler, PMTiles por comunidad), rutas y búsqueda por
  provincia y red principal de España, con catálogo de grupos: **cada comunidad y España enteras en una
  sola descarga** con una barra, tamaño, velocidad, tiempo restante, pausa, reanudación, cancelación y
  aviso de espacio.
- **Rutas sin conexión entre provincias** por la red principal (coche y moto); la provincia se elige por
  su contorno real; si falta una región se dice cuál.
- **Asistente de voz en ruta** con un toque: buscar, añadir parada, aparcamiento, cuánto falta, qué
  visitar, repetir la instrucción y terminar la ruta (con confirmación).
- **Explore**: secciones Imprescindibles, Planes gratuitos (solo si consta), En familia y Joyas ocultas;
  itinerarios con ritmo y pausa para comer.
- **Navigation API**: `avoid=tolls,motorways,ferries,unpaved`; los nombres se resuelven con Universal
  Search.
- Banco de pruebas del buscador con servicios reales (RC1 frente a RC2) y flujos de datos en Actions.

### Cambiado

- **«Qué ver cerca»** abre el mismo módulo desde todos los accesos; en la lista completa de categorías
  es un botón ancho y destacado arriba.
- Perfiles gráficos: Automático, **Máxima fluidez**, Equilibrado, Alta calidad y Ahorro de batería; tope
  de píxeles por perfil para tablets grandes, Automático elige Máxima fluidez en pantallas grandes con
  poca memoria y detecta tirones antes.
- Tercer servidor de Overpass (maps.mail.ru) de respaldo.

### Corregido

- «Karting GP de León» no se encontraba (no está en OSM y la RC1 solo consultaba OSM; «de León» se
  tomaba como parte del nombre).
- Búsquedas por categoría limitadas a un radio corto o a 60 resultados.
- Castilla y León (y cualquier zona grande) había que descargarla en muchas partes.
- Menú inferior izquierdo en tablets horizontales: botones fuera de la vista y gesto lateral en
  conflicto; ahora se reparten en varias líneas.
- Rutas sin conexión elegían la provincia equivocada cerca de los límites (recuadros solapados).
- Lo encontrado con el banco de búsquedas reales: «kart» coincidía con «art»; «Karter» pasaba por
  karting; duplicados de una misma dirección a 256 m; con nombres iguales ganaba lo cercano aunque se
  buscara lo conocido (la Alhambra, Albarracín, la Torre de Hércules): ahora desempata la importancia de
  Nominatim y un nombre suelto se busca también en toda España. Con un sitio nombrado («… de León»),
  CartoCiudad se consulta con el nombre completo: así sale «Karting Gp León (villaturiel)», el registro
  del IGN junto a Valdesogo de Arriba. Banco final: 92,7 % a la primera (RC1 74,5 %). *Corrección del 24/12/2026: se dijo «sin falsos exactos» y eran 3 de 55.*
- Palabras como «constructor» o «toString» rompían el buscador (un diccionario devolvía funciones
  heredadas de JavaScript): celdas enteras del índice abierto de Barcelona se quedaban sin resultados, y
  `avoid=constructor` se aceptaba en la Navigation API.
- «Cancela la ruta» por voz terminaba la ruta sin confirmar: ahora pregunta y solo termina con un «sí».
- «Qué ver cerca» enseñaba dos veces «En familia»; los textos de lista vacía quedaban pegados al borde;
  los tamaños se partían en dos líneas («40» y «MB»).
- pmtiles y fflate iban dentro del APK sin su aviso de licencia; Overture no figuraba en «De dónde salen
  los datos».
- Una comunidad con provincias sin publicar se presentaba como completa: el catálogo dice lo que falta y
  la app lo avisa antes de descargar.

## [2.0.0-RC1] — 22/12/2026 (candidata, rama `develop/v2.0`, sin publicar)

Candidata a versión: compilada y probada en navegador y Android simulado; **pendiente de pruebas en teléfonos físicos y en carretera**. `versionCode` 20001, firmada con la clave de la 1.0. APK de evaluación aparte (`app.atajo.eval`).

### Añadido

- **Rutas y búsqueda sin conexión** con regiones descargadas: motor de rutas en el teléfono (A* por tramos con giros prohibidos, sentidos únicos, barreras, sin cambios de sentido a mitad de calle, alternativa) y buscador de direcciones, calles, municipios y lugares. Paso automático de conexión a sin conexión y vuelta, sin perder la ruta ni las paradas; la ruta calculada sin red se marca «sin tráfico» y se pone al día al volver la conexión. Región de prueba: Andorra (datos de 2013).
- **Gestor de descargas de regiones** nativo: reanudable, pausar, cancelar, solo con wifi, en segundo plano (servicio en primer plano), comprobación SHA-256 e instalación atómica; búsqueda de comunidades, provincias y municipios de España, «donde estás», «el corredor de tu ruta» y «lo que se ve»; mapas por partes dentro de las condiciones de OpenFreeMap (3.000 teselas y 50 MB por descarga, 4 peticiones a la vez).
- **Ubicación**: pantalla «Diagnóstico de ubicación»; sin GPS mucho rato, un aviso y dejan de darse distancias exactas.
- **Paradas inteligentes**: «Ver detalles», responder de palabra, aparcamiento al llegar, supermercados y alojamiento, precios del Ministerio con el ahorro real (descontando el desvío), pausa durante el viaje.
- **Búsqueda**: filtros (abierto ahora, accesible, distancia, precio, desvío y hora de llegada en ruta, conector y potencia en cargadores, servicios) y fichas con datos comprobables de OpenStreetMap; conector del coche eléctrico en ajustes.
- **Llegada según tus viajes**: ajuste dinámico durante el viaje, historial privado, exactitud medida con viajes no vistos y gráficos por tipo de vía y franja horaria.
- **Qué ver cerca**: motivo comprobable de cada sitio, intereses (cultura, monumentos, naturaleza, en familia, gastronomía), presupuesto, horarios a la hora de llegar, varios días, selección libre con orden por cercanía y guía guardada para usar sin conexión; «Qué ver» por el camino.
- **Rutas**: subir paradas y ordenarlas para recorrer menos, abrir y guardar rutas GPX, peaje en km, aviso de calles de acceso restringido.
- **Free/Premium real (sin cobros)**: registro integrado en todos los módulos, derechos con gracia sin conexión, ajustes remotos de funciones (`flags.json`, solo apagan o gradúan), interfaz de facturación sin transacciones y pantalla «Tu plan» sin precios.

### Cambiado

- Al desactivar o pausar las paradas inteligentes se cancela lo pendiente; al cambiar la ruta se descartan los candidatos; el desvío se calcula con el mismo orden de paradas que se aplica al aceptar.
- La Navigation API atiende la última petición si llegan varias seguidas.
- La búsqueda sin conexión usa las regiones descargadas y explica cuando no hay nada.
- La ficha de un radar enseña la fecha de la lista de la DGT.

### Corregido

- En móviles de 360 px de ancho, «Añadir parada» se salía de la tarjeta de propuesta.
- Una consulta de paradas empezada antes de desactivarlas podía acabar en una tarjeta.
- Un plan de la Navigation API podía arrancar por culpa de una petición anterior.
- La medida de memoria en tablet: la subida de 20,9 a 39,3 MB era basura sin recoger; la memoria viva no ha subido (ver `docs/historico/rendimiento-rc4.md`).

## [2.0.0] — en desarrollo (rama `develop/v2.0`, sin publicar)

Versión de evaluación: pendiente de pruebas en teléfonos físicos y en carretera. `versionCode` 20000.

### Añadido

- **Atajo Smart Stops**: propone paradas solo cuando tienen sentido (descanso tras dos horas, comida en viajes largos, combustible en viajes muy largos, sitios que ver casi de camino), con el desvío real calculado para la candidata elegida. Tarjeta con qué ofrece el sitio, desvío, distancia y motivo («Llevas 2 h al volante»); «Añadir parada» la inserta en su sitio sin perder el destino ni las demás paradas. Frecuencia: nunca, solo si hace falta, como mucho cada 15, 30 o 60 minutos, o a medida; desvío máximo; propuestas en voz alta sin pisar las indicaciones; tipos de sitio; aprende de lo que aceptas o descartas.
- **Atajo Smart ETA**: con permiso, aprende en el teléfono cuánto tardas frente a lo previsto por tipo de vía, franja horaria y modo, y corrige la hora de llegada (sin suponer nunca velocidades por encima del límite legal). Guarda el error medio del servidor y del aprendido para compararlos.
- **Atajo Explore**: «Qué ver cerca» con Wikipedia y OpenStreetMap (texto, foto con autor y licencia, horario, precio, accesibilidad, página oficial), itinerarios por tiempo, modo, distancia, intereses y «solo gratis», y guía por voz con pausa, seguir y repetir.
- **Atajo Hybrid**: estado real de la conexión (conectado, débil, sin conexión), aviso al perderla en ruta y puesta al día al recuperarla; servicios que fallan se dejan descansar; gestor de zonas con espacio usado, aviso con datos móviles y comprobación y actualización de cada zona.
- **Atajo Navigation API**: enlaces `atajo://navigate`, `add-stop`, `plan` y `search` validados, con confirmación antes de tocar una ruta en curso. Documentación con ejemplos en Java, Kotlin, JavaScript e Intents.
- **Perfiles gráficos**: Automático, Alta calidad, Equilibrado, Rendimiento y Ahorro de batería. El automático usa el modo ahorro de Android, la temperatura, la batería, los tirones medidos del mapa y la memoria del teléfono.
- **Ubicación**: estados medida, aproximada, vieja y estimada con margen; filtro de saltos imposibles; satélites; primera posición rápida y última conocida; acelerómetro en túneles; aviso del ahorro de batería del fabricante.
- **Lugares**: 25 categorías nuevas por grupos (áreas de servicio, aparcamiento gratis o de pago, autocaravanas, talleres, lavado, alquiler, aeropuertos, estaciones, urgencias, centros de salud, policía, bomberos, campings, museos, miradores, playas…).
- **Privacidad y datos**: borrar historial, favoritos y lo aprendido, exportar y restablecer, importar favoritos; **Datos y servicios** con las consultas a cada servicio.
- Registro central de funciones preparado para un posible modelo Free/Premium (todo gratis, sin cobros).
- APK de evaluación (`app.atajo.eval`) que se instala aparte.
- Pruebas: unitarias de ubicación, perfiles, enlaces, funciones, Smart ETA, Smart Stops, Explore, conexión y avisos; de navegador para barras del sistema, desplazamiento táctil, bucle de animación, perfiles y las funciones nuevas; de actualización desde la 1.0 (casa, favoritos, ajustes y zonas se conservan); de Android simulado para satélites, movimiento, red, batería, archivos y enlaces; banco de rendimiento reproducible. Resultados en [`docs/pruebas.md`](docs/pruebas.md).

### Cambiado

- El bucle de animación del mapa solo corre mientras algo se mueve (en la 1.0 dibujaba 60 veces por segundo con el mapa quieto), y navegando no se redibuja si nada cambia.
- Tablets de 10" y pantallas anchas de coche en horizontal usan el panel lateral; el panel flota por encima de la barra del sistema.
- «Qué hay aquí» consulta primero Photon; Nominatim queda de respaldo con 1,1 s entre peticiones.
- El agente de usuario incluye la versión y una forma de contacto.
- El servidor de avisos limita también por IP, tiene tope de avisos vivos, guarda coordenadas con unos 10 m de precisión y añade cabeceras de seguridad.

### Corregido

- En tablet horizontal, la lista del panel lateral no se desplazaba con el dedo.
- Botones bajo la barra de navegación de tres botones (hoja plegada, tarjeta de ubicación en horizontal, panel lateral, rutas encuadradas bajo las barras).
- La comprobación de WebGL 2 ya no crea un contexto gráfico de más al arrancar: se detecta el fallo al crear el mapa.
- Un enlace con solo coordenadas enseña la ficha al momento; la dirección llega cuando Nominatim da turno.
- Los avisos de un servidor de avisos se usaban sin validar.
- Faltaba la fecha de actualización de los precios de combustible.

## [1.0.0] — 2026-12-16

Primera versión de evaluación publicada como pre-release.

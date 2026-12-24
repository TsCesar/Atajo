# Limitaciones reales de Atajo 2.0.0-RC2

## RC2 (23/12/2026)

- **Índice abierto de lugares**: datos de Overture (Meta, Microsoft, Foursquare, BrightQuery…) con
  confianza variable y sin verificación sobre el terreno. La app enseña la fuente y la fiabilidad y no lo
  presenta como verificado. Algunos negocios aparecen con el nombre comercial que usan en redes (el
  karting de Villaturiel figura como «Indoor Kart Leon»); otros pueden estar cerrados aunque Overture no
  lo sepa. En el centro de las grandes ciudades solo se consultan las celdas más cercanas (pocos km).
- **Karting GP de León**: no está en OpenStreetMap. Lo encuentran CartoCiudad (IGN), como «Karting Gp
  León (villaturiel)» a 0,4 km de Valdesogo de Arriba (primer resultado), y el índice abierto, como
  «Indoor Kart Leon» a unos 4 km (fiabilidad 37 %). Si son el mismo negocio y si la posición es la
  entrada del circuito debe comprobarse sobre el terreno (S.1).
- **Nombres idénticos con Photon disponible**: la importancia (Wikipedia, vía Nominatim) desempata la
  Alhambra de Granada frente a un bar «Alhambra» cercano, pero Nominatim solo se consulta en la búsqueda
  a fondo; con Photon respondiendo y algo que ya encaja del todo, el orden depende de la ponderación por
  cercanía de Photon. Sin medir desde un móvil (desde GitHub, Photon apenas responde), no se ha tocado.
- **Banco de búsquedas**: 55 casos medidos desde GitHub Actions, donde Photon no responde a muchas
  consultas; hay que repetirlo desde un móvil en España.
- **Proveedores comerciales** (Google Places, TomTom): no activados (sin autorización ni contrato).
- **Todo el municipio**: depende del límite municipal de OpenStreetMap y de que Overpass responda; un
  municipio grande puede tardar varios segundos. Restaurantes y comercios que no estén en OSM ni en
  Overture no aparecen.
- **Mapas de España**: publicados el 23/12/2026 (2,54 GB; una comunidad, de 41 a 408 MB) en una Release
  preliminar de GitHub, que sirve para la evaluación pero no es una CDN; no hay actualizaciones
  incrementales (se rehace el paquete); la memoria de los grafos de provincia grandes (Barcelona, 59,6 MB
  comprimidos) está por medir en teléfonos reales (S.15). La generación depende de Geofabrik: en la
  primera ejecución fallaron dos descargas y hubo que repetir (la app avisa si falta algo).
- **Rutas entre provincias sin conexión**: por la red principal y con el enlace más cercano, solo coche y
  moto; pueden no ser las más cortas. Entre países (Madrid–Lisboa) aún no: falta la red de Portugal.
- **Rendimiento en tablets**: el tope de píxeles y el nuevo criterio de Automático no se han podido medir
  en tablets reales; en el entorno de medición (sin GPU) RC1 y RC2 salen iguales.
- **Voz**: depende del reconocimiento del sistema (Google o el del fabricante); sin conexión puede no
  estar disponible según el teléfono.
- **Android Auto y CarPlay**: bloqueados (docs/ios-carplay.md). Perfiles de eléctrico, autocaravana y
  camión: no activados sin datos validados.
- **Smart Stops**: sin presupuesto ni preferencias de comida todavía (hoja de ruta).


Lo que la RC1 no hace, o hace con condiciones. Se mantiene al día con cada cambio.

## Validación

- **No se ha probado en un teléfono ni en carretera.** Todo lo verificado se ha hecho en el entorno de desarrollo: pruebas unitarias, navegador con servicios simulados y el código Java real ejecutado sobre un Android simulado en ocho versiones (7.0 a 16). El protocolo para teléfonos físicos está en [`pruebas.md`](pruebas-rc2.md). Por eso la 2.0 no se presenta como estable.
- **Las cifras de rendimiento son relativas.** Se miden con dibujo por software y CPU frenada para comparar versiones y perfiles en la misma máquina; no son las de ningún teléfono ([`rendimiento.md`](rendimiento-rc2.md)).
- Los umbrales del acelerómetro (coche parado en un túnel) y del filtro de saltos de posición necesitan calibrarse en carretera.

## Mapa y gráficos

- Necesita **WebGL 2**. Algunas tablets y radios de coche baratas no lo tienen: la app lo detecta y lo explica, pero no puede mostrar el mapa.
- El modo automático de gráficos decide con lo que Android y el navegador dejan saber; la memoria que da el navegador es aproximada (redondeada y con tope de 8 GB).

## Sin conexión (Atajo Hybrid)

- Con una **región descargada**: rutas nuevas, recálculo al salirse, paradas, voz y búsqueda de direcciones y lugares funcionan sin conexión. Sin región, la ruta en curso sigue guiando y Atajo lo dice.
- Las rutas sin conexión **no tienen tráfico, cortes recientes, restricciones por hora, peso o altura ni zonas de bajas emisiones**. Se marcan «sin tráfico» y se ponen al día al volver la conexión.
- **Solo hay publicada la región de prueba de Andorra con datos de 2013** (no sirve para navegar de verdad). Las regiones de España se generan con un flujo manual que aún no se ha ejecutado ([`regiones.md`](regiones.md)).
- El **mapa** de una zona se descarga por partes (hasta 3.000 teselas y 50 MB por descarga, condiciones de OpenFreeMap). La app no lee todavía mapas PMTiles por región.
- Las descargas siguen con la pantalla apagada, pero algunos fabricantes pueden cortarlas con sus ahorradores de batería (sin probar en teléfonos reales).

## Búsqueda y lugares

- Los datos de lugares son los de OpenStreetMap: horarios, teléfonos o accesibilidad solo aparecen si alguien los ha añadido. No hay valoraciones ni fotos de establecimientos.
- **No hay farmacias de guardia**: no existe una fuente abierta, fiable y actualizada para toda España.
- La búsqueda usa servicios públicos de uso razonable; con muchos usuarios habría que alojarlos ([`costes.md`](costes-rc2.md)).

## Atajo Explore

- Depende de que el sitio tenga artículo en Wikipedia en español o esté etiquetado en OpenStreetMap.
- La duración de cada visita es una estimación por tipo de sitio. El precio de la entrada solo aparece si OpenStreetMap lo tiene (`charge`) o la marca como gratuita; con presupuesto, los sitios sin precio no entran. Los horarios son los de OpenStreetMap: los que no tienen se marcan. Presentada como tal.
- La guía por voz usa la voz del teléfono; la calidad depende del motor instalado.

## Atajo Smart Stops

- No conoce el nivel del depósito ni la batería del coche: solo propone repostar en viajes muy largos.
- Compara precios de combustible con los del Ministerio, solo en España y si hay al menos tres gasolineras con precio en el tramo; el ahorro usa los litros y el consumo de los ajustes.
- Responder de palabra necesita **un toque** (abre el dictado de Android); no escucha sin tocar.
- Sin conexión no busca sitios nuevos.

## Atajo Smart ETA

- Desactivado hasta que se activa en **Privacidad y datos**.
- Necesita al menos tres viajes y diez minutos de conducción en cada tipo de vía y franja horaria para usar lo aprendido; durante el viaje se ajusta además a cómo vas.
- Su exactitud solo se ha comprobado con viajes sintéticos: la pantalla enseña el error medido en tus viajes, sin prometer mejoras.

## Rutas y tráfico

- Coche, moto, bici y a pie. **No hay perfiles para camión, autocaravana ni coche eléctrico** (autonomía y cargadores en ruta).
- El tráfico en directo necesita una clave propia de TomTom. Sin ella, las rutas no tienen en cuenta los atascos (sí las incidencias y cortes de la DGT y del SCT).
- El consumo y el coste de combustible son estimaciones con el consumo que indica el usuario.
- Los peajes se indican en kilómetros: el importe no se conoce (no hay datos abiertos de tarifas).
- El aviso de **acceso restringido** depende de que Valhalla marque la calle; OSRM (respaldo) y el motor sin conexión no lo dan.
- La lista de radares fijos de la DGT tenía fecha de publicación del 18/12/2025 al comprobarla: puede faltar algún radar nuevo (la ficha enseña la fecha).

## Plataformas

- Solo Android 7.0 o posterior. No hay versión para iPhone, Android Auto ni CarPlay.
- La compilación con Gradle y Android Studio no está verificada; la verificada es `android/build.sh`.

## Planes y monetización

- No hay cobros ni planes activos: todo está incluido ([`freemium.md`](../freemium.md)). La facturación está preparada sin transacciones. Business solo está documentado.

## Servicios

- Photon, Overpass, Ministerio y Nominatim no se pudieron comprobar desde el entorno de desarrollo ([`servicios-reales.md`](servicios-reales.md)).
- Open-Meteo gratuito: no comercial y con límite por IP (con datos móviles muchas personas comparten IP).

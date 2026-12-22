# Limitaciones reales de Atajo 2.0

Lo que la 2.0 no hace, o hace con condiciones. Se mantiene al día con cada cambio.

## Validación

- **No se ha probado en un teléfono ni en carretera.** Todo lo verificado se ha hecho en el entorno de desarrollo: pruebas unitarias, navegador con servicios simulados y el código Java real ejecutado sobre un Android simulado en ocho versiones (7.0 a 16). El protocolo para teléfonos físicos está en [`pruebas.md`](pruebas.md). Por eso la 2.0 no se presenta como estable.
- **Las cifras de rendimiento son relativas.** Se miden con dibujo por software y CPU frenada para comparar versiones y perfiles en la misma máquina; no son las de ningún teléfono ([`rendimiento.md`](rendimiento.md)).
- Los umbrales del acelerómetro (coche parado en un túnel) y del filtro de saltos de posición necesitan calibrarse en carretera.

## Mapa y gráficos

- Necesita **WebGL 2**. Algunas tablets y radios de coche baratas no lo tienen: la app lo detecta y lo explica, pero no puede mostrar el mapa.
- El modo automático de gráficos decide con lo que Android y el navegador dejan saber; la memoria que da el navegador es aproximada (redondeada y con tope de 8 GB).

## Sin conexión (Atajo Hybrid)

- Funciona sin conexión: el mapa descargado o ya visto, la ruta en curso con sus indicaciones y voz, los avisos ya cargados (marcados como antiguos) y la posición.
- **No funciona sin conexión**: buscar direcciones, calcular rutas nuevas y **recalcular al salirse de la ruta**. Sin conexión, Atajo lo dice y sigue guiando hacia la ruta marcada. Un motor de rutas en el teléfono está en [`pendiente.md`](pendiente.md).
- Las zonas se eligen encuadrando el mapa (hasta unas 3.000 teselas). No hay descarga por provincia, comunidad o país, ni descarga solo con wifi automática (sí un aviso con datos móviles).

## Búsqueda y lugares

- Los datos de lugares son los de OpenStreetMap: horarios, teléfonos o accesibilidad solo aparecen si alguien los ha añadido. No hay valoraciones ni fotos de establecimientos.
- **No hay farmacias de guardia**: no existe una fuente abierta, fiable y actualizada para toda España.
- La búsqueda usa servicios públicos de uso razonable; con muchos usuarios habría que alojarlos ([`costes.md`](costes.md)).

## Atajo Explore

- Depende de que el sitio tenga artículo en Wikipedia en español o esté etiquetado en OpenStreetMap.
- No hay precios de entrada ni duración de visita reales: el precio solo aparece si OpenStreetMap indica gratis o de pago, y la duración del itinerario es una estimación por tipo de sitio, presentada como tal.
- La guía por voz usa la voz del teléfono; la calidad depende del motor instalado.

## Atajo Smart Stops

- No conoce el nivel del depósito ni la batería del coche: solo propone repostar en viajes muy largos.
- No compara precios de combustible entre gasolineras de la ruta (los precios sí aparecen en las fichas).
- Avisa por voz pero **no entiende órdenes habladas** («sí», «añádela»): hay que tocar la tarjeta.
- Sin conexión no busca sitios nuevos.

## Atajo Smart ETA

- Desactivado hasta que se activa en **Privacidad y datos**.
- Necesita al menos tres viajes y diez minutos de conducción en cada tipo de vía y franja horaria para corregir nada.

## Rutas y tráfico

- Coche, moto, bici y a pie. **No hay perfiles para camión, autocaravana ni coche eléctrico** (autonomía y cargadores en ruta).
- El tráfico en directo necesita una clave propia de TomTom. Sin ella, las rutas no tienen en cuenta los atascos (sí las incidencias y cortes de la DGT y del SCT).
- El consumo y el coste de combustible son estimaciones con el consumo que indica el usuario.

## Plataformas

- Solo Android 7.0 o posterior. No hay versión para iPhone, Android Auto ni CarPlay.
- La compilación con Gradle y Android Studio no está verificada; la verificada es `android/build.sh`.

## Planes y monetización

- No hay cobros ni planes activos: todo está incluido ([`freemium.md`](freemium.md)). Business solo está documentado.

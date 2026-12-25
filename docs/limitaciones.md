# Limitaciones reales de Atajo 2.0.0-RC3

Lo que Atajo no hace, o hace con condiciones. Está ordenado por lo que puede afectar a quien conduce. El estado de cada función
está en la [matriz](matriz.md).

## Lo primero

- **Nadie ha usado esta versión en un teléfono, un coche ni un camión.** Se ha probado con pruebas automáticas, en un Android
  simulado (7 y 15) y con los datos publicados. Las posiciones de GPS y los viajes de las pruebas son simulados. Hasta pasar el
  [protocolo físico](protocolo-dispositivos.md) no es una versión estable.
- **Las señales mandan.** Los límites, las prohibiciones y los sentidos salen de datos abiertos que pueden estar incompletos.

## Buscador

- No encuentra lo que no está en ningún dato abierto. Lo más flojo son los negocios pequeños sin web. Las cifras, tipo por tipo,
  en [`busqueda.md`](busqueda.md) y [`informe-live-places.md`](informe-live-places.md).
- Portales exactos con fuente oficial solo en España, Francia, Países Bajos, Suiza, Noruega y Estados Unidos (y códigos postales
  del Reino Unido). En el resto dependen de OpenStreetMap.
- Un nombre muy repetido y sin población puede dar otro sitio con el mismo nombre. Con la población escrita, lo que está fuera
  de ella se marca.
- El punto de un sitio es a veces el del edificio y no el de la entrada.
- En japonés, chino, coreano, árabe, hebreo o tailandés no se perdonan erratas: hay que escribir el principio del nombre tal cual. Y
  si los datos no traen otro nombre, se enseña el del cartel, sin traducir.

## Live Places

- **No están todos los establecimientos**, ni en España ni fuera.
- Un cierre reciente tarda en verse: no hay fuente abierta que lo diga al día. En Madrid, donde se ha podido medir, el censo
  oficial lo corrige; en casi todo el resto no hay censo.
- Los registros oficiales que se usan son de Castilla y León, Cataluña, Madrid, Barcelona, Euskadi y Andalucía.
- La fiabilidad se ha calibrado con una sola ciudad.
- **La actualización se lanza a mano** hasta que se autorice poner la tarea programada en la rama principal. Los mapas se rehacen
  siempre a mano.
- Los avisos de los usuarios se quedan en su teléfono: el servidor de moderación existe, pero no está desplegado.
- No hay valoraciones de usuarios.

## Explore y Trip Planner

- Los monumentos menores no suelen tener foto, texto ni horario. Se dice «sin horario» y no se rellena.
- En 26 países (Países Bajos, Turquía, India, Estados Unidos, Brasil…) solo tienen foto, texto y fama los sitios más conocidos del
  mundo ([lista](informe-live-places.md)). Los demás salen, pero sin saber cuáles merecen más la visita.
- El tiempo de visita es una estimación por tipo de sitio, y se marca como tal.
- Los precios de comidas, noches y transporte son los que pone quien viaja; las entradas, las que da una fuente.
- Los festivos son nacionales: los locales y autonómicos no se conocen.
- La agenda de actos solo existe en Castilla y León, Euskadi, Cataluña, Madrid y Francia.

## Mapas y rutas sin conexión

- No están todos los países ([lista real](catalogo-mapas.md)). Los que faltan salen como «todavía no disponible».
- No se cruza el mar entre zonas (Barcelona–Palma, Calais–Dover).
- Sin conexión no hay tráfico, incidencias ni precios, y se dice.
- La memoria que gastan las zonas más grandes no se ha medido en teléfonos de 2 o 3 GB.
- Los ficheros están en GitHub: sirve para la evaluación, no es una red de distribución con garantías.

## Atajo Truck

- No sustituye a la señalización, a la norma ni al tacógrafo.
- «Restricciones comprobadas» significa que se han cruzado las que están en los datos, con su número y su fecha. Con pocas para
  la distancia o un país sin datos dice «Comprobación incompleta», y no debe usarse como garantía.
- Ninguna ruta se ha contrastado con transportistas.
- El calendario por tramos es el de España sin Cataluña. En Francia, Alemania, Italia y Suiza solo están las prohibiciones
  generales.
- Los peajes de camión no tienen datos abiertos: se escriben a mano.
- Pocos aparcamientos dicen si tienen vigilancia, ducha o sitio libre. La ocupación no se conoce.

## Navegación y GPS

- Los umbrales del acelerómetro, del filtro de saltos y de la voz prudente se han ajustado con simulaciones.
- Algunas marcas cortan las apps en segundo plano: hay que darle permiso a Atajo, y la app lo explica.
- Los atascos en directo necesitan una clave propia de TomTom. Sin ella, la hora de llegada no los tiene en cuenta.
- Los radares son los que publican la DGT, el SCT y OpenStreetMap, con su fecha. **En Alemania, Suiza y Francia no salen**, ni
  se pueden marcar controles: allí no está permitido avisar de ellos. En los demás países, comprueba la norma antes de viajar.
- Smart ETA necesita al menos tres viajes en cada tipo de vía. No se ha probado con viajes reales.

## Rendimiento

- Las medidas se hacen en un ordenador sin tarjeta gráfica: sirven para comparar versiones, no dicen los fotogramas por segundo
  de un teléfono ([`rendimiento.md`](rendimiento.md)).
- Sin WebGL 2 el mapa usa un motor anterior, más sencillo. Sin ningún WebGL, no hay mapa.

## Coche eléctrico

- Se enseña el conector y la potencia cuando se conocen. No hay plan de carga: solo el 14 % de los cargadores de España dice su
  potencia en los datos abiertos.

## Plataformas e integraciones

- Android 7.0 o posterior. No hay Android Auto, iPhone ni CarPlay ([`integraciones.md`](integraciones.md)).
- El dictado depende del reconocimiento de voz del teléfono.
- Interfaz en español y unidades métricas.
- La compilación con Gradle no está verificada; la verificada es `android/build.sh`.

## Servicios de terceros

- Photon, Nominatim, Valhalla de FOSSGIS, OpenFreeMap y Overpass son servicios públicos de uso razonable. Con muchos usuarios
  hay que tener los propios ([`costes.md`](costes.md)).
- Open-Meteo gratuito no permite uso comercial.

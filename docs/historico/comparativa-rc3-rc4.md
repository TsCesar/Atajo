# RC3 frente a RC4

Qué ha mejorado, qué sigue igual y qué ha empeorado, con números medidos. Cada tabla dice cómo se ha medido y dónde está el detalle. Las cifras de la RC3 son
las de su propio informe o, si pone «hoy», las de su código ejecutado a la vez que el de la RC4.

## 1. En una página

- **Buscador**: con 582 búsquedas nuevas, el primero es el bueno en el 66,5 % (RC3, 55,5 %) y los falsos exactos bajan del 15,1 al 3,3 %. No llega al 90 % ni al 1 % que
  pedía el encargo: casi uno de cada tres sitios no estaba en ningún dato abierto de los que usa.
- **Mapas sin conexión**: de 87 a 235 países y territorios, todos los del catálogo.
- **Actualizar los lugares** de un país baja solo los cambios: 0,9 MB en vez de 71,7 en Portugal, una semana después.
- **Mover el mapa** cuesta entre un 14 y un 21 % menos de procesador, y escribir una búsqueda ya no para la pantalla. Medido en un ordenador.
- **Veinte defectos que también tenía la RC3**, corregidos: listas a medias, cierres de la aplicación, islas sin mapa, el país de al lado vacío, horarios leídos con la hora de otro sitio… Uno a uno, en
  [`pruebas.md`](pruebas-rc4.md#4-lo-que-han-encontrado).
- **Lo que no ha cambiado**: nadie la ha usado en un teléfono, un coche ni un camión.

## 2. Buscador

| | Primero correcto | Entre los cinco | Falsos exactos |
| --- | ---: | ---: | ---: |
| **Segundo juego de búsquedas nuevas** (582), RC3 | 55,5 % | 62,0 % | 15,1 % |
| El mismo, RC4 | **66,5 %** | **73,2 %** | **3,3 %** |
| Solo los mercados principales (355), RC3 | 61,7 % | 69,9 % | 13,2 % |
| Los mismos, RC4 | **71,5 %** | **78,9 %** | **1,7 %** |
| Primer juego de búsquedas nuevas (606), RC3 | 52,8 % | 57,9 % | 15,2 % |
| El mismo, con la RC4 de esa mañana | 58,6 % | 65,5 % | 4,6 % |
| Validación de la RC3 (311; ya conocida, no vale como prueba ciega), RC3 | 85,9 % | 89,1 % | 6,1 % |
| La misma, RC4 | 91,6 % | 93,6 % | 1,3 % |

| Segundo juego | RC3 | RC4 |
| --- | ---: | ---: |
| Búsquedas sin ningún resultado | 61 (10,5 %) | **13 (2,2 %)** |
| Se presenta seguro del primero | 66,5 % | 46,9 % |
| Cuando está seguro, acierta | 77,3 % | **93,0 %** |
| Hasta el resultado buscado, mediana | **0,21 s** | 0,25 s |
| Peticiones por búsqueda | **17,3** | 35,6 |

Detalle, por países, tipos y fuentes, en [`busqueda.md`](busqueda-rc4.md).

| Al usarlo | RC3 | RC4 |
| --- | ---: | ---: |
| Escribir un tipo de sitio y pulsar Buscar abre el mapa y la lista | No: había que elegir una sugerencia | Sí |
| Pantalla parada mientras se escribe una búsqueda, mediana (CPU frenada, paquetes de verdad) | 558 ms | **0 ms** |
| La vez que más se para | 540 ms | **81 ms** |
| Listas que salían a medias al pulsar Buscar deprisa | 1 de cada 3 | Ninguna |
| Primera búsqueda en emuladores de Android, de las primeras pasadas de la RC4 a las últimas | — | De 10–14 s a unos 7 s (la mediana de cada una de las ocho últimas pasadas va de 6,0 a 7,7 s; el peor aparato, 16,8 s) |

## 3. Cobertura

| | RC3 | RC4 |
| --- | ---: | ---: |
| Países y territorios con mapa, rutas y búsqueda sin conexión | 87 | **235** (todos los del catálogo) |
| Zonas de mapa | 1.502 | **2.224** |
| Mapas y rutas publicados | 107 GB | **139 GB** |
| Países con lugares | 87 | **235** |
| Lugares | 102 millones | **118 millones** |
| Redes de carreteras entre países | 18 | **30** |
| Países con registros oficiales de establecimientos | 1 | **14**, y los centros públicos de salud de otros 49 |
| Cargadores que dicen su potencia, de París a Lyon y de Múnich a Hamburgo | — | **248 de 434** y **650 de 835** |
| Zonas de bajas emisiones | 0 | **199, en 19 países** |
| Países con los límites de velocidad propios de camiones | 0 | **31** |

Qué hay en cada país y qué falta, en [`cobertura-mundial.md`](../cobertura-mundial.md).

## 4. Actualización de los datos

| | RC3 | RC4 |
| --- | --- | --- |
| Quién la hace | A mano: faltaba permiso para la tarea programada | Una tarea diaria en `main`, autorizada. Ya salta sola; la primera vez que le toca rehacer países es el 4 de enero ([detalle](../cambios-github.md#2-la-tarea-programada)) |
| Lo que baja un teléfono al actualizar Portugal, una semana después | 65,3 MB de 71,7 (91 %) | **0,9 MB** |
| Lo mismo, cuatro semanas después | 71,1 MB de 71,7 (99 %) | **2,3 MB** |
| Lo mismo en Luxemburgo, una semana después | 5,1 MB de 5,7 (90 %) | **0,24 MB** |
| Lo descargado | Se actualiza a mano | Los lugares, solos y con wifi; de los mapas avisa |

La columna de la RC3 es lo que baja su forma de actualizar, medida con los mismos dos ficheros ([`live-places.md`](../live-places.md#actualizar-bajando-solo-lo-que-cambia)).

## 5. Rendimiento

| Medianas de cinco vueltas | RC3 | RC4 |
| --- | ---: | ---: |
| Imágenes por segundo moviendo el mapa: móvil / modesto / tablet 10" / tablet 12" | 31 / 30 / 11 / 10 | **36** / 32 / **15** / **12** |
| Procesador en los mismos gestos (s) | 16,0 / 15,4 / 36,6 / 43,3 | **13,8** / 13,7 / **28,8** / **34,4** |
| Memoria viva (MB) | **11,6** / **12,6** / 17,4 / 20,2 | 12,2 / 13,0 / **16,6** / **18,7** |
| Hasta ver la interfaz (ms) | 337 / **429** / 361 / 345 | 352 / 464 / 362 / 356 |

En negrita, la mejor de las dos cuando los intervalos no se cruzan.

Medido en un ordenador sin tarjeta gráfica, las dos versiones alternadas: **compara versiones, no dice cómo irá en un teléfono**. Detalle, en
[`rendimiento.md`](rendimiento-rc4.md).

## 6. Funciones

| | RC3 | RC4 |
| --- | --- | --- |
| Resultados de otros países | Mezclados o por separado según el buscador | Agrupados por país, detrás de los de aquí |
| Sitios que no constan en ningún paquete | No salían | Se buscan en tres fuentes, se comprueban y se guardan |
| Zonas de bajas emisiones | No | Avisa según el vehículo; ruta que no entra o aparcar antes |
| Coche eléctrico | Solo filtros de conector | Batería, cargas necesarias y cargas en la ruta |
| Rutas a pie | No | Señalizadas, con recorrido, distancia y desnivel |
| Viajes accesibles, añadir cualquier sitio, ordenar el día | No | Sí |
| Ajustes | Trece apartados | Las doce categorías del encargo |
| Versión de Android a la que apunta | 15 | 16 |
| App Bundle | No | De evaluación |

## 7. Pruebas

| | RC3 | RC4 |
| --- | ---: | ---: |
| Unitarias | 279 | 456 |
| Recorridos en el navegador, con cada motor de mapa | 58 | 91 |
| Comprobaciones con el Android simulado | 33 | 97 |
| Emuladores de Android | 0 | 136 de 136 |
| Pantallas repasadas automáticamente | 0 | 301 |
| Búsquedas reales del banco | 500 | 500 y 1.204 precintadas |
| Pruebas en teléfonos, coches o camiones | **0** | **0** |

## 8. Lo que ha empeorado o cuesta más

- **Pregunta más.** Está seguro del primero en el 47 % de las búsquedas nuevas, y la RC3 en el 67 %. Es a propósito: muchas de aquellas seguridades eran falsas. Se paga con
  una pulsación más en búsquedas que ya acertaban.
- **Más peticiones por búsqueda**: 36 frente a 17, casi todas lecturas de unos kB de los paquetes propios. La búsqueda completa tarda 0,99 s en vez de 0,72 (mediana), aunque el
  primer resultado sale casi igual de pronto.
- **La interfaz aparece un poco más tarde en los móviles**: entre 15 y 35 milésimas.
- **Medio megabyte más de memoria en los móviles.**
- **Con un mapa descargado se gasta algo de red** junto a las fronteras y al alejar mucho el mapa, para completar el país de al lado. Antes salía vacío.
- **Más que mantener**: 235 países y registros de más sitios que actualizar, con máquinas gratuitas que tienen límite de tiempo.

## 9. Lo que sigue igual

- Nadie la ha probado en un aparato ni en la carretera.
- Los atascos en directo necesitan una clave propia, y no hay valoraciones ni fotos de negocios: no existe fuente gratuita que lo permita.
- Los mapas publicados se rehacen a mano.
- No hay Android Auto, iPhone ni CarPlay.

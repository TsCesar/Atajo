# RC3 frente a RC4

Qué ha mejorado, qué sigue igual y qué ha empeorado, con números medidos. Cada tabla dice cómo se ha medido y dónde está el detalle. Las cifras de la RC3 son
las de su propio informe o, si pone «hoy», las de su código ejecutado a la vez que el de la RC4.

## 1. En una página

⟦resumen⟧

## 2. Buscador

⟦banco⟧

Detalle, por países, tipos y fuentes, en [`busqueda.md`](busqueda.md).

| Al usarlo | RC3 | RC4 |
| --- | ---: | ---: |
| Escribir un tipo de sitio y pulsar Buscar abre el mapa y la lista | No: había que elegir una sugerencia | Sí |
| Pantalla parada mientras se escribe una búsqueda, mediana (CPU frenada, paquetes de verdad) | ⟦bloqueo3⟧ | ⟦bloqueo4⟧ |
| La vez que más se para | ⟦bloqueop3⟧ | ⟦bloqueop4⟧ |
| Listas que salían a medias al pulsar Buscar deprisa | 1 de cada 3 | Ninguna |
| Primera búsqueda en emuladores de Android, de la primera pasada a la última de la RC4 | — | De ⟦emu-antes⟧ a ⟦emu-ahora⟧ s |

## 3. Cobertura

| | RC3 | RC4 |
| --- | ---: | ---: |
| Países y territorios con mapa, rutas y búsqueda sin conexión | 87 | **235** (todos los del catálogo) |
| Zonas de mapa | 1.502 | **2.224** |
| Mapas y rutas publicados | 107 GB | **139 GB** |
| Países con lugares | 87 | **235** |
| Lugares | 102 millones | **⟦lugares⟧ millones** |
| Redes de carreteras entre países | 18 | **30** |
| Países con registros oficiales de establecimientos | 1 | **8** |
| Zonas de bajas emisiones | 0 | **199, en 19 países** |
| Países con los límites de velocidad propios de camiones | 0 | **31** |

Qué hay en cada país y qué falta, en [`cobertura-mundial.md`](cobertura-mundial.md).

## 4. Actualización de los datos

| | RC3 | RC4 |
| --- | --- | --- |
| Quién la hace | A mano: faltaba permiso para la tarea programada | Una tarea diaria en `main`, autorizada. **Aún no ha saltado sola**: [qué falta](cambios-github.md#2-la-tarea-programada) |
| Lo que baja un teléfono al actualizar Portugal, una semana después | 65,3 MB de 71,7 (91 %) | **0,9 MB** |
| Lo mismo, cuatro semanas después | 71,1 MB de 71,7 (99 %) | **2,3 MB** |
| Lo mismo en Luxemburgo, una semana después | 5,1 MB de 5,7 (90 %) | **0,24 MB** |
| Lo descargado | Se actualiza a mano | Los lugares, solos y con wifi; de los mapas avisa |

La columna de la RC3 es lo que baja su forma de actualizar, medida con los mismos dos ficheros ([`live-places.md`](live-places.md#actualizar-bajando-solo-lo-que-cambia)).

## 5. Rendimiento

⟦rendimiento⟧

Medido en un ordenador sin tarjeta gráfica, las dos versiones alternadas: **compara versiones, no dice cómo irá en un teléfono**. Detalle, en
[`rendimiento.md`](rendimiento.md).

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
| Unitarias | 279 | ⟦unit⟧ |
| Recorridos en el navegador, con cada motor de mapa | 58 | ⟦flows⟧ |
| Comprobaciones con el Android simulado | 33 | ⟦native⟧ |
| Emuladores de Android | 0 | ⟦emus⟧ |
| Pantallas repasadas automáticamente | 0 | ⟦pantallas⟧ |
| Búsquedas reales del banco | 500 | 500 y ⟦nsellado⟧ precintadas |
| Pruebas en teléfonos, coches o camiones | **0** | **0** |

## 8. Lo que ha empeorado o cuesta más

⟦peor⟧

## 9. Lo que sigue igual

- Nadie la ha probado en un aparato ni en la carretera.
- Los atascos en directo necesitan una clave propia, y no hay valoraciones ni fotos de negocios: no existe fuente gratuita que lo permita.
- Los mapas publicados se rehacen a mano.
- No hay Android Auto, iPhone ni CarPlay.

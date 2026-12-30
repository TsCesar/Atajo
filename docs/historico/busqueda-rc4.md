# Calidad del buscador (Universal Search, RC4)

Qué encuentra Atajo, cuánto se equivoca, cómo se ha medido y qué sigue fallando. El informe de la RC3 está en
[`historico/busqueda-rc3.md`](busqueda-rc3.md).

## 1. En una página

**Con 582 búsquedas nuevas, hechas una sola vez y con el buscador ya cerrado, el primer resultado es el bueno en el 66,5 % (55,5 % con la RC3), está entre los
cinco primeros en el 73,2 % (62,0 %), y se da por bueno uno que no es en el 3,3 % (15,1 %).** Acierta más que la RC3, se equivoca bastante menos y tarda un poco
más. **No llega a los objetivos del encargo**:

| Objetivo del encargo | Resultado con búsquedas nuevas | |
| --- | ---: | --- |
| Mercados principales: el primero es el bueno, 90 % o más (se aspira al 95 %) | 71,5 % | **No se alcanza.** 89,2 % si el sitio está en los datos o es una dirección |
| Mercados principales: entre los cinco primeros, 95 % o más | 78,9 % | **No se alcanza.** 95,6 % en ese mismo caso |
| Falsos exactos por debajo del 1 % | 1,7 % en esos países y 3,3 % en todos | **No se alcanza.** En la RC3, 13,2 % y 15,1 % |
| Mejorar con claridad fuera de esos países | De 45,8 a 58,6 % el primero; de 49,8 a 64,3 % entre los cinco | Se alcanza |
| Respuesta rápida | 0,25 s hasta el resultado buscado; 0,85 s en nueve de cada diez | Se alcanza, medido en un servidor y no en un teléfono |

**Por qué no se llega.** Casi uno de cada tres sitios (185 de 582, y 106 de los 355 de los mercados principales) no estaba en ningún dato abierto de los que usa
Atajo. Son negocios pequeños de San Francisco, Buenos Aires, Nueva Orleans, Oita, Milán o París y centros de salud de África que solo constan en el registro de su
ciudad o de su país, que es justo de donde salen estas pruebas. **El buscador no puede encontrar lo que no está, y ahí se queda en el 24 %.** De lo que sí está acierta, en los
mercados principales, 88 de cada 100 a la primera y 95 entre los cinco primeros; en el resto del mundo, 79 y 87.

**Hay dos medidas y se dan las dos.** El primer juego, de 606 búsquedas, dio 58,6 % a la primera, 65,5 % entre cinco y 4,6 % de falsos exactos. Se abrió para ver qué
fallaba, se corrigió con reglas generales y se sacó otro, que es el de arriba. Los dos no se pueden restar: son búsquedas distintas. La RC3 también sale algo mejor en el
segundo (55,5 % frente a 52,8 %).

Los mercados principales son España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos.

## 2. Cómo se mide

Búsquedas reales contra los servicios de verdad y con los paquetes de lugares publicados ([`tools/search-bench/`](../../tools/search-bench/)). La RC3 y la RC4 responden a
cada una en el mismo momento, desde la misma máquina y con las mismas respuestas de los servicios.

**Tres juegos.**

| | Segundo juego precintado | Primer juego precintado | Banco de la RC3 |
| --- | --- | --- | --- |
| Búsquedas | 598, en 65 países, y 16 negocios cerrados | 606, en 57 países, y 18 negocios cerrados | 500: 311 de validación y 189 de desarrollo |
| Quién lo ha visto | **Nadie antes de medir.** Se abrió después, para contar en qué falla ([aquí](#12-lo-que-sigue-fallando)), sin tocar ya el buscador | Nadie hasta que se pasó, una sola vez. Después se abrió para saber qué fallaba y corregirlo | Se ha usado para ajustar la RC4 |
| De dónde sale la verdad | Registros oficiales que Atajo **no usa** para hacer sus datos | Los mismos | Registros oficiales; cuatro de ellos ya están en los paquetes |
| Qué mide | El buscador que se entrega, con búsquedas nuevas. **Es la cifra que vale** | El buscador de esa mañana, con búsquedas nuevas | Comparar con lo que se publicó en la RC3 |

Los juegos precintados salen de turismo de València, comercios y entidades de Cataluña, terrazas de París, comercios de Milán, farmacias y restaurantes de ciudades alemanas,
licencias de ciudades británicas, San Francisco, Nueva Orleans, Austin y Boston, hostelería de Ámsterdam, Buenos Aires, Recife, Melbourne, Singapur, Japón y Ciudad del
Cabo, centros de salud de África, GeoNames, UNESCO y aeropuertos ([`generar4.py`](../../tools/search-bench/generar4.py)). Son fuentes que no están en los paquetes, elegidas antes
de empezar a ajustar. Cada uno tiene su semilla, fija, y no se quitó ningún caso por salir mal. Uno de cada tres lleva una errata, va sin tildes, a medio escribir, como frase, abreviado o
en otro idioma.

El segundo solo se diferencia del primero en que no lleva lo que nadie buscaría, visto al abrir aquel: direcciones de Milán con el texto interno del registro
(«Via Via … N. 16 (z.d. 9)»), centros de salud de África con las letras rotas, monumentos de València con su número de ficha delante, locales de Austin marcados como
cerrados, y nombres de personas físicas (autónomos de San Francisco y granjas de Cataluña). Tampoco lleva los 32 sitios que ya estaban en los otros dos.

| Medida | Qué cuenta |
| --- | --- |
| Primero, entre cinco | El sitio correcto sale el primero, o entre los cinco primeros |
| Falso exacto | El buscador **se presenta seguro** del primero y no es ese. Es el peor fallo: lleva a otro sitio |
| Con la vara de la RC3 | La RC3 no decía si estaba segura: todo lo que encajaba se presentaba igual. Para comparar, las dos se miden también con aquella regla |
| Primer resultado útil | Cuándo aparece el correcto, si aparece |

**Ningún caso se ha añadido a los datos ni al código para hacerlo pasar.** Los paquetes de lugares se rehicieron antes de la medida final con reglas generales, y se
publican igual para todos.

## 3. Resultados con búsquedas nuevas

### El segundo juego precintado, con el buscador que se entrega

<!-- precintado2 -->
Pasada del 2026-12-29 a las 09:36 UTC, 582 casos, 236 países con paquete de lugares.

### Calidad y tiempos (segundo juego)

| | RC3 | RC4 |
| --- | ---: | ---: |
| El primero es el correcto | 323 (55,5 %) | 387 (66,5 %) |
| Está entre los cinco primeros | 361 (62,0 %) | 426 (73,2 %) |
| El buscador se presenta seguro del primero | 387 (66,5 %) | 273 (46,9 %) |
| Falsos exactos: seguro del primero, y no es ese | 88 (15,1 %) | 19 (3,3 %) |
| Cuando se presenta seguro, acierta | 77,3 % | 93,0 % |
| Con la vara de la RC3: primero correcto por su nombre principal | 315 (54,1 %) | 373 (64,1 %) |
| Con la vara de la RC3: falsos exactos | 94 (16,2 %) | 92 (15,8 %) |
| Mismo nombre en otro sitio, sin avisar de que está lejos | 37 (6,4 %) | 8 (1,4 %) |
| Sin ningún resultado | 61 (10,5 %) | 13 (2,2 %) |
| Tiempo hasta el primer resultado (mediana) | 0,20 s | 0,23 s |
| Tiempo hasta el resultado buscado (mediana) | 0,21 s | 0,25 s |
| Tiempo hasta el resultado buscado (percentil 90) | 0,67 s | 0,85 s |
| Tiempo total (mediana) | 0,72 s | 0,99 s |
| Tiempo total (percentil 90) | 2,01 s | 2,71 s |
| Peticiones por búsqueda (media) | 17,3 | 35,6 |
| Búsquedas con error o sin acabar en 25 s | 0 | 0 |

### Mercados principales y resto del mundo (segundo juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos | 355 | 61,7 % | 71,5 % | 69,9 % | 78,9 % | 47 (13,2 %) | 6 (1,7 %) |
| Resto del mundo | 227 | 45,8 % | 58,6 % | 49,8 % | 64,3 % | 41 (18,1 %) | 13 (5,7 %) |

### Por continente (segundo juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Europa | 298 | 67,1 % | 78,9 % | 74,5 % | 85,9 % | 38 (12,8 %) | 5 (1,7 %) |
| América | 139 | 43,9 % | 49,6 % | 50,4 % | 55,4 % | 31 (22,3 %) | 4 (2,9 %) |
| Asia | 54 | 42,6 % | 53,7 % | 46,3 % | 57,4 % | 7 (13,0 %) | 4 (7,4 %) |
| África | 48 | 25,0 % | 45,8 % | 27,1 % | 50,0 % | 5 (10,4 %) | 1 (2,1 %) |
| Oceanía | 33 | 63,6 % | 66,7 % | 75,8 % | 84,8 % | 7 (21,2 %) | 5 (15,2 %) |

### Por país (segundo juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España | 111 | 71,2 % | 76,6 % | 82,9 % | 85,6 % | 12 (10,8 %) | 0 (0,0 %) |
| Estados Unidos | 89 | 42,7 % | 49,4 % | 50,6 % | 56,2 % | 13 (14,6 %) | 2 (2,2 %) |
| Francia | 73 | 68,5 % | 86,3 % | 74,0 % | 95,9 % | 9 (12,3 %) | 2 (2,7 %) |
| Italia | 32 | 43,8 % | 56,2 % | 59,4 % | 62,5 % | 9 (28,1 %) | 0 (0,0 %) |
| Argentina | 29 | 27,6 % | 31,0 % | 34,5 % | 37,9 % | 16 (55,2 %) | 2 (6,9 %) |
| Australia | 27 | 63,0 % | 66,7 % | 70,4 % | 81,5 % | 5 (18,5 %) | 3 (11,1 %) |
| Alemania | 22 | 68,2 % | 77,3 % | 68,2 % | 81,8 % | 2 (9,1 %) | 2 (9,1 %) |
| Japón | 19 | 10,5 % | 15,8 % | 10,5 % | 15,8 % | 4 (21,1 %) | 3 (15,8 %) |
| Reino Unido | 18 | 94,4 % | 94,4 % | 94,4 % | 94,4 % | 0 (0,0 %) | 0 (0,0 %) |
| Singapur | 12 | 75,0 % | 75,0 % | 83,3 % | 83,3 % | 0 (0,0 %) | 0 (0,0 %) |
| Portugal | 10 | 60,0 % | 100,0 % | 60,0 % | 100,0 % | 2 (20,0 %) | 0 (0,0 %) |
| Kenia | 10 | 20,0 % | 30,0 % | 30,0 % | 40,0 % | 1 (10,0 %) | 0 (0,0 %) |
| Sin país (coordenadas) | 10 | 60,0 % | 100,0 % | 60,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Otros 52 países, con menos de ocho casos cada uno | 120 | 50,0 % | 67,5 % | 52,5 % | 71,7 % | 15 (12,5 %) | 5 (4,2 %) |

### Por tipo (segundo juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Restaurantes | 145 | 44,8 % | 54,5 % | 52,4 % | 64,1 % | 37 (25,5 %) | 11 (7,6 %) |
| Pueblos, cumbres y lagos | 104 | 59,6 % | 69,2 % | 65,4 % | 77,9 % | 19 (18,3 %) | 5 (4,8 %) |
| Comercios (censos) | 63 | 25,4 % | 33,3 % | 34,9 % | 39,7 % | 15 (23,8 %) | 2 (3,2 %) |
| Direcciones con portal | 55 | 89,1 % | 90,9 % | 94,5 % | 96,4 % | 3 (5,5 %) | 0 (0,0 %) |
| Estaciones | 35 | 71,4 % | 94,3 % | 80,0 % | 97,1 % | 2 (5,7 %) | 0 (0,0 %) |
| Patrimonio mundial | 34 | 61,8 % | 94,1 % | 61,8 % | 94,1 % | 1 (2,9 %) | 0 (0,0 %) |
| Salud | 26 | 7,7 % | 23,1 % | 7,7 % | 23,1 % | 1 (3,8 %) | 1 (3,8 %) |
| Municipios | 24 | 83,3 % | 91,7 % | 91,7 % | 95,8 % | 2 (8,3 %) | 0 (0,0 %) |
| Aeropuertos | 24 | 75,0 % | 87,5 % | 79,2 % | 91,7 % | 2 (8,3 %) | 0 (0,0 %) |
| Monumentos | 24 | 54,2 % | 62,5 % | 70,8 % | 79,2 % | 5 (20,8 %) | 0 (0,0 %) |
| Servicios | 15 | 40,0 % | 40,0 % | 46,7 % | 46,7 % | 1 (6,7 %) | 0 (0,0 %) |
| Códigos postales | 12 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Mercados | 11 | 72,7 % | 72,7 % | 81,8 % | 81,8 % | 0 (0,0 %) | 0 (0,0 %) |
| Coordenadas | 10 | 60,0 % | 100,0 % | 60,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |

### Según si el sitio está en los paquetes de lugares, con su nombre y en su punto (segundo juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Está | 320 | 72,8 % | 84,7 % | 80,9 % | 91,9 % | 43 (13,4 %) | 8 (2,5 %) |
| No está | 185 | 12,4 % | 23,8 % | 17,3 % | 30,8 % | 42 (22,7 %) | 11 (5,9 %) |
| No va en ellos: direcciones, códigos postales y coordenadas | 77 | 87,0 % | 93,5 % | 90,9 % | 97,4 % | 3 (3,9 %) | 0 (0,0 %) |

### Por forma de escribirlo (segundo juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| normal | 383 | 57,2 % | 68,7 % | 61,9 % | 75,2 % | 56 (14,6 %) | 13 (3,4 %) |
| frase | 47 | 57,4 % | 66,0 % | 66,0 % | 74,5 % | 8 (17,0 %) | 3 (6,4 %) |
| errata | 46 | 47,8 % | 58,7 % | 56,5 % | 63,0 % | 9 (19,6 %) | 2 (4,3 %) |
| incompleto | 44 | 43,2 % | 54,5 % | 54,5 % | 59,1 % | 7 (15,9 %) | 0 (0,0 %) |
| sin tildes | 44 | 59,1 % | 63,6 % | 68,2 % | 72,7 % | 6 (13,6 %) | 1 (2,3 %) |
| otro idioma | 12 | 50,0 % | 83,3 % | 75,0 % | 100,0 % | 1 (8,3 %) | 0 (0,0 %) |
| abreviatura | 6 | 66,7 % | 66,7 % | 66,7 % | 66,7 % | 1 (16,7 %) | 0 (0,0 %) |

### Negocios que su registro da por cerrados (16; no cuentan en los cuadros de arriba)

| | RC3 | RC4 |
| --- | ---: | ---: |
| No sale | 12 | 12 |
| Sale marcado como cerrado | 0 | 0 |
| Sale como si siguiera abierto | 4 | 4 |

### Disponibilidad de los servicios

| Servicio | Peticiones | Sin respuesta o con error |
| --- | ---: | ---: |
| paquetes de lugares | 18871 | 0 (0,0 %) |
| photon.komoot.io | 454 | 15 (3,3 %) |
| www.cartociudad.es | 398 | 0 (0,0 %) |
| nominatim.openstreetmap.org | 348 | 1 (0,3 %) |
| es.wikipedia.org | 237 | 0 (0,0 %) |
| en.wikipedia.org | 195 | 0 (0,0 %) |
| recherche-entreprises.api.gouv.fr | 68 | 0 (0,0 %) |
| api.ratings.food.gov.uk | 44 | 0 (0,0 %) |
| fr.wikipedia.org | 18 | 0 (0,0 %) |
| data.geopf.fr | 16 | 0 (0,0 %) |
| geocoding.geo.census.gov | 16 | 0 (0,0 %) |
| api.postcodes.io | 12 | 0 (0,0 %) |
| ja.wikipedia.org | 11 | 0 (0,0 %) |
| it.wikipedia.org | 10 | 0 (0,0 %) |
| api.pdok.nl | 4 | 0 (0,0 %) |
| ws.geonorge.no | 3 | 0 (0,0 %) |
| de.wikipedia.org | 2 | 0 (0,0 %) |
| ro.wikipedia.org | 1 | 0 (0,0 %) |
<!-- /precintado2 -->

### El primer juego precintado, con el buscador de antes de abrirlo

<!-- precintado1 -->
Pasada del 2026-12-29 a las 03:45 UTC, 606 casos, 236 países con paquete de lugares.

### Calidad y tiempos (primer juego)

| | RC3 | RC4 |
| --- | ---: | ---: |
| El primero es el correcto | 320 (52,8 %) | 355 (58,6 %) |
| Está entre los cinco primeros | 351 (57,9 %) | 397 (65,5 %) |
| El buscador se presenta seguro del primero | 372 (61,4 %) | 257 (42,4 %) |
| Falsos exactos: seguro del primero, y no es ese | 92 (15,2 %) | 28 (4,6 %) |
| Cuando se presenta seguro, acierta | 75,3 % | 89,1 % |
| Con la vara de la RC3: primero correcto por su nombre principal | 310 (51,2 %) | 340 (56,1 %) |
| Con la vara de la RC3: falsos exactos | 100 (16,5 %) | 108 (17,8 %) |
| Mismo nombre en otro sitio, sin avisar de que está lejos | 54 (8,9 %) | 20 (3,3 %) |
| Sin ningún resultado | 89 (14,7 %) | 29 (4,8 %) |
| Tiempo hasta el primer resultado (mediana) | 0,21 s | 0,23 s |
| Tiempo hasta el resultado buscado (mediana) | 0,22 s | 0,26 s |
| Tiempo hasta el resultado buscado (percentil 90) | 0,73 s | 0,82 s |
| Tiempo total (mediana) | 0,81 s | 1,25 s |
| Tiempo total (percentil 90) | 1,92 s | 2,71 s |
| Peticiones por búsqueda (media) | 18,0 | 35,8 |
| Búsquedas con error o sin acabar en 25 s | 0 | 0 |

### Mercados principales y resto del mundo (primer juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos | 375 | 57,1 % | 61,6 % | 61,9 % | 68,3 % | 48 (12,8 %) | 15 (4,0 %) |
| Resto del mundo | 231 | 45,9 % | 53,7 % | 51,5 % | 61,0 % | 44 (19,0 %) | 13 (5,6 %) |

### Por continente (primer juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Europa | 312 | 62,8 % | 67,9 % | 66,7 % | 74,7 % | 32 (10,3 %) | 10 (3,2 %) |
| América | 149 | 40,3 % | 45,0 % | 46,3 % | 50,3 % | 37 (24,8 %) | 8 (5,4 %) |
| Asia | 59 | 44,1 % | 52,5 % | 54,2 % | 62,7 % | 11 (18,6 %) | 5 (8,5 %) |
| África | 42 | 26,2 % | 40,5 % | 28,6 % | 52,4 % | 3 (7,1 %) | 2 (4,8 %) |
| Oceanía | 34 | 61,8 % | 64,7 % | 70,6 % | 70,6 % | 9 (26,5 %) | 3 (8,8 %) |

### Por país (primer juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España | 142 | 65,5 % | 66,9 % | 70,4 % | 73,9 % | 6 (4,2 %) | 4 (2,8 %) |
| Estados Unidos | 98 | 40,8 % | 43,9 % | 46,9 % | 50,0 % | 18 (18,4 %) | 5 (5,1 %) |
| Francia | 74 | 66,2 % | 75,7 % | 70,3 % | 82,4 % | 11 (14,9 %) | 1 (1,4 %) |
| Italia | 33 | 30,3 % | 39,4 % | 33,3 % | 48,5 % | 10 (30,3 %) | 3 (9,1 %) |
| Argentina | 29 | 20,7 % | 20,7 % | 31,0 % | 27,6 % | 19 (65,5 %) | 3 (10,3 %) |
| Australia | 28 | 71,4 % | 75,0 % | 75,0 % | 78,6 % | 5 (17,9 %) | 2 (7,1 %) |
| Japón | 18 | 22,2 % | 22,2 % | 22,2 % | 22,2 % | 6 (33,3 %) | 4 (22,2 %) |
| Reino Unido | 12 | 91,7 % | 91,7 % | 91,7 % | 91,7 % | 0 (0,0 %) | 0 (0,0 %) |
| Singapur | 12 | 41,7 % | 50,0 % | 66,7 % | 75,0 % | 1 (8,3 %) | 0 (0,0 %) |
| India | 10 | 70,0 % | 80,0 % | 70,0 % | 80,0 % | 1 (10,0 %) | 1 (10,0 %) |
| Nigeria | 10 | 10,0 % | 10,0 % | 10,0 % | 10,0 % | 1 (10,0 %) | 0 (0,0 %) |
| Sin país (coordenadas) | 10 | 60,0 % | 60,0 % | 60,0 % | 60,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Portugal | 9 | 44,4 % | 66,7 % | 55,6 % | 77,8 % | 3 (33,3 %) | 2 (22,2 %) |
| Otros 44 países, con menos de ocho casos cada uno | 121 | 52,9 % | 65,3 % | 57,9 % | 74,4 % | 11 (9,1 %) | 3 (2,5 %) |

### Por tipo (primer juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Restaurantes | 138 | 42,0 % | 46,4 % | 46,4 % | 52,2 % | 42 (30,4 %) | 11 (8,0 %) |
| Pueblos, cumbres y lagos | 104 | 56,7 % | 67,3 % | 63,5 % | 76,9 % | 14 (13,5 %) | 5 (4,8 %) |
| Comercios (censos) | 64 | 28,1 % | 31,2 % | 32,8 % | 34,4 % | 17 (26,6 %) | 5 (7,8 %) |
| Direcciones con portal | 55 | 80,0 % | 87,3 % | 81,8 % | 89,1 % | 1 (1,8 %) | 1 (1,8 %) |
| Patrimonio mundial | 40 | 60,0 % | 70,0 % | 67,5 % | 77,5 % | 7 (17,5 %) | 3 (7,5 %) |
| Estaciones | 36 | 72,2 % | 77,8 % | 77,8 % | 86,1 % | 4 (11,1 %) | 1 (2,8 %) |
| Monumentos | 28 | 39,3 % | 42,9 % | 53,6 % | 57,1 % | 2 (7,1 %) | 2 (7,1 %) |
| Salud | 26 | 15,4 % | 23,1 % | 15,4 % | 38,5 % | 1 (3,8 %) | 0 (0,0 %) |
| Aeropuertos | 24 | 87,5 % | 87,5 % | 91,7 % | 91,7 % | 2 (8,3 %) | 0 (0,0 %) |
| Municipios | 24 | 87,5 % | 95,8 % | 87,5 % | 95,8 % | 1 (4,2 %) | 0 (0,0 %) |
| Servicios | 24 | 58,3 % | 58,3 % | 62,5 % | 70,8 % | 0 (0,0 %) | 0 (0,0 %) |
| Alojamiento rural | 16 | 25,0 % | 25,0 % | 25,0 % | 25,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Mercados | 12 | 41,7 % | 50,0 % | 66,7 % | 75,0 % | 1 (8,3 %) | 0 (0,0 %) |
| Coordenadas | 10 | 60,0 % | 60,0 % | 60,0 % | 60,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Códigos postales | 5 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |

### Por forma de escribirlo (primer juego)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| normal | 370 | 55,1 % | 61,6 % | 60,0 % | 67,3 % | 63 (17,0 %) | 21 (5,7 %) |
| incompleto | 55 | 38,2 % | 45,5 % | 50,9 % | 58,2 % | 10 (18,2 %) | 1 (1,8 %) |
| frase | 54 | 40,7 % | 51,9 % | 48,1 % | 63,0 % | 10 (18,5 %) | 2 (3,7 %) |
| errata | 54 | 46,3 % | 50,0 % | 46,3 % | 53,7 % | 3 (5,6 %) | 0 (0,0 %) |
| sin tildes | 53 | 66,0 % | 64,2 % | 67,9 % | 71,7 % | 5 (9,4 %) | 3 (5,7 %) |
| otro idioma | 13 | 69,2 % | 69,2 % | 69,2 % | 76,9 % | 0 (0,0 %) | 0 (0,0 %) |
| abreviatura | 7 | 57,1 % | 57,1 % | 71,4 % | 71,4 % | 1 (14,3 %) | 1 (14,3 %) |

### Negocios que su registro da por cerrados (18; no cuentan en los cuadros de arriba)

| | RC3 | RC4 |
| --- | ---: | ---: |
| No sale | 13 | 13 |
| Sale marcado como cerrado | 0 | 0 |
| Sale como si siguiera abierto | 5 | 5 |

### Disponibilidad de los servicios

| Servicio | Peticiones | Sin respuesta o con error |
| --- | ---: | ---: |
| paquetes de lugares | 19679 | 6 (0,0 %) |
| www.cartociudad.es | 497 | 8 (1,6 %) |
| photon.komoot.io | 455 | 22 (4,8 %) |
| nominatim.openstreetmap.org | 411 | 0 (0,0 %) |
| es.wikipedia.org | 246 | 0 (0,0 %) |
| en.wikipedia.org | 210 | 0 (0,0 %) |
| recherche-entreprises.api.gouv.fr | 73 | 0 (0,0 %) |
| api.ratings.food.gov.uk | 65 | 0 (0,0 %) |
| data.geopf.fr | 18 | 0 (0,0 %) |
| fr.wikipedia.org | 16 | 0 (0,0 %) |
| geocoding.geo.census.gov | 14 | 0 (0,0 %) |
| ja.wikipedia.org | 12 | 0 (0,0 %) |
| it.wikipedia.org | 6 | 0 (0,0 %) |
| api.postcodes.io | 5 | 0 (0,0 %) |
| api.pdok.nl | 4 | 0 (0,0 %) |
| ws.geonorge.no | 3 | 0 (0,0 %) |
| sv.wikipedia.org | 1 | 0 (0,0 %) |
| tr.wikipedia.org | 1 | 0 (0,0 %) |
<!-- /precintado1 -->

## 4. Resultados con el banco de la RC3

La validación de este banco ya no es ciega. Se da entera para poder comparar con la cifra que publicó la RC3 (82,6 % a la primera, 86,2 % entre cinco y 25 falsos exactos).

Es la última pasada, con el buscador que se entrega y los datos publicados ese día. La anterior había perdido una búsqueda que antes acertaba, «M And P Peluqueros Madrid», y así
se vio que los cambios de un país tapaban a lo de al lado ([`pruebas.md`](pruebas-rc4.md#4-lo-que-han-encontrado)). Corregido, el resultado de las quinientas es el mismo que por la mañana.

<!-- banco -->
Pasada del 2026-12-29 a las 13:42 UTC, 500 casos, 236 países con paquete de lugares.

### Resultado

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Validación de la RC3 (ya vista: no es independiente) | 311 | 85,9 % | 91,6 % | 89,1 % | 93,6 % | 19 (6,1 %) | 4 (1,3 %) |
| Desarrollo | 189 | 88,9 % | 92,1 % | 91,0 % | 94,7 % | 8 (4,2 %) | 3 (1,6 %) |
| Total | 500 | 87,0 % | 91,8 % | 89,8 % | 94,0 % | 27 (5,4 %) | 7 (1,4 %) |

### Calidad y tiempos (validación de la RC3)

| | RC3 | RC4 |
| --- | ---: | ---: |
| El primero es el correcto | 267 (85,9 %) | 285 (91,6 %) |
| Está entre los cinco primeros | 277 (89,1 %) | 291 (93,6 %) |
| El buscador se presenta seguro del primero | 273 (87,8 %) | 226 (72,7 %) |
| Falsos exactos: seguro del primero, y no es ese | 19 (6,1 %) | 4 (1,3 %) |
| Cuando se presenta seguro, acierta | 93,0 % | 98,2 % |
| Con la vara de la RC3: primero correcto por su nombre principal | 260 (83,6 %) | 274 (88,1 %) |
| Con la vara de la RC3: falsos exactos | 24 (7,7 %) | 23 (7,4 %) |
| Mismo nombre en otro sitio, sin avisar de que está lejos | 9 (2,9 %) | 2 (0,6 %) |
| Sin ningún resultado | 15 (4,8 %) | 4 (1,3 %) |
| Tiempo hasta el primer resultado (mediana) | 0,20 s | 0,26 s |
| Tiempo hasta el resultado buscado (mediana) | 0,21 s | 0,27 s |
| Tiempo hasta el resultado buscado (percentil 90) | 0,69 s | 0,79 s |
| Tiempo total (mediana) | 0,65 s | 0,88 s |
| Tiempo total (percentil 90) | 1,91 s | 2,62 s |
| Peticiones por búsqueda (media) | 17,0 | 33,2 |
| Búsquedas con error o sin acabar en 25 s | 0 | 0 |

### Mercados principales y resto del mundo (validación de la RC3)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos | 255 | 88,6 % | 92,2 % | 91,8 % | 93,7 % | 14 (5,5 %) | 2 (0,8 %) |
| Resto del mundo | 56 | 73,2 % | 89,3 % | 76,8 % | 92,9 % | 5 (8,9 %) | 2 (3,6 %) |

### Por continente (validación de la RC3)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Europa | 255 | 89,4 % | 94,5 % | 91,4 % | 95,3 % | 10 (3,9 %) | 2 (0,8 %) |
| América | 36 | 72,2 % | 77,8 % | 83,3 % | 86,1 % | 6 (16,7 %) | 1 (2,8 %) |
| Asia | 12 | 75,0 % | 83,3 % | 75,0 % | 83,3 % | 2 (16,7 %) | 1 (8,3 %) |
| África | 7 | 57,1 % | 85,7 % | 57,1 % | 85,7 % | 0 (0,0 %) | 0 (0,0 %) |
| Oceanía | 1 | 0,0 % | 0,0 % | 100,0 % | 100,0 % | 1 (100,0 %) | 0 (0,0 %) |

### Por país (validación de la RC3)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España | 190 | 90,0 % | 93,7 % | 92,1 % | 94,2 % | 8 (4,2 %) | 2 (1,1 %) |
| Estados Unidos | 26 | 73,1 % | 73,1 % | 84,6 % | 84,6 % | 4 (15,4 %) | 0 (0,0 %) |
| Francia | 26 | 92,3 % | 96,2 % | 96,2 % | 96,2 % | 2 (7,7 %) | 0 (0,0 %) |
| Países Bajos | 10 | 90,0 % | 90,0 % | 90,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Reino Unido | 10 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Otros 35 países, con menos de ocho casos cada uno | 49 | 69,4 % | 89,8 % | 73,5 % | 91,8 % | 5 (10,2 %) | 2 (4,1 %) |

### Por tipo (validación de la RC3)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Comercios (censos) | 75 | 92,0 % | 92,0 % | 94,7 % | 93,3 % | 3 (4,0 %) | 1 (1,3 %) |
| Direcciones con portal | 43 | 93,0 % | 100,0 % | 100,0 % | 100,0 % | 2 (4,7 %) | 0 (0,0 %) |
| Patrimonio mundial | 41 | 68,3 % | 90,2 % | 68,3 % | 92,7 % | 2 (4,9 %) | 2 (4,9 %) |
| Estaciones | 35 | 91,4 % | 91,4 % | 91,4 % | 91,4 % | 3 (8,6 %) | 1 (2,9 %) |
| Restaurantes | 27 | 81,5 % | 88,9 % | 92,6 % | 96,3 % | 4 (14,8 %) | 0 (0,0 %) |
| Municipios | 20 | 90,0 % | 100,0 % | 90,0 % | 100,0 % | 1 (5,0 %) | 0 (0,0 %) |
| Aeropuertos | 15 | 80,0 % | 86,7 % | 93,3 % | 93,3 % | 3 (20,0 %) | 0 (0,0 %) |
| Monumentos | 9 | 77,8 % | 77,8 % | 77,8 % | 77,8 % | 1 (11,1 %) | 0 (0,0 %) |
| Polígonos industriales | 9 | 33,3 % | 33,3 % | 33,3 % | 44,4 % | 0 (0,0 %) | 0 (0,0 %) |
| Alojamientos | 9 | 88,9 % | 100,0 % | 88,9 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Códigos postales | 7 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Museos | 7 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Salud | 6 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Deporte | 5 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Bibliotecas | 3 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |

### Por forma de escribirlo (validación de la RC3)

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| normal | 199 | 87,9 % | 91,5 % | 91,0 % | 93,5 % | 12 (6,0 %) | 3 (1,5 %) |
| sin tildes | 29 | 96,6 % | 96,6 % | 96,6 % | 96,6 % | 1 (3,4 %) | 1 (3,4 %) |
| frase | 28 | 82,1 % | 89,3 % | 85,7 % | 92,9 % | 1 (3,6 %) | 0 (0,0 %) |
| incompleto | 26 | 73,1 % | 88,5 % | 76,9 % | 88,5 % | 3 (11,5 %) | 0 (0,0 %) |
| errata | 23 | 69,6 % | 91,3 % | 78,3 % | 95,7 % | 2 (8,7 %) | 0 (0,0 %) |
| abreviatura | 6 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |

### Según de dónde sale la verdad del caso

| | Casos | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Registros que Atajo no usa para sus datos | 185 | 81,6 % | 88,1 % | 83,8 % | 90,8 % | 12 (6,5 %) | 3 (1,6 %) |
| Registros que ya están en los paquetes | 126 | 92,1 % | 96,8 % | 96,8 % | 97,6 % | 7 (5,6 %) | 1 (0,8 %) |

### Disponibilidad de los servicios

| Servicio | Peticiones | Sin respuesta o con error |
| --- | ---: | ---: |
| paquetes de lugares | 15456 | 1 (0,0 %) |
| www.cartociudad.es | 560 | 0 (0,0 %) |
| nominatim.openstreetmap.org | 149 | 0 (0,0 %) |
| photon.komoot.io | 83 | 7 (8,4 %) |
| es.wikipedia.org | 81 | 0 (0,0 %) |
| en.wikipedia.org | 74 | 0 (0,0 %) |
| data.geopf.fr | 16 | 0 (0,0 %) |
| recherche-entreprises.api.gouv.fr | 15 | 0 (0,0 %) |
| api.pdok.nl | 12 | 0 (0,0 %) |
| api.ratings.food.gov.uk | 11 | 0 (0,0 %) |
| api.postcodes.io | 9 | 0 (0,0 %) |
| fr.wikipedia.org | 4 | 0 (0,0 %) |
| de.wikipedia.org | 1 | 0 (0,0 %) |
| cs.wikipedia.org | 1 | 0 (0,0 %) |
| pt.wikipedia.org | 1 | 0 (0,0 %) |
<!-- /banco -->

## 5. Lo que enseñó el primer juego

Al abrirlo se miraron, uno a uno, los casos en los que el sitio correcto no salía entre los cinco primeros o se daba por bueno otro.

| Causa | Ejemplo | Qué se hizo |
| --- | --- | --- |
| **El sitio no está en ningún dato abierto que Atajo use**: 160 de los 606, uno de cada cuatro | Restaurantes de Buenos Aires, Oita o San Francisco que solo constan en el registro de su ciudad | Nada que el buscador pueda arreglar. Hacen falta más fuentes |
| La verdad del caso venía mal escrita o a cientos de metros | «Centre de Sant├⌐», «9-VIVIENDAS…» | Se quita del segundo juego lo que es ilegible. Lo demás se queda como está |
| Ciudades por su nombre corriente | «hoteles en Talavera», «Castelló», «Jerez» | Se reconocen por la parte del nombre que usa la gente |
| Un sitio de aquí que se llama como una ciudad lejana | «estación Osorno» es la de Palencia, y no la de Chile | Si aquí hay uno que se llama justo así, va antes. «Osorno, Chile» sigue siendo allí |
| Se daba por bueno algo que solo se parece, o un único resultado muy lejos y poco conocido | «The Franklin», un restaurante, daba la ciudad de Franklin; «Hornby», una juguetería de Alcalá; un bar de Bristol, buscado desde Madrid | Se enseña diciendo por qué se duda, y no se abre solo |
| Nadie lleva esa palabra porque está mal escrita | «Aabntos», «New Orlens», «Sarmola» | Se mira donde puede estar bien escrita |
| Lo que es, en otro idioma | «Jezioro Jamno», «railway station…» | Montes, lagos, islas y estaciones, en las lenguas de Europa |
| Palabras juntas o separadas | «Annamalainagar» y «Annamalai Nagar», «burgerking» | Son las mismas |
| Los signos de otras lenguas | «Vășad», en Rumanía, daba un Vasad de la India | Si se escriben, cuentan; en lo de aquí no, porque a muchas fichas les faltan las tildes |
| Coordenadas con letras o en grados, minutos y segundos | «40.41N 3.70W» | Se leen |

**Ninguna regla nombra un caso.** Los ejemplos salen de las pruebas, y las reglas se midieron además con el banco de la RC3 para no estropear lo que ya iba bien.
Después de corregirlas, y con las mismas respuestas grabadas, el primer juego pasa de 58,4 a 62,5 % a la primera, de 65,3 a 68,2 % entre cinco y de 28 a 12 falsos
exactos. Entre los 311 casos cuyo sitio sí está en los datos acierta 85 de cada 100 a la primera y 91 entre los cinco primeros. **Esa cifra no es una validación**: se corrigió
mirándolo. La que vale es la del segundo.

## 6. Según la conexión

Las 500 búsquedas conocidas, con los mismos paquetes para las dos versiones:

| | RC3 primero | RC4 primero | RC3 entre 5 | RC4 entre 5 | RC3 falsos exactos | RC4 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Con todos los servicios | 87,0 % | **91,8 %** | 89,8 % | **94,0 %** | 27 (5,4 %) | **7 (1,4 %)** |
| Con todos los servicios de fuera caídos | 74,6 % | **79,0 %** | 78,0 % | **82,8 %** | 24 (4,8 %) | **6 (1,2 %)** |
| Sin conexión, con los lugares descargados | 66,8 % | **77,4 %** | 70,0 % | **81,2 %** | 23 (4,6 %) | **7 (1,4 %)** |

**Si se caen todos los servicios de terceros, el buscador sigue**: pierde sobre todo direcciones con portal, que salen de los callejeros oficiales. Sin conexión la aplicación
las busca en la zona de mapa descargada, y este banco no la incluye: ahí la cifra de verdad es algo mejor que la de la tabla. Se han usado las conocidas, y no las precintadas,
porque se comparan condiciones, no aciertos.

## 7. Tipos de sitio desde el buscador

Escribir «veterinarios» y pulsar Buscar abre el mapa y la lista. No hay que elegir ninguna sugerencia.

| Se escribe | Qué hace |
| --- | --- |
| «Veterinarios», «farmacias», «parkings» | Todo el municipio donde estás, de cerca a lejos. Lo de los pueblos de al lado, detrás y con su nombre |
| «Farmacias abiertas ahora» | Quita lo que se sabe cerrado y pone aparte lo que no dice su horario |
| «Restaurantes italianos en León» | El tipo, la cocina y el municipio, esté donde esté quien busca |
| «Parkings en Madrid» | Madrid entero, con los marcadores agrupados donde hay muchos |
| «Gasolineras baratas» | Por precio en España, que tiene precios oficiales. En otro país lo dice y ordena por cercanía |
| «Cargadores eléctricos en Francia» | El país entero no cabe en una lista: enseña los más cercanos y sigue por páginas |
| «Calle Mayor 5» | Una dirección |
| «Farmacia Pérez» | Un sitio concreto |

- **El buscador y el menú de categorías son el mismo motor** ([`nearby.ts`](../../web/src/state/nearby.ts)): mismos sitios, mismo orden.
- **El mapa y la lista van a la vez.** Lo que se toca en uno se marca en el otro. Desde cualquiera se abre la ficha, se va o se añade como parada.
- **El mapa se mueve lo justo** para que se vean los resultados, y al desplazarlo aparece «Buscar aquí».
- **Llegan por partes**: primero lo cercano, en cuanto se lee, y después el resto del municipio.
- **La distancia es en línea recta y la lista lo dice.** Con una ruta puesta se usan los kilómetros que faltan por carretera.
- **Sin conexión** busca igual en lo descargado. Si no hay nada descargado, lo dice en vez de enseñar una lista vacía.

Pruebas propias: [`ask.test.ts`](../../web/test/unit/ask.test.ts), [`municipios.test.ts`](../../web/test/unit/municipios.test.ts) y los recorridos de «categorías» y «veterinarios» en
[`flows.mjs`](../../web/test/e2e/flows.mjs).

## 8. Resultados de otros países

Cada paquete es de un país. Abrirlos todos para buscar «Lion Crep» sería imposible, así que un índice de 65 MB, que se lee por trozos de unos kB, dice en qué países hay algo con
esas palabras. Después se abren solo los dos o tres que quedan ([`worldwords.ts`](../../web/src/atlas/worldwords.ts)).

Se enseñan **agrupados por país**: primero el de aquí, después cada uno de los demás. Un país sin resultados no sale. Si se escribe un país o una ciudad, manda lo escrito.

## 9. Sitios que no constan

Si nada encaja, se pregunta a fuentes que lo permiten sin cuenta, sin coste y con licencia para guardarlo ([`discover.ts`](../../web/src/search/discover.ts)): Wikipedia, el registro de
establecimientos de Francia y el de higiene alimentaria del Reino Unido.

**Llamarse igual no basta.** Hace falta un punto, que esté en el país y en la población que tocan, y que lo diga un registro oficial o lo confirme otra fuente.

- Lo comprobado se guarda en el teléfono con su origen, licencia, fecha y confianza. La próxima vez sale al momento, también sin conexión. Se ve y se borra en **Ajustes › General ›
  Encontrados al buscar**.
- Lo dudoso va a una cola, se dice que está por confirmar y se vuelve a mirar pasado un tiempo.
- **Nada pasa solo a los datos de todos.** Para eso está la actualización periódica, con sus comprobaciones ([`live-places.md`](../live-places.md)).

Google Search y Google Places no se usan: no permiten el uso automatizado sin contrato, o cuestan dinero, o no dejan guardar lo que devuelven.

## 10. Cómo decide

**Que coincida el nombre no es que coincida el sitio.** El buscador responde a tres preguntas por separado:

1. *¿Se llama así?* Palabra por palabra, con erratas, siglas, abreviaturas, plurales, otros nombres del mismo sitio y el sonido.
2. *¿Está donde se ha dicho?* La población se reconoce sin red entre 47.000, cada una con su alcance. «Santa María», «Toledo» o «Salamanca» pueden ser parte del nombre, y se prueban
   las dos lecturas.
3. *¿Hay alguna duda?* Otro sitio igual cerca, una palabra que cambia lo que es («Mezquita **Bar**»), un nombre que no dice nada por sí solo.

Solo se presenta como exacto lo que pasa las tres. Si no, sale igual, pero sin abrirse solo y con la razón: «hay varios que se llaman así», «lo más parecido», «ese número no consta»
o «en otro sitio».

**Un tipo de sitio se puede pedir en la lengua de allí.** «Apotheke» en Berlín, «farmàcies a prop» en Barcelona, «jatetxea» en Bilbao ([`abroad.ts`](https://github.com/TsCesar/Atajo/blob/a8345ed/web/src/search/abroad.ts)).

**Y el nombre, con las letras de allí.** «Μυκήνες», «Mykines» y «Micenas» llevan al mismo sitio. El griego y el cirílico se pasan a nuestras letras; el resto se compara tal cual,
sin perdonar erratas. Medido en la RC3 con 300 nombres al azar de cada paquete, escritos con sus letras y buscados sin red desde 3 km ([`alfabetos.ts`](../../tools/search-bench/alfabetos.ts)):

| Paquete | Sale el primero | Entre los cinco primeros | No sale |
| --- | ---: | ---: | ---: |
| Grecia | 252 | 288 | 0 |
| Bulgaria | 273 | 293 | 0 |
| Ucrania | 253 | 279 | 1 |
| Israel | 285 | 298 | 0 |
| Egipto | 283 | 294 | 0 |
| Corea del Sur | 290 | 295 | 0 |
| Tailandia | 273 | 292 | 0 |
| Japón | 266 | 283 | 0 |

Mide que el buscador sabe leer esas letras, no la cobertura: los nombres salen del propio paquete.

| Pieza | Qué hace |
| --- | --- |
| `search/search.worker.ts`, `remote.ts` | El buscador en su propio hilo: escribir no para la pantalla |
| `search/intent.ts`, `words.ts`, `catalog.ts` | Entiende tipos de sitio, cocinas, marcas, horarios, precios y lugares |
| `search/gazetteer.ts`, `regions.ts` | Reconoce poblaciones, provincias y países sin red |
| `search/text.ts` | Normaliza, compara palabras y mide erratas |
| `search/engine.ts` | Pregunta, une repetidos, ordena y decide si está seguro |
| `search/groups.ts` | Agrupa por países |
| `search/discover.ts` | Busca lo que no consta y lo comprueba |
| `search/official.ts` | Direcciones oficiales de España, Francia, Países Bajos, Suiza, Noruega y Estados Unidos |
| `atlas/` | Lee los paquetes de lugares y el índice de palabras |

## 11. Los casos de los encargos

| Se escribe | Qué pasa |
| --- | --- |
| **Mezquita de Córdoba** | La Mezquita-Catedral de Córdoba, la primera, desde León y desde Madrid. «La Mezquita», el bar de Madrid, no sale como exacto |
| **Karting GP de León** | «Karting Gp León (Villaturiel)», del callejero oficial del IGN. Los demás kartings de la zona, aparte y con su distancia |
| **Karting León** | Los kartings de la zona de León, por cercanía. No se da ninguno por exacto |
| **Sagrada Familia**, **Sagrada Famila** | La basílica de Barcelona, con la errata y sin ella |
| **Burger King Astorga** | Ninguna fuente tiene uno en Astorga. Salen los de León como parecidos y a su distancia |
| **Lion Crep** | Lo que se llama así en cada país, agrupado por países |

Sale de los datos y de las reglas: ninguno está escrito a mano.

## 12. Lo que sigue fallando

Después de medir se ha abierto también el segundo juego, para contar en qué falla. **Con él no se ha cambiado nada del buscador.** De los 195 casos en los que el
primero no es el bueno:

| Qué pasa | Casos | Por ejemplo |
| --- | ---: | --- |
| El sitio no está en los datos | 141 | «Kimurgoi Dispensary» (Kenia), «Meauxbar» (Nueva Orleans), «788 Foodbar» (Buenos Aires), «Taqueria El Farolito No. 9» (San Francisco) |
| Está entre los cinco primeros, con otro delante | 23 | «Coromandel» y «Diamond Harbour», de Nueva Zelanda, dan antes los de Brasil y la India. «Mayflower» y «Thali», otro restaurante que se llama igual. «Plaza de Patraix», la del Ayuntamiento |
| Está y no sale entre los cinco | 26 | A medio escribir: «Arbil airp», «Monumentos históricos de Mtsk». Cortos y con errata: «Élller», «L'AADDA». Accidentes geográficos pequeños: «Lac d'Izabit», «Cerro Cabrería», «Urquhart Islet» |
| Es una dirección | 5 | Las de Milán con el nombre de pila detrás («V. Cabella Bartolomeo 6») llevan a la misma calle de un pueblo vecino |

**Los 19 falsos exactos.** En ocho el nombre es el mismo, letra por letra, y lo que no coincide es el sitio: el registro y los datos lo ponen en calles distintas, o es otro
local de la misma cadena («Scott Richards Contemporary Art», «からあげ屋てるちゃん», «Oli & Levi»). No se sabe cuál de los dos está al día y cuentan como fallo. En los demás, el
buscador se equivoca: «Buteza Health Centre III» da el centro II, «Big Ben», un restaurante, da una joyería, y «Maison De Van», el Centro Pompidou.

**Los registros de los que salen las pruebas ya están en los datos.** Con la medida cerrada, los que dejan reutilizar lo suyo se han incorporado a los paquetes de lugares: las
terrazas de París, los locales de Milán, San Francisco, Austin, Boston, Melbourne y Buenos Aires, el turismo de València, los centros de comida de Singapur, los permisos de
alimentación de Japón y los centros de salud de África. **Desde ese momento los dos juegos ya no miden nada**, porque la respuesta está dentro. No se han vuelto a pasar para dar una cifra
mejor. Se han quedado fuera Nueva Orleans, que no dice con qué licencia publica, y Recife y Ámsterdam, cuyos servidores no contestaron.

## 13. Coste y disponibilidad

El buscador no usa ningún servicio de pago: **0 €** por búsqueda, y ninguna clave en el APK. Photon y Nominatim son servicios públicos de uso razonable; con muchos usuarios hay que tener
los propios ([`costes.md`](../costes.md)). Si un servicio deja de contestar, los demás siguen: los paquetes propios no dependen de ninguno.

## 14. Repetirlo

El banco se lanza al cambiar [`tools/search-bench/pasada.txt`](../../tools/search-bench/pasada.txt). Cada resultado queda en la rama `datos-lugares` (`banco-busqueda/`).

```bash
python3 tools/search-bench/informe.py <pasada.json> | python3 tools/informes/insertar.py docs/busqueda.md banco
python3 tools/search-bench/informe.py <pasada.json> --como 'segundo juego' | python3 tools/informes/insertar.py docs/busqueda.md precintado2
SEMILLA=<otra> python3 tools/search-bench/generar4.py <casos.json>     # un juego nuevo, con la misma receta
```

Para la versión siguiente hace falta un juego nuevo: en cuanto se miran los casos de uno para corregir, deja de servir como medida independiente.

# Calidad del buscador (Universal Search, RC3)

Qué encuentra Atajo, cuánto se equivoca y cómo se ha medido. El informe de la RC2 está en
[`historico/busqueda-rc2.md`](busqueda-rc2.md).

## 1. En una página

De 311 búsquedas reales que no se han mirado para ajustar nada, **la RC3 acierta a la primera el 82 % y tiene el sitio entre los
cinco primeros en el 86 %**. La RC2, en el mismo momento y contra los mismos servicios, el 43 % y el 47 %.

| 311 búsquedas de validación (24/12/2026, 16:20 a 18:18 UTC) | RC2 | RC3 |
| --- | ---: | ---: |
| El primero es el bueno | 43,1 % | **82,0 %** |
| Está entre los cinco primeros | 47,3 % | **85,9 %** |
| Falsos exactos | 26 | 26 |
| Sin ningún resultado | 121 | 17 |
| Primer resultado útil (mediana) | 1,56 s | **0,26 s** |
| Búsqueda entera (mediana) | 9,55 s | **1,09 s** |
| Búsquedas que no acaban en 25 s | 39 | 0 |

Con los datos y el buscador definitivos se repitió a las 23:22 UTC, solo la RC3: **82,6 % a la primera y 86,2 % entre cinco**, 25
falsos exactos, 15 sin resultado y 0,22 segundos hasta el primer resultado útil.

Cuatro cosas que hay que saber para leerlo bien:

1. **Photon, el buscador público, estaba caído**: a la RC2 le falló el 89 % de las peticiones. La RC2 dependía de él y la RC3 no,
   así que la distancia de ese día es mayor que la de un día bueno. Con Photon contestando a casi ocho de cada diez peticiones
   (la primera pasada), la RC2 acertaba a la primera el 56 %.
2. **Parte de los registros del banco alimenta ya los paquetes.** En los 185 casos de registros que Atajo no usa, la RC3 acierta a
   la primera el 77 % y la RC2, el 40 %. Esa es la cifra que vale para una ciudad cualquiera.
3. **Los falsos exactos no han bajado**: son 25 o 26, una de cada doce búsquedas. La RC2 da los mismos callándose en 121; la RC3
   contesta a casi todo. Es el fallo que más importa y el que queda por reducir.
4. Fuera de España, Francia, Reino Unido y Países Bajos se acierta menos: 62 % a la primera en Estados Unidos y 61 % en el resto.

## 2. Cómo se mide

500 búsquedas reales, nacionales e internacionales, contra los servicios de verdad y con los paquetes de lugares publicados
([`tools/search-bench/`](../../tools/search-bench/)). La RC2 y la RC3 responden a cada una en el mismo momento y desde la misma
máquina.

- **La verdad de cada caso la pone un registro oficial**: censos de locales de Madrid y Barcelona, estaciones de Renfe y SNCF,
  municipios del IGN, turismo de Euskadi, polígonos valencianos, Patrimonio Mundial, licencias de Chicago y Nueva York,
  direcciones de Francia y Países Bajos, códigos postales británicos… Cada caso lleva su punto y la distancia que se admite.
- **Dos conjuntos.** 189 casos de desarrollo, que se pueden mirar para corregir, y **311 de validación, que no se miran uno a
  uno**: solo se ven sus totales. Los resultados que valen son estos.
- **Uno de cada tres va mal escrito a propósito**: errata, sin tildes, incompleto, abreviado o dicho como una frase («llévame
  a…»).

| Medida | Qué cuenta |
| --- | --- |
| Primero, entre cinco | El sitio correcto sale el primero, o entre los cinco primeros |
| Falso exacto | El primero se presenta como bueno y no es el que se buscaba. Es el peor fallo: lleva a otro sitio |
| Ubicación incorrecta | Se llama igual, está en otro lugar y no se avisa |
| Primer resultado útil | Cuándo aparece el correcto, si aparece |

Desde el 24/12 cuatro de esos registros (los censos de Madrid y Barcelona, el turismo de Euskadi y OurAirports) alimentan también
los paquetes. Acertar ahí mide que la cadena entera funciona, no la cobertura frente a una fuente ajena. Por eso hay una tabla
que los separa: **la cifra independiente es la de los registros que Atajo no usa**.

## 3. Resultados

<!-- banco -->
Pasada del 2026-12-24 a las 18:18 UTC. Paquetes de lugares: DE 2026-12-24d, FR 2026-12-24d, ES 2026-12-24b, GB 2026-12-24d, IT 2026-12-24d, NL 2026-12-24d, PT 2026-12-24d, US 2026-12-24b.

### Resultado

| | Casos | RC2 primero | RC3 primero | RC2 entre 5 | RC3 entre 5 | RC2 falsos exactos | RC3 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Validación (independiente) | 311 | 43,1 % | 82,0 % | 47,3 % | 85,9 % | 26 | 26 |
| Desarrollo | 189 | 54,5 % | 86,2 % | 57,7 % | 88,9 % | 16 | 11 |
| Total | 500 | 47,4 % | 83,6 % | 51,2 % | 87,0 % | 42 | 37 |

### Calidad, tiempos y fallos

| Validación | RC2 | RC3 |
| --- | ---: | ---: |
| Falsos exactos: el primero se da por bueno y no lo es | 26 (8,4 %) | 26 (8,4 %) |
| Ubicación incorrecta: mismo nombre, otro sitio, sin avisar | 5 | 7 |
| Sin ningún resultado | 121 | 17 |
| Tiempo hasta el primer resultado (mediana) | 1,33 s | 0,26 s |
| Tiempo hasta el primer resultado útil (mediana) | 1,56 s | 0,26 s |
| Tiempo hasta el primer resultado útil (percentil 90) | 9,76 s | 0,85 s |
| Tiempo total (mediana) | 9,55 s | 1,09 s |
| Peticiones por búsqueda (media) | 74,3 | 45,6 |
| Búsquedas con error o sin acabar en 25 s | 39 | 0 |

### Por tipo (validación)

| | Casos | RC2 primero | RC3 primero | RC2 entre 5 | RC3 entre 5 | RC2 falsos exactos | RC3 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Comercios (censos) | 75 | 42,7 % | 92,0 % | 50,7 % | 94,7 % | 11 | 3 |
| Direcciones con portal | 43 | 65,1 % | 93,0 % | 67,4 % | 100,0 % | 1 | 2 |
| Patrimonio mundial | 41 | 4,9 % | 56,1 % | 4,9 % | 58,5 % | 1 | 6 |
| Estaciones | 35 | 60,0 % | 91,4 % | 71,4 % | 91,4 % | 7 | 3 |
| Restaurantes | 27 | 29,6 % | 74,1 % | 37,0 % | 81,5 % | 2 | 3 |
| Municipios | 20 | 85,0 % | 90,0 % | 85,0 % | 90,0 % | 0 | 1 |
| Aeropuertos | 15 | 0,0 % | 66,7 % | 0,0 % | 86,7 % | 1 | 5 |
| Monumentos | 9 | 44,4 % | 66,7 % | 44,4 % | 66,7 % | 1 | 2 |
| Polígonos industriales | 9 | 33,3 % | 33,3 % | 33,3 % | 33,3 % | 1 | 0 |
| Alojamientos | 9 | 55,6 % | 88,9 % | 55,6 % | 88,9 % | 0 | 0 |
| Códigos postales | 7 | 0,0 % | 100,0 % | 0,0 % | 100,0 % | 0 | 0 |
| Museos | 7 | 85,7 % | 100,0 % | 85,7 % | 100,0 % | 0 | 0 |
| Salud | 6 | 50,0 % | 83,3 % | 50,0 % | 83,3 % | 1 | 1 |
| Deporte | 5 | 60,0 % | 80,0 % | 60,0 % | 100,0 % | 0 | 0 |
| Bibliotecas | 3 | 66,7 % | 100,0 % | 66,7 % | 100,0 % | 0 | 0 |

### Según de dónde sale la verdad del caso (validación)

| | Casos | RC2 primero | RC3 primero | RC2 entre 5 | RC3 entre 5 | RC2 falsos exactos | RC3 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Registros que Atajo no usa para sus datos | 185 | 39,5 % | 76,2 % | 41,6 % | 78,9 % | 11 | 17 |
| Registros que ya están en los paquetes | 126 | 48,4 % | 90,5 % | 55,6 % | 96,0 % | 15 | 9 |

### Por país (validación)

| | Casos | RC2 primero | RC3 primero | RC2 entre 5 | RC3 entre 5 | RC2 falsos exactos | RC3 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España | 190 | 60,0 % | 88,4 % | 65,8 % | 91,1 % | 20 | 10 |
| Francia | 26 | 57,7 % | 92,3 % | 61,5 % | 96,2 % | 3 | 2 |
| Estados Unidos | 26 | 15,4 % | 61,5 % | 15,4 % | 69,2 % | 0 | 4 |
| Reino Unido | 10 | 0,0 % | 100,0 % | 10,0 % | 100,0 % | 1 | 0 |
| Países Bajos | 10 | 0,0 % | 90,0 % | 0,0 % | 90,0 % | 0 | 0 |
| Otros países | 49 | 2,0 % | 57,1 % | 2,0 % | 65,3 % | 2 | 10 |

### Por forma de escribirlo (validación)

| | Casos | RC2 primero | RC3 primero | RC2 entre 5 | RC3 entre 5 | RC2 falsos exactos | RC3 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| normal | 199 | 44,2 % | 84,4 % | 49,2 % | 87,9 % | 16 | 16 |
| sin tildes | 29 | 51,7 % | 86,2 % | 51,7 % | 89,7 % | 2 | 3 |
| frase | 28 | 35,7 % | 78,6 % | 39,3 % | 82,1 % | 1 | 1 |
| incompleto | 26 | 34,6 % | 73,1 % | 38,5 % | 76,9 % | 3 | 3 |
| errata | 23 | 26,1 % | 65,2 % | 30,4 % | 73,9 % | 4 | 3 |
| abreviatura | 6 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 | 0 |

### Disponibilidad de los servicios

| Servicio | Peticiones | Sin respuesta o con error |
| --- | ---: | ---: |
| paquetes de lugares | 23700 | 23 (0,1 %) |
| www.cartociudad.es | 600 | 0 (0,0 %) |
| nominatim.openstreetmap.org | 176 | 0 (0,0 %) |
| photon.komoot.io | 69 | 5 (7,2 %) |
| data.geopf.fr | 16 | 0 (0,0 %) |
| api.pdok.nl | 12 | 0 (0,0 %) |
| api.postcodes.io | 9 | 0 (0,0 %) |
| overpass-api.de | 1 | 0 (0,0 %) |
<!-- /banco -->

### Contra la primera medida

La primera pasada (23/12, 19:23 UTC) se hizo antes de ajustar nada con el banco. Sirve para ver qué ha aportado el trabajo de
la RC3 y cuánto se debe solo a los datos.

| Validación (311) | 1.ª, 23/12 19:23 UTC | 2.ª, 24/12 15:58 | 3.ª, 24/12 18:18 | 4.ª, 24/12 23:33 |
| --- | ---: | ---: | ---: | ---: |
| Photon sin contestar (a la RC2) | 22 % | 97 % | 89 % | — |
| **RC2**: primero · entre cinco | 56,3 % · 63,0 % | 43,4 % · 47,6 % | 43,1 % · 47,3 % | no se midió |
| **RC3**: primero · entre cinco | 61,1 % · 68,2 % | 79,7 % · 83,6 % | 82,0 % · 85,9 % | **82,6 % · 86,2 %** |
| RC2: falsos exactos · sin resultado | 48 · 48 | 26 · 117 | 26 · 121 | — |
| RC3: falsos exactos · sin resultado | 49 · 36 | 29 · 25 | 26 · 17 | **25 · 15** |
| RC2: primer resultado útil · total | 1,11 s · 3,56 s | 2,85 s · 9,73 s | 1,56 s · 9,55 s | — |
| RC3: primer resultado útil · total | 0,28 s · 1,48 s | 0,27 s · 7,23 s | 0,26 s · 1,09 s | **0,22 s · 1,01 s** |

- **De la 1.ª a la 2.ª**: registros oficiales y municipios bien puestos en los paquetes, repetidos y cierres, y las reglas del
  buscador ajustadas con los casos de desarrollo.
- **De la 2.ª a la 3.ª**: dejar de esperar a Photon (la búsqueda entera baja de 7,2 a 1,1 segundos) y las reglas de «Edgware
  station», nombres repetidos y otros nombres.
- **De la 3.ª a la 4.ª**: los paquetes definitivos (nombres de municipio legibles, población y ayuntamiento juntos, la fama en el
  lugar y no en el negocio de al lado) y el nomenclátor corregido. Después de la 4.ª solo ha cambiado cómo se clasifican unos
  negocios (qué es una farmacia); repetido el banco sin red con el código final, da lo mismo caso a caso en los totales.

## 4. «El buscador de sitios no responde»

**Causa.** Abrir «Farmacias» o una ficha dependía de los servidores públicos de Overpass. Con uno saturado, el otro recibía la
misma consulta pesada y también caducaba. Cambiar el aviso no habría arreglado nada.

**Corrección.**

1. Los sitios se leen de **paquetes propios por país**, publicados y repartidos en trozos. La app pide solo las celdas del mapa y
   los trozos del índice de nombres que necesita, y los guarda.
2. Los demás servicios (Photon, Nominatim, direcciones oficiales) contestan **a la vez y sin hacer esperar**. Si uno falla, no se
   nota: lo que ya había sigue en pantalla. A Photon se le esperan 2,5 segundos cuando los demás ya han contestado, porque 95 de
   cada 100 respuestas suyas llegan antes; si falla tres veces seguidas, descansa un minuto y se tira de otro.
3. Overpass queda para los países sin paquete.
4. Cada búsqueda nueva cancela la anterior, y una respuesta que llega tarde no pisa a la actual.
5. «No hay resultados» y «no se ha podido buscar» son mensajes distintos. El segundo ofrece reintentar.

En la tercera pasada, los paquetes contestaron a 23.677 de 23.700 peticiones; en la cuarta, a las 23.840. La app compilada se ha probado además contra los
servicios de verdad ([`tools/sondas/capturas.sh`](../../tools/sondas/capturas.sh)): con los dos servidores de Overpass fallando,
ninguna pantalla se ha quedado sin contestar.

## 5. Los casos del encargo

| Se escribe | Qué pasa ahora |
| --- | --- |
| **Mezquita de Córdoba** | La Mezquita-Catedral de Córdoba, la primera, desde León y desde Madrid. «La Mezquita», el bar de Madrid, no sale como exacto |
| **Karting GP de León** | «Karting Gp León (Villaturiel)», del callejero oficial del IGN, a 0,4 km de Valdesogo de Arriba. Los demás kartings de la zona, aparte, en «Otros resultados parecidos», con su distancia. Sin internet, con el paquete de España, sale el de Villaturiel, a 3,9 km de ese punto |
| **Karting León** | Los kartings de la zona de León, por cercanía. No se da ninguno por exacto si el nombre no lo dice |
| **Sagrada Familia**, **Sagrada Famila** | La basílica de Barcelona, con la errata y sin ella |
| **Burger King Astorga** | Ninguna fuente tiene un Burger King en Astorga. Salen los de León como parecidos y a su distancia: no se presenta ninguno como si estuviera en Astorga |
| Nombres repetidos | Con la población escrita manda la población. Sin ella, lo más conocido y lo más cercano, y cada resultado dice dónde está |

Nada de esto se ha escrito a mano: sale de los datos y de las reglas. Falta comprobar en Valdesogo que el punto del IGN es la
entrada del circuito ([protocolo](../protocolo-dispositivos.md)).

## 6. Cómo decide

**Que coincida el nombre no es que coincida el sitio.** El buscador responde a dos preguntas por separado:

1. *¿Se llama así?* Palabra por palabra, con erratas, siglas, abreviaturas, plurales, otros nombres del mismo sitio y el sonido.
2. *¿Está donde se ha dicho?* La población se reconoce sin red entre 47.000, cada una con su alcance (un pueblo, 5 km; Madrid, 16;
   Londres, 27). «Santa María», «Toledo» o «Salamanca» pueden ser parte del nombre, y se prueban las dos lecturas.

Solo lo que cumple las dos se presenta como resultado directo. Lo que se llama igual y está lejos de la población escrita va
detrás y dice a cuánto queda.

«Edgware station» es la estación que se llama Edgware, no «Edgware Road Station»; «Deutsche Bank, S.A» es Deutsche Bank. Si un
sitio sale por otro de sus nombres, se dice cuál («también “Mezquita-Córdoba”»): si no, no se entendería qué hace ahí.

**Un tipo de sitio se puede pedir en la lengua de allí.** Quien está en Berlín escribe «Apotheke», que es lo que pone en el letrero;
quien está en Barcelona, «farmàcies a prop», y en Bilbao, «jatetxea». Son 34 tipos con sus palabras en inglés, francés, alemán,
italiano, portugués, catalán, gallego, euskera y las principales de otros idiomas y alfabetos (`search/abroad.ts`). Solo cuenta si es
lo único escrito, o si detrás va «cerca» o «en tal sitio»: «Apotheke am Markt» es un nombre. «Farmacias León» es la lista de León
aunque falte «en»; «Farmacia León» puede ser un nombre, y se busca como tal.

**Y el nombre, con las letras de allí.** «Μυκήνες», «Mykines» y «Micenas» llevan al mismo sitio, igual que «Łódź» y «Lodz». El griego
y el cirílico se pasan a nuestras letras; el resto de escrituras se compara tal cual, sin perdonar erratas. Con 300 nombres al azar de cada paquete, escritos con sus letras y
buscados sin red desde 3 km ([`alfabetos.ts`](../../tools/search-bench/alfabetos.ts)):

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

Mide que el buscador sabe leer esas letras, no la cobertura: los nombres salen del propio paquete. Lo que no sale el primero suele quedar
detrás de otro sitio que se llama igual: una cadena, otra iglesia de la misma advocación.

| Pieza | Qué hace |
| --- | --- |
| `search/text.ts` | Normaliza, compara palabras y mide erratas |
| `search/intent.ts` | Entiende órdenes, tipos de sitio, marcas, cocinas y ámbitos |
| `search/abroad.ts` | Los tipos de sitio en otros idiomas |
| `search/gazetteer.ts` | Reconoce poblaciones y países sin red |
| `search/engine.ts` | Pregunta, une repetidos y ordena |
| `search/official.ts` | Direcciones oficiales de España, Francia, Países Bajos, Suiza, Noruega y Estados Unidos |
| `atlas/` | Lee los paquetes de lugares |

## 7. Coste y disponibilidad

El buscador no usa ningún servicio de pago: **0 €** por búsqueda, y ninguna clave en el APK. Photon y Nominatim son servicios
públicos de uso razonable; con muchos usuarios hay que tener los propios ([`costes.md`](../costes.md)). Google Places, TomTom,
Foursquare, Geoapify y Pelias están estudiados con sus precios y no se usan: necesitan contrato o cuenta.

## 8. Lo que sigue fallando

Por tipo, de más a menos flojo. Las causas salen de los casos de desarrollo, que sí se pueden mirar.

| Qué | Entre cinco | Por qué |
| --- | ---: | --- |
| **Polígonos industriales** | 33 % | El registro los llama por su nombre urbanístico («Sector 1 y Ctra. Circunvalación»), que no está en ningún mapa |
| **Patrimonio mundial** de otros países | 61 % | Nombres oficiales largos en español que nadie usa allí, y parques enormes: «Parque Nacional de Yellowstone» sale bien, pero a 26 km del punto de la UNESCO, y cuenta como fallo |
| **Monumentos** de Madrid | 67 % | «Viviendas para el marqués de…» es como los llama el catálogo, no la gente |
| **Restaurantes** | 82 % | Los pequeños de Estados Unidos, sin presencia en datos abiertos |
| **Con errata** | 74 % | Una errata en un nombre propio corto cambia la palabra entera |

De los 12 falsos exactos de desarrollo, seis son el sitio que se pedía, con el punto de referencia en otra parte del mismo parque o
con otro nombre; dos, otra sucursal o un negocio que se llama igual; y cuatro, un error de verdad. Los 25 de validación no se han
abierto, y así debe ser para que la siguiente medida valga.

Lo que más ayudaría: más censos municipales abiertos, el registro francés de establecimientos y un servidor de búsqueda propio
([`hoja-de-ruta.md`](../hoja-de-ruta.md)).

## 9. Repetirlo

El banco se lanza al cambiar [`tools/search-bench/pasada.txt`](../../tools/search-bench/pasada.txt) y tarda algo más de dos horas (diez minutos si
solo se mide la RC3).
Cada resultado, caso a caso, queda en la rama `datos-lugares` (`banco-busqueda/`).

```bash
python3 tools/search-bench/informe.py <pasada.json> | python3 tools/informes/insertar.py docs/busqueda.md banco
```

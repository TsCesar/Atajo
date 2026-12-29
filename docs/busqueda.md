# Calidad del buscador (Universal Search, RC4)

Qué encuentra Atajo, cuánto se equivoca, cómo se ha medido y qué sigue fallando. El informe de la RC3 está en
[`historico/busqueda-rc3.md`](historico/busqueda-rc3.md).

## 1. En una página

⟦sellado-resumen⟧

| Objetivo del encargo | Resultado con búsquedas nuevas | |
| --- | ---: | --- |
| Mercados principales: el primero es el bueno, 90 % o más (se aspira al 95 %) | ⟦obj1⟧ | ⟦obj1c⟧ |
| Mercados principales: entre los cinco primeros, 95 % o más | ⟦obj2⟧ | ⟦obj2c⟧ |
| Falsos exactos por debajo del 1 % | ⟦obj3⟧ | ⟦obj3c⟧ |
| Mejorar con claridad fuera de esos países | ⟦obj4⟧ | ⟦obj4c⟧ |
| Respuesta rápida | ⟦obj5⟧ | ⟦obj5c⟧ |

⟦objetivos-causas⟧

Los mercados principales son España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos.

## 2. Cómo se mide

Búsquedas reales contra los servicios de verdad y con los paquetes de lugares publicados ([`tools/search-bench/`](../tools/search-bench/)). La RC3 y la RC4 responden a
cada una en el mismo momento, desde la misma máquina y con las mismas respuestas de los servicios.

**Dos juegos.**

| | Juego precintado | Banco de la RC3 |
| --- | --- | --- |
| Búsquedas | ⟦nsellado⟧, en ⟦psellado⟧ países | 500: 311 de validación y 189 de desarrollo |
| Quién lo ha visto | **Nadie.** Ni los casos ni los resultados uno a uno: solo los totales. Se pasó una sola vez, con todo terminado | Se ha usado para ajustar la RC4 |
| De dónde sale la verdad | Registros oficiales que Atajo **no usa** para hacer sus datos | Registros oficiales; cuatro de ellos ya están en los paquetes |
| Para qué sirve | Saber cuánto acierta con búsquedas nuevas. **Es la cifra que vale** | Comparar con lo que se publicó en la RC3 |

El juego precintado sale de turismo de València, comercios y entidades de Cataluña, terrazas de París, comercios de Milán, farmacias y restaurantes de ciudades alemanas,
licencias de ciudades británicas, San Francisco, Nueva Orleans, Austin y Boston, hostelería de Ámsterdam, Buenos Aires, Recife, Melbourne, Singapur, Japón y Ciudad del
Cabo, centros de salud de África, GeoNames, UNESCO y aeropuertos ([`generar4.py`](../tools/search-bench/generar4.py)). Son fuentes que no están en los paquetes, elegidas antes
de empezar a ajustar. La semilla es fija y no se quitó ningún caso por salir mal. Uno de cada tres lleva una errata, va sin tildes, a medio escribir, como frase, abreviado o
en otro idioma.

| Medida | Qué cuenta |
| --- | --- |
| Primero, entre cinco | El sitio correcto sale el primero, o entre los cinco primeros |
| Falso exacto | El buscador **se presenta seguro** del primero y no es ese. Es el peor fallo: lleva a otro sitio |
| Con la vara de la RC3 | La RC3 no decía si estaba segura: todo lo que encajaba se presentaba igual. Para comparar, las dos se miden también con aquella regla |
| Primer resultado útil | Cuándo aparece el correcto, si aparece |

**Ningún caso se ha añadido a los datos ni al código para hacerlo pasar.** Los paquetes de lugares se rehicieron antes de la medida final con reglas generales, y se
publican igual para todos.

## 3. Resultados con búsquedas nuevas (juego precintado)

<!-- precintado -->
<!-- /precintado -->

## 4. Resultados con el banco de la RC3

La validación de este banco ya no es ciega. Se da entera para poder comparar con la cifra que publicó la RC3 (82,6 % a la primera, 86,2 % entre cinco y 25 falsos exactos).

<!-- banco -->
<!-- /banco -->

## 5. Según la conexión

⟦red⟧

## 6. Tipos de sitio desde el buscador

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

- **El buscador y el menú de categorías son el mismo motor** ([`nearby.ts`](../web/src/state/nearby.ts)): mismos sitios, mismo orden.
- **El mapa y la lista van a la vez.** Lo que se toca en uno se marca en el otro. Desde cualquiera se abre la ficha, se va o se añade como parada.
- **El mapa se mueve lo justo** para que se vean los resultados, y al desplazarlo aparece «Buscar aquí».
- **Llegan por partes**: primero lo cercano, en cuanto se lee, y después el resto del municipio.
- **La distancia es en línea recta y la lista lo dice.** Con una ruta puesta se usan los kilómetros que faltan por carretera.
- **Sin conexión** busca igual en lo descargado. Si no hay nada descargado, lo dice en vez de enseñar una lista vacía.

Pruebas propias: [`ask.test.ts`](../web/test/unit/ask.test.ts), [`municipios.test.ts`](../web/test/unit/municipios.test.ts) y los recorridos de «categorías» y «veterinarios» en
[`flows.mjs`](../web/test/e2e/flows.mjs).

## 7. Resultados de otros países

Cada paquete es de un país. Abrirlos todos para buscar «Lion Crep» sería imposible, así que un índice de 62 MB, que se lee por trozos de unos kB, dice en qué países hay algo con
esas palabras. Después se abren solo los dos o tres que quedan ([`worldwords.ts`](../web/src/atlas/worldwords.ts)).

Se enseñan **agrupados por país**: primero el de aquí, después cada uno de los demás. Un país sin resultados no sale. Si se escribe un país o una ciudad, manda lo escrito.

## 8. Sitios que no constan

Si nada encaja, se pregunta a fuentes que lo permiten sin cuenta, sin coste y con licencia para guardarlo ([`discover.ts`](../web/src/search/discover.ts)): Wikipedia, el registro de
establecimientos de Francia y el de higiene alimentaria del Reino Unido.

**Llamarse igual no basta.** Hace falta un punto, que esté en el país y en la población que tocan, y que lo diga un registro oficial o lo confirme otra fuente.

- Lo comprobado se guarda en el teléfono con su origen, licencia, fecha y confianza. La próxima vez sale al momento, también sin conexión. Se ve y se borra en **Ajustes › General ›
  Encontrados al buscar**.
- Lo dudoso va a una cola, se dice que está por confirmar y se vuelve a mirar pasado un tiempo.
- **Nada pasa solo a los datos de todos.** Para eso está la actualización periódica, con sus comprobaciones ([`live-places.md`](live-places.md)).

Google Search y Google Places no se usan: no permiten el uso automatizado sin contrato, o cuestan dinero, o no dejan guardar lo que devuelven.

## 9. Cómo decide

**Que coincida el nombre no es que coincida el sitio.** El buscador responde a tres preguntas por separado:

1. *¿Se llama así?* Palabra por palabra, con erratas, siglas, abreviaturas, plurales, otros nombres del mismo sitio y el sonido.
2. *¿Está donde se ha dicho?* La población se reconoce sin red entre 47.000, cada una con su alcance. «Santa María», «Toledo» o «Salamanca» pueden ser parte del nombre, y se prueban
   las dos lecturas.
3. *¿Hay alguna duda?* Otro sitio igual cerca, una palabra que cambia lo que es («Mezquita **Bar**»), un nombre que no dice nada por sí solo.

Solo se presenta como exacto lo que pasa las tres. Si no, sale igual, pero sin abrirse solo y con la razón: «hay varios que se llaman así», «lo más parecido», «ese número no consta»
o «en otro sitio».

**Un tipo de sitio se puede pedir en la lengua de allí.** «Apotheke» en Berlín, «farmàcies a prop» en Barcelona, «jatetxea» en Bilbao ([`abroad.ts`](../web/src/search/abroad.ts)).

**Y el nombre, con las letras de allí.** «Μυκήνες», «Mykines» y «Micenas» llevan al mismo sitio. El griego y el cirílico se pasan a nuestras letras; el resto se compara tal cual,
sin perdonar erratas. Medido en la RC3 con 300 nombres al azar de cada paquete, escritos con sus letras y buscados sin red desde 3 km ([`alfabetos.ts`](../tools/search-bench/alfabetos.ts)):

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

## 10. Los casos de los encargos

| Se escribe | Qué pasa |
| --- | --- |
| **Mezquita de Córdoba** | La Mezquita-Catedral de Córdoba, la primera, desde León y desde Madrid. «La Mezquita», el bar de Madrid, no sale como exacto |
| **Karting GP de León** | «Karting Gp León (Villaturiel)», del callejero oficial del IGN. Los demás kartings de la zona, aparte y con su distancia |
| **Karting León** | Los kartings de la zona de León, por cercanía. No se da ninguno por exacto |
| **Sagrada Familia**, **Sagrada Famila** | La basílica de Barcelona, con la errata y sin ella |
| **Burger King Astorga** | Ninguna fuente tiene uno en Astorga. Salen los de León como parecidos y a su distancia |
| **Lion Crep** | Lo que se llama así en cada país, agrupado por países |

Sale de los datos y de las reglas: ninguno está escrito a mano.

## 11. Lo que sigue fallando

⟦sigue-fallando⟧

## 12. Coste y disponibilidad

El buscador no usa ningún servicio de pago: **0 €** por búsqueda, y ninguna clave en el APK. Photon y Nominatim son servicios públicos de uso razonable; con muchos usuarios hay que tener
los propios ([`costes.md`](costes.md)). Si un servicio deja de contestar, los demás siguen: los paquetes propios no dependen de ninguno.

## 13. Repetirlo

El banco se lanza al cambiar [`tools/search-bench/pasada.txt`](../tools/search-bench/pasada.txt). Cada resultado queda en la rama `datos-lugares` (`banco-busqueda/`).

```bash
python3 tools/search-bench/informe.py <pasada.json> | python3 tools/informes/insertar.py docs/busqueda.md banco
```

Para la versión siguiente hace falta un juego nuevo: en cuanto se miran los casos de este para corregir, deja de servir como medida independiente.

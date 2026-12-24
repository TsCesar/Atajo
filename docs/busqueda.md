# Calidad del buscador (Universal Search, RC3)

Qué encuentra Atajo, cuánto se equivoca y cómo se ha medido. El informe de la RC2 está en
[`historico/busqueda-rc2.md`](historico/busqueda-rc2.md).

## 1. En una página

⟦B_RESUMEN⟧

## 2. Cómo se mide

500 búsquedas reales, nacionales e internacionales, contra los servicios de verdad y con los paquetes de lugares publicados
([`tools/search-bench/`](../tools/search-bench/)). La RC2 y la RC3 responden a cada una en el mismo momento y desde la misma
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
<!-- /banco -->

### Contra la primera medida

La primera pasada (23/12, 19:23 UTC) se hizo antes de ajustar nada con el banco. Sirve para ver qué ha aportado el trabajo de
la RC3 y cuánto se debe solo a los datos.

⟦B_PASADAS⟧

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

En la última pasada, los paquetes contestaron a ⟦B_PAQ⟧ de las peticiones. La app compilada se ha probado además contra los
servicios de verdad ([`tools/sondas/capturas.sh`](../tools/sondas/capturas.sh)): con los dos servidores de Overpass fallando,
ninguna pantalla se ha quedado sin contestar.

## 5. Los casos del encargo

| Se escribe | Qué pasa ahora |
| --- | --- |
| **Mezquita de Córdoba** | La Mezquita-Catedral de Córdoba, la primera, desde León y desde Madrid. «La Mezquita», el bar de Madrid, no sale como exacto |
| **Karting GP de León** | «Karting Gp León (villaturiel)», del callejero oficial del IGN, a 0,4 km de Valdesogo de Arriba. Los demás kartings de la zona, aparte, en «Otros resultados parecidos», con su distancia. Sin internet, con el paquete de España, sale el de Villaturiel, a 3,9 km de ese punto |
| **Karting León** | Los kartings de la zona de León, por cercanía. No se da ninguno por exacto si el nombre no lo dice |
| **Sagrada Familia**, **Sagrada Famila** | La basílica de Barcelona, con la errata y sin ella |
| **Burger King Astorga** | Ninguna fuente tiene un Burger King en Astorga. Salen los de León como parecidos y a su distancia: no se presenta ninguno como si estuviera en Astorga |
| Nombres repetidos | Con la población escrita manda la población. Sin ella, lo más conocido y lo más cercano, y cada resultado dice dónde está |

Nada de esto se ha escrito a mano: sale de los datos y de las reglas. Falta comprobar en Valdesogo que el punto del IGN es la
entrada del circuito ([protocolo](protocolo-dispositivos.md)).

## 6. Cómo decide

**Que coincida el nombre no es que coincida el sitio.** El buscador responde a dos preguntas por separado:

1. *¿Se llama así?* Palabra por palabra, con erratas, siglas, abreviaturas, plurales, otros nombres del mismo sitio y el sonido.
2. *¿Está donde se ha dicho?* La población se reconoce sin red entre 39.600, cada una con su alcance (un pueblo, 5 km; Madrid, 16;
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
públicos de uso razonable; con muchos usuarios hay que tener los propios ([`costes.md`](costes.md)). Google Places, TomTom,
Foursquare, Geoapify y Pelias están estudiados con sus precios y no se usan: necesitan contrato o cuenta.

## 8. Lo que sigue fallando

⟦B_FALLOS⟧

## 9. Repetirlo

El banco se lanza al cambiar [`tools/search-bench/pasada.txt`](../tools/search-bench/pasada.txt) y tarda algo más de dos horas.
Cada resultado, caso a caso, queda en la rama `datos-lugares` (`banco-busqueda/`).

```bash
python3 tools/search-bench/informe.py <pasada.json> | python3 tools/informes/insertar.py docs/busqueda.md banco
```

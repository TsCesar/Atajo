# Universal Search: cobertura y calidad del buscador (RC2)

Informe de la Fase 1 del encargo de la RC2. Todas las cifras salen del banco de búsquedas reales
([`tools/search-bench/`](../)), que se ejecuta en GitHub Actions contra los
servicios de verdad y guarda cada resultado, caso a caso, en la rama `datos-lugares`
(`banco-busqueda/`). No hay porcentajes estimados.

## Resumen

- **Aciertos a la primera** en 55 búsquedas reales de España: **92,7 % con la RC2 frente al 74,5 % de la
  RC1** en la misma ejecución (6.ª pasada); entre los cinco primeros, 96,4 % frente a 76,4 %.
- **Ningún falso «exacto»** desde la 4.ª pasada: lo que no es el sitio buscado no se presenta como exacto
  ni completo (en la 1.ª pasada eran 12).
- **El primer resultado llega en 0,54 s** (mediana), aunque la búsqueda completa siga consultando más
  fuentes.
- **Karting GP de León**: sale primero «Karting Gp León (villaturiel)», un registro de CartoCiudad (IGN) a
  0,4 km del núcleo de Valdesogo de Arriba, seguido de «Indoor Kart Leon» del índice abierto. La RC1 daba
  «Karting GP Salamanca».
- **Todo el municipio**: farmacias de León, 52 con la RC1 (su radio) frente a 57 en todo el término
  municipal; restaurantes, 80 frente a 166.
- Coste: **0 €**. Solo fuentes abiertas; ningún servicio de pago.

Seis pasadas el mismo día: cada una con el código de ese momento, y cada corrección sale de lo que enseñó
la anterior. Las cifras son de servidores de GitHub, donde Photon apenas responde (ver advertencias).

## El caso «Karting GP de León»

**Qué pasaba.** La RC1 no encontraba el circuito. En la primera pasada del banco devolvió como primer
resultado «Karting GP Salamanca», otro establecimiento en otra provincia, sin indicar que la coincidencia
era solo parcial.

**Causa** (no se ha corregido introduciendo el establecimiento a mano):

1. **No está en OpenStreetMap.** Consulta de Overpass del 23/12/2026: ningún elemento con «kart» a 5 km
   de Valdesogo de Arriba (nodo 348087227, 42,5473 N 5,5133 O, municipio de Villaturiel, INE 24227) ni
   circuitos de karting en el recuadro 42,45-42,70 N, 5,75-5,35 O.
2. **La RC1 solo consultaba fuentes basadas en OpenStreetMap** (Photon y, si no había nada, Nominatim):
   lo que no está en OSM no podía salir.
3. **«de León» se trataba como parte del nombre**, así que «Karting GP Salamanca» encajaba en tres de
   cuatro palabras y se mostraba igual que una coincidencia exacta.

**Identidad del establecimiento.** Los portales de actividades (Yumping) anuncian «Karting León» en la
carretera LE-5602, Valdesogo de Arriba (24226, León), con una actividad llamada «Karting Grand Prix,
Valdesogo de Arriba 26min»; a unos kilómetros de León. El índice abierto de Overture (tema *places*,
versión 2026-12-16.0, fuente Meta) tiene «Indoor Kart Leon» en la carretera de Villarroañe, km 2,7,
Villaturiel, en 42,5185 N 5,4852 O, con una confianza del 37 %: a unos 4 km del núcleo de Valdesogo de
Arriba. Y el callejero oficial **CartoCiudad (IGN) tiene «Karting Gp León (villaturiel)»** en 42,5510 N
5,5158 O, a 0,4 km del núcleo de Valdesogo de Arriba: un registro con el nombre buscado, en el municipio
y junto al pueblo que publican los portales. Es la prueba más sólida de la identidad, y desde la 6.ª
pasada es el primer resultado. Aun así, que la posición sea la entrada del circuito y que «Indoor Kart
Leon» sea el mismo negocio o otro hay que comprobarlo sobre el terreno (prueba física S.1). Por eso la
app enseña de dónde sale cada uno (CartoCiudad; «índice abierto, fiabilidad 37 %») y no los presenta
como verificados.

**Corrección general.** El índice abierto de lugares, la coletilla «de León» entendida como sitio
(intención), CartoCiudad consultado con el nombre completo cuando se nombra un sitio, y la separación
entre coincidencias completas y parciales. «Karting GP de León», «Karting
León», «Karting Leon» y «Karting Leom» son casos del banco; el primero es obligatorio.

## Cómo funciona

Módulo puro [`web/src/search/`](../), aparte de la interfaz, con la red inyectada (se
prueba sin servicios):

| Pieza | Qué hace |
| --- | --- |
| `text.ts` | Normaliza (minúsculas, sin tildes salvo la ñ), abreviaturas (avda., c/, pza.…), plurales y alias («karts», «gokart» → kart), sonido parecido y distancia de edición según la longitud de la palabra |
| `intent.ts` | Separa la orden («llévame a…»), el sitio («… de León», «… en Astorga», «cerca de la catedral»), marcas (Mercadona → supermercado), cocina, «abierto», «barato», «en familia», códigos postales y coordenadas |
| `engine.ts` | Pregunta por etapas y ordena. A: Photon, índice abierto, CartoCiudad (si parece una dirección), regiones descargadas y el sitio nombrado. B (si nada encaja del todo o Photon no responde): otras escrituras, más radio, Nominatim y CartoCiudad. C (solo a fondo): Overpass por nombre alrededor del sitio |
| `openindex.ts` | Índice abierto de lugares de España en celdas (Overture): solo se piden las celdas cercanas, con caché |
| `categories.ts` | Categorías de Overture → categorías e iconos de la app |

**Orden de los resultados.** Coincidencia de palabras (exacta, completa o parcial), cercanía al sitio
nombrado, cercanía a ti, lo conocido (la importancia que da Nominatim a partir de Wikipedia; desempata
nombres iguales), el orden de cada fuente y la fiabilidad del índice abierto. Los duplicados (mismo
nombre a menos de 150 m, o misma dirección a menos de 600 m) se unen conservando las fuentes. Lo que
coincide solo en parte va aparte y marcado; nunca se presenta como exacto.

**En pantalla.** Los resultados aparecen en cuanto llega la primera fuente y se completan al llegar las
demás («Buscando también en…»). Si nada encaja, a los 900 ms se busca a fondo sola. Si sigue sin
aparecer, se ofrece marcarlo en el mapa o avisar en OpenStreetMap.

## Banco de búsquedas reales

[`tools/search-bench/casos.json`](../../tools/search-bench/casos.json): 55 búsquedas de España con el sitio
correcto y la distancia admitida (negocios, monumentos, direcciones, erratas, abreviaturas, códigos
postales, pueblos y coordenadas), desde el punto de partida indicado (León, Madrid, Valencia…), y 3
búsquedas por categoría en todo el municipio de León. Cada búsqueda se hace con la RC1 (copia exacta de
su algoritmo, [`rc1.ts`](https://github.com/TsCesar/Atajo/blob/93cb17a/tools/search-bench/rc1.ts)) y con la RC2, en la misma ejecución y contra los
mismos servicios. Un acierto «a la primera» es que el sitio correcto salga el primero; «top 5», entre los
cinco primeros. «Falso exacto» es un primer resultado marcado como exacto o completo que no es el sitio
buscado.

| Pasada (UTC) | Código | RC1 a la primera | RC2 a la primera | RC1 top 5 | RC2 top 5 | RC2: primer resultado (mediana) | RC2: falsos exactos | Photon sin respuesta |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.ª, 09:30 | `3471851` | 67,3 % | 69,1 % | 69,1 % | 70,9 % | 0,49 s | 12 | 51 de 63 |
| 2.ª, 09:53 | `02a3f82` | 74,5 % | 87,3 % | 76,4 % | 94,5 % | 0,68 s | 2 | 50 de 57 |
| 3.ª, 10:19 | `76529fb` | 70,9 % | 90,9 % | 72,7 % | 94,5 % | 0,53 s | 2 | 50 de 57 |
| 4.ª, 10:39 | `3c5434f` | 74,5 % | 92,7 % | 76,4 % | 96,4 % | 0,59 s | 0 | 49 de 58 |
| 5.ª, 11:02 | `a7757a0` | 74,5 % | 92,7 % | 76,4 % | 96,4 % | 0,54 s | 0 | 50 de 57 |
| 6.ª, 11:23 | `7614ecb` | 74,5 % | 92,7 % | 76,4 % | 96,4 % | 0,54 s | 0 | 49 de 57 |

### Por tipo de búsqueda (última pasada)

| Tipo | Casos | RC1 a la primera | RC2 a la primera | RC1 top 5 | RC2 top 5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Negocios | 15 | 73,3 % | 86,7 % | 73,3 % | 93,3 % |
| Con erratas | 6 | 33,3 % | 83,3 % | 33,3 % | 83,3 % |
| Monumentos | 14 | 85,7 % | 92,9 % | 85,7 % | 100,0 % |
| Direcciones | 5 | 80,0 % | 100,0 % | 80,0 % | 100,0 % |
| Abreviaturas | 3 | 100,0 % | 100,0 % | 100,0 % | 100,0 % |
| Códigos postales | 3 | 100,0 % | 100,0 % | 100,0 % | 100,0 % |
| Pueblos y parajes | 8 | 75,0 % | 100,0 % | 87,5 % | 100,0 % |
| Coordenadas | 1 | 0,0 % | 100,0 % | 0,0 % | 100,0 % |

Tiempo total por búsqueda (mediana, con la búsqueda a fondo): RC1 10,02 s, RC2 8,81 s; el primer resultado de la RC2 llega en 0,54 s (mediana). Duplicados en los cinco primeros: 0 y 0.

### Todo el municipio (León)

| Categoría | Pasada | RC1 (su búsqueda por radio) | RC2 (todo el municipio) |
| --- | --- | ---: | ---: |
| Farmacias | 4.ª | 52 | 57 |
| Gasolineras | 4.ª | 29 | 18 |
| Restaurantes | 2.ª | 80 | 166 |

La RC1 cuenta lo que encontraba en su radio de búsqueda, que incluye municipios vecinos (San Andrés del
Rabanedo, Villaquilambre…); la RC2, lo que está dentro del término municipal de León. Por eso en
gasolineras sale menos (18 frente a 29 en la 4.ª pasada): con OpenStreetMap solo cuentan las del
municipio, y la lista oficial del Ministerio, que la app usa para gasolineras, no respondió desde GitHub
(503) en ninguna pasada.

### Lo que queda mal en la última pasada

- **Karting León** (negocio): el buscado sale entre los cinco primeros; primero, «Circuito Benamariel Karting El Silvar».
- **Burger King Astorga** (negocio): el buscado sale fuera de los cinco primeros; primero, «Burger King España».
- **Mezquita de Córdoba** (monumento): el buscado sale entre los cinco primeros; primero, «La Mezquita, Cordoba».
- **Sagrada Famila** (errata): el buscado sale fuera de los cinco primeros; primero, «Sagrada Famíla de Barcelona».

- «Karting León» sin «GP»: primero sale el Circuito Benamariel (Villamañán, a 20 km), que también es un
  karting de León; el de Valdesogo sale segundo.
- «Burger King Astorga»: no aparece ningún Burger King en Astorga en las fuentes; los de León salen como
  coincidencia parcial, no como exactos.
- «Mezquita de Córdoba»: el índice abierto tiene un sitio llamado «La Mezquita, Cordoba» con una posición
  errónea (Madrid) y gana por nombre exacto; la Mezquita-Catedral sale segunda.
- «Sagrada Famila» (errata): salen tres entradas del índice abierto con el nombre mal escrito y la posición
  a 1-2 km de la basílica; la de OpenStreetMap llega por Photon, que no respondió.

## Advertencias sobre las cifras

- **Photon desde GitHub Actions.** Muchas consultas a Photon no respondieron en 7 s desde los servidores
  de GitHub (en la primera pasada, 53 de 63). La RC1 depende de Photon; la RC2 tiene otras fuentes. Parte
  de la diferencia entre RC1 y RC2 se debe a eso, y por la misma razón las cifras de la RC1 cambian de una
  pasada a otra. Desde un teléfono en España, Photon suele responder: hay que repetir el banco desde un
  móvil (pendiente).
- **Coordenadas.** La RC1 resolvía las coordenadas en la pantalla, antes de buscar; la copia de su
  algoritmo en el banco no lo hace, así que el 0 % de la RC1 en ese tipo no es un fallo real de la RC1.
- **Ordenación con Photon disponible.** Entre nombres idénticos (un bar «Alhambra» en Madrid y la
  Alhambra de Granada), la importancia solo se conoce cuando responde Nominatim; con Photon respondiendo
  y algo que ya encaja del todo, Nominatim no se consulta y el orden depende de la ponderación por
  cercanía de Photon (`location_bias_scale` 0,3). Sin medir desde un móvil, no se ha tocado.
- **Gasolineras del municipio.** En las pasadas, Overpass y el Ministerio no respondieron (502/503 o
  tiempo agotado) desde GitHub; no hay cifra comparable.
- 55 casos son pocos para afirmar porcentajes por tipo con precisión: un caso son 6-33 puntos en los
  tipos pequeños.

## Fuentes y coste

| Fuente | Uso | Coste | Condiciones |
| --- | --- | --- | --- |
| [Photon](https://photon.komoot.io) (komoot) | Autocompletado y búsqueda principal | 0 € | Servicio público de uso justo, sin garantías |
| [Nominatim](https://nominatim.openstreetmap.org) (OSMF) | Respaldo, importancia | 0 € | Máximo 1 petición por segundo (la app lo respeta), identificación obligatoria |
| [CartoCiudad](https://www.cartociudad.es) (IGN) | Direcciones, portales, códigos postales | 0 € | Datos abiertos CC BY 4.0 |
| Índice abierto (Overture) | Negocios que no están en OSM | 0 € | CDLA Permissive 2.0 / Apache 2.0 (Foursquare); servido desde el repositorio |
| [Overpass](https://overpass-api.de) | Último recurso por nombre; categorías del municipio | 0 € | Servicio público de uso justo |
| Regiones descargadas | Búsqueda sin conexión | 0 € | ODbL |

Proveedores comerciales (Google Places, TomTom, Foursquare): estudiados con precios oficiales en
[`costes.md`](costes-rc2.md), no activados. Atajo funciona sin ellos.

## Cómo repetirlo

```bash
# En GitHub: Actions → «Banco de pruebas del buscador» → Run workflow (o un cambio en web/src/search/)
# En un ordenador con acceso a los servicios, desde la raíz del repositorio:
# (retirado en la RC4; está en la rama develop/v2.0-rc3)
node --experimental-strip-types --no-warnings tools/search-bench/bench.ts banco.json
# BANCO_MAX=5 para probar solo los primeros casos
```

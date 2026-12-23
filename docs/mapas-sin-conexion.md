# Mapas sin conexión: cómo se generan y cómo los usa la app (RC2)

## Qué se descarga

| Paquete | Contenido | Unidad | Generado con |
| --- | --- | --- | --- |
| `mapa-<comunidad>` | Mapa vectorial (esquema OpenMapTiles, zoom 0-14) en un PMTiles | 19 comunidades y ciudades autónomas | Planetiler 0.11.2 sobre el extracto de España y Canarias de Geofabrik, recortado con `pmtiles extract` por el contorno de la comunidad más un margen |
| `<provincia>` | Rutas (`routing.bin.gz`, formato ATJR 1) y búsqueda (`search.json.gz`) | 52 provincias | `tools/regiones/build_region.py` sobre el extracto de la comunidad recortado por el contorno de la provincia más unos 3 km |
| `espana-red-principal` | Grafo de autopistas, autovías, nacionales y principales (con sus enlaces y giros prohibidos) | España | `osmium tags-filter` + `build_region.py` |

**Grupos** del catálogo: cada comunidad (su mapa, sus provincias y la red principal) y España (todo).
La app los descarga en **una sola operación**: una barra, el tamaño total, la velocidad, el tiempo
restante, pausa, reanudación y cancelación de todo a la vez; se comprueba antes el espacio libre y no se
repite lo que ya está instalado y al día (los grupos comparten la red principal).

## Lo publicado el 23/12/2026

Datos de OpenStreetMap de los extractos de Geofabrik del 21-23/12/2026 (la fecha exacta de cada paquete
está en el catálogo). Tamaños de descarga medidos en la Release:

| | Ficheros | Tamaño |
| --- | ---: | ---: |
| Mapas de las 19 comunidades y ciudades autónomas (PMTiles) | 19 | 1,51 GB |
| Rutas de las 52 provincias (`routing.bin.gz`) | 52 | 0,94 GB |
| Búsqueda de las 52 provincias (`search.json.gz`) | 52 | 54 MB |
| Red principal de España (rutas y búsqueda) | 2 | 39,5 MB |
| **Total de la Release** (con manifiestos y catálogo) | 179 | **2,54 GB** |

**Dos ejecuciones.** En la primera, la descarga de los extractos de Cataluña y Madrid falló con «Failed
to connect» (código 7) mientras el mismo flujo bajaba España entera para el mapa; el resto se publicó.
Se corrigió el flujo (las rutas esperan al mapa, más reintentos, y lo publicado hace menos de 3 días no
se rehace) y una segunda ejecución completó las cinco provincias en 10 minutos sin volver a bajar
España. Desde entonces, si falta algo, el catálogo lo dice (`missing` en el grupo) y la app lo avisa
antes de descargar.

Descarga de cada comunidad en una sola operación (mapa, sus provincias y la red principal), según el
catálogo publicado:

| Comunidad | Provincias | Mapa | Rutas y búsqueda | Total |
| --- | ---: | ---: | ---: | ---: |
| Andalucía | 8 | 173 MB | 123 MB | 336 MB |
| Aragón | 3 | 113 MB | 60 MB | 213 MB |
| Asturias | 1 | 46 MB | 23 MB | 108 MB |
| Illes Balears | 1 | 33 MB | 18 MB | 90 MB |
| Canarias | 2 | 45 MB | 28 MB | 113 MB |
| Cantabria | 1 | 35 MB | 17 MB | 91 MB |
| Castilla y León | 9 | 209 MB | 128 MB | 377 MB |
| Castilla-La Mancha | 5 | 126 MB | 77 MB | 242 MB |
| Cataluña | 4 | 191 MB | 177 MB | 408 MB |
| Comunitat Valenciana | 3 | 110 MB | 86 MB | 235 MB |
| Extremadura | 2 | 48 MB | 29 MB | 116 MB |
| Galicia | 4 | 133 MB | 83 MB | 255 MB |
| Comunidad de Madrid | 1 | 63 MB | 43 MB | 146 MB |
| Región de Murcia | 1 | 38 MB | 27 MB | 105 MB |
| Navarra | 1 | 48 MB | 27 MB | 115 MB |
| País Vasco | 3 | 71 MB | 41 MB | 152 MB |
| La Rioja | 1 | 23 MB | 8 MB | 70 MB |
| Ceuta / Melilla | 1 | 1 MB | 0,3-0,4 MB | 41 MB |
| **España entera** | 52 | 1.506 MB | 998 MB | **2.543 MB** |

El total de cada comunidad incluye los 39,5 MB de la red principal (se descarga una vez aunque se
instalen varias). Provincias más grandes: Barcelona (59,6 MB de rutas), Lleida (52,8 MB) y Madrid
(39,3 MB). Ejemplo de contenido, León: 173.593 nodos, 470.901 tramos, 5.298 giros prohibidos, 20.376
calles, 12.030 portales y 5.340 lugares; 13 restricciones no aplicables a rutas y 7 mal formadas quedan
contadas en su `region.json` y no se aplican.

Tiempo de generación en GitHub Actions: unos 31 minutos el mapa de toda España con Planetiler y entre 1
y 10 minutos cada comunidad para rutas y búsqueda.

## Dónde se publican

`.github/workflows/regiones-espana.yml` (GitHub Actions) los genera a partir de los extractos del día y
los sube a la Release **preliminar** «regiones» del repositorio con `catalogo.json`. No es una versión
de la app ni toca `main`. Se ejecuta al cambiar el flujo o sus scripts; lo publicado hace menos de tres
días se reutiliza (sirve para repetir solo lo que falló). Descargas de Geofabrik: primero el extracto de España para el mapa y después, de dos en dos, los de cada comunidad para las rutas; con identificación y reintentos, y una vez por ejecución.

El catálogo (`catalogo.json`) lista cada paquete con el SHA-256 y el tamaño de cada fichero y su
`region.json` (fecha de los datos de OpenStreetMap, recuentos y licencia) y los grupos.

## Cómo los usa la app

- **Mapa**: el protocolo `ofm://` pide primero la tesela al `map.pmtiles` de la región instalada más
  pequeña que la cubre (lectura por rangos que sirve la parte nativa, sin cargar el fichero entero); si no
  la hay, a la caché y luego a OpenFreeMap. Mismo estilo, porque el esquema es el mismo.
- **Rutas**: la provincia de cada punto se decide por su contorno real (IGN), no por recuadros que se
  solapan. Si salida y destino están en la misma provincia, ruta completa en su grafo. Si no, tres etapas
  unidas en una: salida → red principal en su provincia, red principal de España, red principal →
  destino. Sigue calles reales y respeta sentidos y giros prohibidos de cada etapa, pero el enlace con la
  red principal es el punto más cercano, así que puede no ser la ruta más corta: con conexión se recalcula.
  Si falta una región, la app dice cuál. Solo coche y moto entre regiones (no hay red principal para bici
  o a pie).
- **Búsqueda sin conexión**: índice de la provincia del punto y de las demás instaladas.
- **Región de prueba** de Andorra (datos de 2013): marcada como prueba, no cuenta como cobertura.

## Zonas sin región publicada

El mapa de OpenFreeMap por partes queda solo para lo que no tiene región (fuera de España): sus
condiciones limitan cada descarga a 3.000 teselas y 50 MB empezadas por la persona.

## Licencias y atribución

- Datos © colaboradores de OpenStreetMap, ODbL 1.0: los paquetes son bases de datos derivadas y se
  publican con la misma licencia.
- Esquema del mapa © OpenMapTiles (CC BY 4.0); se muestra «© OpenMapTiles © OpenStreetMap».
- Contornos: es-atlas (© IGN, CC BY 4.0).

## Ampliación a Portugal, Francia y el resto de Europa

El mismo flujo sirve con otro extracto y otra lista de contornos (Geofabrik publica Portugal y las
regiones de Francia). Antes hay que medir tamaños y tiempos con España y decidir si se publica por país
o por región; no se ha hecho en la RC2 (ver hoja de ruta). Rutas como Madrid–Lisboa sin conexión
necesitan la red principal de Portugal: hoy la app avisa de que falta y, con conexión, calcula normal.

## Limitaciones conocidas

- Memoria: un grafo de provincia grande (Castilla y León tiene provincias de hasta 29,5 MB comprimidos)
  puede ocupar varias decenas de MB en memoria del WebView; pendiente de medir en teléfonos de gama baja
  (protocolo S.15).
- Nada de esto se ha probado todavía en carretera con un teléfono (protocolo S.7, S.9 y S.16).
- Actualización: se rehace todo el paquete (no hay actualizaciones incrementales todavía).
- La Release de GitHub sirve para evaluación; para miles de usuarios conviene almacenamiento con CDN
  (docs/costes.md).

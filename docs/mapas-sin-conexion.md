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

## Dónde se publican

`.github/workflows/regiones-espana.yml` (GitHub Actions) los genera a partir de los extractos del día y
los sube a la Release **preliminar** «regiones» del repositorio con `catalogo.json`. No es una versión
de la app ni toca `main`. Se ejecuta al cambiar el flujo o sus scripts; lo publicado hace menos de tres
días se reutiliza (sirve para repetir solo lo que falló). Descargas de Geofabrik: de dos en dos, con
identificación y reintentos, una vez por ejecución.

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

- Tamaños reales: se anotan en el catálogo al publicarse; un grafo de provincia grande puede ocupar
  varias decenas de MB en memoria del WebView (pendiente de medir en teléfonos de gama baja).
- Actualización: se rehace todo el paquete (no hay actualizaciones incrementales todavía).
- La Release de GitHub sirve para evaluación; para miles de usuarios conviene almacenamiento con CDN
  (docs/costes.md).

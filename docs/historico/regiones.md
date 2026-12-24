# Regiones sin conexión

> **RC2:** las regiones reales de España (mapa por comunidad, rutas y búsqueda por provincia y red principal) y cómo se generan y publican están en [`mapas-sin-conexion.md`](mapas-sin-conexion.md). Este documento describe el formato de los paquetes y la región de prueba.

Una **región** es un paquete que permite calcular rutas, recalcular, buscar direcciones y lugares y hacer «qué hay aquí» sin internet. Se genera a partir de OpenStreetMap con `tools/regiones/build_region.py` y se descarga desde la app (Mapas sin conexión).

## Qué contiene

| Fichero | Contenido |
| --- | --- |
| `region.json` | Identificador, nombre, tipo, versión de los datos (fecha OSM más reciente), recuadro, modos, recuentos (nodos, tramos, giros prohibidos, restricciones que no se pudieron aplicar…), tamaño y **SHA-256** de cada fichero, atribución y licencia |
| `routing.bin.gz` | Grafo de calles en binario («ATJR», formato 1): nodos, tramos con su vía, sentido, acceso por modo (coche, moto, bici, a pie), velocidad máxima, peaje, túnel, puente, rotonda, enlace, ferri, sin asfaltar, vía para automóviles y «solo acceso»; barreras, semáforos, salidas numeradas; **giros prohibidos** (por nodo y complejos por vía); islas por modo; rejilla espacial |
| `search.json.gz` | Municipios y lugares, calles, portales y lugares de interés con su categoría |

El motor del teléfono (`web/src/offline/`) es A* por tramos (respeta giros prohibidos y sentidos), no da la vuelta a mitad de calle, no cruza barreras en coche y calcula una alternativa. Devuelve la ruta en el mismo formato que los servidores, así que la navegación, la voz y las paradas funcionan igual.

**Lo que no hace sin conexión:** tráfico, cortes recientes, restricciones por hora, peso o altura, ni zonas de bajas emisiones. Por eso la ruta sin conexión se marca «sin tráfico» y se pone al día al volver la conexión. Una restricción que el generador no sabe interpretar se cuenta en `region.json` (`restrictionsNotRoutable`, `restrictionsMalformed`, `restrictionsUnresolved`) y no se aplica: el número se puede revisar antes de publicar una región.

## Generar una región en un ordenador

```bash
pip install osmium
python3 tools/regiones/build_region.py extracto.osm.pbf salida/madrid --id madrid --name "Comunidad de Madrid" --kind comunidad
python3 tools/regiones/catalog.py salida/catalogo.json https://servidor/regiones/ salida/madrid
```

Andorra (unos 2.300 nodos) tarda segundos; un recorte de Leipzig de 64.000 nodos, menos de un minuto en el entorno de desarrollo. Una comunidad autónoma grande no se ha generado aquí: los servidores de extractos de OpenStreetMap no están al alcance de este entorno.

## Publicar regiones (GitHub Actions)

El flujo `.github/workflows/regiones.yml` **solo se ejecuta a mano** (Actions › «Regiones sin conexión» › Run workflow). Descarga el extracto de [Geofabrik](https://download.geofabrik.de/), genera el paquete, lo sube a la Release `regiones` (como prelanzamiento) y actualiza `catalogo.json`, que la app lee de `https://github.com/TsCesar/Atajo/releases/download/regiones/catalogo.json` (con el catálogo de la rama `develop/v2.0` de respaldo).

- **Coste**: ninguno mientras quepa en lo que GitHub ofrece a repositorios públicos (Actions y Releases). Los límites concretos de GitHub (tamaño por adjunto, tráfico) deben comprobarse en su documentación antes de publicar regiones grandes; no se ha contratado nada.
- **Licencia**: el paquete es una base de datos derivada de OpenStreetMap: se publica con **ODbL 1.0** y la atribución «© colaboradores de OpenStreetMap» (ya va en `region.json` y en la Release).
- **Escala**: para España entera conviene una región por comunidad o provincia (el usuario descarga solo la suya). El tamaño de cada paquete y el tiempo de generación están pendientes de medir con datos reales.

## Mapas por partes (teselas)

Aparte de las regiones, la app puede guardar el **mapa** de una zona descargando teselas de OpenFreeMap dentro de sus condiciones para descargas sin conexión: como mucho 3.000 teselas y 50 MB por descarga, 4 peticiones a la vez, agente de usuario propio, y zonas grandes divididas en varias descargas que empieza el usuario. Para regiones grandes, la alternativa prevista es un fichero PMTiles extraído del planeta semanal de OpenFreeMap y publicado junto a la región (pendiente: la app aún no lee PMTiles).

## Región de prueba

`regiones/andorra-prueba/` (en la rama): Andorra con datos de **2013** (el extracto incluido en el repositorio de GraphHopper), 388 KB comprimida. Sirve para probar descargas, rutas y búsqueda; **no** para navegar de verdad (las calles han cambiado desde entonces).

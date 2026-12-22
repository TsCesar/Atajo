# Datos de prueba

Las pruebas de extremo a extremo (`web/test/e2e`) no usan servicios reales: sirven un mapa, un grafo de calles y unos lugares generados a partir de un extracto de OpenStreetMap, trasladados a Madrid y con nombres en español inventados. **Son datos de prueba**: no forman parte de la app.

Generarlos (unos 30 MB, fuera de Git):

```bash
pip install osmium shapely mapbox-vector-tile numpy
curl -LO https://github.com/graphhopper/graphhopper/raw/master/map-matching/files/leipzig_germany.osm.pbf
python3 web/test/data/build.py leipzig_germany.osm.pbf web/test/data
python3 web/test/data/region.py leipzig_germany.osm.pbf web/test/data   # región sin conexión (necesita tools/regiones)
```

El extracto es © colaboradores de OpenStreetMap, ODbL. Si los datos están en otra carpeta, indica `ATAJO_TESTDATA=/ruta`.

- `router.mjs`: router mínimo que imita las respuestas de Valhalla sobre ese grafo.
- `region/`: la misma red como región descargada (rutas y búsqueda sin conexión), con sus sentidos y giros prohibidos.
- `cams.json`: cámaras de tráfico de prueba.

#!/usr/bin/env bash
# Mapa, rutas y búsqueda sin conexión de un país, en zonas que un móvil pueda cargar.
#   pais.sh <CC> <salida> [--sin-mapa] [--sin-lugares]
# Una sola descarga de Geofabrik sirve para los lugares (tools/atlas), los grafos y el mapa. Deja en <salida>:
#   *.atz                     un fichero por zona: mapa (PMTiles), rutas y búsqueda, uno detrás de otro
#   zonas-<cc>.json           ficha del país con sus zonas, tamaños y huellas
#   red-<cc>.osm.pbf          carreteras principales, para la red internacional
# No publica nada.
set -euo pipefail
cd "$(dirname "$0")/../.."; repo=$PWD
cc=${1^^}; low=${cc,,}; mkdir -p "$2"; out=$(cd "$2" && pwd); shift 2
mapa=1; lugares=1; for a in "$@"; do case $a in --sin-mapa) mapa=;; --sin-lugares) lugares=;; esac; done
w=${TRABAJO:-$(mktemp -d)}; mkdir -p "$w"
json() { python3 -c "import json;p=next(x for x in json.load(open('tools/mundo/paises.json')) if x['cc']=='$cc');print($1)"; }
nombre=$(json "p['nombre']"); export TAMBIEN=$(json "p.get('tambien','')")  # territorios con código propio que vienen en los datos del país
paso() { echo "::group::$1"; date +%T; }
fin() { df -h "$w" | tail -1; echo '::endgroup::'; }

paso 'Descarga'
n=0; for e in $(json "' '.join(p['extractos'])"); do
  tools/mundo/extracto.sh "$e" latest "$w/e$n.osm.pbf"; n=$((n+1))
done
# Dos extractos vecinos pueden ser de horas distintas y traer el mismo nodo en dos versiones: se queda la última
if [ $n -gt 1 ]; then osmium merge -H "$w"/e?.osm.pbf -o "$w/pais.osh.pbf" --overwrite && osmium time-filter "$w/pais.osh.pbf" -o "$w/pais.osm.pbf" --overwrite; rm -f "$w/pais.osh.pbf"; else mv "$w/e0.osm.pbf" "$w/pais.osm.pbf"; fi
fecha=$(osmium fileinfo -g header.option.osmosis_replication_timestamp "$w/pais.osm.pbf" 2>/dev/null | cut -c1-10); [ -n "$fecha" ] || fecha=$(date -u -d yesterday +%F)
rm -f "${w:?}"/e?.osm.pbf; ls -lh "$w/pais.osm.pbf" | awk '{print $5}'; echo "datos del $fecha"; fin

if [ -n "$lugares" ]; then
  EXTRACTO="$w/pais.osm.pbf" CONSERVAR="$w/mun" tools/atlas/pais.sh "$cc" "$out/lugares"
else
  paso 'Contornos'; python3 tools/atlas/overture.py "$w/mun" "$cc" --solo-contornos; fin
fi

paso 'Grafos'
g++ -std=c++17 -O2 -o "$w/grafo" tools/mundo/grafo.cpp -lz -lpthread -lexpat -lbz2; g++ -std=c++17 -O2 -o "$w/trozos" tools/mundo/trozos.cpp
osmium tags-filter "$w/pais.osm.pbf" w/highway w/route=ferry r/type=restriction n/highway n/crossing=traffic_signals n/barrier n/place nw/addr:housenumber \
  nw/amenity=fuel,charging_station,parking,restaurant,fast_food,cafe,bar,pub,pharmacy,hospital,clinic,doctors,police,fire_station,post_office,atm,bank,toilets,car_wash,bus_station \
  nw/shop=supermarket,convenience,bakery,mall,car_repair,tyres nw/tourism=hotel,motel,hostel,guest_house,apartment,camp_site,museum,viewpoint,attraction nw/historic=monument,castle,memorial,ruins,archaeological_site nw/leisure=park n/railway=station n/aeroway=aerodrome \
  -o "$w/rutas.osm.pbf" --overwrite
mkdir -p "$w/z" "$w/g"; "$w/grafo" "$w/rutas.osm.pbf" "$w/z" --densidad
python3 tools/mundo/zonas.py "$cc" "$nombre" "$w/mun/mun-$cc.ndjson" "$w/z/densidad.json" "$w/z"
# De pocas en pocas: osmium guarda en memoria los nodos de cada zona, y con veinte a la vez no caben en la máquina
python3 - "$w/z" <<'PY'
import json, sys
c = json.load(open(sys.argv[1] + '/osmium.json')); e = c['extracts']
for i in range(0, len(e), 4): json.dump({**c, 'extracts': e[i:i + 4]}, open(f'{sys.argv[1]}/lote-{i // 4:03}.json', 'w'))
PY
for l in "$w"/z/lote-*.json; do osmium extract -c "$l" -d "$w/g" "$w/rutas.osm.pbf" --overwrite; done
zona() { local i; i=$(basename "$1" .osm.pbf); mkdir -p "$w/g/$i"; "$w/grafo" "$1" "$w/g/$i" 2> "$w/g/$i/log" || { tail -3 "$w/g/$i/log"; return 1; }; rm -f "$1"; gzip -9n "$w/g/$i/routing.bin" "$w/g/$i/search.json"; }
export -f zona; export w
ls "$w"/g/*.osm.pbf | xargs -P "$(nproc)" -I{} bash -c 'zona "$1"' _ {}
# Carreteras principales: unen las zonas del país y, con las de los demás, los países entre sí
osmium tags-filter "$w/rutas.osm.pbf" w/highway=motorway,motorway_link,trunk,trunk_link,primary,primary_link w/route=ferry r/type=restriction -o "$w/red.osm.pbf" --overwrite
if [ "$(python3 -c "import json;print(len(json.load(open('$w/z/zonas.json'))['zonas']))")" -gt 1 ]; then
  mkdir -p "$w/g/red"; "$w/grafo" "$w/red.osm.pbf" "$w/g/red" --solo-red --contraer 2>&1 | tail -2; gzip -9n "$w/g/red/routing.bin"
fi
osmium tags-filter "$w/red.osm.pbf" w/highway=motorway,motorway_link,trunk,trunk_link,primary,primary_link w/route=ferry r/type=restriction -o "$out/red-$low.osm.pbf" --overwrite
# Restricciones a camiones, para comprobar también las rutas calculadas en línea
osmium tags-filter "$w/rutas.osm.pbf" 'wn/maxheight*' 'wn/maxwidth*' 'wn/maxweight*' 'w/maxlength*' 'w/maxaxleload*' 'w/maxbogieweight*' 'w/hgv*' 'w/goods*' 'w/hazmat*' 'w/tunnel:category' 'w/trailer' 'w/maxspeed:hgv*' -o "$w/lim.osm.pbf" --overwrite
osmium export "$w/lim.osm.pbf" -f geojsonseq -x print_record_separator=false -u type_id --geometry-types=point,linestring -o "$w/lim.geojsonseq" --overwrite 2>/dev/null || true
touch "$w/lim.geojsonseq"; v=$(date +%F)
node --max-old-space-size=8000 --experimental-strip-types --no-warnings tools/mundo/limites.ts "$w/lim.geojsonseq" "$out/camion-$low-$v.atl" "$cc" "$v" "$fecha"
rm -f "$w/rutas.osm.pbf" "$w"/lim.*; du -ch "$w"/g/*/*.gz | tail -1; fin

if [ -n "$mapa" ]; then
  paso 'Mapa'
  cd "$w"
  if [ ! -f planetiler.jar ]; then
    curl -fsSL --retry 4 --retry-all-errors -o planetiler.jar https://github.com/onthegomap/planetiler/releases/download/v0.11.2/planetiler.jar
    echo "ef972d7ce4688c182fe05399dbebc877cb23ea38467f91454f61c9d95fb32248  planetiler.jar" | sha256sum -c -
  fi
  if [ ! -x pmtiles ]; then
    curl -fsSL --retry 4 --retry-all-errors -o pmtiles.tgz https://github.com/protomaps/go-pmtiles/releases/download/v1.31.0/go-pmtiles_1.31.0_Linux_x86_64.tar.gz
    echo "e80bf5716f45b5330bc1e3037e12f254da89fce23c58b611897fe4a413aee635  pmtiles.tgz" | sha256sum -c -; tar xzf pmtiles.tgz pmtiles
  fi
  mb=$(( $(stat -c %s pais.osm.pbf) / 1000000 )); grande=(); heap=6; [ $mb -gt 1800 ] && heap=9; [ $mb -gt 1800 ] && grande=(--storage=mmap --nodemap-type=sparsearray)
  if ! java -Xmx${heap}g -XX:MaxDirectMemorySize=2g -jar planetiler.jar --osm-path=pais.osm.pbf --output=pais.pmtiles --download --download-dir="${FUENTES:-$w/fuentes}" --tmpdir="$w/temporal" --force "${grande[@]}" > planetiler.log 2>&1; then tail -25 planetiler.log; exit 1; fi
  tail -4 planetiler.log; ls -lh pais.pmtiles | awk '{print $5}'
  for i in $(python3 -c "import json;print(' '.join(z['id'] for z in json.load(open('z/zonas.json'))['zonas']))"); do ./pmtiles extract pais.pmtiles "g/$i/map.pmtiles" --region="z/z-$i.geojson" > /dev/null; done
  rm -f pais.pmtiles; cd "$repo"; fin
fi
rm -f "$w/pais.osm.pbf"
paso 'Paquetes'; python3 tools/mundo/empaquetar.py "$cc" "$w" "$out" "$fecha"; fin

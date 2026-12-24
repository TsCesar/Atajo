#!/usr/bin/env bash
# Live Places: construye y comprueba el paquete de lugares de un país.
#   pais.sh <CC> <salida> [base AAMMDD]
# Con «base» construye antes una generación con datos antiguos (extracto de OpenStreetMap de esa fecha y la
# versión anterior de Overture) para comprobar con datos reales la detección de cambios. No publica nada.
set -euo pipefail
cd "$(dirname "$0")/../.."
cc=${1^^}; low=${cc,,}; out=$2; base=${3:-}
w=$(mktemp -d "${RUNNER_TEMP:-/tmp}/atlas.XXXX"); mkdir -p "$out"
# Wikidata: lo que haya guardado wikidata.yml (una consulta para todos); si no hay, se pregunta por este país
wikidata() { # wikidata <carpeta>
  mkdir -p "$1"; date +%F > "$w/wd-fecha"
  if gh release download fuentes -p "wd-$low.ndjson.gz" -D "$1" 2>/dev/null; then
    python3 -c "import gzip,json,sys;print(json.loads(gzip.open(sys.argv[1],'rt').readline())['fecha'])" "$1/wd-$low.ndjson.gz" > "$w/wd-fecha"
    zcat "$1/wd-$low.ndjson.gz" | tail -n +2 > "$1/wd-$cc.ndjson"; echo "Wikidata del $(cat "$w/wd-fecha"): $(wc -l < "$1/wd-$cc.ndjson")"
  else python3 tools/atlas/wikidata.py "$1" "$cc" || true; fi
}
if [ "$cc" = ZZ ]; then
  # Lo más conocido de todo el mundo, solo con Wikidata: para buscar fuera de los países con paquete
  echo '::group::Mundo'; wikidata "$w"
  node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/construir.ts --cc ZZ --nombre Mundo --wd "$w/wd-ZZ.ndjson" --version "$(date +%F)" --datos "{\"wikidata\":\"$(cat "$w/wd-fecha")\"}" --out "$out"
  n=$(python3 -c "import json;print(json.load(open('$out/informe-zz.json'))['lugares'])"); echo "$n lugares"; [ "$n" -gt 30000 ] || { echo 'Demasiado pocos: no se publica'; exit 1; }
  rm -rf "${w:?}"; echo '::endgroup::'; exit 0
fi
json() { python3 -c "import json,sys;p=next(x for x in json.load(open('tools/mundo/paises.json')) if x['cc']=='$cc');print($1)"; }
nombre=$(json "p['nombre']"); extractos=$(json "' '.join(p['extractos'])"); comun=$(json "'--recortar 1' if p.get('comun') else ''")
paso() { echo "::group::$1"; date +%T; }
fin() { echo '::endgroup::'; }

osm() { # osm <sufijo: latest o AAMMDD> <destino>
  : > "$2"
  # El flujo de mapas ya ha descargado el país: se aprovecha
  if [ "$1" = latest ] && [ -n "${EXTRACTO:-}" ]; then
    osmium fileinfo -g header.option.osmosis_replication_timestamp "$EXTRACTO" | cut -c1-10 > "$w/osm-fecha"
    grep -q 20 "$w/osm-fecha" || date -u -d yesterday +%F > "$w/osm-fecha"
    tools/atlas/osm.sh "$EXTRACTO" "$2"; return
  fi
  for e in $extractos; do
    tools/mundo/extracto.sh "$e" "$1" "$w/e.osm.pbf"
    ls -lh "$w/e.osm.pbf" | awk '{print $5}'
    osmium fileinfo -g header.option.osmosis_replication_timestamp "$w/e.osm.pbf" | cut -c1-10 > "$w/osm-fecha"
    grep -q 20 "$w/osm-fecha" || date -u -d yesterday +%F > "$w/osm-fecha"
    tools/atlas/osm.sh "$w/e.osm.pbf" "$w/parte"
    cat "$w/parte" >> "$2"; rm -f "$w/parte" "$w/e.osm.pbf"
  done
}
construir() { # construir <versión> <carpeta de Overture> <osm> <estado anterior> <salida>
  node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/construir.ts --cc "$cc" --nombre "$nombre" $comun \
    --osm "$3" --ov "$2/ov-$cc.ndjson" --mun "$2/mun-$cc.ndjson" --wd "$w/wd/wd-$cc.ndjson" --oficial "$w/of/of-$cc.ndjson" --estado "$4" --version "$1" \
    --datos "{\"osm\":\"$(cat "$w/osm-fecha")\",\"overture\":\"$(cat "$2/release.txt")\",\"wikidata\":\"$(cat "$w/wd-fecha")\"}" --out "$5"
}

# Recuadro del país (contornos de la app), para no leer todo el mundo de Overture
caja=$(node --experimental-strip-types --no-warnings -e "
import('./web/src/api/world.ts').then(w=>{const b=w.countryBox('$cc');if(b)console.log(b.map(x=>x.toFixed(2)).join(','))})" || true)
[ -n "$caja" ] && caja="--bbox=$caja"
paso 'Wikidata y registros oficiales'
wikidata "$w/wd"
# Sin Wikidata la guía se queda sin fotos ni importancia: mejor dejar la generación anterior que publicar una peor
[ -s "$w/wd/wd-$cc.ndjson" ] || { echo "Sin datos de Wikidata para $cc: no se publica"; exit 1; }
python3 tools/atlas/oficiales.py "$w/of" "$cc" || true
touch "$w/wd/wd-$cc.ndjson"; fin
prev="$w/previo"; mkdir -p "$prev"
if [ -n "$base" ]; then
  paso "Generación de partida ($base)"
  python3 tools/atlas/overture.py "$w/ov0" "$cc" --anterior $caja
  osm "$base" "$w/base.geojsonseq"
  construir "20${base:0:2}-${base:2:2}-${base:4:2}" "$w/ov0" "$w/base.geojsonseq" "" "$prev"
  rm -rf "${w:?}/base.geojsonseq" "${w:?}/ov0"; rm -f "${prev:?}"/*.atl; fin
else
  gh release download lugares -p "estado-$low.ndjson.gz" -p "informe-$low.json" -D "$prev" 2>/dev/null || echo 'Primera generación de este país'
fi
paso 'Overture'; python3 tools/atlas/overture.py "$w/ov" "$cc" $caja; fin
paso 'OpenStreetMap'; osm latest "$w/osm.geojsonseq"; fin
paso 'Construcción'; construir "$(date +%F)" "$w/ov" "$w/osm.geojsonseq" "$prev/estado-$low.ndjson.gz" "$out"; fin
paso 'Comprobación'; node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/validar.ts "$out"/lugares-"$low"-*.atl "$out/informe-$low.json" "$prev/informe-$low.json" ${FORZAR:+--forzar}; fin
# Los contornos de municipios y regiones sirven también para repartir los mapas
if [ -n "${CONSERVAR:-}" ]; then mkdir -p "$CONSERVAR"; cp "$w/ov/mun-$cc.ndjson" "$CONSERVAR/"; fi
rm -rf "${w:?}"

#!/usr/bin/env bash
# Live Places: construye y comprueba el paquete de lugares de un país.
#   pais.sh <CC> <salida> [base AAMMDD]
# Con «base» construye antes una generación con datos antiguos (extracto de OpenStreetMap de esa fecha y la
# versión anterior de Overture) para comprobar con datos reales la detección de cambios. No publica nada.
set -euo pipefail
cd "$(dirname "$0")/../.."
cc=${1^^}; low=${cc,,}; out=$2; base=${3:-}
w=$(mktemp -d "${RUNNER_TEMP:-/tmp}/atlas.XXXX"); mkdir -p "$out"
# Wikidata: la consulta guardada por wikidata.yml (una para todos los países). Si aún no la hay, lo que ya se sabía por el
# paquete anterior. Ningún trabajo de país pregunta por su cuenta: es un servicio público que limita las consultas.
wikidata() { # wikidata <carpeta>
  mkdir -p "$1"; echo '' > "$w/wd-fecha"; local i f
  if gh release download fuentes -p "wd-$low.ndjson.gz" -D "$1" 2>/dev/null; then
    python3 -c "import gzip,json,sys;print(json.loads(gzip.open(sys.argv[1],'rt').readline())['fecha'])" "$1/wd-$low.ndjson.gz" > "$w/wd-fecha"
    zcat "$1/wd-$low.ndjson.gz" | tail -n +2 > "$1/wd-$cc.ndjson"; rm -f "$1/wd-$low.ndjson.gz"
  elif tools/atlas/previo.sh "$w" "informe-$low.json" && i=$(cat "$w/informe-$low.json"); then
    f=$(python3 -c "import json,sys;d=json.loads(sys.argv[1]);print(d['fichero']);print(d['datos'].get('wikidata') or d['version'],file=open(sys.argv[2],'w'))" "$i" "$w/wd-fecha")
    gh release download lugares -p "$f" -D "$1" && node --max-old-space-size=6000 --experimental-strip-types --no-warnings tools/atlas/wd_previo.ts "$1/$f" "$1/wd-$cc.ndjson"; rm -f "${1:?}/$f"
  fi
  # Lo más conocido del mundo, que ya está guardado, completa lo que falte: un país nuevo o con la consulta a medias
  if [ "$cc" != ZZ ] && gh release download fuentes -p wd-zz.ndjson.gz -D "$1" 2>/dev/null; then
    [ -s "$w/wd-fecha" ] && [ -n "$(tr -d '[:space:]' < "$w/wd-fecha")" ] || python3 -c "import gzip,json,sys;print(json.loads(gzip.open(sys.argv[1],'rt').readline())['fecha'])" "$1/wd-zz.ndjson.gz" > "$w/wd-fecha"
    touch "$1/wd-$cc.ndjson"; node --experimental-strip-types --no-warnings tools/atlas/wd_mundo.ts "$1/wd-zz.ndjson.gz" "$cc" "$1/wd-$cc.ndjson" > "$1/mas.ndjson" && cat "$1/mas.ndjson" >> "$1/wd-$cc.ndjson"
    mv "$1/wd-zz.ndjson.gz" "$w/fuera.gz"; rm -f "${1:?}/mas.ndjson"
  fi
  touch "$1/wd-$cc.ndjson"; echo "Wikidata: $(wc -l < "$1/wd-$cc.ndjson") fichas del $(cat "$w/wd-fecha")"
}
if [ "$cc" = ZZ ]; then
  # Lo más conocido de todo el mundo (Wikidata, si ya hay consulta) y los aeropuertos (OurAirports, dominio público): para
  # buscar fuera de los países con paquete
  echo '::group::Mundo'; wikidata "$w"; python3 tools/atlas/aeropuertos.py "$w"
  python3 - "$w" <<'PY'
import json, sys
w = sys.argv[1]; wd = [json.loads(l) for l in open(f'{w}/wd-ZZ.ndjson', encoding='utf-8')]
ya = {r.get('iata') for r in wd}
with open(f'{w}/mundo.ndjson', 'w', encoding='utf-8') as f:
    for r in wd + [r for r in map(json.loads, open(f'{w}/aeropuertos.ndjson', encoding='utf-8')) if r.get('iata') not in ya or not r.get('iata')]:
        f.write(json.dumps(r, ensure_ascii=False) + '\n')
PY
  node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/construir.ts --cc ZZ --nombre Mundo --wd "$w/mundo.ndjson" --version "$(date +%F)" --datos "{\"wikidata\":\"$(cat "$w/wd-fecha")\",\"ourairports\":\"$(date +%F)\"}" --out "$out"
  n=$(python3 -c "import json;print(json.load(open('$out/informe-zz.json'))['lugares'])")
  tools/atlas/previo.sh "$w" informe-zz.json || true; antes=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['lugares'])" "$w/informe-zz.json" 2>/dev/null || echo 0)
  echo "$n lugares (antes, $antes)"; [ "$n" -ge 8000 ] && [ "$n" -ge $((antes * 7 / 10)) ] || { echo 'Demasiado pocos: no se publica'; exit 1; }
  rm -rf "${w:?}"; echo '::endgroup::'; exit 0
fi
json() { python3 -c "import json,sys;p=next(x for x in json.load(open('tools/mundo/paises.json')) if x['cc']=='$cc');print($1)"; }
nombre=$(json "p['nombre']"); extractos=$(json "' '.join(p['extractos'])"); comun=$(json "('--recortar 1 ' if p.get('comun') else '') + ('--varios 1 ' if len(p['extractos']) > 1 else '') + ('--tope %d' % p['tope'] if p.get('tope') else '')")
paso() { echo "::group::$1"; date +%T; }
fin() { echo '::endgroup::'; }

# Cambia cuando osm.sh lee cosas que antes no leía: lo guardado con las reglas de antes no vale para rehacer el país
OSM_REGLAS=2 # 2: rutas a pie, parques para perros, zonas de baño
osm() { # osm <sufijo: latest o AAMMDD> <destino>
  : > "$2"
  # El flujo de mapas ya ha descargado el país: se aprovecha
  if [ "$1" = latest ] && [ -n "${EXTRACTO:-}" ]; then
    osmium fileinfo -g header.option.osmosis_replication_timestamp "$EXTRACTO" | cut -c1-10 > "$w/osm-fecha"
    grep -q 20 "$w/osm-fecha" || date -u -d yesterday +%F > "$w/osm-fecha"
    tools/atlas/osm.sh "$EXTRACTO" "$2"; guarda "$2"; return
  fi
  # Lo leído hace pocos días sirve para rehacer el país con reglas nuevas sin volver a pedirlo
  if [ "$1" = latest ] && [ -z "${REHACER:-}" ] && tools/atlas/guardado.sh baja "osm-$low" "$2" "${OSM_DIAS:-5}" $OSM_REGLAS; then mv "$2.fecha" "$w/osm-fecha"; return; fi
  bajar "$1" "$2" && { [ "$1" != latest ] || guarda "$2"; return; }
  # Nadie atiende: si hay algo guardado de los últimos dos meses, vale más que no publicar nada
  [ "$1" = latest ] && tools/atlas/guardado.sh baja "osm-$low" "$2" 60 && mv "$2.fecha" "$w/osm-fecha"
}
guarda() { tools/atlas/guardado.sh sube "osm-$low" "$1" "$(cat "$w/osm-fecha")" $OSM_REGLAS || echo 'No se ha podido guardar la fuente: se sigue'; }
bajar() { # bajar <latest o AAMMDD> <destino>
  : > "$2"
  for e in $extractos; do
    tools/mundo/extracto.sh "$e" "$1" "$w/e.osm.pbf" || return 1
    ls -lh "$w/e.osm.pbf" | awk '{print $5}'
    osmium fileinfo -g header.option.osmosis_replication_timestamp "$w/e.osm.pbf" | cut -c1-10 > "$w/osm-fecha"
    grep -q 20 "$w/osm-fecha" || date -u -d yesterday +%F > "$w/osm-fecha"
    tools/atlas/osm.sh "$w/e.osm.pbf" "$w/parte"
    cat "$w/parte" >> "$2"; rm -f "$w/parte" "$w/e.osm.pbf"
  done
}
construir() { # construir <versión> <carpeta de Overture> <osm> <estado anterior> <salida>
  node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/construir.ts --cc "$cc" --nombre "$nombre" $comun \
    --osm "$3" --ov "$2/ov-$cc.ndjson" --mun "$2/mun-$cc.ndjson" --wd "$w/wd/wd-$cc.ndjson" --oficial "$w/of/of-$cc.ndjson" $([ -s "$w/of/comunidad.json" ] && echo "--correcciones $w/of/comunidad.json") --estado "$4" --fuera "$w/fuera.gz" --version "$1" \
    --datos "{\"osm\":\"$(cat "$w/osm-fecha")\",\"overture\":\"$(cat "$2/release.txt")\",\"wikidata\":\"$(cat "$w/wd-fecha")\"}" --out "$5"
}

# Recuadro del país (contornos de la app), para no leer todo el mundo de Overture
caja=$(node --experimental-strip-types --no-warnings -e "
import('./web/src/api/world.ts').then(w=>{const b=w.countryBox('$cc');if(b)console.log(b.map(x=>x.toFixed(2)).join(','))})" || true)
[ -n "$caja" ] && caja="--bbox=$caja"
paso 'Wikidata y registros oficiales'
wikidata "$w/wd"
# Sin Wikidata la guía se queda sin fotos ni importancia: si ya hay una generación publicada, no se cambia por una peor
if [ ! -s "$w/wd/wd-$cc.ndjson" ] && tools/atlas/previo.sh "$w" "informe-$low.json"; then echo "Sin datos de Wikidata para $cc: no se publica"; exit 1; fi
python3 tools/atlas/oficiales.py "$w/of" "$cc" || true
# Lo que los registros dan solo con la dirección, a su portal con el callejero oficial
[ -s "$w/of/of-$cc.ndjson" ] && { python3 tools/atlas/direcciones.py "$w/of/of-$cc.ndjson" "$cc" || true; }
# Avisos de la comunidad ya aprobados, si hay un servidor de Atajo (variable ATAJO_COMUNIDAD del repositorio; sin ella, nada)
[ -n "${ATAJO_COMUNIDAD:-}" ] && { curl -fsS --max-time 60 "${ATAJO_COMUNIDAD%/}/lugares/correcciones" -o "$w/of/comunidad.json" || echo 'El servidor de la comunidad no contesta: se sigue sin sus avisos'; }
fin
prev="$w/previo"; mkdir -p "$prev"
if [ -n "$base" ]; then
  paso "Generación de partida ($base)"
  # BASE_OVERTURE=igual: solo cambia OpenStreetMap, como de una semana a otra (Overture sale una vez al mes)
  python3 tools/atlas/overture.py "$w/ov0" "$cc" $([ "${BASE_OVERTURE:-}" = igual ] || echo --anterior) $caja
  osm "$base" "$w/base.geojsonseq"
  construir "20${base:0:2}-${base:2:2}-${base:4:2}" "$w/ov0" "$w/base.geojsonseq" "" "$prev"
  [ -n "${BASE_EN:-}" ] && { mkdir -p "$BASE_EN"; cp "$prev"/lugares-*.atl "$BASE_EN/"; }
  rm -rf "${w:?}/base.geojsonseq" "${w:?}/ov0"; rm -f "${prev:?}"/*.atl; fin
else
  tools/atlas/previo.sh "$prev" "informe-$low.json" "estado-$low.ndjson.gz" || echo 'Primera generación de este país'
fi
paso 'Overture'; python3 tools/atlas/overture.py "$w/ov" "$cc" $caja; fin
paso 'OpenStreetMap'; osm latest "$w/osm.geojsonseq"; fin
paso 'Construcción'; construir "$(date +%F)" "$w/ov" "$w/osm.geojsonseq" "$prev/estado-$low.ndjson.gz" "$out"; fin
paso 'Comprobación'; node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/validar.ts "$out"/lugares-"$low"-*.atl "$out/informe-$low.json" "$prev/informe-$low.json" ${FORZAR:+--forzar}; fin
# De una semana a otra cambia muy poco: sale solo eso, para leerlo encima del último paquete entero (mas.ts). Si ha cambiado mucho, si es la
# primera vez o con ENTERO=1, sale el país entero
if [ -z "$base${ENTERO:-}" ] && [ -f "$prev/informe-$low.json" ]; then
  paso 'Solo lo que ha cambiado'
  f=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['fichero'])" "$prev/informe-$low.json")
  if gh release download lugares -p "$f" -D "$w/entero" && [ "$(sha256sum "$w/entero/$f" | cut -c1-64)" = "$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['sha256'])" "$prev/informe-$low.json")" ]; then
    node --max-old-space-size="${MEMORIA:-13000}" --experimental-strip-types --no-warnings tools/atlas/mas.ts --cc "$cc" --base "$w/entero/$f" --nuevo "$(ls "$out"/lugares-"$low"-*.atl)" --informe "$out/informe-$low.json" --antes "$prev/informe-$low.json" || echo 'Sale el país entero'
  fi
  rm -rf "${w:?}/entero"; fin
fi
# Los contornos de municipios y regiones sirven también para repartir los mapas
if [ -n "${CONSERVAR:-}" ]; then mkdir -p "$CONSERVAR"; cp "$w/ov/mun-$cc.ndjson" "$CONSERVAR/"; cp "$w/ov/pais-$cc.ndjson" "$CONSERVAR/" 2>/dev/null || true; fi
rm -rf "${w:?}"

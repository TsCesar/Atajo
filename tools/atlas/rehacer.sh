#!/usr/bin/env bash
# Rehace con las reglas de hoy los paquetes publicados de unos países, uno detrás de otro, sin volver a pedir sus datos:
#   rehacer.sh <carpeta para las fichas> <CC>...
# «GR:antes» parte de la versión anterior de ese país: para cuando una regla ha quitado lo que no debía.
# Usa el paquete y el informe de la Release «lugares» y los contornos de la Release «fuentes». Si uno falla, sigue con los demás.
set -uo pipefail
cd "$(dirname "$0")/../.."; mkdir -p "$1"; fichas=$(cd "$1" && pwd); shift
w=$(mktemp -d "${RUNNER_TEMP:-/tmp}/rehacer.XXXX"); mal=0
gh release download fuentes -p contornos.tar.zst -D "$w" && mkdir "$w/cont" && zstd -dc "$w/contornos.tar.zst" | tar -C "$w/cont" -xf - || { echo 'Sin contornos'; exit 1; }
rm -f "$w/contornos.tar.zst"
gh release download lugares -p lugares.json -D "$w"
# Lo más conocido del mundo, de la consulta de Wikidata ya guardada: completa los países que no tienen una propia entera
gh release download fuentes -p wd-zz.ndjson.gz -D "$w" || echo 'Sin la lista de lo más conocido: se sigue sin ella'
for cc in "$@"; do
  antes=''; case $cc in *:antes) antes=1; cc=${cc%:antes};; esac
  low=${cc,,}; d="$w/$low"; mkdir -p "$d/out"; echo "::group::$cc"; date +%T
  tools/atlas/previo.sh "$d" "informe-$low.json" &&
  read -r f n m < <(python3 -c "import json,sys
i=json.load(open(sys.argv[1])); a=json.load(open(sys.argv[2]))['paises'][i['cc']]['antes'] if sys.argv[3:] else {'f':i['fichero'],'n':i['lugares']}
print(a['f'],a['n'],((a.get('mas') or {}).get('f') or '-') if sys.argv[3:] else (i.get('mas') or {}).get('fichero') or '-')" "$d/informe-$low.json" "$w/lugares.json" $antes) &&
  gh release download lugares -p "$f" -D "$d" && { [ "$m" = - ] || gh release download lugares -p "$m" -D "$d"; } &&
  { [ "$cc" = ZZ ] || [ ! -f "$w/wd-zz.ndjson.gz" ] || node --experimental-strip-types --no-warnings tools/atlas/wd_mundo.ts "$w/wd-zz.ndjson.gz" "$cc" > "$d/conocidos.ndjson"; } &&
  node --max-old-space-size="${MEMORIA:-14000}" --experimental-strip-types --no-warnings tools/atlas/rehacer.ts --cc "$cc" --wd "$d/conocidos.ndjson" --fuera "$w/wd-zz.ndjson.gz" --paquete "$d/$f" $([ "$m" = - ] || echo "--mas $d/$m") --informe "$d/informe-$low.json" --n "$n" --mun "$w/cont/mun-$cc.ndjson" --out "$d/out" &&
  { [ "$cc" = ZZ ] || node --max-old-space-size="${MEMORIA:-14000}" --experimental-strip-types --no-warnings tools/atlas/validar.ts "$d"/out/lugares-"$low"-*.atl "$d/out/informe-$low.json" "$d/informe-$low.json"; } &&
  # Si las reglas de hoy cambian poco, sale solo eso (mas.ts), como de una semana a otra: nadie vuelve a bajar el país entero
  { [ "$cc" = ZZ ] || [ -n "$antes" ] || node --max-old-space-size="${MEMORIA:-14000}" --experimental-strip-types --no-warnings tools/atlas/mas.ts --cc "$cc" --base "$d/$f" --nuevo "$(ls "$d"/out/lugares-"$low"-*.atl)" --informe "$d/out/informe-$low.json" --antes "$d/informe-$low.json" || echo 'Sale el país entero'; } &&
  python3 tools/atlas/publicar.py subir "$d/out" && cp "$d/out/ficha-$low.json" "$fichas/" || { mal=1; echo "::error title=Registro::$cc no se ha podido rehacer: sigue la versión publicada"; }
  rm -rf "${d:?}"; echo '::endgroup::'
done
rm -rf "${w:?}"; exit $mal

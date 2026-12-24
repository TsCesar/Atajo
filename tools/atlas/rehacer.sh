#!/usr/bin/env bash
# Rehace con las reglas de hoy los paquetes publicados de unos países, uno detrás de otro, sin volver a pedir sus datos:
#   rehacer.sh <carpeta para las fichas> <CC>...
# Usa el paquete y el informe de la Release «lugares» y los contornos de la Release «fuentes». Si uno falla, sigue con los demás.
set -uo pipefail
cd "$(dirname "$0")/../.."; mkdir -p "$1"; fichas=$(cd "$1" && pwd); shift
w=$(mktemp -d "${RUNNER_TEMP:-/tmp}/rehacer.XXXX"); mal=0
gh release download fuentes -p contornos.tar.zst -D "$w" && mkdir "$w/cont" && zstd -dc "$w/contornos.tar.zst" | tar -C "$w/cont" -xf - || { echo 'Sin contornos'; exit 1; }
rm -f "$w/contornos.tar.zst"
for cc in "$@"; do
  low=${cc,,}; d="$w/$low"; mkdir -p "$d/out"; echo "::group::$cc"; date +%T
  gh release download lugares -p "informe-$low.json" -D "$d" &&
  f=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['fichero'])" "$d/informe-$low.json") &&
  gh release download lugares -p "$f" -D "$d" &&
  node --max-old-space-size="${MEMORIA:-14000}" --experimental-strip-types --no-warnings tools/atlas/rehacer.ts --cc "$cc" --paquete "$d/$f" --informe "$d/informe-$low.json" --mun "$w/cont/mun-$cc.ndjson" --out "$d/out" &&
  { [ "$cc" = ZZ ] || node --max-old-space-size="${MEMORIA:-14000}" --experimental-strip-types --no-warnings tools/atlas/validar.ts "$d"/out/lugares-"$low"-*.atl "$d/out/informe-$low.json" "$d/informe-$low.json"; } &&
  python3 tools/atlas/publicar.py subir "$d/out" && cp "$d/out/ficha-$low.json" "$fichas/" || { mal=1; echo "::error title=Registro::$cc no se ha podido rehacer: sigue la versión publicada"; }
  rm -rf "${d:?}"; echo '::endgroup::'
done
rm -rf "${w:?}"; exit $mal

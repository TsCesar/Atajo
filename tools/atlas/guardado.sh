#!/usr/bin/env bash
# Fuentes ya leídas, guardadas en la Release «fuentes»: rehacer un país porque han cambiado las reglas no vuelve a pedir nada a
# los servidores de origen, y si uno no atiende se usa lo último que dio.
#   guardado.sh baja <nombre> <destino> <días> [reglas]    copia a <destino> lo guardado si tiene como mucho esos días y se leyó con
#                                                 esas reglas o posteriores; escribe la fecha de los datos en <destino>.fecha.
#                                                 Falla si no lo hay, es más viejo o le falta lo que ahora se lee
#   guardado.sh sube <nombre> <origen> <fecha> [reglas]    guarda <origen> con la fecha de los datos y las reglas con que se ha leído
set -euo pipefail
cmd=$1 n=$2 f=$3 x=$4 g=${5:-0}
t=$(mktemp -d); trap 'rm -rf "${t:?}"' EXIT
if [ "$cmd" = baja ]; then
  gh release download fuentes -p "$n.zst" -D "$t" 2>/dev/null || exit 1
  zstd -dqc --long=27 "$t/$n.zst" | head -1 > "$t/cabeza" || true
  read -r fecha bajado reglas < <(python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(d['fecha'],d['bajado'],d.get('reglas',1))" "$t/cabeza")
  dias=$(( ($(date +%s) - $(date -d "$bajado" +%s)) / 86400 ))
  [ "$dias" -le "$x" ] || { echo "$n: guardado hace $dias días" >&2; exit 1; }
  [ "$reglas" -ge "$g" ] || { echo "$n: guardado con reglas anteriores ($reglas); se vuelve a leer" >&2; exit 1; }
  zstd -dqc --long=27 "$t/$n.zst" | tail -n +2 > "$f"
  echo "$fecha" > "$f.fecha"; echo "$n: guardado el $bajado, datos del $fecha"
else
  { echo "{\"fecha\":\"$x\",\"bajado\":\"$(date -u +%F)\",\"reglas\":$([ "$g" = 0 ] && echo 1 || echo "$g")}"; cat "$f"; } | zstd -q -9 -T0 --long=27 -o "$t/$n.zst"
  gh release view fuentes > /dev/null 2>&1 || gh release create fuentes --prerelease --title 'Fuentes intermedias' --notes 'Datos intermedios para generar los paquetes de lugares. No los usa la app.' || true
  for i in 1 2 3; do gh release upload fuentes "$t/$n.zst" --clobber && { echo "$n guardado: $(stat -c %s "$t/$n.zst") bytes"; exit 0; }; sleep $((i * 15)); done
  exit 1
fi

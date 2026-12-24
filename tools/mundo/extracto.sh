#!/usr/bin/env bash
# Descarga un extracto de OpenStreetMap: extracto.sh <ruta de Geofabrik, europe/spain> <latest|AAMMDD> <destino>
# Geofabrik es la fuente. Si no atiende (limita las descargas por dirección IP), se usan los extractos diarios de
# OpenStreetMap Francia, que cubren casi todos los países; los fechados solo están en Geofabrik.
set -uo pipefail
e=$1 v=$2 o=$3 UA='Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'
negado=0
# Un 403 o un 429 es una negativa: se espera lo que pida y, si sigue, se deja (salida 29) sin probar por otro lado
baja() {
  local c; c=$(curl -fsSL --connect-timeout 20 --speed-limit 20000 --speed-time 90 --retry "$2" --retry-delay "$3" --retry-all-errors -A "$UA" -o "$o" -w '%{http_code}' "$1"); local r=$?
  case "$c" in 403|429) negado=1;; esac
  [ $r = 0 ] && osmium fileinfo "$o" > /dev/null 2>&1
}
baja "https://download.geofabrik.de/$e-$v.osm.pbf" 2 20 && { echo "Geofabrik: $e"; exit 0; }
if [ "$v" = latest ]; then
  f=${e//-/_}
  case $e in europe/great-britain|europe/united-kingdom) f=europe/united_kingdom;; asia/gcc-states) f=;; esac
  if [ -n "$f" ] && baja "https://download.openstreetmap.fr/extracts/$f-latest.osm.pbf" 2 20; then echo "OpenStreetMap Francia: $f"; exit 0; fi
fi
baja "https://download.geofabrik.de/$e-$v.osm.pbf" 5 45 && { echo "Geofabrik (tras esperar): $e"; exit 0; }
echo "No se ha podido descargar $e"; [ $negado = 1 ] && exit 29; exit 1

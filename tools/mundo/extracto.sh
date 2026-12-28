#!/usr/bin/env bash
# Descarga un extracto de OpenStreetMap: extracto.sh <ruta de Geofabrik, europe/spain> <latest|AAMMDD> <destino>
# Geofabrik es la fuente. Si no atiende (limita las descargas por dirección IP), se usan los extractos diarios de
# OpenStreetMap Francia, que cubren casi todos los países; los fechados solo están en Geofabrik. Si ninguno de los dos
# atiende, no se insiste desde otra máquina: el país se queda con lo que tenía hasta la siguiente generación.
set -uo pipefail
e=$1 v=$2 o=$3 UA='Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)'
baja() { curl -fsSL --connect-timeout 20 --speed-limit 20000 --speed-time 90 --retry "$2" --retry-delay "$3" --retry-connrefused --retry-all-errors -A "$UA" -o "$o" "$1"; r=$?; [ $r = 0 ] && osmium fileinfo "$o" > /dev/null 2>&1; }
# Desde 2026 cada extracto está en su carpeta (index-v1.json); la dirección de antes solo se prueba si la nueva no existe
geofabrik() { baja "https://download.geofabrik.de/$e/${e##*/}-$v.osm.pbf" "$1" "$2" || { [ $r = 22 ] && baja "https://download.geofabrik.de/$e-$v.osm.pbf" "$1" "$2"; }; }
# «fr:central-america/barbados»: islas y territorios que Geofabrik solo tiene dentro de un extracto enorme
if [ "${e#fr:}" != "$e" ]; then
  baja "https://download.openstreetmap.fr/extracts/${e#fr:}-latest.osm.pbf" 4 30 && { echo "OpenStreetMap Francia: ${e#fr:}"; exit 0; }
  echo "No se ha podido descargar ${e#fr:}: se intentará en la próxima generación"; exit 1
fi
geofabrik 2 20 && { echo "Geofabrik: $e"; exit 0; }
if [ "$v" = latest ]; then
  f=${e%%/*}/$(tr - _ <<< "${e#*/}")
  # Allí España, Portugal o Senegal van en varios trozos, y algunos países se llaman de otra forma
  case $e in
    europe/great-britain|europe/united-kingdom) f=europe/united_kingdom;; asia/gcc-states) f='asia/saudi_arabia asia/united_arab_emirates asia/qatar asia/kuwait asia/bahrain asia/oman';;
    europe/spain) f='europe/spain africa/spain/ceuta africa/spain/melilla';; africa/canary-islands) f=africa/spain/canarias;; europe/azores) f=europe/portugal/azores;;
    africa/senegal-and-gambia) f='africa/senegal africa/gambia';; asia/malaysia-singapore-brunei) f='asia/malaysia asia/singapore asia/brunei';;
    africa/congo-democratic-republic) f=africa/congo_kinshasa;;
    australia-oceania/fiji) f='oceania/fiji_east oceania/fiji_west';; australia-oceania/kiribati) f='oceania/kiribati_east oceania/kiribati_west';; australia-oceania/polynesie-francaise) f=oceania/polynesie;;
    australia-oceania/*) f=oceania/$(tr - _ <<< "${e#*/}");;
    russia) f=$(printf 'russia/%s_federal_district ' central far_eastern north_caucasian northwestern siberian southern ural volga);;
  esac
  n=0
  for x in $f; do baja "https://download.openstreetmap.fr/extracts/$x-latest.osm.pbf" 2 20 && mv "$o" "$o.$n.osm.pbf" && n=$((n + 1)) || break; done
  if [ "$n" -gt 0 ] && [ "$n" = "$(wc -w <<< "$f")" ]; then
    # De horas distintas, dos trozos vecinos pueden traer el mismo nodo en dos versiones: se queda la última
    if [ "$n" = 1 ]; then mv "$o.0.osm.pbf" "$o"; else osmium merge -H "$o".[0-9].osm.pbf -o "$o.osh.pbf" --overwrite && osmium time-filter "$o.osh.pbf" -o "$o" -f pbf --overwrite; rm -f "$o".[0-9].osm.pbf "$o.osh.pbf"; fi
    echo "OpenStreetMap Francia: $f"; exit 0
  fi
  rm -f "$o".[0-9].osm.pbf
fi
geofabrik 5 45 && { echo "Geofabrik (tras esperar): $e"; exit 0; }
echo "No se ha podido descargar $e: se conserva lo publicado y se intentará en la próxima generación"; exit 1

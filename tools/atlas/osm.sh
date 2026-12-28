#!/usr/bin/env bash
# Lugares de OpenStreetMap de un extracto (.osm.pbf) → GeoJSON por líneas, con el identificador y la fecha
# de la última edición de cada objeto. Uso: osm.sh <extracto.osm.pbf> <salida.geojsonseq>
set -euo pipefail
in=$1; out=$2; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/filtros" <<'F'
nwr/amenity
nwr/shop
nwr/office
nwr/craft
nwr/healthcare
nwr/tourism
nwr/historic
nwr/heritage
nwr/leisure=sports_centre,fitness_centre,stadium,swimming_pool,golf_course,marina,park,garden,nature_reserve,water_park,sports_hall,escape_game,amusement_arcade,bowling_alley,ice_rink,track,beach_resort,adult_gaming_centre,miniature_golf,horse_riding,dance,hackerspace,playground,pitch,dog_park,bathing_place,swimming_area,indoor_play,trampoline_park,sauna,fitness_station
nwr/natural=beach,peak,volcano,cave_entrance,hot_spring,geyser,glacier,arch,rock,cliff,bay,cape
nwr/waterway=waterfall
nwr/geological
nwr/man_made=lighthouse,tower,windmill,watermill,observatory,obelisk,works,bridge,pier
nwr/railway=station,halt
nwr/public_transport=station
nwr/aeroway=aerodrome,terminal,heliport
nwr/highway=services,rest_area
nwr/landuse=industrial,commercial,retail,cemetery,port,winter_sports
nwr/industrial
nwr/place=city,town,village,hamlet,isolated_dwelling,suburb,quarter,neighbourhood,locality,square,island,islet,borough
nwr/emergency=ambulance_station
nwr/building=church,cathedral,chapel,mosque,temple,synagogue,monastery,castle,palace,stadium,train_station
nwr/sport=karting,motor
nwr/disused:amenity
nwr/disused:shop
nwr/disused:tourism
nwr/was:amenity
nwr/was:shop
nwr/abandoned:amenity
nwr/abandoned:shop
nwr/removed:shop
nwr/removed:amenity
F
osmium tags-filter "$in" -e "$tmp/filtros" -o "$tmp/l.osm.pbf" --overwrite
osmium export "$tmp/l.osm.pbf" -f geojsonseq -x print_record_separator=false -u type_id -a timestamp --geometry-types=point,polygon -o "$out" --overwrite 2> "$tmp/err" || { tail -5 "$tmp/err"; exit 1; }
# Rutas a pie señalizadas: con su longitud y su trazado, que `osmium export` no da. Sin compilador se sigue sin ellas
bin=${SENDEROS:-/tmp/atajo-senderos}; [ -x "$bin" ] || g++ -std=c++17 -O2 -o "$bin" "$(dirname "$0")/senderos.cpp" -lz -lpthread -lexpat -lbz2 || echo 'Sin rutas a pie: no se ha podido compilar'
[ ! -x "$bin" ] || { osmium tags-filter "$in" r/route=hiking,foot,walking -o "$tmp/s.osm.pbf" --overwrite && "$bin" "$tmp/s.osm.pbf" "$out"; } || echo 'Sin rutas a pie en este extracto'
wc -l "$out"

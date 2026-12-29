#!/usr/bin/env bash
# Nombres de ciudades y regiones en otros idiomas, a la Release de fuentes; y qué extractos de islas hay para lo que falta del catálogo
cd "$(dirname "$0")/../.."
python3 tools/mundo/nombres.py /tmp/nombres.tsv.gz && ls -l /tmp/nombres.tsv.gz && gh release upload fuentes /tmp/nombres.tsv.gz --clobber && echo SUBIDO
for d in central-america africa asia oceania antarctica europe south-america; do echo "== $d"; curl -fsSL --max-time 40 -A 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)' "https://download.openstreetmap.fr/extracts/$d/" | grep -oE 'href="[^"]*-latest\.osm\.pbf"' | sed 's/href="//; s/-latest.*//' | tr '\n' ' '; echo; done

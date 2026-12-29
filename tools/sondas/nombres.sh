#!/usr/bin/env bash
# Nombres de ciudades y regiones en otros idiomas, a la Release de fuentes; y qué extractos de islas hay para lo que falta del catálogo
cd "$(dirname "$0")/../.."
python3 tools/mundo/nombres.py /tmp/nombres.tsv.gz && ls -l /tmp/nombres.tsv.gz && gh release upload fuentes /tmp/nombres.tsv.gz --clobber && echo SUBIDO

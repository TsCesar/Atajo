#!/usr/bin/env bash
# Regiones del mundo para la app (tools/mundo/regiones_mundo.py): la última línea es el JSON
python3 ../mundo/regiones_mundo.py /tmp/regiones.json; echo; cat /tmp/regiones.json; echo

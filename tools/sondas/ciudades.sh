#!/usr/bin/env bash
# Nomenclátor de ciudades (tools/mundo/ciudades.py): la última línea es el JSON que se incluye en la app
python3 ../mundo/ciudades.py /tmp/ciudades.json; echo; cat /tmp/ciudades.json; echo

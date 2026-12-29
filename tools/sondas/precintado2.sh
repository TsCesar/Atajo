#!/usr/bin/env bash
# Segundo juego precintado: misma receta y otra semilla (tools/search-bench/generar4.py). Aquí solo se ven los totales; los casos van a otro fichero
pip install -q openpyxl
SEMILLA=20261229 python3 ../search-bench/generar4.py ../../out/casos-rc4-precintado-2.txt

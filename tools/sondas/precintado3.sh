#!/usr/bin/env bash
# Tercer juego precintado, para la RC5: misma receta y otra semilla (tools/search-bench/generar4.py). Aquí solo se ven los totales; los casos van a otro fichero
pip install -q openpyxl
SEMILLA=20261230 python3 ../search-bench/generar4.py ../../out/casos-rc5-precintado.txt

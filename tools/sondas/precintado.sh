#!/usr/bin/env bash
# Genera el juego de pruebas precintado (tools/search-bench/generar4.py). Aquí solo se ven los totales; los casos van a otro fichero
pip install -q openpyxl
python3 ../search-bench/generar4.py ../../out/casos-rc4-precintado.txt

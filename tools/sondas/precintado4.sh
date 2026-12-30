#!/usr/bin/env bash
# Cuarto juego precintado, para la medida final de la RC5: el tercero se abrió para corregir lo que enseñó. Misma receta y otra semilla.
pip install -q openpyxl
SEMILLA=20261231 python3 ../search-bench/generar4.py ../../out/casos-rc5-precintado-2.txt

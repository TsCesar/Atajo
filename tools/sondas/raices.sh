#!/usr/bin/env bash
# Certificados raíz que necesita Atajo en los Android de antes del 14 (tools/raices/generar.py). El PEM va al final, en base64.
pip install -q 'cryptography>=42' certifi
python3 -W ignore ../raices/generar.py /tmp/raices.pem /tmp/raices.txt || exit 1
echo '@@PEM'; gzip -9c /tmp/raices.pem | base64 -w0; echo

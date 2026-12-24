#!/usr/bin/env bash
# ¿Cae cada población conocida en su municipio? Contornos reales de Overture, con el localizador que usa la cadena.
cd "$(dirname "$0")/../.."; d=$(mktemp -d)
cc=$(curl -sL https://github.com/TsCesar/Atajo/releases/download/lugares/lugares.json | python3 -c "import json,sys;print(','.join(c for c in json.load(sys.stdin)['paises'] if c!='ZZ'))")
python3 tools/atlas/overture.py "$d" "$cc" --solo-contornos || exit 1
ls "$d" | wc -l
node --max-old-space-size=6000 --experimental-strip-types --no-warnings tools/atlas/contornos.ts "$d" ${cc//,/ }

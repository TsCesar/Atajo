#!/usr/bin/env bash
# Contornos administrativos de los países publicados (Overture): se guardan juntos en la Release «fuentes» para no volver a
# pedirlos y se comprueba que cada población conocida cae en su municipio.
cd "$(dirname "$0")/../.."; d=$(mktemp -d)
cc=$(python3 -c "import json;print(','.join(p['cc'] for p in json.load(open('tools/mundo/paises.json'))))")
python3 tools/atlas/overture.py "$d" "$cc" --solo-contornos || exit 1
ls "$d" | wc -l; du -sh "$d"
tar -C "$d" -cf - . | zstd -q -19 -T0 -o /tmp/contornos.tar.zst && ls -l /tmp/contornos.tar.zst && gh release upload fuentes /tmp/contornos.tar.zst --clobber -R TsCesar/Atajo && echo guardado

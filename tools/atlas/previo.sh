#!/usr/bin/env bash
# Baja lo que dejó la generación anterior: previo.sh <carpeta> <fichero>...  Está en la Release «lugares-estado»; lo de antes de la
# RC4, en «lugares». Falla si falta alguno.
set -uo pipefail
d=$1; shift; mal=0
for f in "$@"; do gh release download lugares-estado -p "$f" -D "$d" --clobber 2>/dev/null || gh release download lugares -p "$f" -D "$d" --clobber 2>/dev/null || mal=1; done
exit $mal

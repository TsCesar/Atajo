#!/usr/bin/env bash
# Zonas de bajas emisiones → zonas-emisiones.json en la Release de datos «mapas». Lo llaman camiones.yml (al cambiar el lector) y
# wikidata.yml (una vez al mes). Si una fuente falla se queda lo publicado de ella; si fallan todas, no se toca nada.
set -euo pipefail
cd "$(dirname "$0")/../.."
( cd web && npm ci --no-audit --no-fund --silent )
curl -fsSL -o anterior.json https://github.com/TsCesar/Atajo/releases/download/mapas/zonas-emisiones.json || rm -f anterior.json
node --experimental-strip-types --no-warnings tools/camion/zonas.ts zonas-emisiones.json anterior.json 2>&1 | tee zonas-registro.txt
gh release upload mapas zonas-emisiones.json zonas-registro.txt --clobber

#!/usr/bin/env bash
# Cuánto se baja de verdad al actualizar los lugares de un país: dos generaciones con las mismas reglas, una con los datos de hace una
# semana (o de un mes) y otra con los de hoy. Primero, trozo a trozo, como lo hace el teléfono con un fichero que se reemplaza
# (Deltas.java); después, con un paquete aparte de lo que ha cambiado, que es como se publica (tools/atlas/mas.ts). No publica nada.
set -uo pipefail
cd ../..; export RUNNER_TEMP="${RUNNER_TEMP:-/tmp}" BASE_OVERTURE=igual
{ sudo apt-get update -qq && sudo apt-get install -y -qq osmium-tool g++; } > /dev/null 2>&1
g++ -O2 -std=c++17 -o /tmp/trozos tools/mundo/trozos.cpp
semana=$(date -u -d '7 days ago' +%y%m%d); mes=$(date -u +%y%m)01
for que in ${QUE:-LU:$semana PT:$semana PT:$mes}; do
  cc=${que%%:*}; antes=${que#*:}
  rm -rf /tmp/base /tmp/nuevo /tmp/mas; ok=
  for d in "$antes" "$(date -u +%y%m)01"; do BASE_EN=/tmp/base tools/atlas/pais.sh "$cc" /tmp/nuevo "$d" > /tmp/reg.txt 2>&1 && { ok=$d; break; }; tail -3 /tmp/reg.txt; done
  [ -n "$ok" ] || { echo "$cc: no se ha podido"; continue; }
  /tmp/trozos /tmp/base/lugares-*.atl /tmp/a.idx > /dev/null; /tmp/trozos /tmp/nuevo/lugares-*.atl /tmp/b.idx > /dev/null
  python3 - "$cc" "$ok" /tmp/a.idx /tmp/b.idx /tmp/base /tmp/nuevo <<'PY'
import glob, json, os, struct, sys
cc, d, a, b, base, nuevo = sys.argv[1:]
def lee(f):
    x = open(f, 'rb').read(); n = struct.unpack('<I', x[4:8])[0]; return [struct.unpack('<IQ', x[8 + i * 12:20 + i * 12]) for i in range(n)]
A, B = lee(a), lee(b); have = {h for _, h in A}; need = sum(l for l, h in B if h not in have); tot = sum(l for l, _ in B)
inf = json.load(open(glob.glob(f'{nuevo}/informe-*.json')[0]))
print(f"{cc}: datos del 20{d[:2]}-{d[2:4]}-{d[4:]} a {inf['datos']}; paquete {tot/1e6:.1f} MB en {len(B)} trozos; hay que bajar {need/1e6:.2f} MB ({100*need/tot:.1f} %) y el índice, {os.path.getsize(b)/1e3:.0f} kB; lugares {inf['lugares']}; cambios {json.dumps(inf.get('cambios') or {}, ensure_ascii=False)[:300]}")
PY
  mkdir -p /tmp/mas; cp /tmp/nuevo/lugares-*.atl /tmp/nuevo/informe-*.json /tmp/mas/
  node --max-old-space-size=12000 --experimental-strip-types --no-warnings tools/atlas/mas.ts --cc "$cc" --base "$(ls /tmp/base/lugares-*.atl)" --nuevo "$(ls /tmp/mas/lugares-*.atl)" --informe "$(ls /tmp/mas/informe-*.json)" --tope 9 2>&1 | sed 's/^/    /'
done

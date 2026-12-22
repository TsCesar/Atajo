#!/usr/bin/env python3
"""Catálogo de regiones que lee la app (offline/catalog.ts) a partir de carpetas generadas con build_region.py.

    python3 tools/regiones/catalog.py salida/catalogo.json https://servidor/regiones/ salida/madrid salida/andorra-prueba

Cada región se descarga de `<base><id>/<fichero>` (o de `<base><id>-<fichero>` con CATALOGO_PLANO=1, para los
adjuntos de una Release de GitHub, que no admiten carpetas). El catálogo incluye el region.json completo, así que la
app sabe qué va a instalar y comprueba el SHA-256 de cada fichero antes de usarlo.
"""
import datetime, json, os, sys

if len(sys.argv) < 4:
    sys.exit(__doc__)
out, base, dirs = sys.argv[1], sys.argv[2].rstrip('/') + '/', sys.argv[3:]
regions = []
for d in dirs:
    m = json.load(open(os.path.join(d, 'region.json'), encoding='utf-8'))
    regions.append({
        'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'version': m.get('version') or m.get('built'),
        'bbox': m['bbox'], 'base': f"{base}{m['id']}-" if os.environ.get('CATALOGO_PLANO') else f"{base}{m['id']}/", 'files': {k: {'size': v['size'], 'sha256': v['sha256']} for k, v in m['files'].items()},
        'manifest': m,
    })
json.dump({'v': 1, 'updated': datetime.date.today().isoformat(), 'regions': regions}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'{len(regions)} regiones → {out}')

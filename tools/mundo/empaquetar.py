#!/usr/bin/env python3
"""Junta mapa, rutas y búsqueda de cada zona en un fichero .atz (uno detrás de otro, sin comprimir de más) y
escribe la ficha del país. La app descarga cada parte por rangos y comprueba su huella; el mapa se puede leer
también en línea, solo las teselas de un municipio o del corredor de una ruta.

Detrás va el índice de trozos del mapa (trozos.cpp): con él, quien ya tiene la zona baja solo lo que ha cambiado. No está en
`files` para que las versiones anteriores de la app no lo tomen por un fichero más.

Uso: empaquetar.py <CC> <trabajo> <salida> <fecha de los datos>
"""
import hashlib, json, os, subprocess, sys

cc, w, out, fecha = sys.argv[1:5]
Z = json.load(open(f'{w}/z/zonas.json'))
P = next(p for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'paises.json'))) if p['cc'] == cc)
tag = fecha.replace('-', '')[2:]


def pack(i, d, names):
    f = f'{i}-{tag}.atz'; files = {}; off = 0
    with open(f'{out}/{f}', 'wb') as o:
        for n in names:
            p = f'{d}/{n}'
            if not os.path.exists(p):
                continue
            h = hashlib.sha256(); size = 0
            with open(p, 'rb') as r:
                while b := r.read(1 << 22):
                    o.write(b); h.update(b); size += len(b)
            files[n] = [off, size, h.hexdigest()]; off += size
        x = {}
        for n in files:
            if n.endswith('.pmtiles') and not subprocess.run([f'{w}/trozos', f'{d}/{n}', f'{d}/{n}.idx'], stdout=subprocess.DEVNULL).returncode:
                b = open(f'{d}/{n}.idx', 'rb').read(); o.write(b); x[n] = [off, len(b)]; off += len(b)
    if off > 2_000_000_000:
        sys.exit(f'{f}: {off / 1e6:.0f} MB, más de lo que admite un fichero publicado; hay que partir la zona')
    return f, files, off, {'x': x} if x else {}


zones, total = [], 0
for z in Z['zonas']:
    d = f"{w}/g/{z['id']}"
    c = json.load(open(f'{d}/cuentas.json'))
    if c['counts']['edges'] < 10:
        continue
    f, files, size, x = pack(z['id'], d, ['map.pmtiles', 'routing.bin.gz', 'search.json.gz'])
    raw = lambda n: int.from_bytes(open(f'{d}/{n}', 'rb').read()[-4:], 'little')
    zones.append({'id': z['id'], 'n': z['nombre'], **({'r': z['region']} if z['region'] else {}), 'b': c['bbox'] if c['bbox'][0] <= c['bbox'][2] else z['bbox'], 'p': z['contorno'], 'v': fecha, 'f': f, 'files': files, **x, 'raw': raw('routing.bin.gz'), 'c': {k: c['counts'][k] for k in ('edges', 'streets', 'addresses', 'pois', 'truckWays', 'truckRules')}})
    total += size
red = None
if os.path.exists(f'{w}/g/red/routing.bin.gz'):
    c = json.load(open(f'{w}/g/red/cuentas.json'))
    f, files, size, _ = pack(f'{cc.lower()}-red', f'{w}/g/red', ['routing.bin.gz'])
    red = {'id': f'{cc.lower()}-red', 'n': f"Carreteras principales de {P['nombre']}", 'b': c['bbox'], 'v': fecha, 'f': f, 'files': files, 'c': {'edges': c['counts']['edges']}}
    total += size
b = [min(z['b'][0] for z in zones), min(z['b'][1] for z in zones), max(z['b'][2] for z in zones), max(z['b'][3] for z in zones)]
ficha = {'v': 2, 'cc': cc, 'n': P['nombre'], 'k': P['continente'], 'datos': fecha, 't': total, 'b': b, 'zonas': zones, **({'red': red} if red else {})}
json.dump(ficha, open(f'{out}/zonas-{cc.lower()}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f"{cc}: {len(zones)} zonas, {total / 1e6:.0f} MB")

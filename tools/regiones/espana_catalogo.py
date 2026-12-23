#!/usr/bin/env python3
"""Catálogo de regiones de España para la app (ver .github/workflows/regiones-espana.yml).

  espana_catalogo.py manifiesto-mapa espana.json <comunidad> mapa.pmtiles fuente.osm.pbf  > region.json
      Descripción (region.json, formato 1) de un paquete que solo trae el mapa de una comunidad.

  espana_catalogo.py catalogo espana.json <carpeta de manifiestos> viejo.json <base>  > catalogo.json
      Une las regiones nuevas con las ya publicadas y añade los grupos que la app descarga de una vez:
      cada comunidad (su mapa, sus provincias y la red principal) y España entera.
"""
import datetime
import hashlib
import json
import os
import sys


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def data_date(pbf):
    try:
        import osmium
        ts = osmium.io.Reader(pbf, osmium.osm.osm_entity_bits.NOTHING).header().get('osmosis_replication_timestamp')
        if ts:
            return ts[:10]
    except Exception:  # noqa: BLE001
        pass
    return datetime.date.today().isoformat()


def comunidades(path):
    return {c['id']: c for c in json.load(open(path, encoding='utf-8'))['comunidades']}


def manifiesto_mapa(esp, cid, pmtiles, pbf):
    c = comunidades(esp)[cid]
    today = datetime.date.today().isoformat()
    m = {
        'format': 1, 'id': f'mapa-{cid}', 'name': f'Mapa de {c["nombre"]}', 'kind': 'mapa',
        'version': data_date(pbf), 'built': today, 'bbox': c['bbox'], 'modes': [], 'counts': {},
        'files': {'map.pmtiles': {'size': os.path.getsize(pmtiles), 'sha256': sha256(pmtiles)}},
        'attribution': '© colaboradores de OpenStreetMap (ODbL); mapa © OpenMapTiles (CC BY 4.0), generado con Planetiler',
        'source': os.path.basename(pbf),
    }
    json.dump(m, sys.stdout, ensure_ascii=False, indent=1)


def catalogo(esp, folder, old_path, base):
    com = comunidades(esp)
    base = base.rstrip('/') + '/'
    new = {}
    for f in sorted(os.listdir(folder)):
        if not f.endswith('.json'):
            continue
        m = json.load(open(os.path.join(folder, f), encoding='utf-8'))
        new[m['id']] = {
            'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'version': m.get('version') or m.get('built'),
            'bbox': m['bbox'], 'base': f"{base}{m['id']}-",
            'files': {k: {'size': v['size'], 'sha256': v['sha256']} for k, v in m['files'].items()},
            'manifest': m,
        }
    try:
        old = json.load(open(old_path, encoding='utf-8')).get('regions', [])
    except Exception:  # noqa: BLE001
        old = []
    regions = [r for r in old if r.get('id') not in new] + list(new.values())
    have = {r['id'] for r in regions}
    groups = []
    every = []
    missing_all = []
    for cid, c in com.items():
        members = [x for x in [f'mapa-{cid}', *[p['id'] for p in c['provincias']], 'espana-red-principal'] if x in have]
        if len(members) <= 1:
            continue
        # Lo que falta se dice: la app avisa de que esas provincias aún no tienen rutas sin conexión
        missing = [p['nombre'] for p in c['provincias'] if p['id'] not in have]
        if f'mapa-{cid}' not in have:
            missing.append(f"mapa de {c['nombre']}")
        missing_all += missing
        every += [m for m in members if m not in every]
        g = {'id': cid, 'name': c['nombre'], 'kind': 'comunidad', 'bbox': c['bbox'], 'members': members}
        if missing:
            g['missing'] = missing
        groups.append(g)
    if groups:
        xs = [g['bbox'] for g in groups]
        g = {'id': 'espana', 'name': 'España', 'kind': 'pais',
             'bbox': [min(b[0] for b in xs), min(b[1] for b in xs), max(b[2] for b in xs), max(b[3] for b in xs)],
             'members': every}
        if missing_all:
            g['missing'] = missing_all
        groups.insert(0, g)
    json.dump({'v': 1, 'updated': datetime.date.today().isoformat(), 'regions': regions, 'groups': groups},
              sys.stdout, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'manifiesto-mapa' and len(args) == 4:
        manifiesto_mapa(*args)
    elif cmd == 'catalogo' and len(args) == 4:
        catalogo(*args)
    else:
        sys.exit(__doc__)

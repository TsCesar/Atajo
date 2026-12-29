"""Redes internacionales de carreteras principales: junta las redes de los países ya publicados y deja un grafo
contraído por grupo. La app la descarga sola al elegir varios países, o desde la ficha de cada país.

  redes.py <salida> [id…]      necesita gh, osmium y el compilador de grafo.cpp; deja <salida>/fichas/red-continente-<id>.json
"""
import datetime, glob, gzip, hashlib, json, os, shutil, subprocess, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import publicar as P

def sh(*a, **k): return subprocess.run(a, check=True, **k)
def main():
    out, only = sys.argv[1], sys.argv[2:]; os.makedirs(f'{out}/fichas', exist_ok=True); os.makedirs(f'{out}/pbf', exist_ok=True)
    cat = json.loads(P.gh('release', 'download', P.CAT, '-p', 'mapas.json', '-O', '-').stdout); pub = {p['cc']: p for p in cat['paises']}
    sh('g++', '-std=c++17', '-O2', '-o', f'{out}/grafo', f'{AQUI}/grafo.cpp', '-lz', '-lpthread', '-lexpat', '-lbz2')
    hoy = datetime.date.today().isoformat(); files = []
    for r in json.load(open(f'{AQUI}/redes.json', encoding='utf8'))['redes']:
        if only and r['id'] not in only: continue
        ccs = [c for c in r['ccs'] if c in pub]
        for c in list(ccs):
            f = f'red-{c.lower()}.osm.pbf'
            if not os.path.exists(f'{out}/pbf/{f}') and P.gh('release', 'download', P.CAT, '-p', f, '-D', f'{out}/pbf', check=False).returncode: ccs.remove(c); print('  sin red de', c)
        if len(ccs) < 2: print(r['id'], 'aún no hay dos países publicados'); continue
        # La publicada vale si tiene los mismos países, ninguno ha cambiado después y es posterior a sus reglas («desde»); pidiéndola por su nombre se rehace igual
        ya = next((x for x in cat.get('redes', []) if x['id'] == r['id']), None)
        if not only and ya and sorted(ya['ccs']) == sorted(ccs) and ya['v'] >= max([pub[c]['v'] for c in ccs] + [r.get('desde', '')]): print(r['id'], 'está al día'); continue
        # Los países pueden venir de días distintos: de cada objeto repetido se queda la versión más nueva
        sh('osmium', 'merge', *[f'{out}/pbf/red-{c.lower()}.osm.pbf' for c in ccs], '-o', f'{out}/todas.osm.pbf', '--overwrite'); sh('osmium', 'time-filter', f'{out}/todas.osm.pbf', '-o', f'{out}/junta.osm.pbf', '--overwrite')
        sh('osmium', 'tags-filter', f'{out}/junta.osm.pbf', f'w/highway={r["vias"]}', 'w/route=ferry', 'r/type=restriction', '-o', f'{out}/red.osm.pbf', '--overwrite')
        for c in r.get('primarias', []):
            # Con autopistas y autovías no se llega a Sarajevo, a Podgorica ni a Cancún: de estos países entran también las de primer orden
            if c not in ccs: continue
            sh('osmium', 'tags-filter', f'{out}/pbf/red-{c.lower()}.osm.pbf', 'w/highway=primary,primary_link', '-o', f'{out}/mas.osm.pbf', '--overwrite')
            sh('osmium', 'merge', f'{out}/red.osm.pbf', f'{out}/mas.osm.pbf', '-o', f'{out}/red3.osm.pbf', '--overwrite'); sh('osmium', 'time-filter', f'{out}/red3.osm.pbf', '-o', f'{out}/red.osm.pbf', '--overwrite')
        if 'primary' not in r['vias']:
            # Muchos pasos fronterizos no son autopista ni autovía (Giurgiu-Ruse, La Junquera por la N-II): junto a cada
            # frontera entran también las carreteras de primer orden
            f = f'{out}/franja.geojson'; sh('node', '--experimental-strip-types', '--no-warnings', f'{AQUI}/fronteras.ts', f, ','.join(ccs))
            from shapely.geometry import shape, mapping
            from shapely.ops import unary_union
            z = unary_union([shape(x['geometry']).buffer(0.25) for x in json.load(open(f))['features']])
            json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {}, 'geometry': mapping(z)}]}, open(f, 'w'))
            sh('osmium', 'extract', '-p', f, '--strategy', 'complete_ways', f'{out}/junta.osm.pbf', '-o', f'{out}/borde.osm.pbf', '--overwrite')
            sh('osmium', 'merge', f'{out}/red.osm.pbf', f'{out}/borde.osm.pbf', '-o', f'{out}/red2.osm.pbf', '--overwrite'); os.replace(f'{out}/red2.osm.pbf', f'{out}/red.osm.pbf')
        d = f'{out}/{r["id"]}'; shutil.rmtree(d, ignore_errors=True); os.makedirs(d); x = sh(f'{out}/grafo', f'{out}/red.osm.pbf', d, '--solo-red', '--contraer', capture_output=True, text=True); print((x.stderr or x.stdout).strip()[-300:])
        raw = open(f'{d}/routing.bin', 'rb').read(); z = gzip.compress(raw, 9, mtime=0); name = f'{r["id"]}-{hoy.replace("-", "")[2:]}.atz'; open(f'{out}/{name}', 'wb').write(z); files.append(f'{out}/{name}')
        b = [min(pub[c]['b'][0] for c in ccs), min(pub[c]['b'][1] for c in ccs), max(pub[c]['b'][2] for c in ccs), max(pub[c]['b'][3] for c in ccs)]; repo = os.environ.get('GITHUB_REPOSITORY', 'TsCesar/Atajo')
        json.dump({'id': r['id'], 'n': r['n'], 'b': b, 'v': hoy, 'f': name, 'base': f'https://github.com/{repo}/releases/download/{P.CAT}/', 'files': {'routing.bin.gz': [0, len(z), hashlib.sha256(z).hexdigest()]}, 'raw': len(raw), 'ccs': ccs}, open(f'{out}/fichas/red-continente-{r["id"]}.json', 'w', encoding='utf8'), ensure_ascii=False)
        print(f'{r["id"]}: {len(ccs)} países ({" ".join(ccs)}), {len(z) / 1e6:.1f} MB, {len(raw) / 1e6:.1f} MB en memoria')
    if files: P.upload(P.CAT, files)

if __name__ == '__main__': main()

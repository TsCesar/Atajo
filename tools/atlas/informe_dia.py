#!/usr/bin/env python3
"""Informe de una tanda de actualización: qué países se han puesto al día, qué ha cambiado y cuáles se han quedado como estaban.

  informe_dia.py <carpeta con las fichas> <lote en JSON>

Escribe el informe en el resumen de GitHub Actions y lo guarda en la Release «lugares-estado» (informe-del-dia.md, y una línea por
tanda en historial.json, con las últimas 400). No inventa nada: las cifras salen del informe que deja cada generación.
"""
import datetime, glob, json, os, re, subprocess, sys, tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
es = lambda n: f'{n:,}'.replace(',', '.')
NOMBRES = {'nuevo': 'nuevos', 'cerrado': 'cierres', 'cerrado-temporal': 'cierres temporales', 'reabierto': 'reaperturas', 'trasladado': 'traslados', 'horario': 'horarios', 'telefono': 'teléfonos', 'web': 'webs',
           'direccion': 'direcciones', 'renombrado': 'cambios de nombre', 'desaparecido': 'dejan de aparecer', 'servicios': 'servicios', 'sucursal': 'sucursales'}


def filas(fichas, lote, leer):
    """Una fila por país del lote: con su informe si se ha publicado; sin él, si se ha quedado lo anterior."""
    nombre = {p['cc']: p['nombre'] for p in json.load(open(f'{AQUI}/../mundo/paises.json', encoding='utf-8'))}; nombre['ZZ'] = 'Lo más conocido del mundo'
    out = []
    for cc in lote:
        f = {'cc': cc, 'nombre': nombre.get(cc, cc), 'publicado': cc in fichas}
        i = leer(cc)
        if i:
            c = i.get('cambios') or {}
            f.update(version=i['version'], lugares=i['lugares'], antes=c.get('anterior'), cambios=c.get('porTipo') or {}, datos=i.get('datos') or {}, mb=round((i['mas']['bytes'] if i.get('mas') else i['bytes']) / 1e6, 2 if i.get('mas') else 1), solo=bool(i.get('mas')))
        out.append(f)
    return out


def texto(l, hoy):
    bien = [x for x in l if x['publicado']]
    o = [f'# Lugares al día: {hoy}', '', f"{len(bien)} de {len(l)} países publicados. " + ('Los demás siguen con su versión anterior, que no se ha tocado.' if len(bien) < len(l) else ''), '',
         '| País | Sitios | Antes | Qué ha cambiado | Datos de | Tamaño |', '| --- | ---: | ---: | --- | --- | ---: |']
    for x in l:
        if not x['publicado']:
            o.append(f"| {x['nombre']} | {es(x['lugares']) if x.get('lugares') else '—'} | — | **No se ha actualizado**: sigue la versión del {x.get('version', '—')} | — | — |"); continue
        c = x.get('cambios') or {}
        que = ', '.join(f"{es(c[k])} {NOMBRES.get(k, k)}" for k in ('nuevo', 'cerrado', 'cerrado-temporal', 'reabierto', 'trasladado', 'horario', 'telefono', 'direccion', 'renombrado') if c.get(k)) or ('Primera generación' if not x.get('antes') else 'Sin cambios')
        d = x.get('datos') or {}
        o.append(f"| {x['nombre']} | {es(x['lugares'])} | {es(x['antes']) if x.get('antes') else '—'} | {que} | OpenStreetMap {d.get('osm', '—')}, Overture {str(d.get('overture', '—')).split('.')[0]} | {str(x['mb']).replace('.', ',')} MB{', solo lo que cambia' if x.get('solo') else ''} |")
    return '\n'.join(o) + '\n'


def main():
    carpeta, lote = sys.argv[1], [x['cc'] for x in json.loads(sys.argv[2])]
    fichas = {re.search(r'ficha-(..)\.json$', f)[1].upper() for f in glob.glob(f'{carpeta}/**/ficha-*.json', recursive=True)}
    d = tempfile.mkdtemp()

    def leer(cc):
        n = f'informe-{cc.lower()}.json'
        if subprocess.run([f'{AQUI}/previo.sh', d, n]).returncode:
            return None
        return json.load(open(f'{d}/{n}', encoding='utf-8', errors='replace'))
    hoy = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d'); l = filas(fichas, lote, leer); t = texto(l, hoy)
    print(t)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8').write(t)
    if os.environ.get('GH_TOKEN'):
        open(f'{d}/informe-del-dia.md', 'w', encoding='utf-8').write(t)
        h = [] if subprocess.run([f'{AQUI}/previo.sh', d, 'historial.json']).returncode else json.load(open(f'{d}/historial.json', encoding='utf-8'))
        h.append({'dia': hoy, 'publicados': [x['cc'] for x in l if x['publicado']], 'pendientes': [x['cc'] for x in l if not x['publicado']], 'cambios': {k: sum((x.get('cambios') or {}).get(k, 0) for x in l if x['publicado']) for k in ('nuevo', 'cerrado', 'trasladado', 'reabierto')}})
        json.dump(h[-400:], open(f'{d}/historial.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        subprocess.run(['gh', 'release', 'upload', 'lugares-estado', f'{d}/informe-del-dia.md', f'{d}/historial.json', '--clobber'], check=True)


if __name__ == '__main__':
    main()

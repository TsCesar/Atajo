#!/usr/bin/env python3
"""Publica los mapas sin conexión y el catálogo que lee la app.

  publicar.py subir <salida>            sube los .atz a la Release de su continente y la ficha del país a «mapas»
  publicar.py catalogo <fichas> [lote]  añade o actualiza esos países en mapas.json; lo que no está publicado no sale
  publicar.py volver <CC>               un país vuelve a la generación anterior, si sus ficheros siguen publicados
  publicar.py limpiar [--de-verdad]     quita los ficheros que ya no usa nadie desde hace diez días
  publicar.py ficheros <salida>         deja escrito qué hay en cada Release y desde cuándo (turno.py)

Los ficheros llevan la fecha en el nombre: mientras se publica una versión nueva, la anterior sigue disponible, y lo sigue estando diez días más.
Antes de anunciar un país se comprueba que está subido entero y que no ha encogido: si algo no cuadra, se queda la última versión buena.
Necesita gh con permiso de escritura. No publica versiones de la app.
"""
import datetime, glob, json, os, re, subprocess, sys, time, unicodedata, urllib.error, urllib.request

CAT, ESTADO, HISTORIAL, GUARDA = 'mapas', 'lugares-estado', 'mapas-historial.json', 10
gh = lambda *a, check=True: subprocess.run(['gh', *a], check=check, capture_output=True, text=True)
REL = {'Europa': 'mapas-europa', 'Asia': 'mapas-asia', 'África': 'mapas-africa', 'Oceanía': 'mapas-oceania', 'Antártida': 'mapas-antartida', 'Norteamérica': 'mapas-norteamerica', 'Sudamérica': 'mapas-sudamerica', 'América Central y Caribe': 'mapas-centroamerica'}
NOTE = 'Datos para usar Atajo sin conexión (no es una versión de la app). Los genera .github/workflows/mundo.yml. © colaboradores de OpenStreetMap (ODbL 1.0); mapa © OpenMapTiles (CC BY 4.0). Detalle en docs/mapas-mundiales.md.'


def ensure(tag, title):
    if gh('release', 'view', tag, check=False).returncode:
        r = gh('release', 'create', tag, '--prerelease', '--title', title, '--notes', NOTE, check=False)
        if r.returncode and 'already exists' not in r.stderr:
            time.sleep(5)
            gh('release', 'view', tag)


def upload(tag, files):
    for f in files:
        for t in range(5):
            r = gh('release', 'upload', tag, f, '--clobber', check=False)
            if not r.returncode:
                break
            print('  reintento', os.path.basename(f), r.stderr[-200:])
            time.sleep(20 * (t + 1))
        else:
            print(f'::error title=Registro::No se ha podido subir {os.path.basename(f)} ({os.path.getsize(f) / 1e6:.0f} MB): {r.stderr[-300:]}')
            raise SystemExit(f'No se ha podido subir {f}')


def main():
    cmd, d = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''
    ensure(CAT, 'Mapas sin conexión: catálogo')
    repo = os.environ.get('GITHUB_REPOSITORY', 'TsCesar/Atajo')
    if cmd == 'subir':
        for f in glob.glob(f'{d}/zonas-??.json'):
            j = json.load(open(f, encoding='utf-8'))
            tag = REL[j['k']]
            ensure(tag, f"Mapas sin conexión: {j['k']}")
            upload(tag, [f"{d}/{z['f']}" for z in j['zonas'] + ([j['red']] if j.get('red') else [])])
            j['base'] = f'https://github.com/{repo}/releases/download/{tag}/'
            v = f"zonas-{j['cc'].lower()}-{j['datos'].replace('-', '')[2:]}.json"
            json.dump(j, open(f'{d}/{v}', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            upload(CAT, [f'{d}/{v}'] + glob.glob(f'{d}/red-*.osm.pbf') + glob.glob(f'{d}/camion-*.atl'))
            cam = [json.load(open(x, encoding='utf-8')) for x in glob.glob(f'{d}/camion-*.json')]
            os.makedirs(f'{d}/ficha', exist_ok=True)
            json.dump({'cc': j['cc'], 'n': j['n'], 'k': j['k'], 'v': j['datos'], 't': j['t'], 'z': len(j['zonas']), 'b': j['b'], 'f': v, **({'red': True} if j.get('red') else {}), **({'camion': cam[0]} if cam else {})}, open(f"{d}/ficha/mapa-{j['cc'].lower()}.json", 'w', encoding='utf-8'), ensure_ascii=False)
            print('publicado', j['cc'], len(j['zonas']), 'zonas')
        return
    if cmd == 'ficheros':
        return json.dump({t: {a['name']: a['created'] for a in ficheros(t)} for t in [CAT, *REL.values()]}, open(d, 'w', encoding='utf-8'))
    if cmd == 'volver':
        return volver(d)
    if cmd == 'limpiar':
        return limpiar('--de-verdad' in sys.argv)
    catalogo(d, sys.argv[3] if len(sys.argv) > 3 else '')


def baja(tag, nombre):
    """Un JSON publicado, o None si no está. Al sustituirlo, GitHub lo borra y lo vuelve a subir: unos segundos no está."""
    repo = os.environ.get('GITHUB_REPOSITORY', 'TsCesar/Atajo')
    for t in range(6):
        try:  # por la dirección pública, que no gasta el cupo de peticiones de la API
            with urllib.request.urlopen(f'https://github.com/{repo}/releases/download/{tag}/{nombre}', timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404 and nombre not in {a['name'] for a in ficheros(tag)}:
                return None
        except (OSError, ValueError):
            pass
        time.sleep(8)
    raise SystemExit(f'No se puede leer {nombre}, que está publicado: no se toca nada')


def ficheros(tag):
    """Los ficheros de una Release, con su tamaño y cuándo se subieron."""
    repo = os.environ.get('GITHUB_REPOSITORY', 'TsCesar/Atajo'); r = gh('api', f'repos/{repo}/releases/tags/{tag}', '--jq', '.id', check=False)
    if r.returncode:
        return []
    out = gh('api', '--paginate', f'repos/{repo}/releases/{r.stdout.strip()}/assets?per_page=100', '--jq', '.[]|[.id,.name,.size,.created_at]|@tsv').stdout
    return [{'id': int(i), 'name': n, 'size': int(z), 'created': c} for i, n, z, c in (l.split('\t') for l in out.splitlines() if l)]


def revisa(nuevo, viejo, ficha=None, subidos=None):
    """Por qué no se puede anunciar un país; vacío si está bien."""
    if viejo and nuevo['v'] < viejo['v']:
        return f"sus datos son del {nuevo['v']} y los publicados, del {viejo['v']}"
    if viejo and nuevo['t'] < viejo['t'] * 0.7:
        return f"ha pasado de {viejo['t'] / 1e6:.0f} a {nuevo['t'] / 1e6:.0f} MB"
    if viejo and nuevo['z'] < viejo['z'] * 0.6:
        return f"ha pasado de {viejo['z']} a {nuevo['z']} zonas"
    if ficha is not None and subidos is not None:
        for z in ficha['zonas'] + ([ficha['red']] if ficha.get('red') else []):
            fin = max(o + n for o, n, _ in z['files'].values())
            if subidos.get(z['f'], -1) < fin:
                return f"{z['f']} no está subido entero"
    return ''


def orden(p):
    return ''.join(x for x in unicodedata.normalize('NFD', p['n']) if unicodedata.category(x) != 'Mn')


def catalogo(d, lote):
    c = baja(CAT, 'mapas.json') or {'v': 2, 'paises': [], 'redes': []}
    hist = baja(CAT, HISTORIAL) or {}
    old = {p['cc']: p for p in c['paises']}; hoy = datetime.datetime.now(datetime.timezone.utc); filas, subidos = [], {}
    for f in sorted(glob.glob(f'{d}/**/mapa-??.json', recursive=True)):
        p = json.load(open(f, encoding='utf-8')); cc = p['cc']; tag = REL[p['k']]; viejo = old.get(cc)
        if tag not in subidos:
            subidos[tag] = {a['name']: a['size'] for a in ficheros(tag)}
        mal = '' if os.environ.get('ATAJO_FORZAR') == '1' else revisa(p, viejo, baja(CAT, p['f']), subidos[tag])
        filas.append({'cc': cc, 'n': p['n'], 'v': p['v'], 'antes': viejo and viejo['v'], 't': p['t'], 'tantes': viejo and viejo['t'], 'z': p['z'], 'mal': mal})
        if mal:
            print(f"::warning title={cc} no se anuncia::{mal}. Sigue la versión del {viejo['v'] if viejo else '—'}"); continue
        if viejo and viejo['f'] != p['f']:
            hist[cc] = ([{**viejo, 'hasta': hoy.strftime('%Y-%m-%d')}] + hist.get(cc, []))[:3]
        old[cc] = p
    for f in glob.glob(f'{d}/**/red-continente-*.json', recursive=True):
        n = json.load(open(f, encoding='utf-8'))
        antes = [x for x in c.get('redes', []) if x['id'] == n['id'] and x['f'] != n['f']]
        if antes:
            hist[n['id']] = ([{**antes[0], 'hasta': hoy.strftime('%Y-%m-%d')}] + hist.get(n['id'], []))[:3]
        c['redes'] = [x for x in c.get('redes', []) if x['id'] != n['id']] + [n]
    c['paises'] = sorted(old.values(), key=orden)
    escribe(c, hist, hoy)
    print(len(c['paises']), 'países en el catálogo;', len(c.get('redes', [])), 'redes internacionales')
    informe(filas, [x['cc'] for x in json.loads(lote)] if lote else [], hoy)


def escribe(c, hist, hoy):
    c['generado'] = hoy.strftime('%Y-%m-%dT%H:%MZ')
    for n, j in ((HISTORIAL, hist), ('mapas.json', c)):
        json.dump(j, open(n, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    upload(CAT, [HISTORIAL, 'mapas.json'])


def informe(filas, lote, hoy):
    """Qué países se han puesto al día y cuáles siguen como estaban, y por qué."""
    mb = lambda n: f'{n / 1e6:,.0f}'.replace(',', '.'); por = {f['cc']: f for f in filas}; ccs = lote or list(por)
    if not ccs:
        return
    nombre = {p['cc']: p['nombre'] for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'paises.json'), encoding='utf-8'))}
    o = [f"# Mapas al día: {hoy.strftime('%Y-%m-%d')}", '', '| País | Datos de | Antes | Zonas | MB | MB antes | |', '| --- | --- | --- | ---: | ---: | ---: | --- |']
    for cc in ccs:
        f = por.get(cc)
        o.append(f"| {f['n']} | {f['v']} | {f['antes'] or '—'} | {f['z']} | {mb(f['t'])} | {mb(f['tantes']) if f['tantes'] else '—'} | {'**No se anuncia**: ' + f['mal'] if f['mal'] else 'Publicado'} |" if f else f"| {nombre.get(cc, cc)} | — | — | — | — | — | **No se ha podido construir**: sigue el anterior |")
    t = '\n'.join(o) + '\n'; print(t)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8').write(t)
    if os.environ.get('GH_TOKEN'):
        open('informe-mapas.md', 'w', encoding='utf-8').write(t); upload(ESTADO, ['informe-mapas.md'])


def usados(c, hist, ficha, hoy):
    """Todos los ficheros a los que apunta el catálogo, y los de las generaciones retiradas hace poco."""
    vivo = {'mapas.json', HISTORIAL}
    reciente = lambda e: (hoy.date() - datetime.date.fromisoformat(e['hasta'])).days < GUARDA
    for p in c['paises'] + [e for k, l in hist.items() if len(k) == 2 for e in l if reciente(e)]:
        vivo.add(p['f']); vivo.add(f"red-{p['cc'].lower()}.osm.pbf")
        if p.get('camion'):
            vivo.add(p['camion']['f'])
        j = ficha(p)
        if j:
            vivo |= {z['f'] for z in j['zonas'] + ([j['red']] if j.get('red') else [])}
        elif p in c['paises']:
            raise SystemExit(f"No se puede leer {p['f']}: no se limpia nada")
    for r in c.get('redes', []) + [e for k, l in hist.items() if len(k) != 2 for e in l if reciente(e)]:
        vivo.add(r['f'])
    return vivo


# Solo lo que genera mundo.yml, con su fecha en el nombre: cualquier otra cosa que haya en las Releases no se toca
SUYO = re.compile(r'([a-z]{2}-[a-z0-9-]+-\d{6}\.atz|red-[a-z-]+-\d{6}\.atz|zonas-[a-z]{2}-\d{6}\.json|camion-[a-z]{2}-\d{4}-\d\d-\d\d\.atl|vigia-[A-Z]{2}\.txt)')


def sobran(lista, vivo, hoy):
    """De los ficheros de una Release, los que ya no usa nadie y llevan días publicados."""
    viejo = lambda a: (hoy - datetime.datetime.fromisoformat(a['created'].replace('Z', '+00:00'))).days >= GUARDA
    return [a for a in lista if a['name'] not in vivo and SUYO.fullmatch(a['name']) and viejo(a)]


def limpiar(de_verdad):
    c, hist, hoy = baja(CAT, 'mapas.json'), baja(CAT, HISTORIAL) or {}, datetime.datetime.now(datetime.timezone.utc)
    if not c or len(c['paises']) < 200:
        raise SystemExit('El catálogo no está o le faltan países: no se limpia nada')
    vivo = usados(c, hist, lambda p: baja(CAT, p['f']), hoy); repo = os.environ.get('GITHUB_REPOSITORY', 'TsCesar/Atajo')
    for tag in [CAT, *REL.values()]:
        l = ficheros(tag); fuera = sobran(l, vivo, hoy); falta = [n for n in vivo if tag == CAT and n.startswith('zonas-') and n not in {a['name'] for a in l}]
        if falta:
            raise SystemExit(f'Faltan ficheros anunciados ({falta[:3]}): no se limpia nada')
        if len(fuera) > len(l) * 0.4:
            print(f'::warning title=Limpieza::{tag}: sobrarían {len(fuera)} de {len(l)} ficheros, demasiados para ser verdad; no se tocan'); continue
        if de_verdad:
            fuera = [a for a in fuera if not gh('api', '-X', 'DELETE', f"repos/{repo}/releases/assets/{a['id']}", check=False).returncode]
        print(f"{tag}: {len(l)} ficheros, {len(fuera)} {'quitados' if de_verdad else 'sobran'} ({sum(a['size'] for a in fuera) / 1e9:.1f} GB)")


def volver(cc):
    c, hist = baja(CAT, 'mapas.json'), baja(CAT, HISTORIAL) or {}
    for e in hist.get(cc, []):
        ficha = baja(CAT, e['f']); mal = revisa(e, None, ficha, {a['name']: a['size'] for a in ficheros(REL[e['k']])}) if ficha else 'su ficha ya no está'
        if mal:
            print(f"la del {e['v']}: {mal}"); continue
        c['paises'] = sorted([p for p in c['paises'] if p['cc'] != cc] + [{k: v for k, v in e.items() if k != 'hasta'}], key=orden)
        escribe(c, hist, datetime.datetime.now(datetime.timezone.utc)); print(f"{cc} vuelve a la versión del {e['v']}"); return
    raise SystemExit(f'No hay ninguna generación anterior completa de {cc}')


if __name__ == '__main__':
    main()

"""Los lectores nuevos de tools/atlas/ciudades.py contra los registros de verdad: cuántos dan, de qué y tres ejemplos. Y las licencias que faltaban por ver."""
import collections, json, os, re, sys, traceback, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'atlas'))
import ciudades as C, registros as R
def lee(u):
    try: return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', R.baja(u, n=2).decode('utf8', 'replace')))
    except Exception as e: return f'ERROR {type(e).__name__} {e}'
for n, u, rx in (('BNetzA', 'https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/E-Mobilitaet/start.html', r'.{160}(?:CC[ -]BY|Creative Commons|creativecommons|Nutzungsbeding|Lizenz).{200}'), ('MIMIT', 'https://www.mimit.gov.it/it/open-data/elenco-dataset/carburanti-prezzi-praticati-e-anagrafica-degli-impianti', r'.{160}(?:IODL|[Ll]icenza|Creative).{200}'), ('Singapur', 'https://data.gov.sg/open-data-licence', r'.{0,100}(?:commercial|perpetual).{200}')):
    t = lee(u); print('---', n, len(t), [x for x in re.findall(rx, t)][:3] or t[:200], flush=True)
try: print('GovData', [(p['title'], p.get('license_id'), [(e['key'], e['value']) for e in p.get('extras', []) if 'licen' in e['key'].lower()][:3], [x.get('license') for x in p['resources']][:2]) for p in R.js('https://ckan.govdata.de/api/3/action/package_search?q=Lades%C3%A4ulenregister&rows=6')['result']['results']])
except Exception as e: print('GovData', type(e).__name__, str(e)[:200])
for f in (C.recarga_francia, C.recarga_alemania, C.gasolineras_italia, C.paris_terrazas, C.milan, C.valencia, C.san_francisco, C.austin, C.boston, C.melbourne, C.buenos_aires, C.singapur, C.salud_africa('KE'), C.salud_africa('AO')):
    print(f'\n=== {f.__name__}', flush=True)
    try:
        l = list(f(None)); k = collections.Counter(p['cat'] for p in l); print(len(l), k.most_common(14), 'sin punto', sum('at' not in p for p in l), 'repetidos', len(l) - len({p['id'] for p in l})); [print('  ', json.dumps(p, ensure_ascii=False)) for p in l[len(l) // 3:len(l) // 3 + 3]]
    except Exception: print('ERROR', traceback.format_exc()[-700:])
print('\n=== Japón', flush=True)
l = []
for a in range(0, 3000, 1000): l += R.js('https://data.bodik.jp/api/3/action/package_search?q=食品等営業許可&rows=1000&start=' + str(a), t=200)['result']['results']
o = collections.defaultdict(list)
for p in l: o[(p.get('organization') or {}).get('title')].append(p)
print(len(l), 'conjuntos de', len(o)); print(collections.Counter(p.get('license_id') for p in l).most_common(12))
for k, v in sorted(o.items(), key=lambda t: -len(t[1]))[:60]: v.sort(key=lambda p: p['metadata_modified'], reverse=True); print(len(v), k, '|', [(p['title'], p['metadata_modified'][:10], sum((r.get('format') or '').upper() == 'CSV' for r in p['resources'])) for p in v[:4]])

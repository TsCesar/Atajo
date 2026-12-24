#!/usr/bin/env python3
"""Tablas de docs/informe-buscador.md a partir del resultado del banco (rama datos-lugares, banco-busqueda/rc3-*.json).

  informe.py <pasada.json> [--fallos]

Todo se da por separado para «validacion» (casos que no se han mirado para ajustar el buscador) y para el total."""
import collections, json, statistics, sys

d = json.load(open(sys.argv[1], encoding='utf8')); C = d['casos']; V = [v for v in ('rc2', 'rc3') if any(v in c for c in C)]
pct = lambda a, b: '—' if not b else f'{a / b * 100:.1f} %'.replace('.', ',')
def sec(l, q=.5):
    l = sorted(x for x in l if x is not None)
    return '—' if not l else f'{l[min(len(l) - 1, int(len(l) * q))] / 1000:.2f} s'.replace('.', ',')
N = {'rc2': 'RC2', 'rc3': 'RC3'}

def tabla(titulo, grupos):
    print(f'\n### {titulo}\n')
    print('| | Casos | ' + ' | '.join(f'{N[v]} {m}' for m in ('primero', 'entre 5') for v in V) + ' | ' + ' | '.join(f'{N[v]} falsos exactos' for v in V) + ' |')
    print('| --- | ---: | ' + ' | '.join('---:' for _ in range(3 * len(V))) + ' |')
    for g, l in grupos:
        if l: print(f'| {g} | {len(l)} | ' + ' | '.join(pct(sum(c[v][m] for c in l), len(l)) for m in ('top1', 'top5') for v in V) + ' | ' + ' | '.join(str(sum(c[v]['falso'] for c in l)) for v in V) + ' |')

val = [c for c in C if c['conjunto'] == 'validacion']; dev = [c for c in C if c['conjunto'] == 'desarrollo']
print(f"Pasada del {d['generado'][:16].replace('T', ' a las ')} UTC. Paquetes de lugares: {', '.join(f'{k} {v}' for k, v in d['paquetes'].items() if k in ('ES', 'FR', 'PT', 'GB', 'NL', 'US', 'IT', 'DE')) or len(d['paquetes'])}.")
tabla('Resultado', [('Validación (independiente)', val), ('Desarrollo', dev), ('Total', C)])
print('\n### Calidad, tiempos y fallos\n\n| Validación | ' + ' | '.join(N[v] for v in V) + ' |\n| --- | ' + ' | '.join('---:' for _ in V) + ' |')
fila = lambda n, f: print(f'| {n} | ' + ' | '.join(f([c[v] for c in val]) for v in V) + ' |')
if val:
    fila('Falsos exactos: el primero se da por bueno y no lo es', lambda l: f"{sum(x['falso'] for x in l)} ({pct(sum(x['falso'] for x in l), len(l))})")
    fila('Ubicación incorrecta: mismo nombre, otro sitio, sin avisar', lambda l: str(sum(x['lejos'] for x in l)))
    fila('Sin ningún resultado', lambda l: str(sum(not x['n'] for x in l)))
    fila('Tiempo hasta el primer resultado (mediana)', lambda l: sec([x['ms_primero'] for x in l]))
    fila('Tiempo hasta el primer resultado útil (mediana)', lambda l: sec([x['ms_util'] for x in l]))
    fila('Tiempo hasta el primer resultado útil (percentil 90)', lambda l: sec([x['ms_util'] for x in l], .9))
    fila('Tiempo total (mediana)', lambda l: sec([x['ms'] for x in l]))
    fila('Peticiones por búsqueda (media)', lambda l: f"{statistics.mean(sum(k[0] if isinstance(k, list) else k for k in x['peticiones'].values()) for x in l):.1f}".replace('.', ','))
    fila('Búsquedas con error o sin acabar en 25 s', lambda l: str(sum(bool(x.get('error')) for x in l)))
TIPO = {'comercio': 'Comercios (censos)', 'restaurante': 'Restaurantes', 'alojamiento': 'Alojamientos', 'direccion': 'Direcciones con portal', 'estacion': 'Estaciones', 'municipio': 'Municipios', 'poligono': 'Polígonos industriales', 'patrimonio': 'Patrimonio mundial', 'aeropuerto': 'Aeropuertos', 'museo': 'Museos', 'monumento': 'Monumentos', 'salud': 'Salud', 'deporte': 'Deporte', 'biblioteca': 'Bibliotecas', 'codigo postal': 'Códigos postales'}
tabla('Por tipo (validación)', [(TIPO.get(t, t), [c for c in val if c['tipo'] == t]) for t, _ in collections.Counter(c['tipo'] for c in val).most_common()])
# De estos registros salen también lugares de los paquetes desde el 24/12: acertar ahí mide la cadena entera, no la cobertura frente a otros
PROPIAS = {'Censo de locales y actividades, Ayuntamiento de Madrid', 'Censo de locales en planta baja, Ajuntament de Barcelona', 'Open Data Euskadi, recursos turísticos', 'OurAirports'}
tabla('Según de dónde sale la verdad del caso (validación)', [('Registros que Atajo no usa para sus datos', [c for c in val if c['fuente'] not in PROPIAS]), ('Registros que ya están en los paquetes', [c for c in val if c['fuente'] in PROPIAS])])
tabla('Por país (validación)', [('España', [c for c in val if c['pais'] == 'ES']), ('Francia', [c for c in val if c['pais'] == 'FR']), ('Estados Unidos', [c for c in val if c['pais'] == 'US']), ('Reino Unido', [c for c in val if c['pais'] == 'GB']), ('Países Bajos', [c for c in val if c['pais'] == 'NL']), ('Otros países', [c for c in val if c['pais'] not in ('ES', 'FR', 'US', 'GB', 'NL')])])
if any('variante' in c for c in C): tabla('Por forma de escribirlo (validación)', [(t, [c for c in val if c.get('variante') == t]) for t, _ in collections.Counter(c.get('variante') for c in val).most_common()])
print('\n### Disponibilidad de los servicios\n\n| Servicio | Peticiones | Sin respuesta o con error |\n| --- | ---: | ---: |')
tot = collections.defaultdict(lambda: [0, 0])
for c in C:
    for v in V[-1:]:
        for h, k in c[v]['peticiones'].items(): a, b = k if isinstance(k, list) else (k, 0); tot[h][0] += a; tot[h][1] += b
for h, (a, b) in sorted(tot.items(), key=lambda x: -x[1][0]): print(f'| {h} | {a} | {b} ({pct(b, a)}) |')
if '--fallos' in sys.argv:
    v = V[-1]; print(f'\n### Lo que no sale entre los cinco primeros en la {N[v]}\n')
    for c in C:
        if not c[v]['top5'] or c[v]['falso']: print(f"- [{c['conjunto'][:3]}] {c['tipo']} · {c['pais']} · «{c['q']}» → {c[v]['primero'] or 'nada'}{' · FALSO' if c[v]['falso'] else ''} · puesto {c[v]['puesto']} de {c[v]['n']}{' · ' + c[v]['error'] if c[v].get('error') else ''}")

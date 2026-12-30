#!/usr/bin/env python3
"""Tablas de docs/informe-buscador.md a partir del resultado del banco (banco.ts; rama datos-lugares, banco-busqueda/).

  informe.py <pasada.json> [--fallos] [--como «segundo juego precintado»]

Falso exacto: el buscador se presenta seguro del primero y no es ese. La RC3 no decía si estaba segura: todo lo que encajaba se
presentaba igual. Por eso cada cuadro lo da de dos maneras: la de cada versión y, para comparar en igualdad, la de la RC3 aplicada a
las dos (cualquier primero que no lleve la marca de parecido, y mirando solo su nombre principal).

Con un juego precintado no se enseña ningún caso, tampoco con --fallos."""
import collections, json, statistics, sys

d = json.load(open(sys.argv[1], encoding='utf8')); CERRADOS = [c for c in d['casos'] if c.get('cerrado')]; C = [c for c in d['casos'] if not c.get('cerrado')]; V = [v for v in ('rc3', 'rc4', 'rc5') if any(v in c for c in C)]
N = {'rc3': 'RC3', 'rc4': 'RC4', 'rc5': 'RC5'}; PRECINTADO = any(c['conjunto'] == 'precintado' for c in C)
pct = lambda a, b: '—' if not b else f'{a / b * 100:.1f} %'.replace('.', ',')
def sec(l, q=.5):
    l = sorted(x for x in l if x is not None)
    return '—' if not l else f'{l[min(len(l) - 1, int(len(l) * q))] / 1000:.2f} s'.replace('.', ',')
MERCADOS = ('ES', 'PT', 'FR', 'IT', 'DE', 'GB', 'US')
CONT = {'Europa': 'ES PT FR IT DE GB IE NL BE LU CH AT DK NO SE FI IS PL CZ SK HU RO BG GR HR SI RS BA ME MK AL XK EE LV LT UA MD BY RU MT CY AD MC SM VA LI TR GE AM AZ',
        'América': 'US CA MX GT BZ SV HN NI CR PA CU DO HT JM PR TT BB BS CO VE EC PE BO CL AR UY PY BR GY SR GF', 'Asia': 'CN JP KR KP TW HK MO MN IN PK BD LK NP BT MM TH LA KH VN MY SG ID PH BN TL IL PS JO LB SY IQ IR SA AE QA BH KW OM YE KZ UZ TM KG TJ AF MV',
        'África': 'MA DZ TN LY EG SD SS ET ER DJ SO KE UG TZ RW BI CD CG GA GQ CM CF TD NE NG BJ TG GH CI BF ML SN GM GW GN SL LR MR CV AO ZM ZW MW MZ BW NA ZA LS SZ MG MU SC KM RE ST', 'Oceanía': 'AU NZ FJ PG SB VU NC PF WS TO KI TV NR PW FM MH GU'}
DE_CONT = {cc: k for k, v in CONT.items() for cc in v.split()}


def tabla(titulo, grupos):
    print(f'\n### {titulo}\n')
    print('| | Casos | ' + ' | '.join(f'{N[v]} {m}' for m in ('primero', 'entre 5') for v in V) + ' | ' + ' | '.join(f'{N[v]} falsos exactos' for v in V) + ' |')
    print('| --- | ---: | ' + ' | '.join('---:' for _ in range(3 * len(V))) + ' |')
    for g, l in grupos:
        if l: print(f'| {g} | {len(l)} | ' + ' | '.join(pct(sum(c[v][m] for c in l), len(l)) for m in ('top1', 'top5') for v in V) + ' | ' + ' | '.join(f"{sum(c[v]['falso'] for c in l)} ({pct(sum(c[v]['falso'] for c in l), len(l))})" for v in V) + ' |')


def calidad(l):
    print('| | ' + ' | '.join(N[v] for v in V) + ' |\n| --- | ' + ' | '.join('---:' for _ in V) + ' |')
    if not l: return
    fila = lambda n, f: print(f'| {n} | ' + ' | '.join(f([c[v] for c in l]) for v in V) + ' |')
    con = lambda k: lambda x: f"{sum(bool(c.get(k)) for c in x)} ({pct(sum(bool(c.get(k)) for c in x), len(x))})"
    fila('El primero es el correcto', con('top1')); fila('Está entre los cinco primeros', con('top5'))
    fila('El buscador se presenta seguro del primero', con('seguro'))
    fila('Falsos exactos: seguro del primero, y no es ese', con('falso'))
    fila('Cuando se presenta seguro, acierta', lambda x: pct(sum(c['seguro'] and c['top1'] for c in x), sum(c['seguro'] for c in x)))
    fila('Con la vara de la RC3: primero correcto por su nombre principal', con('top1_rc3')); fila('Con la vara de la RC3: falsos exactos', con('falso_rc3'))
    fila('Mismo nombre en otro sitio, sin avisar de que está lejos', con('lejos'))
    fila('Sin ningún resultado', lambda x: f"{sum(not c['n'] for c in x)} ({pct(sum(not c['n'] for c in x), len(x))})")
    fila('Tiempo hasta el primer resultado (mediana)', lambda x: sec([c['ms_primero'] for c in x]))
    fila('Tiempo hasta el resultado buscado (mediana)', lambda x: sec([c['ms_util'] for c in x]))
    fila('Tiempo hasta el resultado buscado (percentil 90)', lambda x: sec([c['ms_util'] for c in x], .9))
    fila('Tiempo total (mediana)', lambda x: sec([c['ms'] for c in x])); fila('Tiempo total (percentil 90)', lambda x: sec([c['ms'] for c in x], .9))
    if all('kb' in x[v] for x in C for v in V): fila('Datos bajados por búsqueda (mediana, sin nada guardado)', lambda x: f"{statistics.median(c['kb'] for c in x):.0f} KB")
    fila('Peticiones por búsqueda (media)', lambda x: f"{statistics.mean(sum(k[0] if isinstance(k, list) else k for k in c['peticiones'].values()) for c in x):.1f}".replace('.', ','))
    fila('Búsquedas con error o sin acabar en 25 s', lambda x: str(sum(bool(c.get('error')) for c in x)))


TIPO = {'comercio': 'Comercios (censos)', 'restaurante': 'Restaurantes', 'alojamiento': 'Alojamientos', 'direccion': 'Direcciones con portal', 'estacion': 'Estaciones', 'municipio': 'Municipios', 'poligono': 'Polígonos industriales', 'patrimonio': 'Patrimonio mundial', 'aeropuerto': 'Aeropuertos', 'museo': 'Museos', 'monumento': 'Monumentos', 'salud': 'Salud', 'deporte': 'Deporte', 'biblioteca': 'Bibliotecas', 'codigo postal': 'Códigos postales', 'servicio': 'Servicios', 'rural': 'Alojamiento rural', 'lugar': 'Pueblos, cumbres y lagos', 'mercado': 'Mercados', 'coordenadas': 'Coordenadas', 'cerrado': 'Cerrados'}
NOMBRE = {'ES': 'España', 'PT': 'Portugal', 'FR': 'Francia', 'IT': 'Italia', 'DE': 'Alemania', 'GB': 'Reino Unido', 'US': 'Estados Unidos', 'NL': 'Países Bajos', 'AR': 'Argentina', 'AU': 'Australia', 'NG': 'Nigeria', 'SG': 'Singapur', 'KE': 'Kenia', 'ZA': 'Sudáfrica', 'IN': 'India', 'GH': 'Ghana', 'TZ': 'Tanzania', 'UG': 'Uganda', 'CO': 'Colombia', 'GR': 'Grecia', 'PL': 'Polonia', 'MA': 'Marruecos', 'TR': 'Turquía', 'NZ': 'Nueva Zelanda', 'MX': 'México', 'JP': 'Japón', 'BR': 'Brasil', 'CA': 'Canadá', '--': 'Sin país (coordenadas)'}
PROPIAS = {'Censo de locales y actividades, Ayuntamiento de Madrid', 'Censo de locales en planta baja, Ajuntament de Barcelona', 'Open Data Euskadi, recursos turísticos', 'OurAirports'}


def cuadros(l, que):
    print(f'\n### Calidad y tiempos ({que})\n'); calidad(l)
    m = [c for c in l if c['pais'] in MERCADOS]; f = [c for c in l if c['pais'] not in MERCADOS]
    tabla(f'Mercados principales y resto del mundo ({que})', [('España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos', m), ('Resto del mundo', f)])
    tabla(f'Por continente ({que})', [(k, [c for c in l if DE_CONT.get(c['pais']) == k]) for k in CONT])
    paises = [p for p, _ in collections.Counter(c['pais'] for c in l).most_common()]; otros = [p for p in paises if sum(c['pais'] == p for c in l) < 8]
    tabla(f'Por país ({que})', [(NOMBRE.get(p, p), [c for c in l if c['pais'] == p]) for p in paises if p not in otros] + [(f'Otros {len(otros)} países, con menos de ocho casos cada uno', [c for c in l if c['pais'] in otros])])
    tabla(f'Por tipo ({que})', [(TIPO.get(t, t), [c for c in l if c['tipo'] == t]) for t, _ in collections.Counter(c['tipo'] for c in l).most_common()])
    if any(c.get('en_datos') is not None for c in l): tabla(f'Según si el sitio está en los paquetes de lugares, con su nombre y en su punto ({que})', [('Está', [c for c in l if c.get('en_datos') is True]), ('No está', [c for c in l if c.get('en_datos') is False]), ('No va en ellos: direcciones, códigos postales y coordenadas', [c for c in l if c.get('en_datos') is None])])
    if any(c.get('variante') for c in l): tabla(f'Por forma de escribirlo ({que})', [(t, [c for c in l if c.get('variante') == t]) for t, _ in collections.Counter(c.get('variante') for c in l).most_common()])


print(f"Pasada del {d['generado'][:16].replace('T', ' a las ')} UTC, {len(C)} casos, {len(d['paquetes'])} países con paquete de lugares{', con respuestas grabadas (' + str(d.get('sin_grabar', 0)) + ' peticiones sin grabar)' if d.get('repetido') else ''}.")
if PRECINTADO: cuadros(C, sys.argv[sys.argv.index('--como') + 1] if '--como' in sys.argv else 'juego precintado')
else:
    val = [c for c in C if c['conjunto'] == 'validacion']; dev = [c for c in C if c['conjunto'] == 'desarrollo']
    tabla('Resultado', [('Validación de la RC3 (ya vista: no es independiente)', val), ('Desarrollo', dev), ('Total', C)])
    cuadros(val, 'validación de la RC3')
    tabla('Según de dónde sale la verdad del caso', [('Registros que Atajo no usa para sus datos', [c for c in val if c['fuente'] not in PROPIAS]), ('Registros que ya están en los paquetes', [c for c in val if c['fuente'] in PROPIAS])])
if CERRADOS:
    print(f'\n### Negocios que su registro da por cerrados ({len(CERRADOS)}; no cuentan en los cuadros de arriba)\n\n| | ' + ' | '.join(N[v] for v in V) + ' |\n| --- | ' + ' | '.join('---:' for _ in V) + ' |')
    for k, n in (('no sale', 'No sale'), ('avisado', 'Sale marcado como cerrado'), ('como abierto', 'Sale como si siguiera abierto')): print(f'| {n} | ' + ' | '.join(str(sum(c[v].get('cerrado') == k for c in CERRADOS)) for v in V) + ' |')
print('\n### Disponibilidad de los servicios\n\n| Servicio | Peticiones | Sin respuesta o con error |\n| --- | ---: | ---: |')
tot = collections.defaultdict(lambda: [0, 0])
for c in C:
    for h, k in c[V[-1]]['peticiones'].items(): a, b = k if isinstance(k, list) else (k, 0); tot[h][0] += a; tot[h][1] += b
for h, (a, b) in sorted(tot.items(), key=lambda x: -x[1][0]): print(f'| {h} | {a} | {b} ({pct(b, a)}) |')
if '--fallos' in sys.argv and not PRECINTADO:
    v = V[-1]; print(f'\n### Lo que no sale entre los cinco primeros, o se da por bueno sin serlo, en la {N[v]}\n')
    for c in C:
        if not c[v]['top5'] or c[v]['falso']: print(f"- [{c['conjunto'][:3]}] {c['tipo']} · {c['pais']} · «{c['q']}» → {c[v]['primero'] or 'nada'}{' · FALSO' if c[v]['falso'] else ''} · puesto {c[v]['puesto']} de {c[v]['n']}{' · ' + c[v]['error'] if c[v].get('error') else ''}")

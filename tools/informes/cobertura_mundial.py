#!/usr/bin/env python3
"""Inventario de cobertura por país y territorio, escrito desde lo publicado (no a mano).

  cobertura_mundial.py <mapas.json> <lugares.json> <carpeta con informe-xx.json> <zonas-emisiones.json> <solo_en.json> > docs/cobertura-mundial.md

Los informes están en la Release «lugares-estado»; solo_en.json lo escribe solo_en.ts a partir del código de la aplicación.
"""
import collections, glob, json, os, re, sys

M, L = (json.load(open(f, encoding='utf-8')) for f in sys.argv[1:3])
I = {}
for f in glob.glob(f'{sys.argv[3]}/*.json'):
    j = json.load(open(f, encoding='utf-8')); I[j['cc']] = j
Z = collections.Counter(z['cc'] for z in json.load(open(sys.argv[4], encoding='utf-8'))['zonas'])
S = json.load(open(sys.argv[5], encoding='utf-8'))
P = {p['cc']: p for p in json.load(open('tools/mundo/paises.json', encoding='utf-8'))}
es = lambda x, d=0: f'{x:,.{d}f}'.replace(',', '§').replace('.', ',').replace('§', '.')
mb = lambda b: f'{es(b / 1e9, 2)} GB' if b >= 1e9 else f'{es(b / 1e6)} MB' if b >= 1e6 else f'{es(b / 1e3)} kB'
fecha = lambda v: '/'.join(reversed(v[:10].split('-')))
paises, lug = M['paises'], L['paises']
nom = {p['cc']: p['n'] for p in paises}
lista = lambda l: ', '.join(sorted((nom.get(c, P.get(c, {}).get('nombre', c)) for c in l), key=lambda x: x.lower()))
redes = collections.defaultdict(set)
for r in M.get('redes', []):
    for c in r['ccs']: redes[c].update(r['ccs'])
parejas = {frozenset((a, b)) for r in M.get('redes', []) for a in r['ccs'] for b in r['ccs'] if a != b}

AVISOS = {
    'H': ('Casi ningún sitio dice su horario (menos del 2 %)', lambda p, i: i['lugares'] and i['conHorario'] / i['lugares'] < 0.02),
    'F': ('Casi nada de lo que ver tiene foto (menos del 1 %)', lambda p, i: i['capas'].get('turismo', 0) and i['conFoto'] / i['capas']['turismo'] < 0.01),
    'C': ('Menos de cincuenta restricciones para vehículos grandes registradas: no hay con qué comprobar una ruta de camión, y la aplicación lo dice', lambda p, i: (p.get('camion') or {}).get('n', 0) < 50),
    'M': ('Sin límites de municipios: se busca por cercanía, no por municipio', lambda p, i: not i.get('municipios')),
    'I': ('Sin carreteras publicadas a otro país: islas, fronteras cerradas o pasos con permiso especial', lambda p, i: len(redes.get(p['cc'], ())) < 2),
}
filas, cuenta = collections.defaultdict(list), collections.Counter()
for p in paises:
    i, x = I.get(p['cc']), lug.get(p['cc'])
    if not i or not x: raise SystemExit(f"Falta el informe de {p['cc']}")
    n, t = i['lugares'], i['capas'].get('turismo', 0)
    a = [k for k, (_, f) in AVISOS.items() if f(p, i)]; cuenta.update(a)
    filas[p['k']].append((p['n'], f"| {p['n']} | {mb(p['t'])} | {len(redes[p['cc']]) - 1 if p['cc'] in redes else 0} | {es(n)} | {es(100 * i['conHorario'] / n, 1) if n else '—'} % | {es(t)} | {es(i['conFoto'])} | {es((p.get('camion') or {}).get('n', 0))} | {fecha(p['v'])} · {fecha(x['v'])} | {' '.join(a)} |"))
tot, sitios = sum(p['t'] for p in paises), sum(x['n'] for c, x in lug.items() if c != 'ZZ')
falta = [p['nombre'] for c, p in P.items() if c not in nom]
print(f'''# Cobertura mundial: qué hay en cada país y qué falta

Escrito desde lo publicado con [`cobertura_mundial.py`](../tools/informes/cobertura_mundial.py). Mapas del {fecha(M['generado'])} y lugares del
{fecha(L['actualizado'])}. Los tamaños y las versiones de cada fichero están en [`catalogo-mapas.md`](catalogo-mapas.md).

## 1. En una página

| | RC3 (25/12/2026) | RC4 |
| --- | ---: | ---: |
| Países y territorios con mapa, rutas y búsqueda sin conexión | 87 | **{len(paises)}** |
| Países y territorios con lugares | 87 | **{len([c for c in lug if c != 'ZZ'])}** |
| Lugares | 102 millones | **{es(sitios / 1e6, 1)} millones** |
| Zonas de mapa | 1.502 | **{es(sum(p['z'] for p in paises))}** |
| Redes de carreteras entre países | 18 | **{len(M.get('redes', []))}** |
| Parejas de países entre los que se calcula una ruta sin conexión | — | **{es(len(parejas))}** |

El catálogo son los países y territorios que tienen datos propios en OpenStreetMap: {len(P)}. {'Están todos.' if not falta else 'Faltan ' + ', '.join(falta) + '.'}

**Que un país esté no quiere decir que esté completo.** Los mapas, los sentidos, los límites y los negocios son los que alguien ha registrado allí
en datos abiertos. La tabla dice de cada territorio lo que se sabe medir; lo que no, que es si falta una calle o un negocio, solo se
ve comparando con otra fuente ([`informe-live-places.md`](informe-live-places.md)).

## 2. Qué funciona en todas partes

En todos los de la tabla: mapa con calles y nombres, rutas en coche, moto, bici, a pie y en vehículo grande, navegación por voz en español, búsqueda de
sitios y direcciones, tipos de sitio, guía de qué ver, y todo ello también sin conexión si se descarga.

## 3. Qué solo hay en algunos

| Función | Dónde |
| --- | --- |
| Portales comprobados en un servicio oficial | España, {lista(S['direcciones'])} (en el Reino Unido, códigos postales) |
| Registros oficiales de establecimientos | España, Portugal (Lisboa), Francia, Reino Unido, Irlanda, Estados Unidos, Canadá (tres ciudades) y México |
| Precio del combustible | España |
| Incidencias oficiales en directo | España, Francia, Países Bajos, Alemania (autopistas), Finlandia y Londres |
| Atascos en directo | Donde llega TomTom, con una clave propia |
| Calendario de restricciones a camiones por tramos | España (2026), sin Cataluña |
| Prohibiciones generales a camiones | {lista(S['prohibiciones'])} |
| Límites de velocidad propios de camiones, furgonetas y remolques | {len(S['velocidades'])} países de Europa: {lista(S['velocidades'])} |
| Zonas de bajas emisiones | {', '.join(f"{nom.get(c, c)} ({n})" for c, n in Z.most_common())} |
| Agenda de actos | Castilla y León, Euskadi, Cataluña, Madrid y Francia |
| Radares | En todas partes **menos en {lista(S['sinRadares'])}**, donde no está permitido avisar de ellos |

## 4. Avisos

| | Significa | Territorios |
| --- | --- | ---: |''')
for k, (t, _) in AVISOS.items(): print(f'| **{k}** | {t} | {cuenta[k]} |')
print('''
«Otros países» es a cuántos se puede ir con una ruta calculada sin conexión (los de su lado, en el apartado 6). «Con horario» es sobre todos los
lugares, también los que no lo tienen por naturaleza, como un parque o un aparcamiento. Fechas: del mapa y de los lugares.

## 5. País por país
''')
orden = ['Europa', 'Norteamérica', 'Centroamérica y Caribe', 'América Central', 'Sudamérica', 'Asia', 'África', 'Oceanía']
for k in sorted(filas, key=lambda k: (orden.index(k) if k in orden else 99, k)):
    l = sorted(filas[k], key=lambda x: re.sub('[ÁÉÍÓÚ]', lambda m: 'AEIOU'['ÁÉÍÓÚ'.index(m.group())], x[0].upper()))
    print(f'### {k} ({len(l)})\n\n| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |')
    print('\n'.join(x[1] for x in l), '\n')
print('''## 6. Entre qué países se calcula una ruta sin conexión

Hacen falta los dos países descargados y la red que los une, que la aplicación propone sola. Entre dos países de una misma fila hay ruta,
con paradas en cualquiera de ellos. Si no comparten ninguna fila se dice que no se puede, y no se dibuja nada en su lugar. No se cruza el
mar entre zonas.

| Red | Países | Tamaño |
| --- | --- | ---: |''')
for r in sorted(M.get('redes', []), key=lambda r: (len(r['ccs']), r['n'])):
    print(f"| {r['n']} | {lista(r['ccs'])} | {mb(sum(f[1] for f in r['files'].values()))} |")
print('''
## 7. Lo que esta tabla no dice

- Si las calles y los negocios de un sitio concreto están al día.
- Si una ruta es buena: eso lo prueban los [casos calculados con lo publicado](casos-obligatorios.md) y, de verdad, conducir
  ([protocolo](protocolo-carretera.md)).
- Cuánta memoria gastan las zonas más grandes en teléfonos de 2 o 3 GB.
''')

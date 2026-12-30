#!/usr/bin/env python3
"""Inventario de cobertura por país y territorio, escrito desde lo publicado (no a mano).

  cobertura_mundial.py <mapas.json> <lugares.json> <carpeta con informe-xx.json> <zonas-emisiones.json> <solo_en.json> <parejas.json> <huecos.txt> > docs/cobertura-mundial.md

Los informes están en la Release «lugares-estado»; solo_en.json lo escribe solo_en.ts a partir del código de la aplicación, y parejas.json,
parejas_redes.ts con las redes publicadas: entre qué países hay de verdad carretera. huecos.txt es lo que dice huecos_zonas.ts: qué ciudades se
quedan fuera de las zonas.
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
R = {r['id']: r for r in json.load(open(sys.argv[6], encoding='utf-8'))}
if {r['id'] for r in M['redes']} != set(R): raise SystemExit('parejas.json no es de estas redes')
pares = lambda grupos: {frozenset((a, b)) for g in grupos for a in g for b in g if a != b}
tierra = set().union(*(pares(r['tierra']) for r in R.values())); barco = set().union(*(pares(r['ferry']) for r in R.values())) - tierra
redes = collections.defaultdict(set)
for a, b in map(tuple, tierra | barco): redes[a].add(b); redes[b].add(a)

AVISOS = {
    'H': ('Casi ningún sitio dice su horario (menos del 2 %)', lambda p, i: i['lugares'] and i['conHorario'] / i['lugares'] < 0.02),
    'F': ('Casi nada de lo que ver tiene foto (menos del 1 %)', lambda p, i: i['capas'].get('turismo', 0) and i['conFoto'] / i['capas']['turismo'] < 0.01),
    'C': ('Menos de cincuenta restricciones para vehículos grandes registradas: no hay con qué comprobar una ruta de camión, y la aplicación lo dice', lambda p, i: (p.get('camion') or {}).get('n', 0) < 50),
    'M': ('Sin límites de municipios: se busca por cercanía, no por municipio', lambda p, i: not i.get('municipios')),
    'I': ('Sin carreteras publicadas a otro país: islas, fronteras cerradas o pasos con permiso especial (a una isla se llega en transbordador si se descargan las dos orillas, apartado 6)', lambda p, i: not redes.get(p['cc'])),
}
filas, cuenta = collections.defaultdict(list), collections.Counter()
for p in paises:
    i, x = I.get(p['cc']), lug.get(p['cc'])
    if not i or not x: raise SystemExit(f"Falta el informe de {p['cc']}")
    n, t = i['lugares'], i['capas'].get('turismo', 0)
    a = [k for k, (_, f) in AVISOS.items() if f(p, i)]; cuenta.update(a)
    filas[p['k']].append((p['n'], f"| {p['n']} | {mb(p['t'])} | {len(redes.get(p['cc'], ()))} | {es(n)} | {es(100 * i['conHorario'] / n, 1) if n else '—'} % | {es(t)} | {es(i['conFoto'])} | {es((p.get('camion') or {}).get('n', 0))} | {fecha(p['v'])} · {fecha(x['v'])} | {' '.join(a)} |"))
tot, sitios = sum(p['t'] for p in paises), sum(x['n'] for c, x in lug.items() if c != 'ZZ')
falta = [p['nombre'] for c, p in P.items() if c not in nom]
print(f'''# Cobertura mundial: qué hay en cada país y qué falta

Escrito desde lo publicado con [`cobertura_mundial.py`](../tools/informes/cobertura_mundial.py). Mapas del {fecha(M['generado'])} y lugares del
{fecha(L['actualizado'])}. Los tamaños y las versiones de cada fichero están en [`catalogo-mapas.md`](catalogo-mapas.md).

## 1. En una página

| | RC3 (25/12/2026) | RC4 (29/12/2026) | RC5 |
| --- | ---: | ---: | ---: |
| Países y territorios con mapa, rutas y búsqueda sin conexión | 87 | 235 | **{len(paises)}** |
| Países y territorios con lugares | 87 | 235 | **{len([c for c in lug if c != 'ZZ'])}** |
| Lugares | 102 millones | 117,8 millones | **{es(sitios / 1e6, 1)} millones** |
| Zonas de mapa | 1.502 | 2.224 | **{es(sum(p['z'] for p in paises))}** |
| Redes de carreteras entre países | 18 | 30 | **{len(M.get('redes', []))}** |
| Parejas de países entre los que se calcula una ruta sin conexión | — | 1.251 | **{es(len(tierra | barco))}**, {es(len(barco))} de ellas con transbordador |

El catálogo son los países y territorios que tienen datos propios en OpenStreetMap: {len(P)}. {'Están todos.' if not falta else ('Falta ' if len(falta) == 1 else 'Faltan ') + ', '.join(falta) + '.'}

**Que un país esté no quiere decir que esté completo.** Los mapas, los sentidos, los límites y los negocios son los que alguien ha registrado allí
en datos abiertos. La tabla dice de cada territorio lo que se sabe medir; lo que no, que es si falta una calle o un negocio, solo se
ve comparando con otra fuente ([`informe-live-places.md`](informe-live-places.md)).

## 2. Qué funciona en todas partes

En todos los de la tabla: mapa con calles y nombres, rutas en coche, moto, bici, a pie y en vehículo grande, navegación por voz en los nueve idiomas de la aplicación, búsqueda de
sitios y direcciones en 66 idiomas, tipos de sitio, guía de qué ver, y todo ello también sin conexión si se descarga.

## 3. Qué solo hay en algunos

| Función | Dónde |
| --- | --- |
| Portales comprobados en un servicio oficial | España, {lista(S['direcciones'])} (en el Reino Unido, códigos postales) |
| Registros oficiales de establecimientos | España, Portugal (Lisboa), Francia, Reino Unido, Irlanda, Italia (gasolineras y Milán), Alemania (puntos de recarga), Estados Unidos (alimentación y cuatro ciudades), Canadá (tres ciudades), México, Argentina (Buenos Aires), Japón (los municipios que lo publican), Singapur (centros de comida) y Australia (Melbourne). En 49 países de África, los centros públicos de salud |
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

Hacen falta los dos países descargados y la red que los une, que la aplicación propone sola. Se ha comprobado en cada red publicada, no en la
lista de países: dos de un mismo grupo tienen carretera de uno a otro, y vuelta. Si dos países no comparten grupo en ninguna fila se dice que no se
puede, y no se dibuja nada en su lugar. **Que haya carretera no quiere decir que la frontera esté abierta.**

| Red | Países unidos por carretera | Además, con transbordador | En la red, sin paso | Tamaño |
| --- | --- | --- | --- | ---: |''')
for r in sorted(M.get('redes', []), key=lambda r: (len(r['ccs']), r['n'])):
    x = R[r['id']]; t = [set(g) for g in x['tierra']]; f = [set(g) for g in x['ferry'] if set(g) not in t]; dentro = set().union(*t, *f) if t or f else set()
    print(f"| {r['n']} | {' **/** '.join(lista(g) for g in sorted(t, key=len, reverse=True)) or '—'} | {' **/** '.join(lista(g) for g in f) or '—'} | {lista(set(r['ccs']) - dentro) or '—'} | {mb(sum(f[1] for f in r['files'].values()))} |")
m = re.match(r'(\d+) ciudades de más de ([\d.]+) habitantes; (\d+) dentro .*?, (\d+) en el borde .*? y (\d+) fuera', open(sys.argv[7], encoding='utf-8').read())
total, tam, bien, borde, fuera = int(m[1]), m[2], int(m[3]), int(m[4]), int(m[5])
print(f'''
**Por mar.** Las redes son de carreteras. A una isla, o a la otra orilla, se va en transbordador si están descargadas las zonas de los dos puertos y la línea
figura en OpenStreetMap como apta para coches: Barcelona–Palma, Algeciras–Ceuta, Calais–Dover, Helsinki–Tallin o Atenas–Heraclión se han calculado con
los ficheros publicados ([casos](casos-obligatorios.md)). Si el puerto está en otra zona, la aplicación dice cuál falta. No sabe de horarios.

## 7. Si el mapa llega a todas las ciudades

Se han buscado las {es(total)} poblaciones de más de {tam} habitantes de GeoNames en las zonas publicadas: {es(bien + borde)} están en una zona de su país o en su borde, y {fuera} se quedan a unos
kilómetros de la más cercana, que es la que se propone. Antes de la RC4 faltaban ciudades enteras, como Ceuta y Melilla.
''')
print('''## 8. Lo que esta tabla no dice

- Si las calles y los negocios de un sitio concreto están al día.
- Si una ruta es buena: eso lo prueban los [casos calculados con lo publicado](casos-obligatorios.md) y, de verdad, conducir
  ([protocolo](protocolo-carretera.md)).
- Cuánta memoria gastan las zonas más grandes en teléfonos de 2 o 3 GB.
''')

#!/usr/bin/env python3
"""Informe de cobertura y actualización de Live Places, escrito desde lo publicado y lo medido.

  lugares.py <carpeta de informes CC.json> <cobertura.json> <calibracion.json> [cobertura-antes.json] [cierres.json] [fuentes.json] > docs/informe-live-places.md

Los informes por país son los `informe-xx.json` de la Release «lugares-estado»; la cobertura sale de tools/sondas/cobertura.sh y la
calibración, de tools/atlas/calibrar.ts; los cierres, de cierres.ts ({"antes": …, "ahora": …}); fuentes.json es la lista de ficheros de la
Release «fuentes», para saber qué países tienen la consulta entera a Wikidata. La tabla por provincias la mete regiones.ts.
"""
import collections, glob, json, os, re, sys, unicodedata

carpeta, cob, cal = sys.argv[1], json.load(open(sys.argv[2], encoding='utf-8')), json.load(open(sys.argv[3], encoding='utf-8'))['tabla']
antes = {g['registro']: g for g in json.load(open(sys.argv[4], encoding='utf-8'))['registros']} if len(sys.argv) > 4 else {}
# Con una consulta entera a Wikidata: los de la RC3 y los que tengan su fichero en «fuentes». Los demás solo tienen lo que hay en la lista mundial (wd_mundo.ts)
ENTEROS = set('AD AL AR AT AU BA BE BG CH CL CR CU CY CZ DE DK DO EC EE EG ES FI FR GB GR GT HN HR HU IE IS IT JP KR LT LU LV MA MD ME MK MT MX NI NO NZ PA PE PL PT RO RS SI SK SV TH TN UY VE XK ZA CH'.split())
if len(sys.argv) > 6: ENTEROS |= {m[1].upper() for n in json.load(open(sys.argv[6], encoding='utf-8')) for m in [re.match(r'wd-(..)\.ndjson\.gz$', n)] if m}
R = {os.path.basename(f)[:-5]: json.load(open(f, encoding='utf-8')) for f in glob.glob(f'{carpeta}/*.json')}
Z = R.pop('ZZ', None)
N = {p['cc']: p['nombre'] for p in json.load(open('tools/mundo/paises.json', encoding='utf-8'))}
es = lambda x, d=0: f'{x:,.{d}f}'.replace(',', '§').replace('.', ',').replace('§', '.')
pct = lambda a, b, d=0: f'{es(100 * a / b, d)} %' if b else '—'
llano = lambda s: ''.join(c for c in unicodedata.normalize('NFKD', s).lower() if c.isalnum())
fecha = lambda s: '/'.join(reversed(s[:10].split('-')))
suma = lambda k: sum(r.get(k) or 0 for r in R.values())
tot = suma('lugares')
cat, est, chg = collections.Counter(), collections.Counter(), collections.Counter()
for r in R.values():
    cat.update(r['categorias']); est.update(r['estado']); chg.update((r.get('cambios') or {}).get('porTipo') or {})
# Registros que Atajo ya usa como fuente: su porcentaje no es una medida independiente
PROPIOS = ('Censo de locales de Madrid', 'Censo de locales de Barcelona', 'Euskadi', 'Andalucía', 'Reino Unido, Food Hygiene', 'Nueva York, restaurantes')
A_MEDIAS = [c for c in R if c not in ENTEROS]
print(f'''# Cobertura y actualización de Live Places

Informe del {fecha(__import__('datetime').date.today().isoformat())}, con `tools/informes/lugares.py` a partir de lo publicado (comparación con los registros, del {fecha(cob['generado'])}). Cómo funciona el sistema está
en [`live-places.md`](live-places.md); la cobertura turística, en [`informe-turismo.md`](informe-turismo.md).

**No están todos los establecimientos, y no se afirma.** Este informe dice cuántos hay, cuántos faltan donde se ha podido
comprobar, cuántos sobran y qué parte está al día.

## 1. Lo publicado

| | |
| --- | ---: |
| Países | {len(R)}{' y un paquete con lo más conocido del mundo' if Z else ''} |
| Sitios | {es(tot)} |
| Contrastados (registro oficial o varias fuentes recientes) | {pct(est['confirmado'], tot)} |
| De una sola fuente | {pct(est['unico'], tot)} |
| Información antigua | {pct(est['antiguo'], tot, 1)} |
| Constan cerrados, contradictorios o cerrados por un tiempo | {pct(est['cerrado'] + est['contradictorio'] + est['temporal'], tot, 2)} |
| Con dirección · teléfono · web · horario | {pct(suma('conDireccion'), tot)} · {pct(suma('conTelefono'), tot)} · {pct(suma('conWeb'), tot)} · {pct(suma('conHorario'), tot)} |
| Tamaño | {es(suma('bytes') / 1e9, 2)} GB |

## 2. Cuánto falta: comparación con registros independientes

Se toma una muestra al azar de cada registro y se busca cada local en lo publicado, a menos de 150 metros y con el mismo nombre.
Un rótulo que no es el nombre comercial cuenta como que falta, así que **son cifras a la baja**.

### Registros que Atajo no usa como fuente

| Registro | País | Comprobados | Están | En la RC3 |
| --- | --- | ---: | ---: | ---: |''')
G = [g for g in cob['registros'] if 'en_la_guia' not in g]
fila = lambda g: f"| {g['registro']} | {N.get(g['pais'], g['pais'])} | {es(g['comprobados'])} | **{es(g['porcentaje'], 1)} %** | {(es(antes[g['registro']]['porcentaje'], 1) + ' %') if g['registro'] in antes else '—'} |"
for g in G:
    if not g['registro'].startswith(PROPIOS): print(fila(g))
print('''
### Registros que ahora son fuente

Antes de usarlos se midió cuánto había de ellos sin mirarlos (última columna): **esa es la medida honesta** de lo que se puede
esperar en una ciudad sin registro abierto. La otra solo dice que la fusión los encuentra.

| Registro | País | Comprobados | Están ahora | Sin usarlo |
| --- | --- | ---: | ---: | ---: |''')
for g in G:
    if g['registro'].startswith(PROPIOS) and 'cerrados_que_se_ensenan' not in g: print(fila(g))
L = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'medidas.json'), encoding='utf-8')).get('antes_de_usarlos', [])
if L: print(f'''
Los once últimos, del 29/12/2026, no se han comprobado así. De cada uno se sabe cuántos de los sitios de las [búsquedas de prueba](busqueda.md) estaban ya en los datos
antes de añadirlo: **{es(sum(x[3] for x in L))} de {es(sum(x[2] for x in L))}**. Son muestras pequeñas, pero dicen lo mismo: donde no hay registro abierto falta más de la mitad.

| Registro | País | Sitios de la muestra | Ya estaban |
| --- | --- | ---: | ---: |
''' + '\n'.join(f'| {r} | {p} | {n} | {k} ({k / n * 100:.0f} %) |' for r, p, n, k in L))
c, a = next((g for g in G if 'cerrados_que_se_ensenan' in g), None), antes.get('Censo de locales de Madrid (cerrados)')
if len(sys.argv) > 5:
    m = json.load(open(sys.argv[5], encoding='utf-8')); h, v = m['ahora'], m.get('antes')
    print(f'''
### Cerrados que siguen saliendo

El censo de Madrid da por cerrados {es(h['cerrados'])} locales con rótulo. Se busca cada uno a menos de 60 metros con el mismo nombre
([`cierres.ts`](../tools/informes/cierres.ts)):

| | {'Con la primera versión de la regla | ' if v else ''}Ahora |
| --- | {'---: | ' if v else ''}---: |''')
    for k, n in (('noEstan', 'No están en lo publicado'), ('otroAbierto', 'El censo tiene abierto otro local que se llama igual al lado'), ('comoCerrados', 'Salen como cerrados'), ('conAviso', 'Salen con un aviso: puede haber cerrado, o información antigua'), ('comoAbiertos', '**Salen como si estuvieran abiertos**')):
        print(f"| {n} | {(es(v[k]) + ' | ') if v else ''}{es(h[k])} |")
    if a: print(f'''
En una ciudad sin censo abierto no se sabe tanto. Antes de usarlo, y con un criterio más amplio (150 metros y nombre parecido), se
enseñaban como abiertos {es(a['cerrados_que_se_ensenan'])} de {es(a['comprobados'])} cerrados ({pct(a['cerrados_que_se_ensenan'], a['comprobados'], 1)}): **allí, uno de cada cinco cierres no se sabe**.''')
T = cal.get('hostelería: fuentes', {}); base = 0.32
print('''
## 3. Cuánto sobra: lo que acierta cada fuente

Lo contrario de lo anterior: se cogen los bares y restaurantes de Madrid publicados antes de usar el censo y se mira cuántos están
en él. Todos tienen rótulo a la calle, así que lo que aparece dice cuánto existe de verdad. El listón es lo editado hace poco en
OpenStreetMap, del que se encuentra el 32 %: el resto se llama de otra forma en el rótulo.

| Quién lo dice | Sitios | En el censo con ese nombre | Existen, aproximadamente |
| --- | ---: | ---: | ---: |''')
nom = {'osm': 'OpenStreetMap', 'meta': 'Meta', 'microsoft': 'Microsoft', 'foursquare': 'Foursquare', 'brightquery': 'Registro mercantil', 'alltheplaces': 'Listas de cadenas', 'otras': 'Otras'}
for k, v in sorted(T.items(), key=lambda x: -x[1]['sitios']):
    if v['abiertos'] + v['cerrados'] < 25: continue
    f = (v['abiertos'] + v['cerrados']) / v['sitios']
    quien = ' + '.join(nom.get(x, x) for x in k.split('+'))
    print(f"| {quien} | {es(v['sitios'])} | {es(100 * f)} % | {'casi todos' if '+' in k and f > base else es(min(100, 100 * f / base * v['abiertos'] / (v['abiertos'] + v['cerrados']))) + ' %' if '+' not in k else '—'} |")
print('''
**Qué se ha hecho con esto.** Los pesos de la fiabilidad salen de esta tabla, no de lo que cada fuente dice de sí misma. Lo que
solo da una fuente de las que más fallan queda «sin confirmar»: no sale en las listas por tipo salvo que se pida, y se sigue
encontrando por su nombre. En los bares y restaurantes de Madrid eso aparta 5.000 fichas, de las que existe una de cada tres; de
las que quedan existe alrededor del 82 %, antes el 72 %. Es una estimación con un solo censo y un solo tipo de negocio: en otros
países puede ser distinto.

### Lo que se ha quitado de en medio
''')
# Lo de construir el país y lo de rehacerlo después con reglas nuevas
de = lambda x, que, k: sum(((y.get(que) or {}) if isinstance(y.get(que), dict) else {}).get(k, 0) for y in (x, x.get('rehecho') or {}))
li = lambda k: sum(de(x, 'limpieza', k) for x in R.values()); rp = lambda k: sum(de(x, 'repetidos', k) for x in R.values()); eli = lambda k: de(R['ES'], 'limpieza', k)
contados = all('repetidos' in x for x in R.values())
print(f'''Los datos abiertos traen el mismo negocio varias veces, cierres que solo dice el nombre («Burton - CLOSED») y textos rotos. Contado en
los {len(R)} países:

| | Todos | España |
| --- | ---: | ---: |
{f"| El mismo negocio dos veces, con el punto en dos sitios | {es(rp('negocios'))} | {es(de(R['ES'], 'repetidos', 'negocios'))} |{chr(10)}| El mismo monumento o museo dos veces | {es(rp('monumentos'))} | {es(de(R['ES'], 'repetidos', 'monumentos'))} |{chr(10)}" if contados else ''}| Cierres que decía el propio nombre | {es(li('cierres') + li('temporales'))} | {es(eli('cierres') + eli('temporales'))} |
| Nombres y direcciones ilegibles o mal escritos, arreglados | {es(li('textos'))} | {es(eli('textos'))} |
| Fichas sin un nombre de verdad («-», «test», «Rótulo no informado») | {es(li('sinNombre'))} | {es(eli('sinNombre'))} |
{'' if contados else chr(10) + 'Los repetidos se unen al construir cada país, pero en estas generaciones no se apuntó cuántos eran.' + chr(10)}''')
print('''## 4. Por país

| País | Sitios | Contrastados | Teléfono | Horario | Municipios con algún sitio | Paquete | Datos del |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |''')
for c, r in sorted(R.items(), key=lambda x: -x[1]['lugares']):
    n = r['lugares']
    print(f"| {N.get(c, c)} | {es(n)} | {pct(r['estado'].get('confirmado', 0), n)} | {pct(r['conTelefono'], n)} | {pct(r['conHorario'], n, 1)} | {es(r['municipios']) if r.get('municipios') else '—'} | {es(r['bytes'] / 1e6, 1)} MB | {fecha(r['datos'].get('osm') or r['version'])} |")
TIPOS = [('food', 'Restaurantes'), ('cafe', 'Cafeterías'), ('bar', 'Bares'), ('fastfood', 'Comida rápida'), ('hotel', 'Alojamientos'), ('camping', 'Campings'), ('market', 'Supermercados y alimentación'), ('mall', 'Centros comerciales'), ('bakery', 'Panaderías'), ('pharmacy', 'Farmacias'), ('hospital', 'Hospitales'), ('clinic', 'Centros médicos'), ('fuel', 'Gasolineras'), ('charge', 'Cargadores'), ('parking', 'Aparcamientos'), ('repair', 'Talleres'), ('bank', 'Bancos'), ('atm', 'Cajeros'), ('school', 'Centros educativos'), ('sport', 'Deporte'), ('museum', 'Museos'), ('sights', 'Monumentos y lugares históricos'), ('viewpoint', 'Miradores'), ('park', 'Parques'), ('beach', 'Playas'), ('police', 'Policía'), ('fire', 'Bomberos'), ('post', 'Correos'), ('train', 'Estaciones de tren'), ('bus', 'Estaciones de autobús'), ('airport', 'Aeropuertos y aeródromos')]
E = R.get('ES', {}).get('categorias', {})
print('''
## 5. Por tipo

| Tipo | Todos los países | España |
| --- | ---: | ---: |''')
for k, n in TIPOS: print(f'| {n} | {es(cat[k])} | {es(E.get(k, 0))} |')
viejas = [c for c, r in R.items() if (r.get('reglas') or 1) < 2]
print(f'''| Con categoría reconocida o no, en total | {es(tot)} | {es(R['ES']['lugares']) if 'ES' in R else '—'} |''')
if viejas: print(f'''
En {len(viejas)} países estos recuentos se hicieron con las reglas de clasificación anteriores y están inflados en hospitales,
talleres, estaciones y bomberos (ver [`busqueda.md`](busqueda.md)). La app ya aplica las reglas nuevas al leerlos, así que las
listas salen bien; los recuentos se corrigen cuando se rehaga cada país.''')
print('''
### España, por provincias

<!-- regiones -->
<!-- /regiones -->

## 6. Qué cambia de una generación a otra

Cambios detectados en la última generación de cada país frente a la anterior:

| Cambio | Cuántos |
| --- | ---: |''')
KIND = [('nuevo', 'Sitios nuevos'), ('sucursal', 'Sucursales nuevas de una marca'), ('cerrado', 'Cierres definitivos'), ('cerrado-temporal', 'Cierres temporales'), ('reabierto', 'Reaperturas'), ('trasladado', 'Traslados'), ('punto', 'Coordenadas corregidas'), ('renombrado', 'Cambios de nombre'), ('direccion', 'Cambios de dirección'), ('horario', 'Horarios nuevos'), ('telefono', 'Teléfonos nuevos'), ('servicios', 'Servicios (accesible, para llevar, combustibles…)'), ('desaparecido', 'Faltan en las fuentes: se conservan como antiguos'), ('retirado', 'Retirados tras faltar dos generaciones o haber cerrado')]
for k, n in KIND: print(f'| {n} | {es(chg[k]) if chg[k] else "0"} |')
ej = []
for c in ['ES'] + [x for x in R if x != 'ES']:
    m = (R.get(c, {}).get('cambios') or {}).get('muestra') or {}
    for k, n in (('cerrado', 'Cierre'), ('trasladado', 'Traslado'), ('renombrado', 'Nombre'), ('horario', 'Horario'), ('sucursal', 'Sucursal nueva')):
        if sum(1 for e in ej if e[0] == n) < 3:
            for x in m.get(k, []):
                if sum(1 for e in ej if e[0] == n) >= 3: break
                a, b = str(x.get('antes') or ''), str(x.get('ahora') or '')
                # Un nombre que solo cambia de tipo de letra («𝗗𝗮𝘆𝗕𝗼𝗼𝗸») no enseña nada, ni un traslado a otro pueblo
                if k == 'renombrado' and llano(a) == llano(b): continue
                w = re.search(r' a (\d+) m$', b)
                if w and int(w[1]) > 5000: continue
                if k == 'cerrado': a, b = {'confirmado': 'abierto y contrastado', 'unico': 'abierto, según una fuente', 'antiguo': 'información antigua'}.get(a, a), 'cerrado'
                ej.append((n, x['name'], x.get('town') or '', N.get(c, c), a, b))
print('\nEjemplos reales:\n\n| Cambio | Sitio | Dónde | Antes | Ahora |\n| --- | --- | --- | --- | --- |')
cl = lambda s: str(s).replace('|', '/').replace('\n', ' ')[:70]
for n, a, t, p, x, y in sorted(ej, key=lambda e: e[0]): print(f"| {n} | {cl(a)} | {cl(', '.join(z for z in (t, p) if z))} | {cl(x) or '—'} | {cl(y) or '—'} |")
print('''
Entre dos generaciones del mismo día casi todo lo que cambia son correcciones de la fusión, no del mundo. Para ver cambios de
verdad se comparó España con datos de enero y de diciembre de 2026: 315.536 sitios nuevos, 30.641 movidos, 27.583 con otro nombre,
490 cierres, 343 reaperturas y 84.398 que ya no estaban en ninguna fuente y se conservaron como antiguos.

## 7. Cada cuánto se actualiza

| Dato | De dónde | Cada cuánto conviene |
| --- | --- | --- |
| Horarios, cierres temporales, teléfono | OpenStreetMap, registros y la web del negocio | Al abrir la ficha se mira en el momento; en los paquetes, cada semana |
| Aperturas y cierres | Overture, OpenStreetMap y censos | Cada mes, con cada versión de Overture |
| Precios de combustible | Ministerio | En directo |
| Monumentos, museos, naturaleza | OpenStreetMap y Wikidata | Cada mes o dos |
| Poblaciones y municipios | Overture | Cada seis meses |

**Se hace solo.** Una tarea diaria en la rama principal, autorizada para esta versión, rehace los países a los que les toca: España, Portugal y
Andorra, los lunes; los demás, una vez al mes, repartidos por días. El día 2 de cada mes se consulta Wikidata. Cada país se compara con lo
anterior y se publica solo si pasa las comprobaciones ([`cambios-github.md`](cambios-github.md)). La app mira si hay versión nueva cada seis horas;
no hace falta otro APK.

## 8. Lo que falta y cómo crecer

1. **Negocios pequeños sin presencia en internet.** Es el hueco grande. Lo que más ayuda son los registros oficiales abiertos. En esta versión
   se han sumado los de Cataluña, Aragón, Francia, Reino Unido, Irlanda, México, Estados Unidos, tres ciudades de Canadá y Lisboa. Siguientes
   candidatos: Comunitat Valenciana, Galicia, Canarias, Italia y Alemania.
2. **Cierres.** Sin censo se escapa uno de cada cinco. Aquí es donde más valen los avisos de la gente, y para eso hace falta
   poner en marcha el servidor de moderación.
3. **Horarios.** Solo los tiene el ''' + pct(suma('conHorario'), tot, 1) + ''' de los sitios. La ficha lo dice en vez de suponerlo.
4. **Lo conocido, a medias en ''' + str(len(A_MEDIAS)) + ''' países y territorios.** La consulta completa a Wikidata tarda horas y el servicio público la limita. En ellos la
   fama, las fotos y los textos salen solo de los ''' + es(Z['lugares']) + ''' sitios más conocidos del mundo; lo demás está, sin foto ni saber cuánto se visita. La tarea del
   día 2 de cada mes la va completando. Son ''' + ', '.join(sorted(N[c] for c in A_MEDIAS)) + '''.
5. **Valoraciones y fotos de negocios**: no hay fuente abierta ([`costes.md`](costes.md)).''')

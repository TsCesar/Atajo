#!/usr/bin/env python3
"""Reúne lo medido de verdad para el dossier de la RC2 (datos-rc2.json).

Uso: python3 datos_rc2.py <catalogo.json> <pruebas-y-apk.json> <banco1.json> [<banco2.json> ...] > datos-rc2.json
- catalogo.json: el catálogo publicado en la Release «regiones».
- pruebas-y-apk.json: {"resumen", "filas": [[conjunto, resultado, qué cubre]], "apks": [...], "apk_mb"}.
- bancoN.json: resultados del banco de búsquedas (rama datos-lugares, banco-busqueda/), en orden.
Los textos fijos (auditoría, fuentes, costes, versiones, límites) resumen documentos del repositorio.
"""
import json, sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
cat = json.load(open(sys.argv[1], encoding='utf-8'))
extra = json.load(open(sys.argv[2], encoding='utf-8'))
benches = [json.load(open(p, encoding='utf-8')) for p in sys.argv[3:]]

TIPOS = [('negocio', 'Negocios'), ('errata', 'Con erratas'), ('monumento', 'Monumentos'), ('direccion', 'Direcciones'),
         ('abreviatura', 'Abreviaturas'), ('codigo-postal', 'Códigos postales'), ('rural', 'Pueblos y parajes'), ('coordenadas', 'Coordenadas')]
pasadas = []
for i, b in enumerate(benches):
    r = b['resumen']
    fecha = r['fecha'][11:16]
    pasadas.append({
        'etiqueta': f'{i + 1}.ª pasada, {fecha} UTC',
        'rc1': {'top1': r['rc1']['top1'], 'top5': r['rc1']['top5']},
        'rc2': {'top1': r['rc2']['top1'], 'top5': r['rc2']['top5'], 'primero_ms': r['rc2']['ms_primero_mediana'], 'falsos': r['rc2'].get('falsos_completos', 0)},
        'tipos': [{'nombre': f'{n} ({r["por_tipo"][k]["casos"]})', 'rc1': r['por_tipo'][k]['rc1_top1'], 'rc2': r['por_tipo'][k]['rc2_top1']} for k, n in TIPOS if k in r['por_tipo']],
    })
lastb = benches[-1]
NOMBRES = {'farmacias-leon': 'Farmacias', 'gasolineras-leon': 'Gasolineras', 'restaurantes-leon': 'Restaurantes'}
categorias = []
# Por categoría, la última pasada en la que respondieron los servicios (Overpass y el Ministerio fallan a
# menudo desde GitHub); si en ninguna, se dice
for c in lastb['categorias']:
    got = None
    for i in range(len(benches) - 1, -1, -1):
        x = next((y for y in benches[i]['categorias'] if y['id'] == c['id']), None)
        if x and x.get('rc1_osm') is not None and x.get('rc2_osm_municipio') is not None:
            got = (i, x)
            break
    name = NOMBRES.get(c['id'], c['id'])
    if got:
        categorias.append({'nombre': f'{name} ({got[0] + 1}.ª pasada)', 'rc1': got[1]['rc1_osm'], 'rc2': got[1]['rc2_osm_municipio']})
    else:
        categorias.append({'nombre': name, 'rc1': c.get('rc1_osm', '—'), 'rc2': 'sin respuesta'})

# Regiones publicadas
by = {r['id']: r for r in cat['regions']}
size = lambda rid: sum(f['size'] for f in by[rid]['files'].values())
coms = []
for g in cat['groups']:
    if g['id'] in ('espana', 'melilla'):
        continue
    provs = [m for m in g['members'] if by[m]['kind'] == 'provincia']
    expected = len(provs) + len([x for x in g.get('missing', []) if not x.startswith('mapa de')])
    mp = sum(size(m) for m in g['members'] if by[m]['kind'] == 'mapa')
    coms.append({'nombre': 'Ceuta y Melilla (cada una)' if g['id'] == 'ceuta' else g['name'], 'provincias': f'{len(provs)}' if len(provs) == expected else f'{len(provs)} de {expected}',
                 'mapa_mb': mp / 1e6, 'total_mb': sum(size(m) for m in g['members']) / 1e6})
maps = [r for r in cat['regions'] if r['kind'] == 'mapa']
provs = [r for r in cat['regions'] if r['kind'] == 'provincia']
missing = next((g.get('missing', []) for g in cat['groups'] if g['id'] == 'espana'), [])
regiones = {
    'fecha': '/'.join(reversed(cat.get('updated', '').split('-'))),
    'mapas': len(maps), 'mapas_gb': sum(size(r['id']) for r in maps) / 1e9,
    'provincias': len(provs), 'red_mb': size('espana-red-principal') / 1e6 if 'espana-red-principal' in by else 0,
    'total_gb': sum(size(r['id']) for r in cat['regions']) / 1e9,
    'comunidades': coms,
    'nota': ('Todas las provincias tienen rutas y búsqueda sin conexión. La primera generación falló en Cataluña y Madrid por un corte de conexión con Geofabrik; el flujo se corrigió y se completaron en una segunda ejecución.'
             if not missing else f'Aún faltan las rutas y la búsqueda de {", ".join(missing)}; la app lo avisa antes de descargar.'),
}

# Rendimiento (misma sesión)
rc1 = json.load(open(repo / 'docs/rendimiento/rc2/rc1-misma-sesion.json'))['devices']
rc2 = json.load(open(repo / 'docs/rendimiento/rc2/rc2.json'))['devices']
rep = json.load(open(repo / 'docs/rendimiento/rc2/reposo.json'))['resultados'][0]
num = lambda v, d=1: (f'{v:,.{d}f}').replace(',', 'X').replace('.', ',').replace('X', '.')
fila = lambda n, dev, k, d=1: [n, num(rc1[dev]['median'][k], d), num(rc2[dev]['median'][k], d)]
rendimiento = {
    'fecha': '23/12/2026',
    'tabla': [fila('Móvil · imágenes/s con gestos', 'movil', 'fps'), fila('Móvil · imagen p95 con gestos (ms)', 'movil', 'frame_p95_ms'),
              fila('Tablet · imágenes/s con gestos', 'tablet', 'fps'), fila('Tablet · mapa asentado (ms)', 'tablet', 'settled_ms', 0),
              fila('Tablet · memoria viva (MB)', 'tablet', 'heap_live_mb'), ['Mapa quieto · CPU (% de un núcleo)', '0,3', num(rep['app_med'])]],
    'nota': 'Una ejecución por versión, dibujo por software: ninguna diferencia se puede afirmar. La regla nueva de tablets no se activa en este banco (8 GB de memoria declarados, densidad 1,5): su efecto real hay que medirlo en una tablet (protocolo S.10).',
}

data = {
    'fecha': '23 de diciembre de 2026',
    'banco': {
        'casos': lastb['resumen']['casos'],
        'pasadas': pasadas,
        'categorias': categorias,
        'nota': ('Seis pasadas el mismo día, cada una con el código de ese momento: cada corrección sale de la anterior. '
                 'Desde GitHub, Photon no respondió a tiempo a la mayoría de las consultas; la RC1 depende de él y la RC2 tiene otras fuentes, así que parte de la diferencia se debe a eso. '
                 'Detalle por caso en la rama datos-lugares (banco-busqueda/).'),
    },
    'regiones': regiones,
    'rendimiento': rendimiento,
    'pruebas': {'resumen': extra['resumen'], 'filas': extra['filas']},
    'apks': extra['apks'],
    'apk_mb': extra['apk_mb'],
    'auditoria': [
        ['«Karting GP de León» no aparece', 'No está en OpenStreetMap y la RC1 solo consultaba fuentes basadas en OSM; «de León» se tomaba como parte del nombre', 'Universal Search con índice abierto y el sitio entendido'],
        ['Categorías con pocos resultados', 'Radio inicial corto (900 m en restaurantes) y tope de 60 gasolineras', 'Ámbitos: cerca con radio creciente, todo el municipio, zona visible, ruta, destino, otro municipio'],
        ['Castilla y León «por partes»', 'El mapa venía de OpenFreeMap, que limita cada descarga a 3.000 teselas y 50 MB', 'Mapas propios por comunidad y una sola descarga'],
        ['Rutas sin conexión solo dentro de una región', 'Un grafo cargado a la vez y recuadros de provincias que se solapan', 'Contornos reales, varias regiones y red principal de España'],
        ['Región de prueba como cobertura', 'Andorra con datos de 2013', 'Marcada como prueba; no cuenta como cobertura'],
        ['Tirones en tablets', 'Mismo perfil que en un móvil con 2-4 veces más píxeles', 'Tope de píxeles por perfil y Automático para pantallas grandes'],
        ['Menú de tablets en horizontal', 'La fila de botones se desplazaba de lado y quedaba cortada', 'Botones en varias líneas en el panel lateral'],
        ['Dos «Qué ver cerca» distintos', 'El menú pequeño y la lista completa abrían módulos diferentes', 'Un solo módulo y un botón destacado'],
    ],
    'fuentes': [
        ['OpenStreetMap (Photon, Nominatim, Overpass, Valhalla, OSRM, Geofabrik)', 'Búsqueda, rutas, lugares y regiones sin conexión', 'ODbL 1.0; servicios de uso justo'],
        ['OpenMapTiles y OpenFreeMap', 'Esquema y teselas del mapa en línea', 'CC BY 4.0; OpenFreeMap con límites de descarga'],
        ['Overture Maps (tema places)', 'Índice abierto de lugares: 2,67 millones en España', 'CDLA Permissive 2.0; Foursquare Apache 2.0; AllThePlaces CC0'],
        ['CartoCiudad (IGN)', 'Direcciones, portales y códigos postales oficiales', 'CC BY 4.0 (IGN)'],
        ['DGT y Servei Català de Trànsit', 'Incidencias, radares y cámaras', 'Datos abiertos (punto de acceso nacional)'],
        ['Ministerio (Geoportal de Gasolineras)', 'Precios y gasolineras', 'Datos abiertos del Gobierno de España'],
        ['Wikipedia y Wikimedia Commons', 'Fichas, motivos y fotos de Qué ver cerca', 'CC BY-SA; cada foto con autor y licencia'],
        ['PNOA (IGN), Sentinel-2 (EOX), Mapzen', 'Satélite y relieve', 'Atribución en la app'],
        ['Open-Meteo', 'El tiempo en destino', 'Gratis solo para uso no comercial'],
        ['es-atlas (IGN)', 'Contornos de provincias y comunidades', 'CC BY 4.0'],
    ],
    'costes': [
        ['100', 'Nada', '0 €', 'Condiciones de uso verificadas'],
        ['1.000', 'Alojar búsqueda y lugares de España si los servicios públicos empiezan a limitar', '0 a 97 €', 'Precio verificado (Hetzner)'],
        ['10.000', 'Un servidor propio con rutas, búsqueda y lugares', '≈ 97 € + 49 € de alta', 'Precio verificado (Hetzner)'],
        ['100.000', 'Dos servidores y regiones e índice en almacenamiento con CDN', '≈ 195 € + almacenamiento', 'Estimación de infraestructura'],
        ['1.000.000', 'Varios servidores de rutas y búsqueda, CDN y operación', 'Del orden de miles de €', 'Estimación de infraestructura'],
    ],
    'versiones': [
        ['Buscar negocios que no están en OpenStreetMap', '—', '—', '—', '✓'],
        ['Entender «… de León», marcas y categorías con sitio', '—', '—', '◐', '✓'],
        ['Todo el municipio y otros ámbitos de búsqueda', '—', '—', '—', '✓'],
        ['Calidad del resultado visible (exacto, en parte, fiabilidad)', '—', '—', '—', '✓'],
        ['Rutas y búsqueda sin conexión', '—', '—', '◐ (prueba)', '✓ España'],
        ['Mapa propio sin conexión por comunidad', '—', '—', '—', '✓'],
        ['Una comunidad o España en una sola descarga', '—', '—', '—', '✓'],
        ['Rutas sin conexión entre provincias', '—', '—', '—', '✓'],
        ['Perfiles gráficos y tope de píxeles en tablets', '—', '◐', '◐', '✓'],
        ['Qué ver cerca e itinerarios', '—', '✓', '✓', '✓ unificado'],
        ['Paradas inteligentes y llegada aprendida', '—', '◐', '✓', '✓'],
        ['Órdenes de voz en ruta', '—', '—', '—', '✓'],
        ['Navigation API', '—', '✓', '✓', '✓ con preferencias'],
        ['Android Auto y CarPlay', '—', '—', '—', '—'],
    ],
    'limites': [
        'Pruebas en teléfonos físicos y en carretera: ninguna todavía (protocolo S.1-S.16).',
        'La posición exacta del Karting GP de León (CartoCiudad lo pone a 0,4 km de Valdesogo de Arriba y Overture a unos 4 km): hay que confirmarla sobre el terreno.',
        'Con Photon disponible, entre nombres idénticos el orden depende de su ponderación por cercanía; la importancia solo se usa cuando responde Nominatim.',
        'Sin conexión no hay tráfico ni restricciones por hora, peso o altura; fuera de España no hay regiones.',
        'Perfiles de camión, autocaravana y eléctrico, importe de peajes y farmacias de guardia: sin fuentes abiertas adecuadas.',
        'Android Auto, CarPlay e iPhone: no empezados.',
        'GitHub sirve los datos para la evaluación; con miles de usuarios hacen falta almacenamiento con CDN y servidores propios.',
    ],
    'siguientes': [
        'Pruebas físicas con el protocolo S.1-S.16 (karting, municipio, Castilla y León en modo avión, tablet, voz).',
        'Medir en una tablet real la fluidez con el tope de píxeles y la memoria con provincias grandes.',
        'Repetir el banco de búsquedas desde un móvil en España, con Photon respondiendo.',
        'Con autorización del propietario: fusionar en main y publicar la versión estable.',
    ],
}
json.dump(data, sys.stdout, ensure_ascii=False, indent=1)

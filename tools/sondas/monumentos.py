"""Una muestra entera de los museos de Castilla y León y todas las formas de escribir el horario."""
import json, re, urllib.request
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
l = json.loads(urllib.request.urlopen(urllib.request.Request('https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets/museos/exports/json', headers=UA), timeout=200).read().decode('utf8'))
for x in l[:2]: print(json.dumps(x, ensure_ascii=False)[:3500], '\n')
li = [re.sub(r'<[^>]+>', '', y).strip() for x in l for y in re.findall(r'<li>(.*?)</li>', x.get('horario_de_apertura') or '', re.S)]
print(len(li)); print('\n'.join(sorted(set(re.sub(r'\d\d:\d\d', 'HH', re.sub(r'\d\d/\d\d', 'DM', y)) for y in li))[:90]))
print('\n'.join(re.sub(r'<ul>.*?</ul>', '', x.get('horario_de_apertura') or '', flags=re.S)[:160] for x in l if re.sub(r'<ul>.*?</ul>', '', x.get('horario_de_apertura') or '', flags=re.S).strip())[:3000])

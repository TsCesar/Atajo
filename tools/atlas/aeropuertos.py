#!/usr/bin/env python3
"""Aeropuertos de todo el mundo para el paquete ZZ: OurAirports (https://ourairports.com/data/, dominio público, se
actualiza a diario). Uso: aeropuertos.py <carpeta de salida> [airports.csv]  →  <carpeta>/aeropuertos.ndjson

Solo los que tienen código IATA o vuelos regulares. Con su nombre, el código («SVG airport», «aeropuerto BJV») y la ciudad
(«aeropuerto de Davao»), que es como se buscan.
"""
import csv, io, json, os, re, subprocess, sys, tempfile

REPO = 'https://github.com/davidmegginson/ourairports-data'
PESO = {'large_airport': 70, 'medium_airport': 22, 'small_airport': 7}


def fuente():
    if len(sys.argv) > 2:
        return open(sys.argv[2], encoding='utf-8').read()
    d = tempfile.mkdtemp()
    subprocess.run(['git', 'clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout', REPO, d], check=True)
    return subprocess.run(['git', '-C', d, 'show', 'HEAD:airports.csv'], check=True, capture_output=True, text=True, encoding='utf-8').stdout


def main():
    rows = list(csv.DictReader(io.StringIO(fuente())))
    js = "const n=new Intl.DisplayNames('es',{type:'region'});console.log(JSON.stringify(Object.fromEntries(process.argv[1].split(',').map(c=>[c,n.of(c)]))))"
    pais = json.loads(subprocess.run(['node', '-e', js, ','.join(sorted({r['iso_country'] for r in rows if re.fullmatch('[A-Z]{2}', r['iso_country'])}))], check=True, capture_output=True, text=True).stdout)
    n = 0
    os.makedirs(sys.argv[1], exist_ok=True)
    with open(f'{sys.argv[1]}/aeropuertos.ndjson', 'w', encoding='utf-8') as out:
        for r in rows:
            iata, tipo = r['iata_code'].strip(), r['type']
            # «XXX» no es de ningún aeropuerto: IATA lo reserva para pruebas, y en esta lista lo lleva el de Papá Noel, en el Polo Norte
            if tipo not in PESO or iata == 'XXX' or not (re.fullmatch(r'[A-Z]{3}', iata) or r['scheduled_service'] == 'yes'):
                continue
            name, city = r['name'].strip(), re.split(r'\s*[(/,]', r['municipality'].strip())[0]
            alt = [*([f'{iata} airport', f'Aeropuerto {iata}'] if iata else []), *([f'Aeropuerto de {city}', f'{city} Airport'] if city else [])]
            peso = PESO[tipo] if r['scheduled_service'] == 'yes' else PESO[tipo] // 3
            out.write(json.dumps({'q': f"A{r['id']}", 'l': peso, 'x': round(float(r['longitude_deg']), 5), 'y': round(float(r['latitude_deg']), 5), 'n': name, 'alt': [a for a in dict.fromkeys(alt) if a != name],
                                  'k': 'transporte', 'c': 'aeroway:aerodrome', 't': ', '.join(x for x in (city, pais.get(r['iso_country'], '')) if x), **({'iata': iata} if iata else {})}, ensure_ascii=False) + '\n')
            n += 1
    print(f'Aeropuertos: {n}')


main()

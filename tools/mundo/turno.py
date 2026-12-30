#!/usr/bin/env python3
"""Qué toca rehacer hoy, además de los lugares: mapas con sus carreteras y su búsqueda, redes entre países, restricciones de camiones y palabras.

  turno.py <mapas.json> <lugares.json> <ficheros.json> [AAAA-MM-DD]

Escribe líneas clave=valor para GitHub Actions. Todo va por la edad de lo publicado, no por el día del mes: si una ejecución se salta o falla, lo
que le tocaba sigue pendiente y sale en la siguiente.

 - mapas: cada país, a los 45 días (los de tools/atlas/periodico.txt, a los 21), empezando por el que más se ha pasado de su plazo. Unos seis al
   día, con un tope de peso: el mundo entero son unas cincuenta horas de cálculo y así nunca se piden de golpe. Los datos de lugares no se tocan aquí.
 - redes entre países: cuando la más vieja tiene un mes. Solo se rehacen las que unen países que han cambiado (redes.py).
 - camiones: calendario oficial y zonas de emisiones, una vez al mes; en enero y febrero, cada semana, que es cuando se publica el del año.
 - palabras: el índice para buscar nombres en todo el mundo, a las cuatro semanas.

ficheros.json: {release: {fichero: fecha de subida}}. GitHub no admite más de mil ficheros en una Release: donde no quepan los nuevos junto a los que
hay, ese país espera a que se limpien los antiguos (publicar.py limpiar).
"""
import datetime, importlib.util, json, os, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
# Por su ruta: en tools/atlas hay otro publicar.py
_m = importlib.util.spec_from_file_location('mapas_publicar', os.path.join(AQUI, 'publicar.py')); P = importlib.util.module_from_spec(_m); _m.loader.exec_module(P)
REL = P.REL

CADA, SEGUIDOS, PESO, CUANTOS, ATASCADO, HUECOS, TOPE = 45, 21, 5e9, 6, 2.0, 2, 985
dia = lambda s: datetime.date.fromisoformat(s[:10])


def mapas(cat, ficheros, hoy, seguidos=()):
    """Los países a los que les toca, sin pasarse del peso del día ni de lo que cabe en su Release."""
    pasado = lambda p: (hoy - dia(p['v'])).days / (SEGUIDOS if p['cc'] in seguidos else CADA)
    out, peso, lleno = [], 0, {t: len(f) for t, f in ficheros.items()}
    toca = sorted((p for p in cat['paises'] if pasado(p) >= 1), key=lambda p: (-round(pasado(p), 3), p['t'], p['cc']))
    # El que lleva mucho fallando no puede quedarse con todos los huecos: dos, y los que sobren cuando ya no hay más
    mal = [p for p in toca if pasado(p) > ATASCADO]
    for p in mal[:HUECOS] + [p for p in toca if p not in mal] + mal[HUECOS:]:
        if len(out) >= CUANTOS:
            break
        # Uno muy grande va solo; los demás, juntos hasta el peso del día
        if out and peso + p['t'] > PESO:
            continue
        r = REL[p['k']]; n = p['z'] + (1 if p.get('red') else 0)
        if lleno.get(r, 0) + n > TOPE:
            print(f"::warning title=Sin sitio::{p['cc']} no cabe en {r}: {lleno.get(r, 0)} ficheros y harían falta {n} más", file=sys.stderr); continue
        lleno[r] = lleno.get(r, 0) + n; out.append(p['cc']); peso += p['t']
    return out


def redes(cat, hoy, cada=28):
    v = [dia(r['v']) for r in cat.get('redes', [])]
    return bool(v) and (hoy - min(v)).days >= cada


def camiones(ficheros, hoy):
    f = ficheros.get('mapas', {}).get('camion-calendario-registro.txt')
    return not f or (hoy - dia(f)).days >= (6 if hoy.month < 3 else 28)


def palabras(lugares, hoy, cada=28):
    p = (lugares.get('palabras') or {}).get('v')
    return bool(p) and (hoy - dia(p)).days >= cada


def main():
    leer = lambda f: json.load(open(f, encoding='utf-8'))
    cat, lug, fic = leer(sys.argv[1]), leer(sys.argv[2]), leer(sys.argv[3])
    hoy = dia(sys.argv[4]) if len(sys.argv) > 4 else datetime.datetime.now(datetime.timezone.utc).date()
    sys.path.insert(0, os.path.join(AQUI, '../atlas')); from turnos import de_la_semana
    si = lambda x: str(bool(x)).lower()
    print('mapas=' + ','.join(mapas(cat, fic, hoy, de_la_semana()))); print('redes=' + si(redes(cat, hoy))); print('camiones=' + si(camiones(fic, hoy))); print('palabras=' + si(palabras(lug, hoy)))


if __name__ == '__main__':
    main()

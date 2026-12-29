#!/usr/bin/env python3
"""A qué países les toca hoy ponerse al día.

  turnos.py <lugares.json> [AAAA-MM-DD]     escribe los códigos separados por comas (vacío si hoy no toca ninguno)

Los lunes, los de periodico.txt; si GitHub se salta un lunes, el primer día que la tarea salte. Los demás, uno de cada veintiocho al día, empezando por el más viejo: así todos se rehacen una
vez al mes y nunca se pide medio mundo de golpe a servidores gratuitos. Un país que falla vuelve a intentarlo al día siguiente,
pero los que llevan mucho fallando no pueden ocupar todo el turno.
"""
import datetime, json, os, re, sys

MINIMO, MB, ATASCADO, HUECOS, SEMANA = 14, 1300, 45, 3, 8


def turno(paises, hoy, semana, mb=MB):
    edad = lambda c: (hoy - datetime.date.fromisoformat(paises[c]['v'][:10])).days
    out = [c for c in semana if c in paises and (edad(c) >= 5 if hoy.weekday() == 0 else edad(c) >= SEMANA)]
    otros = [c for c in paises if c not in semana]
    maximo = -(-len(otros) // 28) + (1 if len(otros) > 28 else 0)
    toca = sorted((c for c in otros if edad(c) >= MINIMO), key=lambda c: (paises[c]['v'][:10], paises[c]['size'], c))
    peso, n, viejos = 0, 0, 0
    for c in toca:
        if n >= maximo:
            break
        if edad(c) > ATASCADO:
            if viejos >= HUECOS:
                continue
            viejos += 1
        t = paises[c]['size'] / 1e6
        # Uno muy grande va solo; los demás, juntos hasta el peso del día
        if n and peso + t > mb:
            continue
        out.append(c); peso += t; n += 1
    return out


def de_la_semana(f=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'periodico.txt')):
    return [x.strip() for x in open(f, encoding='utf-8') if re.fullmatch(r'[A-Z]{2}', x.strip())]


if __name__ == '__main__':
    p = json.load(open(sys.argv[1], encoding='utf-8'))['paises']
    hoy = datetime.date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else datetime.datetime.now(datetime.timezone.utc).date()
    print(','.join(turno(p, hoy, de_la_semana())))

"""¿Qué usa el código que no existiera en Android 7 (API 24)? Cada caso debe ir tras un SDK_INT."""
import subprocess, sys, re, zipfile, functools
classes, jar24 = sys.argv[1], sys.argv[2]
import pathlib
def javap(*a): return subprocess.run(['javap', *a], capture_output=True, text=True).stdout
@functools.lru_cache(None)
def members(cls):
    out = javap('-cp', jar24, '-s', '-protected', cls.replace('/', '.'))
    if not out.strip() or 'class ' not in out and 'interface ' not in out: return None
    sup = re.search(r'extends ([\w.$]+)', out); itf = re.search(r'implements ([\w.$, ]+)', out)
    m = set()
    lines = out.splitlines()
    for i, l in enumerate(lines):
        d = re.match(r'\s+descriptor: (\S+)', l)
        if d:
            head = lines[i-1]
            n = re.search(r'([\w$]+)\(', head) or re.search(r'([\w$]+);', head)
            name = n.group(1)
            if name == cls.split('/')[-1].split('$')[-1] or '.' in head.split('(')[0].split()[-1]: name = '<init>'
            m.add((name, d.group(1)))
    ups = []
    if sup: ups.append(sup.group(1).replace('.', '/'))
    if itf: ups += [x.strip().replace('.', '/') for x in itf.group(1).split(',')]
    if 'interface ' in lines[1] if len(lines) > 1 else False: 
        e = re.search(r'interface [\w.$]+ extends ([\w.$, ]+)', out)
        if e: ups += [x.strip().replace('.', '/') for x in e.group(1).split(',')]
    if cls != 'java/lang/Object': ups.append('java/lang/Object')
    return m, ups
def has(cls, name, desc, seen=None):
    seen = seen or set()
    if cls in seen: return False
    seen.add(cls)
    r = members(cls)
    if r is None: return None
    if (name, desc) in r[0]: return True
    return any(has(u, name, desc, seen) for u in r[1])
bad = {}
for f in sorted(pathlib.Path(classes).rglob('*.class')):
    out = javap('-c', '-p', '-cp', classes, str(f))
    meth = '?'
    for l in out.splitlines():
        if re.match(r'^  \S.*[;{]$', l) : meth = l.strip()[:90]
        x = re.search(r'// (?:Interface)?(Method|Field) ([\w/$]+)\.("?[\w<>$]+"?):(\S+)', l)
        if x:
            kind, cls, name, desc = x.groups(); name = name.strip('"')
            if cls.startswith('app/atajo'): continue
            ok = has(cls, name, desc)
            if ok is None: bad.setdefault(f'CLASE {cls}', set()).add(f.stem + ' :: ' + meth)
            elif not ok: bad.setdefault(f'{cls}.{name}{desc}', set()).add(f.stem + ' :: ' + meth)
for k, v in sorted(bad.items()):
    print(k); [print('     ', x) for x in sorted(v)]

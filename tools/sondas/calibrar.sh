cd "$(dirname "$0")/../atlas"
python3 -u censo.py /tmp/censo.jsonl 2>&1
wc -l /tmp/censo.jsonl
f=$(curl -sL https://github.com/TsCesar/Atajo/releases/download/lugares/lugares.json | python3 -c "import json,sys;p=json.load(sys.stdin)['paises']['ES'];print((p.get('antes') or p)['f'] if p['v']>'2026-12-23' else p['f'])")
echo "paquete $f"
curl -sL "https://github.com/TsCesar/Atajo/releases/download/lugares/$f" -o /tmp/es.atl
node --max-old-space-size=4000 --experimental-strip-types --no-warnings calibrar.ts /tmp/censo.jsonl /tmp/es.atl /tmp/calibracion.json 2>&1
# hostelería

python3 -u ../atlas/cobertura.py /tmp/registros.jsonl 2>&1
wc -l /tmp/registros.jsonl
node --experimental-strip-types --no-warnings ../atlas/cobertura.ts /tmp/registros.jsonl /tmp/cobertura.json 2>&1
echo '@@JSON'; cat /tmp/cobertura.json

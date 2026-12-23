python3 -u ../search-bench/generar.py /tmp/casos.json ../search-bench/casos.json 2>&1
echo '@@JSON'; gzip -c /tmp/casos.json | base64 -w0; echo
# tercera generación 1798037903

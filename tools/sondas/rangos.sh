#!/usr/bin/env bash
# Lectura por rangos de un fichero de la Release (lo que haría el teléfono): redirección, caducidad y tiempos
U=https://github.com/TsCesar/Atajo/releases/download/regiones/mapa-madrid-map.pmtiles
U=https://github.com/TsCesar/Atajo/releases/download/regiones/mapa-comunidad-de-madrid-map.pmtiles
F=$(curl -sI -o /dev/null -w '%{redirect_url}' "$U"); echo "redirige a: ${F%%\?*}"; echo "$F" | tr '&?' '\n\n' | grep -E '^(se|sp|X-Amz-Expires|exp|nbf)=' 
for r in 0-16383 50000000-50040000 60000000-60040000; do curl -s -o /dev/null -r $r -w "rango $r: %{http_code} %{size_download} bytes %{time_total} s\n" "$F"; done
curl -sL -o /dev/null -r 0-1000 -w "con redirección: %{http_code} %{time_total} s\n" "$U"
curl -sI "$F" | grep -iE 'accept-ranges|cache|access-control|etag|x-cache'

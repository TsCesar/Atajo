#!/usr/bin/env bash
# La app compilada contra los servicios de verdad: qué contesta cada uno y cómo queda cada pantalla (capturas en «fuentes»).
cd "$(dirname "$0")/../../web" || exit 1
export CHROME_PATH=$(command -v google-chrome || command -v chromium)
npm run -s build > /dev/null && node test/harness/red.mjs /tmp/capturas
tar -C /tmp/capturas -cf - . | zstd -q -10 -o /tmp/capturas.tar.zst && gh release upload fuentes /tmp/capturas.tar.zst --clobber -R TsCesar/Atajo && echo guardadas

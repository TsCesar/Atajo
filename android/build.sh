#!/usr/bin/env bash
# Compila y firma el APK sin Gradle:  web → recursos → Java → dex → zip alineado → firma v2.
#
#   ANDROID_JAR  android.jar de la plataforma 36      (por defecto, el del SDK en ANDROID_HOME)
#   AAPT2        aapt2                                (por defecto, el de las build-tools más nuevas)
#   D8 o DX_JAR  compilador a dex: d8 del SDK, o dx.jar
#
# Hace falta Node 20+, Java 11+ y Python 3 con el paquete "cryptography".
#
#   EVAL=1  APK de evaluación: identificador app.atajo.eval, nombre «Atajo Eval» y firma con la clave
#           de pruebas de eval.properties. Se instala junto a la versión normal y nunca la actualiza.
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
bt="$(ls -d "$sdk"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)"
ANDROID_JAR="${ANDROID_JAR:-$sdk/platforms/android-36/android.jar}"
AAPT2="${AAPT2:-$bt/aapt2}"
D8="${D8:-$bt/d8}"
src=app/src/main out=build
version="$(sed -n 's/.*versionName = "\(.*\)".*/\1/p' app/build.gradle.kts)"
code="$(sed -n 's/.*versionCode = \([0-9]*\).*/\1/p' app/build.gradle.kts)"
[ -f "$ANDROID_JAR" ] || { echo "No encuentro android.jar: define ANDROID_HOME o ANDROID_JAR" >&2; exit 1; }

if [ "${1:-}" != "--sin-web" ]; then
  (cd ../web && { [ -d node_modules ] || npm ci; } && node build.mjs)
  rm -rf "$src/assets/www" && mkdir -p "$src/assets" && cp -r ../web/dist "$src/assets/www"
fi

rm -rf "$out" && mkdir -p "$out/gen" "$out/classes"
res="$src/res" extra=() keys=keystore.properties name="Atajo-$version"
if [ "${EVAL:-}" = "1" ]; then
  # Copia de los recursos con otro nombre visible; el código sigue en el paquete Java app.atajo
  res="$out/res-eval" && cp -r "$src/res" "$res"
  sed -i 's|<string name="app_name">[^<]*</string>|<string name="app_name">Atajo Eval</string>|' "$res/values/strings.xml"
  extra=(--rename-manifest-package app.atajo.eval) keys=eval.properties name="Atajo-$version-eval"
fi
"$AAPT2" compile --dir "$res" -o "$out/res.zip"
"$AAPT2" link -o "$out/base.apk" -I "$ANDROID_JAR" --manifest "$src/AndroidManifest.xml" -A "$src/assets" --java "$out/gen" \
  --min-sdk-version 24 --target-sdk-version 35 --version-code "$code" --version-name "$version" -0 woff2 -0 ogg "${extra[@]}" "$out/res.zip"

find "$src/java" "$out/gen" -name '*.java' > "$out/sources.txt"
javac -nowarn -Xlint:-options -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$out/classes" @"$out/sources.txt"

if [ -n "${DX_JAR:-}" ]; then
  java -jar "$DX_JAR" --dex --min-sdk-version=24 --output="$out/classes.dex" "$out/classes"
else
  "$D8" --release --min-api 24 --lib "$ANDROID_JAR" --output "$out" $(find "$out/classes" -name '*.class')
fi

python3 tools/apk.py "$out/base.apk" "$out/classes.dex" "$keys" "$out/$name.apk"
echo "→ android/$out/$name.apk"

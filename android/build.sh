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
#   ATAJO_DATOS  de dónde se bajan mapas y lugares: direcciones https separadas por comas, por orden de preferencia
#           (sin decir nada, las Releases del proyecto). Ver web/src/api/origin.ts.
#   AAB=1   además, el Android App Bundle que pide Google Play, firmado con la misma clave. Necesita
#           BUNDLETOOL (bundletool.jar de github.com/google/bundletool). No publica nada.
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
if [ -n "${EVAL:-}${ATAJO_DATOS:-}" ]; then res="$out/res-copia" && cp -r "$src/res" "$res"; fi
if [ -n "${ATAJO_DATOS:-}" ]; then
  # La parte nativa solo baja ficheros de los servidores que conoce
  hosts="$(printf '%s' "$ATAJO_DATOS" | tr ',' '\n' | sed -n 's#^ *https://\([A-Za-z0-9.-]*\)/*.*#\1#p' | sort -u | paste -sd, -)"
  sed -i "s|name=\"data_hosts\"></string>|name=\"data_hosts\">$hosts</string>|" "$res/values/strings.xml"
fi
if [ "${EVAL:-}" = "1" ]; then
  # Con otro nombre visible; el código sigue en el paquete Java app.atajo
  sed -i 's|<string name="app_name">[^<]*</string>|<string name="app_name">Atajo Eval</string>|' "$res/values/strings.xml"
  extra=(--rename-manifest-package app.atajo.eval) keys=eval.properties name="Atajo-$version-eval"
fi
node tools/textos.mjs "$out/res-textos"
"$AAPT2" compile --dir "$res" -o "$out/res.zip"
"$AAPT2" compile --dir "$out/res-textos" -o "$out/textos.zip"
link=(-I "$ANDROID_JAR" --manifest "$src/AndroidManifest.xml" -A "$src/assets" --min-sdk-version 24 --target-sdk-version 36
  --version-code "$code" --version-name "$version" "${extra[@]}" "$out/res.zip" "$out/textos.zip")
"$AAPT2" link -o "$out/base.apk" --java "$out/gen" -0 woff2 -0 ogg "${link[@]}"

find "$src/java" "$out/gen" -name '*.java' > "$out/sources.txt"
javac -nowarn -Xlint:-options -encoding UTF-8 -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$out/classes" @"$out/sources.txt"

if [ -n "${DX_JAR:-}" ]; then
  java -jar "$DX_JAR" --dex --min-sdk-version=24 --output="$out/classes.dex" "$out/classes"
else
  "$D8" --release --min-api 24 --lib "$ANDROID_JAR" --output "$out" $(find "$out/classes" -name '*.class')
fi

python3 tools/apk.py "$out/base.apk" "$out/classes.dex" "$keys" "$out/$name.apk"
echo "→ android/$out/$name.apk"

if [ "${AAB:-}" = "1" ]; then
  : "${BUNDLETOOL:?Falta BUNDLETOOL: la ruta de bundletool.jar}"
  prop() { sed -n "s/^$1=//p" "$keys"; }
  "$AAPT2" link --proto-format -o "$out/proto.apk" "${link[@]}"
  python3 tools/aab.py "$out/proto.apk" "$out/classes.dex" "$out/base.zip"
  # Los textos nativos van en todos los idiomas: son cuatro líneas, y el idioma se puede cambiar sin internet. Las tipografías y los sonidos se leen sin descomprimir
  echo '{"optimizations":{"splitsConfig":{"splitDimension":[{"value":"LANGUAGE","negate":true}]}},"compression":{"uncompressedGlob":["assets/**.woff2","assets/**.ogg"]}}' > "$out/bundle.json"
  rm -f "$out/$name.aab"
  java -jar "$BUNDLETOOL" build-bundle --modules="$out/base.zip" --config="$out/bundle.json" --output="$out/$name.aab"
  KS="$(prop storePassword)" jarsigner -keystore "$(prop storeFile)" -storetype PKCS12 -storepass:env KS -keypass:env KS -sigalg SHA256withRSA -digestalg SHA-256 "$out/$name.aab" "$(prop keyAlias)" > /dev/null
  java -jar "$BUNDLETOOL" validate --bundle="$out/$name.aab" > "$out/aab.txt"
  echo "→ android/$out/$name.aab"
fi

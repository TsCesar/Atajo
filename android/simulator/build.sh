#!/usr/bin/env bash
# Compila el Android simulado con el que las pruebas ejecutan las clases Java reales del APK.
# Convierte android.jar (que solo lanza "Stub!") en clases que devuelven valores vacíos, y compila
# encima las imitaciones de los servicios que usa Atajo (GPS, voz, notificaciones, WebView...).
#
#   ANDROID_HOME   SDK con platforms/android-24, android-35 y android-36   (o ANDROID_JAR_24/35/36)
# Necesita un JDK 17 a 21 (usa la copia interna de ASM del JDK).
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
out=build
rm -rf "$out" && mkdir -p "$out/tool" "$out/fakesout" "$out/harnessout"
X="--add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED"
javac $X -d "$out/tool" src/MakeMockable.java
for v in 24 35 36; do
  var="ANDROID_JAR_$v"; jar="${!var:-$sdk/platforms/android-$v/android.jar}"
  [ -f "$jar" ] || { echo "Falta android.jar de la API $v ($jar)" >&2; exit 1; }
  java $X -cp "$out/tool" MakeMockable "$jar" "$out/mock$v.jar"
done
javac -nowarn -cp "$out/mock36.jar" -d "$out/fakesout" $(find src/fakes -name '*.java')
javac -nowarn -cp "$out/fakesout:$out/mock36.jar" -d "$out/harnessout" src/Harness.java src/Json.java
echo "Android simulado listo en android/simulator/$out"

# Cómo compilar Atajo

Dos caminos: el script `android/build.sh` (el que se ha usado y verificado para la 2.0, sin Gradle) y el proyecto Gradle (conservado, sin verificar en esta versión).

## Requisitos

- Node.js 22 o posterior y npm.
- JDK 11 o posterior (se compila a Java 8).
- `android.jar` de la plataforma 36, `aapt2`, y `d8` o `dx.jar` (con un Android SDK instalado basta definir `ANDROID_HOME`).
- Python 3 con el paquete `cryptography` (`pip install cryptography`).
- Para firmar: un almacén PKCS#12 propio y `android/keystore.properties` (ver abajo). **Nunca se suben a Git.**

## Web

```bash
cd web
npm ci
npm run typecheck   # tipos
npm test            # pruebas unitarias
node build.mjs      # genera web/dist
```

El mismo código se compila dos veces: `app.js`, con MapLibre 6 (WebGL 2), y `app-gl1.js`, con MapLibre 5 (WebGL 1).
`arranque.js` carga el primero y solo pasa al segundo si el equipo no admite WebGL 2.

## APK oficial

```bash
cd android
cat > keystore.properties <<'EOF'
storeFile=atajo.keystore
keyAlias=atajo
storePassword=…
EOF
bash build.sh               # compila la web, la copia a assets/www, compila y firma
# → android/build/Atajo-2.0.0.apk
```

Variables útiles: `ANDROID_JAR`, `AAPT2`, `D8` o `DX_JAR`. Con `bash build.sh --sin-web` no se recompila la web.

> **Para que un APK actualice a la versión instalada hace falta la misma clave.** El APK oficial 2.0 se firma con la clave de la 1.0. Un APK firmado con otra clave no se puede instalar encima: Android obliga a desinstalar y se perderían los datos.

## APK de evaluación

Se instala junto a la versión normal (identificador `app.atajo.eval`, nombre «Atajo Eval») y se firma con una clave de pruebas distinta:

```bash
cd android
# eval.p12 y eval.properties: clave de pruebas local (fuera de Git)
EVAL=1 bash build.sh
# → android/build/Atajo-2.0.0-eval.apk
```

## Verificar un APK

```bash
python3 -m venv /tmp/v && /tmp/v/bin/pip install androguard apksigtool
/tmp/v/bin/python android/tools/apkcheck.py android/build/Atajo-2.0.0.apk   # firma, identificador, versión, permisos
/tmp/v/bin/python android/tools/apilevel.py android/build/classes "$ANDROID_HOME/platforms/android-24/android.jar"   # API usada por encima de Android 7 sin comprobar la versión
```

## Pruebas completas

```bash
cd web
export ATAJO_TESTDATA=/ruta/a/datos   # datos de prueba generados con web/test/data/build.py
node test/e2e/flows.mjs               # navegador: flujos completos con servicios simulados
bash ../android/simulator/build.sh    # Android simulado
node test/e2e/native.mjs 24,35        # código Java real en Android 7 y Android 15
node test/perf/measure.mjs --dist dist --label 2.0 --profile equilibrado --runs 3 --out perf.json
(cd ../server && node --test)
```

Los datos de prueba (calles reales de un extracto de OpenStreetMap trasladado a Madrid) no van en Git por su tamaño: `web/test/data/README.md` explica cómo generarlos.

La prueba de actualización desde la 1.0 y su preparación están en [`pruebas.md`](pruebas.md); el consumo en reposo se mide con `node test/perf/idle.mjs --dist dist --label 2.0 --runs 3`.

## Dossier en PDF

```bash
# Capturas de la app con los servicios de verdad: tools/sondas/capturas.sh, en GitHub Actions
python3 tools/dossier/datos_rc3.py mapas.json lugares.json pasada3.json cobertura.json pruebas.json > datos-rc3.json
node --experimental-strip-types tools/dossier/mapa.ts mapas.json lugares.json mapa.svg
python3 tools/dossier/build_rc3.py capturas/ datos-rc3.json mapa.svg dossier.html
node tools/dossier/imprimir.mjs dossier.html Atajo-2.0.0-RC3-dossier.pdf
```

Las cifras salen de lo publicado y de lo medido; `pruebas.json` lleva el resultado de las pruebas y las huellas de los APK. `imprimir.mjs`
usa el Chromium de Playwright.

## Gradle (sin verificar en la 2.0)

`android/app/build.gradle.kts` declara `compileSdk 36`, `targetSdk 35`, `minSdk 24`, `versionCode 20003` y `versionName "2.0.0-RC3"`. Faltan los lanzadores y el JAR del wrapper de Gradle; con Gradle 8.13 instalado: `gradle :app:assembleDebug` desde `android/`. Copia antes `web/dist` a `app/src/main/assets/www`.

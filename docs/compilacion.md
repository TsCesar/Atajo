# Cómo compilar Atajo

El camino comprobado es `android/build.sh`, sin Gradle. El proyecto Gradle se conserva sin verificar.

## Requisitos

- Node.js 22 o posterior y npm.
- JDK 11 o posterior (se compila a Java 8).
- `android.jar` de la plataforma 36, `aapt2`, y `d8` o `dx.jar`. Con un Android SDK instalado basta `ANDROID_HOME`.
- Python 3 con `cryptography` (`pip install cryptography`).
- Para firmar: un almacén PKCS#12 propio y `android/keystore.properties`. **Nunca se suben a Git.**
- Para el App Bundle: `bundletool.jar` ([publicado por Google](https://github.com/google/bundletool)).

## Web

```bash
cd web
npm ci
npm run typecheck   # tipos
npm test            # pruebas unitarias
node build.mjs      # genera web/dist
```

Salen cuatro programas: `app.js`, con MapLibre 6 (WebGL 2); `app-gl1.js`, con MapLibre 5 (WebGL 1); `buscador.js`, el buscador; y `sin-red.js`, las cuentas sin conexión. Los dos últimos corren en su
propio hilo. `arranque.js` elige el idioma, carga sus textos (`i18n/<idioma>.js`) y después `app.js`, o `app-gl1.js` si el equipo no admite WebGL 2.

| Fichero | De dónde sale |
| --- | --- |
| `i18n/<idioma>.js` | De `web/i18n/<idioma>.json`, completado con su respaldo. En gallego y euskera lleva además fechas, listas y unidades ([`idioma-propio.mjs`](../web/tools/idioma-propio.mjs)) |
| `vocabulario.txt` | Palabras del buscador en 66 idiomas ([`vocabulario.ts`](../tools/idiomas/vocabulario.ts)) |
| `nombres.json`, `sitios/<idioma>.json` | Nombres de ciudades y regiones en otros idiomas ([`empaqueta_nombres.ts`](../tools/mundo/empaqueta_nombres.ts)) |
| Textos nativos (`res/values-*/`) y lista de idiomas de Android | Los escribe `android/build.sh` a partir de los mismos ficheros ([`textos.mjs`](../android/tools/textos.mjs)) |

`ATAJO_PSEUDO=1 npm run build` añade dos idiomas inventados, uno con los textos más largos y otro de derecha a izquierda, para ver qué se corta y qué se ha quedado sin traducir.

## APK oficial

```bash
cd android
cat > keystore.properties <<'FIN'
storeFile=atajo.keystore
keyAlias=atajo
storePassword=…
FIN
bash build.sh       # compila la web, la copia a assets/www, compila y firma
# → android/build/Atajo-2.0.0-RC5.apk
```

| Variable | Para qué |
| --- | --- |
| `ANDROID_JAR`, `AAPT2`, `D8` o `DX_JAR` | Herramientas sueltas, sin SDK |
| `EVAL=1` | Versión de evaluación, con otra clave y otro identificador |
| `AAB=1` y `BUNDLETOOL` | Además, el App Bundle para Google Play |
| `ATAJO_DATOS` | De dónde se bajan mapas y lugares: direcciones `https` separadas por comas. Sin decir nada, las Releases del proyecto |
| `--sin-web` | No volver a compilar la web |

> **Para que un APK actualice al instalado hace falta la misma clave.** El oficial se firma con la de la 1.0. Uno firmado con otra no se
> puede instalar encima: Android obliga a desinstalar, y se perderían los datos.

## Versión de evaluación y App Bundle

```bash
cd android
EVAL=1 bash build.sh                                   # eval.p12 y eval.properties: clave de pruebas, fuera de Git
EVAL=1 AAB=1 BUNDLETOOL=/ruta/bundletool.jar bash build.sh   # además, android/build/Atajo-2.0.0-RC5-eval.aab
```

Se instala junto a la normal (`app.atajo.eval`, «Atajo Eval»). El App Bundle se valida con `bundletool`; no se publica nada.

## Verificar un APK

```bash
python3 -m venv /tmp/v && /tmp/v/bin/pip install androguard apksigtool
/tmp/v/bin/python android/tools/apkcheck.py android/build/Atajo-2.0.0-RC5.apk   # firma, identificador, versión, permisos
/tmp/v/bin/python android/tools/apilevel.py android/build/classes "$ANDROID_HOME/platforms/android-24/android.jar"
```

La segunda orden busca llamadas a Android posteriores a la versión 7 sin comprobar antes la versión.

## Pruebas

```bash
cd web
export ATAJO_TESTDATA=/ruta/a/datos   # datos de prueba, ver web/test/data/README.md
node test/e2e/flows.mjs               # recorridos en el navegador
MOTOR=gl1 node test/e2e/flows.mjs     # los mismos, con el motor de mapa anterior
node test/e2e/pantallas.mjs           # todas las pantallas en siete aparatos: nada fuera de sitio
IDIOMA=de node test/e2e/pantallas.mjs # lo mismo en otro idioma
bash ../android/simulator/build.sh    # Android simulado
node test/e2e/native.mjs 24,26,28,29,30,31,33,34,35,36   # el código Java en diez versiones, de Android 7 a 16
ATAJO_DIST_RC4=<web de la RC4> node test/e2e/upgrade-rc4.mjs   # actualizar sin perder nada
(cd ../server && node --test)
(cd .. && python3 -m unittest tools/atlas/test_*.py)
```

**Emuladores de Android de verdad**: cambiar `tools/emulador/lote.txt` lanza `.github/workflows/emuladores.yml` en diez aparatos virtuales. `tools/emulador/sondas.txt` lanza lo que dura más: ventanas, ratos largos sin internet, el mapa descargado y la entrada.
En un ordenador con aceleración: `tools/emulador/crear.sh prueba 35 1080 2400 420 3072 gestos` y después
`node tools/emulador/probar.mjs <carpeta de APK depurables> <resultados> prueba`.

**Rendimiento**: las órdenes están en el [informe de optimización](optimizacion-rc5.md#13-repetir-las-medidas). La primera, `test/perf/dedo.mjs`: si el mapa sigue al dedo.

## Dossier en PDF

Las capturas se hacen en GitHub Actions con los servicios de verdad (`tools/sondas/capturas.sh`). Las cifras salen de lo publicado y de lo
medido.

```bash
python3 tools/dossier/build_rc5.py capturas/ datos.json mapa.svg dossier.html
node tools/dossier/imprimir.mjs dossier.html Atajo-2.0.0-RC5-dossier.pdf
```

## Gradle (sin verificar)

`android/app/build.gradle.kts` declara `compileSdk 36`, `targetSdk 36`, `minSdk 24`, `versionCode 20005` y `versionName "2.0.0-RC5"`. Faltan
los lanzadores y el JAR de Gradle; con Gradle 8.13 instalado: `gradle :app:assembleDebug` desde `android/`.

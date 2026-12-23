# Dependencias

## App (lo que va dentro del APK)

| Paquete | Versión | Licencia | Para qué |
| --- | --- | --- | --- |
| [preact](https://preactjs.com) | 11.3.0 | MIT | Interfaz |
| [@preact/signals](https://github.com/preactjs/signals) | 2.12.0 | MIT | Estado reactivo |
| [maplibre-gl](https://maplibre.org) | 6.22.0 | BSD-3-Clause | Mapa vectorial (necesita WebGL2) |
| Iconos [Phosphor](https://phosphoricons.com) (`@phosphor-icons/core`) | 2.1.1 | MIT | Iconos de la interfaz (solo los usados, extraídos por `tools/icons.mjs`) |
| Iconos [Maki](https://labs.mapbox.com/maki-icons/) (`@mapbox/maki`) | 8.2.0 | CC0-1.0 | Iconos de lugares en el mapa |
| Tipografía [Overpass](https://overpassfont.org) (`@fontsource/overpass`) | 5.3.1 | OFL-1.1 | Texto de la interfaz y de las señales |
| [es-atlas](https://github.com/martgnz/es-atlas) | 0.6.0 | MIT | Límites de provincias (búsqueda de gasolineras, direcciones) |
| [topojson-client](https://github.com/topojson/topojson-client) | 3.1.0 | ISC | Lectura de es-atlas al generar `spain.gen.ts` |
| [pmtiles](https://github.com/protomaps/PMTiles) | 4.5.0 | BSD-3-Clause | Leer los mapas sin conexión por comunidad (RC2) |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.4 | MIT | Descompresión que usa pmtiles (RC2) |

Android no usa bibliotecas: solo el framework de la plataforma (sin AndroidX ni Google Play Services). Los avisos de licencia completos van en `web/public/licencias.txt`, que la app muestra en **Ajustes → De dónde salen los datos → Licencias**.

`npm audit --omit=dev`: 0 vulnerabilidades (23 de diciembre de 2026, RC2). Los avisos de pmtiles y fflate faltaban en `licencias.txt` hasta la RC2.

## Desarrollo y pruebas (no van en el APK)

| Paquete o herramienta | Versión usada | Licencia | Para qué |
| --- | --- | --- | --- |
| [esbuild](https://esbuild.github.io) | 0.28.2 | MIT | Empaquetar la web |
| [TypeScript](https://www.typescriptlang.org) | 7.0.2 | Apache-2.0 | Comprobar tipos |
| [playwright-core](https://playwright.dev) | 1.66.0 | Apache-2.0 | Pruebas de navegador y banco de rendimiento |
| `@types/node` | 26.6.12 | MIT | Tipos de Node |
| Node.js | 22.23.5 (las pruebas unitarias necesitan `--experimental-strip-types`) | MIT | Compilar y probar |
| OpenJDK | 21 (compila con `-source 8 -target 8`) | GPLv2 + CE | Compilar Java |
| aapt2 | De Apktool (iBotPeaches), versión para Linux | Apache-2.0 | Recursos de Android |
| dx | Compilado desde el código de LineageOS | Apache-2.0 | Java a dex (por eso el código Java no usa lambdas) |
| Python 3 + [cryptography](https://cryptography.io) | 50.0.1 | Apache-2.0 / BSD | Empaquetar, alinear y firmar (APK Signature Scheme v2) |
| [androguard](https://github.com/androguard/androguard) | 4.1.4 | Apache-2.0 | Verificar los APK |
| ASM (del JDK) | — | BSD | Android simulado: convertir `android.jar` en clases que se pueden falsear |
| [pyosmium](https://osmcode.org/pyosmium/) | 4.4.0 | BSD-2-Clause | Generar regiones sin conexión (`tools/regiones/`) y los datos de prueba |
| PyYAML | — | MIT | Comprobar la sintaxis del flujo de GitHub Actions |

### Generación de datos en GitHub Actions (RC2; no van en el APK)

| Herramienta | Versión | Licencia | Para qué |
| --- | --- | --- | --- |
| [Planetiler](https://github.com/onthegomap/planetiler) | 0.11.2 (comprobada por SHA-256) | Apache-2.0 | Mapa vectorial de España (esquema OpenMapTiles) |
| [go-pmtiles](https://github.com/protomaps/go-pmtiles) | la última publicada al ejecutar | BSD-3-Clause | Recortar el mapa por comunidad |
| [osmium-tool](https://osmcode.org/osmium-tool/) | la de Ubuntu | GPL-3.0 | Unir, recortar y filtrar extractos de OpenStreetMap |
| [Shapely](https://shapely.readthedocs.io) | la última de PyPI | BSD-3-Clause | Contornos con margen |
| [DuckDB](https://duckdb.org) | 1.x | MIT | Leer Overture (GeoParquet en S3) para el índice abierto de lugares |
| Java (Temurin) | 25 | GPLv2 + CE | Ejecutar Planetiler |

Los datos que generan tienen su propia licencia: OpenStreetMap (ODbL 1.0), OpenMapTiles (CC BY 4.0) y
Overture (CDLA Permissive 2.0; Foursquare Apache 2.0).

El proyecto Gradle (`android/app/build.gradle.kts`) se conserva para quien prefiera Android Studio, pero la compilación verificada es `android/build.sh` (ver [`compilacion.md`](compilacion.md)).

# Dependencias

## App (lo que va dentro del APK)

| Paquete | Versión | Licencia | Para qué |
| --- | --- | --- | --- |
| [preact](https://preactjs.com) | 11.3.0 | MIT | Interfaz |
| [@preact/signals](https://github.com/preactjs/signals) | 2.12.0 | MIT | Estado reactivo |
| [maplibre-gl](https://maplibre.org) | 6.22.0 | BSD-3-Clause | Mapa vectorial (necesita WebGL2) |
| [maplibre-gl](https://maplibre.org), rama 5 | 5.24.2 | BSD-3-Clause | El mismo mapa en equipos sin WebGL 2: es la última que funciona con WebGL 1. Va en un fichero aparte (`app-gl1.js`) que solo se carga en ellos |
| Iconos [Phosphor](https://phosphoricons.com) (`@phosphor-icons/core`) | 2.1.1 | MIT | Iconos de la interfaz (solo los usados, extraídos por `tools/icons.mjs`) |
| Iconos [Maki](https://labs.mapbox.com/maki-icons/) (`@mapbox/maki`) | 8.2.0 | CC0-1.0 | Iconos de lugares en el mapa |
| Tipografía [Overpass](https://overpassfont.org) (`@fontsource/overpass`) | 5.3.1 | OFL-1.1 | Texto de la interfaz y de las señales |
| [es-atlas](https://github.com/martgnz/es-atlas) | 0.6.0 | MIT | Límites de provincias (búsqueda de gasolineras, direcciones) |
| Contornos de países ([Natural Earth](https://www.naturalearthdata.com)) | Simplificados | Dominio público | Saber en qué país está un punto, sin red |
| Islas pequeñas, Ceuta, Melilla, Llívia y Büsingen (límites municipales de [Overture Maps](https://docs.overturemaps.org/attribution/)) | 2.437 recuadros y cuatro contornos | ODbL | Lo mismo, donde los contornos de países no llegan |
| [topojson-client](https://github.com/topojson/topojson-client) | 3.1.0 | ISC | Lectura de es-atlas al generar `spain.gen.ts` |
| [pmtiles](https://github.com/protomaps/PMTiles) | 4.5.0 | BSD-3-Clause | Leer los mapas descargados |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.4 | MIT | Descompresión que usa pmtiles |
| [@photostructure/tz-lookup](https://github.com/photostructure/tz-lookup) | 11.8.0 | CC0-1.0 (tabla hecha con [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder), ODbL) | Qué huso toca en los países que tienen varios, sin red. 72 KB |
| Lista de husos de la [IANA](https://www.iana.org/time-zones) | 2026f | Dominio público | Huso de cada país (`tools/mundo/husos.mjs` → `zonas.gen.ts`, 7 KB) |

Android no usa bibliotecas: solo el framework de la plataforma (sin AndroidX ni Google Play Services). Los avisos de licencia completos van en `web/public/licencias.txt`, que la app muestra en **Ajustes → De dónde salen los datos → Licencias**.

`npm audit`: 0 vulnerabilidades (30 de diciembre de 2026, RC5), también en las de desarrollo. **La RC5 no añade ninguna biblioteca a la aplicación.** Los mensajes, los plurales y las
fechas de cada idioma los resuelve un módulo propio con lo que ya trae el teléfono. Hay versiones menores más nuevas de MapLibre, Playwright y TypeScript; no corrigen nada que afecte a Atajo.

### Datos de otros proyectos que van dentro

| Dato | Licencia | Para qué |
| --- | --- | --- |
| [iD Tagging Schema](https://github.com/openstreetmap/id-tagging-schema) | ISC | Palabras de cada tipo de sitio en 66 idiomas (`vocabulario.txt`) |
| [Organic Maps](https://github.com/organicmaps/organicmaps), lista de categorías | Apache-2.0 | Lo mismo |
| Nombres de ciudades y regiones en otros idiomas ([Overture Maps](https://docs.overturemaps.org/attribution/), Wikidata y [GeoNames](https://www.geonames.org)) | ODbL, CC0 y CC BY 4.0 | Encontrar «Londen» o «Мадрид» (`nombres.json`) y rotular en cada idioma (`sitios/`) |

## Desarrollo y pruebas (no van en el APK)

| Paquete o herramienta | Versión usada | Licencia | Para qué |
| --- | --- | --- | --- |
| [esbuild](https://esbuild.github.io) | 0.28.2 | MIT | Empaquetar la web |
| [rtlcss](https://rtlcss.com) | 4.6.0 | MIT | Dar la vuelta a la hoja de estilos para los idiomas de derecha a izquierda |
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
| [bundletool](https://github.com/google/bundletool) | 1.18.3 | Apache-2.0 | Hacer y comprobar el App Bundle de evaluación |
| Emulador de Android e imágenes del sistema | Los del SDK de Google, en GitHub Actions | Condiciones del SDK de Android | Probar la aplicación en Android de verdad |

### Generación de datos en GitHub Actions (no va en el APK)

| Herramienta | Versión | Licencia | Para qué |
| --- | --- | --- | --- |
| [Planetiler](https://github.com/onthegomap/planetiler) | 0.11.2 (comprobada por SHA-256) | Apache-2.0 | Mapa vectorial de cada país |
| [osmium-tool](https://osmcode.org/osmium-tool/) y [libosmium](https://osmcode.org/libosmium/) | Las de Ubuntu | GPL-3.0 y BSL-1.0 | Filtrar extractos; grafos y redes de rutas en C++ (`tools/mundo/grafo.cpp`) |
| [go-pmtiles](https://github.com/protomaps/go-pmtiles) | La última publicada | BSD-3-Clause | Recortar el mapa por zonas |
| [Shapely](https://shapely.readthedocs.io) | De PyPI | BSD-3-Clause | Contornos con margen |
| [DuckDB](https://duckdb.org) | 1.x | MIT | Leer Overture (GeoParquet) |
| zstd | La de Ubuntu | BSD-3-Clause | Guardar lo leído de cada fuente |
| Node.js | 22 | MIT | Fusión de lugares, índice de palabras y paquetes de cambios, con el mismo código de la app |

Los datos tienen su propia licencia ([`proveedores.md`](proveedores.md)).

El proyecto Gradle (`android/app/build.gradle.kts`) se conserva para quien prefiera Android Studio, pero la compilación verificada es `android/build.sh` (ver [`compilacion.md`](compilacion.md)).

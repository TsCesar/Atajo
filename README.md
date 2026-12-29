<div align="center">
  <img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" width="104" height="104" alt="Atajo" />
  <h1>Atajo</h1>
  <p><strong>Navegador GPS, guía turística y rutas para camión, también sin conexión</strong><br />
  GPS navigation, travel guide and truck routing for Android, offline too</p>
  <p>
    <a href="https://github.com/TsCesar/Atajo/releases/tag/v1.0.0"><img alt="v1.0.0 publicada" src="https://img.shields.io/badge/v1.0.0-publicada-B45309" /></a>
    <a href="https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc4"><img alt="v2.0.0-RC4 candidata" src="https://img.shields.io/badge/v2.0.0--RC4-candidata-6D28D9" /></a>
    <img alt="Android 7+" src="https://img.shields.io/badge/Android-7%2B-3DDC84?logo=android&amp;logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" />
    <img alt="Java" src="https://img.shields.io/badge/Java-nativo-B07219" />
  </p>
  <p><a href="docs/manual-usuario.md">Manual</a> &nbsp;·&nbsp; <a href="#instalar">Instalar</a> &nbsp;·&nbsp; <a href="#informes">Informes</a> &nbsp;·&nbsp; <a href="#desarrollo">Desarrollo</a> &nbsp;·&nbsp; <a href="#english">English</a></p>
</div>

> [!IMPORTANT]
> La versión publicada es la **1.0.0**, en la rama `main`. Este texto describe la **2.0.0-RC4**, una candidata que está en la rama
> [`develop/v2.0-rc4`](https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc4). Pasa sus pruebas automáticas, también en emuladores de
> Android 7 a 16, y se ha comprobado con datos reales, pero **no se ha probado en un teléfono, un coche ni un camión**. No la uses como única guía.

## Qué hace

| | |
| --- | --- |
| **Navegar** | Coche, moto, bici, a pie y vehículos grandes. Voz, carriles, límites, radares e incidencias. Calcula la posición en los túneles y sigue sin internet |
| **Buscar** | Un sitio, una dirección o un tipo de sitio («veterinarios», «restaurantes italianos en León») de cualquier país, con erratas o por voz. El mapa y la lista se abren a la vez. Con 582 búsquedas nuevas de 65 países, el primero es el bueno en dos de cada tres y se da por bueno otro en tres de cada cien ([medidas](docs/busqueda.md)) |
| **Lugares que se actualizan solos** | 118 millones de sitios de 235 países y territorios. Cada ficha dice si la información está contrastada, es antigua o puede haber cerrado |
| **Qué ver cerca** | Guía turística con fotos, historia, horarios y rutas a pie, de tu ciudad o de otro país, también para llevar sin conexión |
| **Preparar un viaje** | Varios días y ciudades con tiempos reales, horarios, comidas y un presupuesto que se va gastando |
| **Sin conexión** | Mapas, rutas y búsqueda de los 235 países y territorios publicados, con rutas que cruzan fronteras |
| **Vehículos** | Camión, furgoneta y autocaravana con altura, masa, mercancías peligrosas, calendario de restricciones y jornadas. Eléctricos, con dónde y cuánto cargar. Zonas de bajas emisiones |
| **Paradas y hora de llegada** | Propone parar cuando hace falta; aprende cuánto tardas, solo en tu teléfono |
| **Conectar** | Otras aplicaciones pueden pedir rutas con paradas y vehículo |

Sin cuentas, sin anuncios y sin cobros. Lo que no hace, o hace a medias, está en [limitaciones](docs/limitaciones.md).

> **Camiones**: los datos de restricciones no son completos. Manda siempre la señalización. Atajo no es un navegador profesional
> certificado ni sustituye al tacógrafo.

## Instalar

**Versión publicada**: [Atajo-1.0.apk](https://github.com/TsCesar/Atajo/releases/download/v1.0.0/Atajo-1.0.apk)
([notas](https://github.com/TsCesar/Atajo/releases/tag/v1.0.0)). SHA-256:

```text
532c628bf1cbe43ea061fbcc4eb636c639e8236e55ec222aadcbf592ed9b652b
```

**Candidata RC4**: los APK los entrega el autor junto a su `SHA256SUMS.txt`; no están en una Release. Hay dos:

- `Atajo-2.0.0-RC4.apk`, con la misma firma que la 1.0: se instala encima y conserva tus datos.
- `Atajo-2.0.0-RC4-eval.apk`, de evaluación: se instala aparte y no toca la otra.

Android 7.0 o posterior con Android System WebView. Para probar sin moverte: busca un destino y toca **Simular**.

## Informes

| | |
| --- | --- |
| RC4 | [Las 48 incidencias](docs/incidencias-rc4.md) · [RC3 frente a RC4](docs/comparativa-rc3-rc4.md) · [Entregables](docs/entregables-rc4.md) · [Auditoría de partida](docs/auditoria-rc4.md) |
| Datos | [Live Places](docs/live-places.md) · [Cobertura mundial](docs/cobertura-mundial.md) · [Cobertura y actualización](docs/informe-live-places.md) · [Cobertura turística](docs/informe-turismo.md) · [Mapas del mundo](docs/mapas-mundiales.md) · [Catálogo publicado](docs/catalogo-mapas.md) |
| Buscador | [Calidad, medida con búsquedas reales](docs/busqueda.md) |
| Camiones | [Normativa](docs/camiones-normativa.md) · [Informe técnico](docs/camiones-tecnico.md) |
| Producto | [Manual](docs/manual-usuario.md) · [Limitaciones](docs/limitaciones.md) · [Hoja de ruta](docs/hoja-de-ruta.md) · [Google Play](docs/google-play.md) · [Android Auto, iPhone y CarPlay](docs/plataformas.md) · [Privacidad (borrador)](docs/privacidad.md) · [Costes](docs/costes.md) · [Modalidades](docs/freemium.md) |
| Técnica | [Arquitectura](docs/arquitectura.md) · [Arquitectura híbrida](docs/arquitectura-hibrida.md) · [Decisiones](docs/DECISIONES.md) · [Navigation API](docs/api-navegacion.md) · [Integraciones](docs/integraciones.md) · [Compilar](docs/compilacion.md) · [Dependencias](docs/dependencias.md) · [Proveedores](docs/proveedores.md) |
| Calidad | [Pruebas](docs/pruebas.md) · [Protocolo en teléfonos y tablets](docs/protocolo-dispositivos.md) · [Protocolo en carretera](docs/protocolo-carretera.md) · [Rendimiento](docs/rendimiento.md) · [Seguridad](docs/seguridad.md) |

Cambios en [CHANGELOG.md](CHANGELOG.md). Lo de versiones anteriores, en [`docs/historico/`](docs/historico/).

## Desarrollo

```bash
git clone https://github.com/TsCesar/Atajo.git
cd Atajo && git checkout develop/v2.0-rc4
cd web && npm ci
npm run dev          # http://localhost:8080
npm run typecheck && npm test && npm run build
```

| Carpeta | Qué hay |
| --- | --- |
| [`web/`](web) | Interfaz y lógica (TypeScript, Preact, MapLibre). Las pruebas de navegador y del Android simulado, en `web/test` |
| [`android/`](android) | Parte nativa en Java, sin bibliotecas. `bash android/build.sh` compila y firma sin Gradle ([guía](docs/compilacion.md)) |
| [`tools/atlas`](tools/atlas) · [`tools/mundo`](tools/mundo) | Generan los lugares y los mapas de cada país |
| [`tools/search-bench`](tools/search-bench) | Banco de búsquedas reales |
| [`server/`](server) | Servidor opcional de avisos y correcciones con moderación. Node.js, sin dependencias |

Las claves de firma y las credenciales están fuera de Git. Un APK firmado con otra clave no actualiza al oficial.

## Datos y atribuciones

| Uso | Fuentes |
| --- | --- |
| Mapa, lugares y rutas | [© colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), © OpenMapTiles, OpenFreeMap, [Overture Maps Foundation](https://docs.overturemaps.org/attribution/), Wikidata, OurAirports, Mapzen Terrain Tiles |
| Registros oficiales | Administraciones de España, Portugal, Francia, Reino Unido, Irlanda, Estados Unidos, Canadá y México; cada una con su licencia, en [Live Places](docs/live-places.md) y en la propia aplicación |
| Satélite | PNOA © Instituto Geográfico Nacional y [Sentinel-2 cloudless](https://s2maps.eu/) de EOX IT Services GmbH (contiene datos modificados de Copernicus Sentinel 2016 y 2017) |
| Direcciones y rutas en línea | Valhalla y OSRM (FOSSGIS), Photon, Nominatim, CartoCiudad (IGN) y los servicios oficiales de Francia, Países Bajos, Suiza, Noruega y Estados Unidos |
| Tráfico, combustible y tiempo | DGT, Servei Català de Trànsit y otros organismos europeos, Geoportal de Gasolineras, [Open-Meteo](https://open-meteo.com/en/terms); TomTom, opcional |
| Fotos y textos | Wikimedia Commons, con autor y licencia en cada foto, y Wikipedia (CC BY-SA 4.0) |

Los lugares, mapas y rutas que publica este repositorio son una base de datos derivada bajo **ODbL 1.0**. Los
[avisos de terceros](web/public/licencias.txt) van dentro de la aplicación. Antes de una distribución comercial hay que revisar las
condiciones de cada servicio ([proveedores](docs/proveedores.md)).

## Autor y derechos

**César Méndez Castro** · [@TsCesar](https://github.com/TsCesar)

El código propio de Atajo se publica para consulta y presentación técnica. Este README no concede una licencia de código abierto.
Los componentes, datos y marcas de terceros conservan sus licencias. Atajo es un proyecto independiente, sin afiliación con otros
navegadores comerciales.

---

## English

**Atajo** is an Android navigation app. The published release is **1.0.0** (`main`). This page describes **2.0.0-RC4**, a release
candidate on [`develop/v2.0-rc4`](https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc4). Its automated tests pass, also on Android 7 to 16
emulators, and it has been checked against real data, but **it has not been tested on a phone, in a car or in a truck**.

- **Search** a place, an address or a kind of place ("vets", "Italian restaurants in León") in any country; the map and the list open together.
  On 582 new searches in 65 countries the right place comes first two times out of three, and a wrong one is taken as certain three times in a hundred.
- **Live Places**: 118 million places in 235 countries and territories, updated without a new APK, each with how reliable it is.
- **Travel guide and trip planner** with photos, opening hours, marked walking routes and multi-day plans with a running budget.
- **Offline** maps, routing and search for the 235 published countries and territories, including cross-border routes.
- **Vehicles**: truck, van and motorhome routing with height, weight, hazardous goods and driving hours; charging stops for electric cars;
  low-emission zones. Restriction data is incomplete: road signs always come first.

No accounts, no ads, no payments. Documentation is in Spanish under [`docs/`](docs/). To build: `npm ci` and `npm run build` in
`web/`, then `bash android/build.sh`. This README grants no open-source licence for Atajo's own code; third-party components and
data keep theirs.

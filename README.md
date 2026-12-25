<div align="center">
  <img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" width="104" height="104" alt="Atajo" />
  <h1>Atajo</h1>
  <p><strong>Navegador GPS, guía turística y rutas para camión, también sin conexión</strong><br />
  GPS navigation, travel guide and truck routing for Android, offline too</p>
  <p>
    <a href="https://github.com/TsCesar/Atajo/releases/tag/v1.0.0"><img alt="v1.0.0 publicada" src="https://img.shields.io/badge/v1.0.0-publicada-B45309" /></a>
    <a href="https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc3"><img alt="v2.0.0-RC3 candidata" src="https://img.shields.io/badge/v2.0.0--RC3-candidata-6D28D9" /></a>
    <img alt="Android 7+" src="https://img.shields.io/badge/Android-7%2B-3DDC84?logo=android&amp;logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" />
    <img alt="Java" src="https://img.shields.io/badge/Java-nativo-B07219" />
  </p>
  <p><a href="docs/manual-usuario.md">Manual</a> &nbsp;·&nbsp; <a href="#instalar">Instalar</a> &nbsp;·&nbsp; <a href="#informes">Informes</a> &nbsp;·&nbsp; <a href="#desarrollo">Desarrollo</a> &nbsp;·&nbsp; <a href="#english">English</a></p>
</div>

> [!IMPORTANT]
> La versión publicada es la **1.0.0**, en la rama `main`. Este texto describe la **2.0.0-RC3**, una candidata que está en la rama
> [`develop/v2.0-rc3`](https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc3). Pasa sus pruebas automáticas y se ha comprobado
> con datos reales, pero **no se ha probado en un teléfono, un coche ni un camión**. No la uses como única guía.

## Qué hace

| | |
| --- | --- |
| **Navigation** | Coche, moto, bici, a pie y vehículos grandes. Voz, carriles, límites, radares e incidencias. Estima la posición en túneles y sigue sin internet |
| **Universal Search** | Negocios, direcciones y monumentos de cualquier país, con erratas, abreviaturas o por voz. Si escribes la población, lo de fuera sale aparte y con su distancia. Acierta a la primera [8 de cada 10](docs/busqueda.md) |
| **Live Places** | 102 millones de sitios de 87 países que se actualizan sin cambiar de versión. Cada ficha dice si la información está contrastada, es antigua o puede haber cerrado |
| **Explore** | Guía turística con fotos, historia, horarios y colecciones, de tu ciudad o de otro país, también para llevar sin conexión |
| **Trip Planner** | Viajes de varios días y ciudades con tiempos reales, horarios, comidas y un presupuesto que se va gastando |
| **Hybrid** | Mapas, rutas y búsqueda sin conexión de 87 países, con rutas que cruzan fronteras |
| **Truck** | Rutas para camión, furgoneta y autocaravana con altura, peso, mercancías peligrosas, calendario de restricciones, jornadas y costes |
| **Smart Stops · Smart ETA** | Propone parar cuando hace falta; aprende cuánto tardas, solo en tu teléfono |
| **Connect** | Otras aplicaciones pueden pedir rutas con paradas y vehículo |

Sin cuentas, sin anuncios y sin cobros. Lo que no hace, o hace a medias, está en [limitaciones](docs/limitaciones.md).

> **Camiones**: los datos de restricciones no son completos. Manda siempre la señalización. Atajo no sustituye al tacógrafo ni a
> las obligaciones del transportista.

## Instalar

**Versión publicada**: [Atajo-1.0.apk](https://github.com/TsCesar/Atajo/releases/download/v1.0.0/Atajo-1.0.apk)
([notas](https://github.com/TsCesar/Atajo/releases/tag/v1.0.0)). SHA-256:

```text
532c628bf1cbe43ea061fbcc4eb636c639e8236e55ec222aadcbf592ed9b652b
```

**Candidata RC3**: los APK los entrega el autor junto a su `SHA256SUMS.txt`; no están en una Release. Hay dos:

- `Atajo-2.0.0-RC3.apk`, con la misma firma que la 1.0: se instala encima y conserva tus datos.
- `Atajo-2.0.0-RC3-eval.apk`, de evaluación: se instala aparte y no toca la otra.

Android 7.0 o posterior con Android System WebView. Para probar sin moverte: busca un destino y toca **Simular**.

## Informes

| | |
| --- | --- |
| Datos | [Live Places](docs/live-places.md) · [Cobertura y actualización](docs/informe-live-places.md) · [Cobertura turística](docs/informe-turismo.md) · [Mapas del mundo](docs/mapas-mundiales.md) · [Catálogo publicado](docs/catalogo-mapas.md) |
| Buscador | [Calidad, medida con 500 búsquedas reales](docs/busqueda.md) |
| Camiones | [Normativa](docs/camiones-normativa.md) · [Informe técnico](docs/camiones-tecnico.md) |
| Producto | [Manual](docs/manual-usuario.md) · [Matriz de funciones](docs/matriz.md) · [Limitaciones](docs/limitaciones.md) · [Hoja de ruta](docs/hoja-de-ruta.md) · [Modalidades](docs/freemium.md) · [Costes](docs/costes.md) |
| Técnica | [Arquitectura](docs/arquitectura.md) · [Decisiones](docs/DECISIONES.md) · [Navigation API](docs/api-navegacion.md) · [Integraciones](docs/integraciones.md) · [Compilar](docs/compilacion.md) · [Dependencias](docs/dependencias.md) · [Proveedores](docs/proveedores.md) |
| Calidad | [Pruebas](docs/pruebas.md) · [Protocolo en teléfonos y camiones](docs/protocolo-dispositivos.md) · [Rendimiento](docs/rendimiento.md) · [Seguridad](docs/seguridad.md) · [Auditoría de partida](docs/auditoria-rc3.md) |

Cambios en [CHANGELOG.md](CHANGELOG.md). Lo de versiones anteriores, en [`docs/historico/`](docs/historico/).

## Desarrollo

```bash
git clone https://github.com/TsCesar/Atajo.git
cd Atajo && git checkout develop/v2.0-rc3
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
| Registros oficiales | Junta de Castilla y León, Generalitat de Catalunya, Ayuntamiento de Madrid, Ajuntament de Barcelona, Gobierno Vasco y Junta de Andalucía (CC BY 4.0) |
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

**Atajo** is an Android navigation app. The published release is **1.0.0** (`main`). This page describes **2.0.0-RC3**, a release
candidate on [`develop/v2.0-rc3`](https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc3). Its automated tests pass and it has been
checked against real data, but **it has not been tested on a phone, in a car or in a truck**.

- **Search** businesses, addresses and landmarks in any country. The first result is right in 8 out of 10 of our
  [validation searches](docs/busqueda.md); matches outside the town you typed are listed apart, with their distance.
- **Live Places**: 102 million places in 87 countries, updated without a new APK, each with how reliable it is.
- **Explore and Trip Planner**: a travel guide with photos, opening hours and multi-day plans with a running budget.
- **Offline** maps, routing and search for 87 countries, including cross-border routes.
- **Truck** routing with height, weight, hazardous goods, restriction calendar, driving hours and costs. Restriction data is
  incomplete: road signs always come first.

No accounts, no ads, no payments. Documentation is in Spanish under [`docs/`](docs/). To build: `npm ci` and `npm run build` in
`web/`, then `bash android/build.sh`. This README grants no open-source licence for Atajo's own code; third-party components and
data keep theirs.

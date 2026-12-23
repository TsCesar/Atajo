<div align="center">
  <img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" width="104" height="104" alt="Atajo" />
  <h1>Atajo</h1>
  <p><strong>Navegación GPS para Android diseñada para España</strong><br />
  GPS navigation for Android, built for Spain</p>
  <p>
    <a href="https://github.com/TsCesar/Atajo/releases/tag/v1.0.0"><img alt="v1.0.0 pre-release" src="https://img.shields.io/badge/v1.0.0-pre--release-B45309" /></a>
    <a href="https://github.com/TsCesar/Atajo/tree/develop/v2.0"><img alt="v2.0.0-RC1 candidata" src="https://img.shields.io/badge/v2.0.0--RC1-candidata-6D28D9" /></a>
    <img alt="Android 7+" src="https://img.shields.io/badge/Android-7%2B-3DDC84?logo=android&amp;logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" />
    <img alt="Java" src="https://img.shields.io/badge/Java-native-B07219" />
    <img alt="Preact" src="https://img.shields.io/badge/Preact-673AB8?logo=preact&amp;logoColor=white" />
    <img alt="MapLibre GL JS" src="https://img.shields.io/badge/MapLibre-GL_JS-1E4D66" />
    <img alt="Node.js optional" src="https://img.shields.io/badge/Node.js-optional-339933?logo=nodedotjs&amp;logoColor=white" />
  </p>
  <p><strong><a href="https://github.com/TsCesar/Atajo/releases/download/v1.0.0/Atajo-1.0.apk">Descargar APK · Download APK</a></strong> &nbsp;·&nbsp; <a href="#instalación">Instalación</a> &nbsp;·&nbsp; <a href="#arquitectura">Arquitectura</a> &nbsp;·&nbsp; <a href="#desarrollo-local">Desarrollo</a> &nbsp;·&nbsp; <a href="#english">English</a></p>
</div>

> [!IMPORTANT]
> **Versión preliminar para evaluación.** La versión publicada es la 1.0.0. La **2.0.0-RC1** (candidata) está en la rama [`develop/v2.0`](https://github.com/TsCesar/Atajo/tree/develop/v2.0): sus pruebas automáticas pasan (unitarias, navegador, Android simulado en 8 niveles de API y actualización desde 1.0 y 2.0.0), pero **no se ha probado en teléfonos físicos ni en carretera** y no se publica como estable. Estado real de cada función: [matriz de seguimiento](docs/matriz.md).
>
> **Evaluation build.** The published version is 1.0.0. **2.0.0-RC1** (release candidate) lives on the [`develop/v2.0`](https://github.com/TsCesar/Atajo/tree/develop/v2.0) branch: its automated tests pass, but it has **not been tested on physical phones or on the road** and is not released as stable.

Atajo permite buscar una dirección, comparar rutas y ensayar el trayecto con indicaciones de voz antes de salir. Integra señalización española, incidencias de la DGT y precios de combustible en un mapa interactivo.

## Novedades de la RC2

Candidata **2.0.0-RC2** (rama `develop/v2.0-rc2`, sin publicar como estable ni fusionar en `main`).
Todo lo de esta tabla pasa las pruebas automáticas; la búsqueda y los datos se han comprobado además
con servicios y datos reales. Falta la validación en teléfonos y en carretera (protocolo S.1-S.16 en
[docs/protocolo-dispositivos.md](docs/protocolo-dispositivos.md)).

| Área | Qué cambia | Medido |
| --- | --- | --- |
| Universal Search | Seis fuentes abiertas por etapas (OpenStreetMap con Photon y Nominatim, CartoCiudad, índice abierto de Overture con 2,67 M lugares, Overpass y lo descargado); intención («farmacias en Astorga», «Mercadona», «… de León»); exacto, completo o en parte a la vista; nombres iguales desempatados por lo conocido | 55 búsquedas reales: 92,7 % a la primera frente a 74,5 % de la RC1; ningún falso «exacto»; primer resultado en 0,54 s; «Karting GP de León» sale primero (CartoCiudad, junto a Valdesogo de Arriba) |
| Todo el municipio | Cerca de mí con radio creciente, todo el municipio, zona visible, ruta, destino u otro municipio; sin límites que oculten sitios | Farmacias de León: 52 (RC1) → 57; restaurantes: 80 → 166 |
| España sin conexión | Mapa propio por comunidad (Planetiler, PMTiles), rutas y búsqueda por provincia y red principal; una comunidad o España en una sola descarga; rutas entre provincias | Publicado el 23/12/2026: 2,54 GB (Castilla y León, 377 MB) |
| Tablets | Tope de píxeles por perfil, «Máxima fluidez» automática en pantallas grandes con poca memoria, menú horizontal sin botones cortados | Sin diferencia medible en el banco sin GPU; pendiente en una tablet real |
| Qué ver cerca | Un solo módulo desde todos los accesos; secciones; planificador con ritmo y pausa para comer | — |
| Voz e integraciones | Órdenes de voz en ruta (terminar la ruta pide un «sí»); `avoid` en la Navigation API | — |

Informes: [auditoría](docs/auditoria-rc2.md), [buscador](docs/busqueda.md),
[mapas sin conexión](docs/mapas-sin-conexion.md), [rendimiento](docs/rendimiento.md),
[pruebas](docs/pruebas.md), [costes](docs/costes.md), [seguridad](docs/seguridad.md),
[limitaciones](docs/limitaciones.md), [matriz](docs/matriz.md) y [hoja de ruta](docs/hoja-de-ruta.md);
lista de entregables en [docs/entregables-rc2.md](docs/entregables-rc2.md) y cambios en
[CHANGELOG.md](CHANGELOG.md).

## Novedades de la 2.0 (RC1)

| Área | Qué añade |
| --- | --- |
| Sin conexión (Hybrid) | **Rutas, recálculo y búsqueda sin conexión** con regiones descargadas (motor en el teléfono con giros prohibidos y sentidos únicos); paso automático entre conexión y sin conexión sin perder la ruta; gestor de descargas reanudable, en segundo plano, solo con wifi y con comprobación de integridad; búsqueda de comunidades, provincias y municipios ([regiones](docs/regiones.md)). |
| Ubicación | Estimación en túneles con margen y voz prudente cuando el margen crece; diagnóstico de ubicación (proveedor, precisión, satélites, permisos, conexión). |
| Paradas inteligentes | Propone parar solo cuando tiene sentido, con el desvío real; «Ver detalles», respuesta de palabra, gasolineras por ahorro real con los precios del Ministerio, aparcamiento, supermercados y alojamiento; nada a destiempo si se desactivan o cambia la ruta. |
| Llegada según tus viajes | Aprende en el teléfono cuánto tardas, se ajusta durante el viaje y enseña el error medido frente al del servidor, con gráficos e historial privado. |
| Qué ver cerca | Wikipedia y OpenStreetMap con el motivo de cada recomendación; intereses, presupuesto, horarios, varios días, selección libre y guía guardada sin conexión. |
| Búsqueda y rutas | Filtros (abierto, accesible, precio, desvío, hora de llegada, conector y potencia), fichas con datos comprobables, ordenar paradas, GPX de ida y vuelta, peajes y calles de acceso restringido. |
| Navigation API | `atajo://navigate`, `add-stop`, `plan` y `search` validados; gana la última petición ([documentación](docs/api-navegacion.md)). |
| Rendimiento y Android | El mapa no dibuja si nada se mueve; perfiles gráficos; nada bajo las barras del sistema; panel lateral en tablets. |
| Free/Premium | Todo incluido y sin cobros; registro de funciones, ajustes remotos que solo apagan y facturación preparada sin transacciones ([freemium](docs/freemium.md)). |

Detalle en el [registro de cambios](CHANGELOG.md), las [limitaciones reales](docs/limitaciones.md) y lo [pendiente](docs/pendiente.md).

## Funcionalidades

| Área | Qué incluye la versión 1.0 |
| --- | --- |
| Planificación | Rutas en coche, moto, bicicleta y a pie. Alternativas cuando están disponibles, paradas intermedias y simulación. |
| Navegación | Voz, indicaciones de carril, señalización española, recálculo al desviarse y avisos de exceso de velocidad. |
| Mapa | Cartografía vectorial, edificios en 3D, relieve, vista de satélite y descarga de zonas. |
| Carretera | Radares fijos y de tramo, incidencias de la DGT y del Servei Català de Trànsit, y tráfico en directo opcional con TomTom. |
| Lugares | Calles, establecimientos, favoritos, ubicación del vehículo aparcado y gasolineras con precios. |
| Android | Servicio de navegación con notificación, enlaces `geo:` y ventana flotante en dispositivos compatibles a partir de Android 8.0. |
| Comunidad | Avisos locales o compartidos entre dispositivos que utilicen el mismo servidor. |

**Sin cobertura.** Mientras tengas red, encuadra la zona en el mapa y descárgala desde **Mapas sin conexión**. La descarga guarda la cartografía vectorial. Para buscar direcciones en línea, calcular o recalcular rutas y actualizar el tráfico y las incidencias necesitas conexión.

## Instalación

**[Descargar Atajo-1.0.apk](https://github.com/TsCesar/Atajo/releases/download/v1.0.0/Atajo-1.0.apk)** · [Notas de la versión](https://github.com/TsCesar/Atajo/releases/tag/v1.0.0) · [Código de v1.0.0](https://github.com/TsCesar/Atajo/tree/v1.0.0) · [Pruebas y próximos pasos](#pruebas-y-hoja-de-ruta)

El APK firmado requiere Android 7.0 o posterior (API 24) y Android System WebView. Declara `app.atajo`, versión `1.0` y `versionCode` 1. La compatibilidad mínima declarada está pendiente de validación en móviles reales.

1. Descarga el APK y compara su huella SHA-256 con la publicada aquí. Si difiere, interrumpe la instalación.
2. Ábrelo en Android. Si el sistema lo solicita, revisa el aviso y autoriza únicamente la fuente que estés usando.
3. Para probar el recorrido sin desplazarte, busca un destino y selecciona **Simular** desde **Mi ubicación**. Si has elegido otro origen, pulsa **Ver el recorrido**.

**SHA-256 · Atajo-1.0.apk**

```text
532c628bf1cbe43ea061fbcc4eb636c639e8236e55ec222aadcbf592ed9b652b
```

En PowerShell usa `Get-FileHash .\Atajo-1.0.apk -Algorithm SHA256`. En Linux usa `sha256sum Atajo-1.0.apk`.

### Servicios opcionales

En **Ajustes → Servicios opcionales** hay dos campos independientes.

- **Clave de TomTom.** Introduce tu propia [clave de desarrollador](https://developer.tomtom.com/) para la capa de tráfico y las estimaciones de tiempo en coche y moto. Se guarda en el almacenamiento local de la aplicación.
- **Servidor de avisos.** Indica la URL base HTTPS de tu [servidor Node.js](#servidor-de-avisos). Si se deja en blanco, los avisos que crees se quedan en el dispositivo.

Las consultas a proveedores externos pueden incluir búsquedas, coordenadas y puntos del itinerario. La cobertura de los avisos varía según la zona y la fuente. Respeta siempre la señalización de la vía.

## Arquitectura

Una **WebView** carga la interfaz Preact empaquetada con la aplicación. El motor de navegación en TypeScript procesa posiciones GPS o simuladas. Cuando detecta un desvío, la aplicación solicita una ruta nueva. El servidor Node.js se ocupa únicamente de los avisos compartidos.

```mermaid
flowchart TD
    A["Android · Java"] <-->|"GPS y voz"| B["Puente WebView"]
    B <--> C["Preact · TypeScript"]
    C --> D["MapLibre GL JS"]
    D <--> E["Teselas en IndexedDB"]
    C <--> F["Motor de navegación"]
    C <--> G["Servicios de datos"]
    G <--> H["Rutas, búsqueda y tráfico"]
    G <--> I["Avisos · Node.js opcional"]
```

| Código | Responsabilidad |
| --- | --- |
| [`android/app/src/main/java`](android/app/src/main/java/app/atajo) · [`assets/www`](android/app/src/main/assets/www) | Android, localización, voz, notificaciones y recursos web empaquetados. |
| [`bridge.ts`](web/src/native/bridge.ts) ↔ [`Bridge.java`](android/app/src/main/java/app/atajo/Bridge.java) | Contrato entre la interfaz web y las funciones nativas. |
| [`web/src/ui`](web/src/ui) · [`state`](web/src/state) | Componentes Preact y gestión del estado con Signals. |
| [`web/src/nav`](web/src/nav) · [`api/routing.ts`](web/src/api/routing.ts) | Progreso, maniobras, simulación y adaptación de respuestas de Valhalla y OSRM. |
| [`web/src/map`](web/src/map) · [`offline`](web/src/offline) | Renderizado del mapa y almacenamiento de teselas por zona. |
| [`web/src/api`](web/src/api) · [`server`](server) | Integraciones externas y API opcional de avisos con votación y caducidad. |

## Desarrollo local

### Interfaz web

Usa Git, npm y Node.js 24 para reproducir el entorno de las pruebas unitarias. El [proyecto web](web/package.json) usa esbuild para empaquetar la interfaz y TypeScript para comprobar los tipos.

```bash
git clone https://github.com/TsCesar/Atajo.git
cd Atajo/web
npm ci
npm run dev
```

Abre <http://localhost:8080>. En otra terminal, desde `Atajo/web`, ejecuta las comprobaciones y genera `web/dist/`.

```bash
npm run typecheck
npm test
npm run build
```

### Compilación Android

El [módulo Android](android/app/build.gradle.kts) copia `web/dist/` a `app/src/main/assets/www/` antes de compilar. Genera primero la web. Trabaja en una copia local porque la compilación puede modificar los recursos empaquetados que están bajo control de versiones.

- **Entorno Gradle.** JDK 17, Android SDK 36, [Android Gradle Plugin 8.13.0](https://developer.android.com/build/releases/agp-8-13-0-release-notes) y Gradle 8.13. El proyecto declara `compileSdk 36` y `targetSdk 35`.
- **Depuración.** Desde `Atajo/android`, con el SDK configurado y Gradle instalado, ejecuta `gradle :app:assembleDebug`. El repositorio incluye `gradle-wrapper.properties`, pero faltan los lanzadores y el JAR del wrapper. La compilación con Gradle y Android Studio sigue pendiente de validación.
- **Firma local.** El procedimiento alternativo [`android/build.sh`](android/build.sh) usa Bash, Android Build Tools, Java, Python 3 y `cryptography`. Desde la raíz se ejecuta con `bash android/build.sh`. Requiere `ANDROID_HOME` o `ANDROID_SDK_ROOT`, un almacén PKCS#12 propio y `android/keystore.properties` local. El script regenera recursos y escribe en `android/build/`.

Mantén el material de firma y las credenciales fuera de Git. Una compilación local firmada con otra clave no sirve como actualización directa del APK distribuido.

### Servidor de avisos

En `Atajo/server` se puede probar y ejecutar el servicio con Node.js, sin instalar dependencias. El segundo comando usa por defecto el puerto `8787` y el archivo `avisos.json`, configurables mediante `PORT` y `DATA`.

```bash
node --test
node server.mjs
```

Para compartir avisos, configura HTTPS delante del servicio. Introduce en la aplicación la URL base, sin añadir `/reports`. Revisa la autenticación, el control de abuso y la privacidad de las coordenadas antes de exponerlo a Internet.

## Datos y atribuciones

| Uso | Fuentes e integraciones |
| --- | --- |
| Mapa y relieve | [© colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), © OpenMapTiles, OpenFreeMap y Mapzen Terrain Tiles. |
| Ortofotografía y satélite | PNOA © Instituto Geográfico Nacional y [Sentinel-2 cloudless](https://s2maps.eu/) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017). [Capa de 2016, CC BY 4.0](https://cloudless.eox.at/documentation/faq). |
| Rutas y lugares | Valhalla y OSRM (FOSSGIS), Photon, CartoCiudad (IGN), Nominatim, Overpass y Wikipedia. |
| Información vial | DGT y Servei Català de Trànsit (DATEX II), OpenStreetMap y TomTom para tráfico opcional. |
| Precios y meteorología | Geoportal de Gasolineras del Gobierno de España y [Open-Meteo](https://open-meteo.com/en/terms). |

La aplicación reúne las fuentes en **Ajustes → De dónde salen los datos**. Los [avisos de terceros](web/public/licencias.txt) incluyen MapLibre GL JS, Preact, Signals, los iconos Phosphor y Maki, la tipografía Overpass y es-atlas. También se incluyen en los [recursos de Android](android/app/src/main/assets/www/licencias.txt).

Antes de una distribución comercial, revisa los límites, la atribución y las condiciones de uso y redistribución de cada proveedor. La API gratuita de Open-Meteo se limita a usos no comerciales.

## Documentación de la 2.0

| Documento | Contenido |
| --- | --- |
| [Arquitectura](docs/arquitectura.md) | Módulos, diagramas, contrato Java–web, datos guardados |
| [Navigation API](docs/api-navegacion.md) | Enlaces `atajo://` con ejemplos en Java, Kotlin, JavaScript e Intents |
| [Compilación](docs/compilacion.md) · [Instalación](docs/instalacion.md) · [Manual de uso](docs/manual-usuario.md) | Cómo construir, instalar y usar la app |
| [Rendimiento](docs/rendimiento.md) · [Pruebas](docs/pruebas.md) · [Protocolo en dispositivos](docs/protocolo-dispositivos.md) | Medidas, resultados y lo que falta por probar en teléfonos |
| [Seguridad](docs/seguridad.md) · [Dependencias](docs/dependencias.md) · [Proveedores](docs/proveedores.md) · [Costes](docs/costes.md) | Revisión, licencias, condiciones y escenarios de coste |
| [Free y Premium](docs/freemium.md) · [Decisiones](docs/DECISIONES.md) · [Progreso](docs/PROGRESO.md) | Planes futuros (todo gratis hoy), decisiones técnicas y estado |
| [Matriz de seguimiento](docs/matriz.md) · [Regiones sin conexión](docs/regiones.md) · [Servicios reales](docs/servicios-reales.md) · [Limitaciones](docs/limitaciones.md) · [Pendiente](docs/pendiente.md) | Estado real de cada requisito de la RC1, formato y publicación de regiones, comprobación de servicios |

## Pruebas y hoja de ruta

**2.0.0-RC1 (rama `develop/v2.0`, 22-23 de diciembre de 2026).** Pasan las 113 pruebas unitarias web, las 9 del servidor, 46 ejecuciones de 40 pruebas de navegador sobre la app compilada, la actualización desde la 1.0 y desde la 2.0.0 publicada (casa, favoritos, ajustes y zonas se conservan) y 53 ejecuciones de 17 pruebas de Android simulado en ocho niveles de API, del 24 al 36. Los servicios externos se comprobaron con peticiones reales ([`docs/servicios-reales.md`](docs/servicios-reales.md)). Falta probarla en teléfonos físicos y en carretera. Detalle, incidencias de la ejecución y lo que no cubren: [`docs/pruebas.md`](docs/pruebas.md); protocolo para dispositivos: [`docs/protocolo-dispositivos.md`](docs/protocolo-dispositivos.md).

**1.0.** En [`610e966`](https://github.com/TsCesar/Atajo/commit/610e96664e9c6828e5fbf7c0233ada0025222d1e), con Node.js 24.24.0, pasaron las **27 pruebas web** y las **6 del servidor**. La [suite web](web/test/unit) cubre, entre otros casos, recorridos simulados, desvíos, indicaciones de carril y lectura de datos DATEX II. Las [pruebas del servidor](server/server.test.mjs) cubren la caducidad de avisos, votos, validación y persistencia local.

La versión 1.0 carece de transporte público, iOS, Apple CarPlay y Android Auto. Los siguientes objetivos están pendientes y no tienen fecha de lanzamiento.

- [ ] Validar instalación, GPS, voz, recálculo y navegación en carretera en dispositivos Android físicos.
- [ ] Ampliar las pruebas automatizadas y verificar los servicios externos con datos en directo.
- [ ] Auditar seguridad, privacidad y condiciones de terceros.
- [ ] Optimizar el rendimiento y mejorar la navegación y la información de tráfico.
- [ ] Desarrollar una versión para iOS en este repositorio.
- [ ] Incorporar compatibilidad con Apple CarPlay y Android Auto.
- [ ] Preparar la publicación en Google Play y App Store.

## Mantenimiento y derechos

**César Méndez Castro** · [@TsCesar](https://github.com/TsCesar) · [Repositorio](https://github.com/TsCesar/Atajo)

El código propio de Atajo se publica para consulta y presentación técnica. Este README no concede una licencia de código abierto. Los componentes, datos y marcas de terceros conservan sus licencias y derechos respectivos. Atajo es un proyecto independiente, sin afiliación con otros navegadores comerciales.

---

## English

**Atajo** is an Android GPS navigation app for Spain. Search for an address or business, compare routes by car, motorcycle, bicycle or on foot, add stops and preview turns with Spanish voice guidance. The app includes lane guidance, rerouting, speed warnings, fixed and average-speed camera alerts, DGT and Catalan traffic incidents, fuel prices and parked-car location.

### Install and evaluate

See the [v1.0.0 release notes](https://github.com/TsCesar/Atajo/releases/tag/v1.0.0) for the signed APK, testing status and known limitations.

1. [Download Atajo-1.0.apk](https://github.com/TsCesar/Atajo/releases/download/v1.0.0/Atajo-1.0.apk) and compare its [SHA-256 checksum](#instalación) before opening it. The signed build declares `app.atajo`, version `1.0` (code 1), Android 7.0+ (API 24) and uses Android System WebView.
2. Open the APK on Android and review any prompt to allow installation from that source. Picture-in-picture requires a compatible device running Android 8.0 or later.
3. Choose a destination and tap **Simular** to preview a route from your current location. Use **Ver el recorrido** when you select a different starting point.

**Offline maps** store vector tiles for downloaded areas. Online address search, route calculation, rerouting, traffic and fresh incident data require connectivity. Coverage varies by provider. Always follow road signs.

Under **Ajustes → Servicios opcionales**, enter your own TomTom key for live traffic and traffic-aware car or motorcycle estimates. For shared reports, enter the HTTPS base URL of your Node.js server. Leaving this field empty keeps your reports on the device. External services may receive search terms, coordinates or route points.

### Architecture and development

The [Android WebView bridge](android/app/src/main/java/app/atajo/Bridge.java) connects location, speech and notifications to a Preact interface. A [TypeScript engine](web/src/nav/engine.ts) processes real or simulated positions. Valhalla provides routes, with OSRM as a fallback. MapLibre GL JS renders the map and IndexedDB stores tiles. The optional [Node.js service](server/server.mjs) handles shared reports, votes and expiry.

- **Web** — From `web/`, run `npm ci` and `npm run dev`. Use `npm run typecheck`, `npm test` and `npm run build` to check types, run tests and build web assets.
- **Android** — Build the web assets first. The [Gradle setup](#compilación-android) requires JDK 17, Android SDK 36 and a local Gradle 8.13 installation. The wrapper is incomplete and this build path still needs validation.
- **Reports** — From `server/`, run `node --test`, then `node server.mjs`. The defaults are port `8787` and `avisos.json`. Configure HTTPS and review access controls before deployment.

### What's new in 2.0 (in development)

Smart Stops (stops suggested only when useful, with the real detour), Smart ETA (on-device learning of your actual travel times, never assuming illegal speeds), Explore (nearby sights from Wikipedia and OpenStreetMap, attributed photos, itineraries and a voice guide), Hybrid connectivity handling, the `atajo://` Navigation API, adaptive graphics profiles, Android fixes for system bars and tablet scrolling, clearer location quality, 25 new place categories, and privacy controls. See the [changelog](CHANGELOG.md), [known limitations](docs/limitaciones.md) and [documentation table](#documentación-de-la-20) (in Spanish).

### Validation and roadmap

**2.0.0 (`develop/v2.0` branch, 22 December 2026).** 78 web unit tests, 9 server tests, 32 browser tests on the built app, an upgrade test from 1.0 (home, favourites, settings and offline areas are kept) and 51 runs of 16 simulated-Android tests across eight API levels (24 to 36) pass. Physical-device and on-road testing are still pending. Details: [`docs/pruebas.md`](docs/pruebas.md) (in Spanish).

**1.0.** At [`610e966`](https://github.com/TsCesar/Atajo/commit/610e96664e9c6828e5fbf7c0233ada0025222d1e), all 27 web tests and 6 server tests passed on Node.js 24.24.0. These include simulated routes and local server tests. Physical device testing, on-road evaluation, full live-service validation and a security audit remain pending.

Future work includes more automated tests, performance improvements, better navigation and traffic data, iOS, Apple CarPlay, Android Auto and distribution through Google Play and the App Store. Version 1.0 does not include public transit.

**Rights and credits.** This README grants no open-source license for Atajo’s own code. [Third-party notices](web/public/licencias.txt) and [data provider terms](#datos-y-atribuciones) apply separately. Review commercial use and redistribution terms before deployment.

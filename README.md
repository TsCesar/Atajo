<div align="center">
  <img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" width="112" alt="Atajo icon" />
  <h1>Atajo</h1>
  <p><strong>Navegación GPS para Android, diseñada para España.</strong></p>
  <p>Mapas abiertos · Rutas multimodales · Navegación por voz</p>
  <p>
    <img alt="Version 1.0" src="https://img.shields.io/badge/version-1.0-2563eb" />
    <img alt="Android 7+" src="https://img.shields.io/badge/Android-7%2B-3DDC84?logo=android&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" />
    <img alt="Java" src="https://img.shields.io/badge/Java-native-B07219" />
    <img alt="Preact" src="https://img.shields.io/badge/Preact-673AB8?logo=preact&logoColor=white" />
    <img alt="Node.js" src="https://img.shields.io/badge/Node.js-optional-339933?logo=nodedotjs&logoColor=white" />
  </p>
  <p><a href="#descarga-e-instalación">Descargar APK</a> · <a href="#arquitectura">Arquitectura</a> · <a href="#desarrollo-local">Desarrollo</a> · <a href="#english-summary">English</a></p>
</div>

> **Estado del proyecto:** versión inicial 1.0. El APK está disponible para evaluación. La instalación, la navegación real y la compatibilidad con dispositivos físicos todavía requieren validación. No se presenta como una versión de producción.

## Sobre el proyecto

Atajo es una aplicación híbrida de navegación GPS que combina una interfaz web escrita en TypeScript con una capa nativa de Android en Java. Está orientada a la circulación en España, con señalización adaptada, cartografía abierta y servicios de información vial.

El proyecto separa la interfaz, el motor de navegación, las integraciones de datos y el acceso a funciones nativas. La aplicación también puede ejecutarse en un navegador para desarrollo y simulación.

## Funcionalidades

| Área | Funciones implementadas en el proyecto |
| --- | --- |
| Navegación | Rutas alternativas, paradas, modos coche, moto, bicicleta y a pie, instrucciones por voz y simulación de rutas. |
| Cartografía | MapLibre GL, edificios 3D, vista satélite, relieve y descarga de mapas para uso sin conexión. |
| Seguridad vial | Información de radares, límites de velocidad, incidencias y avisos durante la navegación. |
| Búsqueda y lugares | Búsqueda de direcciones, puntos de interés, favoritos, aparcamiento y gasolineras con precios. |
| Integración Android | Ubicación en segundo plano, notificación de navegación, ventana flotante y enlaces `geo:`. |
| Tráfico en directo | Integración opcional con TomTom, que requiere una clave propia. |
| Comunidad | Avisos locales y posibilidad de compartirlos mediante un servidor Node.js opcional. |

Estas funcionalidades están descritas a partir del código y la documentación del proyecto; su presencia no implica que todas hayan sido validadas en condiciones reales.

## Descarga e instalación

**[Descargar Atajo 1.0 para Android (APK)](https://github.com/TsCesar/Atajo/raw/refs/heads/main/Atajo-1.0.apk)**

- Identificador de aplicación: `app.atajo`.
- Versión: `1.0` (`versionCode = 1`).
- Compatibilidad mínima declarada: Android 7.0 (API 24).
- El APK se distribuye firmado; la clave privada de firma no forma parte del repositorio.

Descarga el archivo, ábrelo en Android y, si el sistema lo solicita, autoriza la instalación desde esa fuente. Comprueba los avisos de seguridad del dispositivo antes de continuar. Empieza por el modo Simular o una prueba controlada. La señalización y las normas de circulación tienen prioridad sobre la información de la aplicación.

Huella SHA-256 del APK original:

```text
532c628bf1cbe43ea061fbcc4eb636c639e8236e55ec222aadcbf592ed9b652b
```

En Windows puedes comprobarla con `Get-FileHash .\Atajo-1.0.apk -Algorithm SHA256`.

## Arquitectura

```mermaid
flowchart TD
    UI["Interfaz · Preact + TypeScript"] --> NAV["Motor de navegación"]
    UI --> MAP["Mapa · MapLibre GL"]
    UI --> API["Integraciones de datos"]
    UI --> OFF["Almacenamiento y mapas offline"]
    UI <--> BR["Puente web / Android"]
    BR <--> NATIVE["Java · Android WebView"]
    NATIVE --> SYS["GPS · voz · notificaciones"]
    API --> EXT["Servicios cartográficos y de tráfico"]
    API --> SERVER["Servidor opcional · Node.js"]
```

```text
Atajo/
├── android/                 Capa nativa Android
│   ├── app/src/main/java/   GPS, voz, puente y servicio de navegación
│   ├── app/src/main/assets/ Recursos web empaquetados
│   └── tools/               Herramienta de ensamblado y firma del APK
├── web/                     Aplicación web en TypeScript
│   ├── src/api/             Servicios externos
│   ├── src/map/             Renderizado y estilos del mapa
│   ├── src/nav/             Motor de navegación
│   ├── src/native/          Contrato del puente nativo
│   ├── src/offline/         Almacenamiento y mapas sin conexión
│   ├── src/state/           Estado de la aplicación
│   ├── src/ui/              Interfaz
│   └── test/                Pruebas unitarias
├── server/                  Servicio opcional de avisos compartidos
├── Atajo-1.0.apk             APK original
└── README.md
```

El contrato del puente nativo está en [`web/src/native/bridge.ts`](web/src/native/bridge.ts) y [`Bridge.java`](android/app/src/main/java/app/atajo/Bridge.java). En el navegador, las funciones disponen de alternativas web cuando están implementadas.

## Desarrollo local

Requisitos: Git, Node.js (22 o posterior con soporte para ejecución de TypeScript de las pruebas), npm y, para Android, JDK y Android SDK con plataforma 36. Utiliza las versiones compatibles con las dependencias del proyecto.

```bash
git clone https://github.com/TsCesar/Atajo.git
cd Atajo/web
npm ci
npm run dev
```

Abre <http://localhost:8080>.

```bash
npm run typecheck
npm test
npm run build
```

### Compilación Android

Primero compila la aplicación web:

```bash
cd web
npm ci
npm run build
```

Abre `android/` con Android Studio. El proyecto declara AGP 8.13.0 y Gradle 8.13, `compileSdk 36` y `targetSdk 35`. El ZIP original no contiene los ejecutables ni el JAR del Gradle Wrapper; Android Studio o una instalación local compatible de Gradle son necesarios para configurar esta vía. El APK distribuido se creó con el script alternativo, no con Gradle; la compilación con Android Studio está pendiente de validación.

Para una compilación local de desarrollo, utiliza una clave de depuración propia. No necesitas la clave privada original para trabajar en el código. Una compilación firmada con otra clave no puede instalarse como actualización directa del APK original.

El procedimiento alternativo original para generar el APK firmado requiere una terminal Bash, SDK Android con build-tools, Java, Python y `cryptography`, así como un almacén PKCS#12 y su configuración local:

```bash
export ANDROID_HOME=~/Android/Sdk
python3 -m pip install cryptography
bash android/build.sh
```

El script espera `android/keystore.properties`. Su configuración y el almacén de firma deben proporcionarse localmente; no se incluyen en el repositorio. La clave original se conserva fuera de Git para futuras actualizaciones oficiales. No publiques credenciales ni claves de API.

### Servidor de avisos (opcional)

```bash
cd server
node --test
```

En una terminal Bash, para iniciar el servicio:

```bash
PORT=8787 DATA=avisos.json node server.mjs
```

Para compartir avisos entre dispositivos, configura un endpoint HTTPS propio y su URL en Ajustes. Por ejemplo, con Caddy instalado y un dominio correctamente configurado:

```bash
caddy reverse-proxy --from avisos.example.com --to :8787
```

Revisa autenticación, abuso, privacidad y disponibilidad antes de desplegar públicamente el servidor. Sin servidor configurado, los avisos permanecen en el dispositivo.

## Servicios y atribuciones

| Servicio | Uso |
| --- | --- |
| OpenStreetMap / OpenFreeMap / OpenMapTiles | Datos y teselas vectoriales |
| Valhalla (FOSSGIS) / OSRM | Cálculo de rutas |
| Photon / CartoCiudad / Nominatim | Búsqueda de direcciones |
| Overpass | Puntos de interés |
| DGT / Servei Català de Trànsit | Información vial, radares e incidencias |
| Geoportal de Gasolineras | Precios de carburantes |
| PNOA (IGN) / Sentinel-2 cloudless (EOX) | Imágenes aéreas y satélite |
| Open-Meteo | Meteorología |
| TomTom (opcional) | Tráfico en directo mediante clave propia |

© colaboradores de OpenStreetMap (ODbL); esquema © OpenMapTiles. Consulta los avisos y licencias incluidos en [`web/public/licencias.txt`](web/public/licencias.txt). El README original identifica la capa EOX de 2016 como CC BY 4.0 y Open-Meteo como servicio gratuito para uso no comercial. Es necesario verificar las condiciones vigentes, atribuciones, límites de uso y permisos de redistribución antes de una explotación comercial o un despliegue a gran escala.

## Estado y hoja de ruta

- [x] Proyecto web, capa nativa Android y servidor opcional.
- [x] APK inicial 1.0.
- [ ] Validación de instalación, GPS, voz y navegación en móviles Android reales.
- [ ] Validación de buscadores, puntos cercanos, carburantes y tráfico con clave real.
- [ ] Revisión de seguridad, privacidad y licencias de servicios externos.
- [ ] Preparar una versión estable para distribución.
- [ ] Desarrollar una versión para iOS.

No se incluye transporte público ni integración con Android Auto en esta versión. Los mapas sin conexión no implican que todos los servicios de rutas y búsqueda funcionen offline. Los servicios externos pueden cambiar o quedar indisponibles.

## Mantenimiento y derechos

Repositorio: [TsCesar/Atajo](https://github.com/TsCesar/Atajo).

El código propio se publica para consulta y presentación técnica, sin licencia abierta general concedida por este README. Los componentes de terceros mantienen sus respectivas licencias. La publicación del repositorio no acredita por sí sola la autoría ni el registro de propiedad intelectual. Atajo no está afiliado a otros navegadores comerciales.

---

## English summary

**Atajo** is an Android GPS navigation project designed for Spain, built with TypeScript, Preact, MapLibre GL and a native Java bridge. It includes multimodal routing, voice guidance, road alerts, offline map storage and an optional Node.js reporting server. Live traffic requires a separate TomTom API key.

Version 1.0 is an initial evaluation build. Physical Android device testing and several live service checks are still pending. iOS support is planned, not implemented. See the architecture and local development sections above for setup instructions. Third-party licenses and service terms continue to apply.

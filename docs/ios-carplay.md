# iOS y CarPlay: estudio (Fase 7, futura)

Estado: **estudio, sin código de iOS**. No se declara compatibilidad con iOS ni con CarPlay.

## Qué se puede reutilizar tal cual

Atajo ya separa la lógica de la plataforma:

| Pieza | Dónde | ¿Depende de Android? |
| --- | --- | --- |
| Interfaz, mapa (MapLibre GL JS), búsqueda, rutas en línea, navegación, voz (textos), Explore, Smart Stops, Smart ETA | `web/` | No: habla con la plataforma solo por `web/src/native/bridge.ts` |
| Universal Search (`web/src/search/`) | puro | No: la red se inyecta; ya se ejecuta en Node para el banco de pruebas |
| Rutas y búsqueda sin conexión, lector de PMTiles | `web/src/offline/` | No |
| Puente nativo (GPS, voz, descargas, servidor de ficheros, notificaciones) | `android/` | Sí: es lo que habría que reescribir en Swift |

Una app de iOS sería un `WKWebView` con la misma web y un puente en Swift con las mismas funciones que
`NativeHost` (`bridge.ts`): ubicación (Core Location), voz (AVSpeechSynthesizer), descargas en segundo
plano (URLSession), servir `regiones/` con rangos (`WKURLSchemeHandler`) y dictado (Speech).

## CarPlay

CarPlay no muestra páginas web: exige plantillas nativas (CarPlay framework: `CPMapTemplate`,
`CPSearchTemplate`, `CPListTemplate`, maniobras con `CPManeuver`) y el mapa dibujado de forma nativa.
Además, Apple **solo concede el permiso de navegación de CarPlay** (*CarPlay Navigation entitlement*) a
apps aprobadas, y hay que pedirlo. Requisitos a revisar en el momento: guía de CarPlay de Apple y sus
condiciones de revisión.

Implicaciones: el mapa en CarPlay necesitaría MapLibre Native (iOS) con el mismo estilo; la lógica de
navegación (`web/src/nav/`) habría que exponerla al lado nativo o portarla.

## Lo mismo para Android Auto

Android Auto para apps de navegación usa la Car App Library de AndroidX (plantillas, `NavigationTemplate`,
superficie para el mapa) y la revisión de Google Play para la categoría de navegación. Atajo se compila
sin Gradle ni AndroidX (decisión de la 1.0 para un APK pequeño y reproducible), así que integrarla obliga
a cambiar la compilación. Estado en la matriz: **bloqueado por dependencias externas** (biblioteca y
aprobación de Google). Lo que sí hay: notificación de navegación con la maniobra (la ven los coches que
proyectan notificaciones) y la Navigation API para que otras apps lancen rutas.

## Pasos propuestos

1. Extraer la lógica de navegación a un paquete sin DOM (ya casi lo es) para poder ejecutarla en
   JavaScriptCore/V8 desde una app nativa.
2. Prototipo de iOS en una rama aparte (`exp/ios`) con WKWebView y el puente en Swift.
3. Solicitar el permiso de CarPlay con el prototipo funcionando.
4. Android Auto: decidir si se acepta Gradle/AndroidX solo para un módulo del coche.

Nada de esto compromete la app de Android: van en ramas y módulos separados.

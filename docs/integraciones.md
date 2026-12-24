# Integraciones: qué funciona, qué está estudiado y qué está bloqueado

Una integración solo cuenta como hecha si está programada y probada. Las que dependen de una aprobación o de una plataforma que
no se puede probar aquí se dicen como lo que son.

| Integración | Estado | Qué falta |
| --- | --- | --- |
| Navigation API, enlaces e *intents* de Android | **Funciona**, con pruebas automáticas y en Android simulado | Dominio propio para enlaces `https` verificados |
| Voz con las manos en el volante | **Funciona** con un toque o con el botón del manos libres | Probar en coche |
| Autocaravana y furgoneta | **Funciona** con sus medidas y restricciones ([`camiones-tecnico.md`](camiones-tecnico.md)) | Validación en carretera |
| Coche eléctrico | Conector compatible y potencia en la ficha y los filtros. **Sin plan de carga** | Datos: ver más abajo |
| Android Auto | Estudiado. **No compatible** | Módulo con la biblioteca de Google, coche o simulador, y su aprobación |
| iPhone | Estudiado. **No existe** | Una versión propia, un Mac y cuenta de desarrollador de Apple |
| CarPlay | Estudiado. **No compatible** | La versión de iPhone y el permiso de Apple |
| Empresas (Atajo Business) | Solo los enlaces con paradas y vehículo | Cuentas, servidor, contratos ([`freemium.md`](freemium.md)) |

## Otras aplicaciones que abren Atajo

La referencia completa, con ejemplos, está en [`api-navegacion.md`](api-navegacion.md). En resumen, Atajo recibe:

- **Direcciones, coordenadas y nombres comerciales** (`geo:`, `google.navigation:`, `atajo://` y enlaces de Google Maps).
- **Paradas con nombre o por dirección**, en orden, hasta el límite de la app.
- **Vehículo**: tipo, alto, ancho, largo, masa, masa máxima, ejes y mercancía peligrosa. Con un vehículo grande la ruta se
  calcula como en Atajo Truck, con sus avisos.
- **Qué evitar** (peajes, autopistas, ferris).

Todo lo que llega de fuera se comprueba y se limita; una petición rara se rechaza con un mensaje, sin abrir nada a medias.

## Android Auto

Fuentes oficiales consultadas el 24/12/2026: [guía de apps de navegación](https://developer.android.com/training/cars/apps/navigation)
y [requisitos de calidad para coches](https://developer.android.com/docs/quality-guidelines/car-app-quality).

| Requisito | Situación de Atajo |
| --- | --- |
| Un servicio `CarAppService` con la categoría `NAVIGATION` y el permiso `NAVIGATION_TEMPLATES` | Necesita la biblioteca `androidx.car.app`. Atajo se compila sin Gradle ni bibliotecas de Google |
| Pantallas con las plantillas de Google (`NavigationTemplate`) | La interfaz de Atajo es web: no se puede enseñar en el coche. Hay que escribir esas pantallas |
| Mapa dibujado sobre una superficie que da el coche | MapLibre GL JS dibuja en un WebView. Haría falta MapLibre Native o dibujar el WebView fuera de pantalla, que no está garantizado |
| Tema claro y oscuro, y atender las órdenes de navegación del asistente | La lógica existe; hay que conectarla |
| Nivel 2 («optimizada para coche») para publicarse en Google Play | Revisión de Google |

**Plan propuesto**: un módulo aparte (`android/auto/`) que sí use Gradle, con la guía y las maniobras que ya calcula Atajo, y
MapLibre Native con el mismo estilo de mapa. Se prueba con el simulador de Google (Desktop Head Unit) y después en un coche. La
app normal seguiría igual de pequeña. Es el trabajo de integración más grande que queda: semanas, no días.

Hoy, en el coche, Atajo enseña la maniobra en una notificación, que muchos sistemas proyectan.

## Coche eléctrico: por qué no hay plan de carga

Un plan de carga útil necesita saber dónde hay cargadores, con qué conector y **qué potencia dan**. Medido en el paquete de
España del 24/12/2026: 7.483 puntos, de los que 1.738 dicen el conector y **1.038 (el 14 %) la potencia**. Con eso, un plan
mandaría a la gente a cargadores lentos o que no le sirven.

La fuente buena es el registro oficial (Punto de Acceso Nacional de la DGT y el Ministerio), con conector y potencia de cada
punto. Se ha intentado leer el 24/12/2026 y ha contestado con un error 502 desde GitHub. El siguiente paso es leerlo desde un
servidor en España, añadirlo a Live Places y, con los datos dentro, hacer el plan de carga. Hasta entonces la app dice qué
conector tiene cada punto cuando se sabe, y nada más.

## iPhone

| Pieza | ¿Sirve tal cual? |
| --- | --- |
| Interfaz, mapa, buscador, Live Places, rutas, camiones, guía y viajes (`web/`) | Sí: solo hablan con el teléfono por `web/src/native/bridge.ts` |
| Rutas y mapas sin conexión | Sí; hay que comprobar la memoria de los iPhone antiguos |
| GPS, voz, descargas en segundo plano, notificaciones, ficheros (`android/`) | No: hay que escribirlas en Swift |

Sería un `WKWebView` con la misma web y un puente en Swift: Core Location, AVSpeechSynthesizer, descargas con URLSession y un
`WKURLSchemeHandler` que sirva los mapas por trozos. No se puede compilar ni probar en este entorno: hace falta un Mac.

## CarPlay

CarPlay no enseña páginas web: exige las plantillas de Apple (`CPMapTemplate`, `CPListTemplate`) y el mapa dibujado de forma
nativa. Apple **concede el permiso de navegación solicitud a solicitud**, con la app ya hecha. Va después de la versión de
iPhone.

## Orden propuesto

1. Validar en carretera lo que ya hay.
2. Registro oficial de recarga en Live Places y plan de carga.
3. Módulo de Android Auto en una rama propia, con el simulador de Google.
4. Prototipo de iPhone en una rama propia; con él funcionando, pedir el permiso de CarPlay.

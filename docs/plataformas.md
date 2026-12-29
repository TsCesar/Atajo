# Android Auto, iPhone y CarPlay

Qué piden Google y Apple, qué hay hecho y qué falta. Consultado el 28/12/2026. **Atajo no es compatible con Android Auto ni con
CarPlay**: ninguna de las dos funciona hoy, y no se puede decir que lo sea hasta pasar la revisión de cada una.

## Android Auto

| Requisito | Fuente | En Atajo |
| --- | --- | --- |
| La pantalla del coche la dibuja la app con las plantillas de la *Android for Cars App Library* (`NavigationTemplate`, `SearchTemplate`…); no se puede enseñar una página web | [Apps de navegación para coches](https://developer.android.com/design/ui/cars/guides/app-types/navigation-apps) | No. El mapa y la interfaz son una página dentro de un WebView |
| El mapa se dibuja en una superficie propia (`Surface`) | La misma | No. Hay que añadir MapLibre Native o dibujar la ruta aparte |
| Avisos de maniobra en el cuadro y en la pantalla dividida (`NavigationManager`, `Trip`) | La misma | No. Los datos ya existen: son los de la notificación de navegación |
| Pasar la revisión de calidad para coches | [Calidad de apps para coches](https://developer.android.com/docs/quality-guidelines/car-app-quality) | Pendiente |
| Estar en Google Play, o activar «orígenes desconocidos» en los ajustes de desarrollador del coche para probar | La misma | Pendiente |

**Lo que ya sirve hoy en un coche:** la voz y los avisos salen por el Bluetooth del coche y bajan la música; el botón de voz del volante
abre las órdenes de Atajo («busca una gasolinera», «hay un accidente», «¿cuánto falta?»); y la notificación de navegación se ve con la
pantalla bloqueada.

**Cómo se haría.** Un módulo Java aparte (`CarAppService`) que hable con el motor que ya corre en la página a través del puente nativo:
recibe maniobra, distancia, ruta y avisos, y los pinta con las plantillas. El cálculo de rutas, el GPS y la búsqueda no se tocan. El mapa
nativo es lo grande. Hace falta Gradle, porque la biblioteca viene como AAR. Estimación: entre cuatro y seis semanas de una persona, y un
coche o el simulador de Google (*Desktop Head Unit*, gratuito).

## iPhone

Casi todo el código sirve: el motor, la búsqueda, los datos y la interfaz son TypeScript y corren en WKWebView. Lo que hay que escribir es
la parte nativa, que en Android son unas 3.500 líneas de Java: ubicación en segundo plano, voz, descargas que siguen con la app cerrada,
ficheros por rangos para los mapas y enlaces.

| Hace falta | Coste |
| --- | --- |
| Un Mac con Xcode | El del equipo |
| Cuenta de desarrollador de Apple para instalar en un iPhone y publicar | [99 $ al año](https://developer.apple.com/programs/enroll/): **no contratada** |
| Justificar la ubicación en segundo plano en la revisión | Texto y vídeo |
| Avisos en directo con ActivityKit en lugar de la notificación de Android | Desarrollo |

Riesgo conocido: WKWebView limita la memoria más que Android, y los mapas sin conexión de un país grande leen índices de decenas de
megas. Hay que medirlo en un aparato antes de prometer nada.

## CarPlay

Las apps de navegación necesitan el permiso `com.apple.developer.carplay-maps`: se pide a Apple, que revisa la solicitud con sus propios
criterios y firma aparte un anexo ([cómo se pide](https://developer.apple.com/documentation/carplay/requesting-carplay-entitlements),
[guía de programación](https://developer.apple.com/carplay/documentation/CarPlay-App-Programming-Guide.pdf)). La interfaz son plantillas de
Apple y el mapa lo dibuja la app en una ventana propia. No tiene sentido pedirlo antes de tener la versión de iPhone.

## Orden recomendado

1. Google Play con la app actual ([`google-play.md`](google-play.md)).
2. Android Auto.
3. iPhone, si hay cuenta y Mac.
4. CarPlay, con el iPhone funcionando.

# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones según [SemVer](https://semver.org/lang/es/).

## [2.0.0] — en desarrollo (rama `develop/v2.0`, sin publicar)

Versión de evaluación: pendiente de pruebas en teléfonos físicos y en carretera. `versionCode` 20000.

### Añadido

- **Atajo Smart Stops**: propone paradas solo cuando tienen sentido (descanso tras dos horas, comida en viajes largos, combustible en viajes muy largos, sitios que ver casi de camino), con el desvío real calculado para la candidata elegida. Tarjeta con qué ofrece el sitio, desvío, distancia y motivo («Llevas 2 h al volante»); «Añadir parada» la inserta en su sitio sin perder el destino ni las demás paradas. Frecuencia: nunca, solo si hace falta, como mucho cada 15, 30 o 60 minutos, o a medida; desvío máximo; propuestas en voz alta sin pisar las indicaciones; tipos de sitio; aprende de lo que aceptas o descartas.
- **Atajo Smart ETA**: con permiso, aprende en el teléfono cuánto tardas frente a lo previsto por tipo de vía, franja horaria y modo, y corrige la hora de llegada (sin suponer nunca velocidades por encima del límite legal). Guarda el error medio del servidor y del aprendido para compararlos.
- **Atajo Explore**: «Qué ver cerca» con Wikipedia y OpenStreetMap (texto, foto con autor y licencia, horario, precio, accesibilidad, página oficial), itinerarios por tiempo, modo, distancia, intereses y «solo gratis», y guía por voz con pausa, seguir y repetir.
- **Atajo Hybrid**: estado real de la conexión (conectado, débil, sin conexión), aviso al perderla en ruta y puesta al día al recuperarla; servicios que fallan se dejan descansar; gestor de zonas con espacio usado, aviso con datos móviles y comprobación y actualización de cada zona.
- **Atajo Navigation API**: enlaces `atajo://navigate`, `add-stop`, `plan` y `search` validados, con confirmación antes de tocar una ruta en curso. Documentación con ejemplos en Java, Kotlin, JavaScript e Intents.
- **Perfiles gráficos**: Automático, Alta calidad, Equilibrado, Rendimiento y Ahorro de batería. El automático usa el modo ahorro de Android, la temperatura, la batería, los tirones medidos del mapa y la memoria del teléfono.
- **Ubicación**: estados medida, aproximada, vieja y estimada con margen; filtro de saltos imposibles; satélites; primera posición rápida y última conocida; acelerómetro en túneles; aviso del ahorro de batería del fabricante.
- **Lugares**: 25 categorías nuevas por grupos (áreas de servicio, aparcamiento gratis o de pago, autocaravanas, talleres, lavado, alquiler, aeropuertos, estaciones, urgencias, centros de salud, policía, bomberos, campings, museos, miradores, playas…).
- **Privacidad y datos**: borrar historial, favoritos y lo aprendido, exportar y restablecer, importar favoritos; **Datos y servicios** con las consultas a cada servicio.
- Registro central de funciones preparado para un posible modelo Free/Premium (todo gratis, sin cobros).
- APK de evaluación (`app.atajo.eval`) que se instala aparte.
- Pruebas: unitarias de ubicación, perfiles, enlaces, funciones, Smart ETA, Smart Stops, Explore, conexión y avisos; de navegador para barras del sistema, desplazamiento táctil, bucle de animación, perfiles y las funciones nuevas; de actualización desde la 1.0 (casa, favoritos, ajustes y zonas se conservan); de Android simulado para satélites, movimiento, red, batería, archivos y enlaces; banco de rendimiento reproducible. Resultados en [`docs/pruebas.md`](docs/pruebas.md).

### Cambiado

- El bucle de animación del mapa solo corre mientras algo se mueve (en la 1.0 dibujaba 60 veces por segundo con el mapa quieto), y navegando no se redibuja si nada cambia.
- Tablets de 10" y pantallas anchas de coche en horizontal usan el panel lateral; el panel flota por encima de la barra del sistema.
- «Qué hay aquí» consulta primero Photon; Nominatim queda de respaldo con 1,1 s entre peticiones.
- El agente de usuario incluye la versión y una forma de contacto.
- El servidor de avisos limita también por IP, tiene tope de avisos vivos, guarda coordenadas con unos 10 m de precisión y añade cabeceras de seguridad.

### Corregido

- En tablet horizontal, la lista del panel lateral no se desplazaba con el dedo.
- Botones bajo la barra de navegación de tres botones (hoja plegada, tarjeta de ubicación en horizontal, panel lateral, rutas encuadradas bajo las barras).
- La comprobación de WebGL 2 ya no crea un contexto gráfico de más al arrancar: se detecta el fallo al crear el mapa.
- Un enlace con solo coordenadas enseña la ficha al momento; la dirección llega cuando Nominatim da turno.
- Los avisos de un servidor de avisos se usaban sin validar.
- Faltaba la fecha de actualización de los precios de combustible.

## [1.0.0] — 2026-12-16

Primera versión de evaluación publicada como pre-release.

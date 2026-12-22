# Pruebas de Atajo 2.0

Resultados de la versión **2.0.0** (`versionCode` 20000) en la rama `develop/v2.0`, ejecutados el 22 de diciembre de 2026 con Node.js 24 y Chromium. Aquí solo figura lo que se ha ejecutado de verdad; lo que falta está al final.

## Resumen

| Conjunto | Qué ejecuta | Pruebas | Resultado |
| --- | --- | --- | --- |
| Tipos | `npm run typecheck` (TypeScript) | todo `web/src` | sin errores |
| Unitarias web | `npm test` (`node:test`) | 78 en 13 ficheros | 78 superadas |
| Servidor de avisos | `node --test` en `server/` | 9 | 9 superadas |
| Navegador | `node test/e2e/flows.mjs` (Playwright + Chromium) | 32 | 32 superadas |
| Actualización 1.0 → 2.0 | `node test/e2e/upgrade.mjs` | 4 pasos | 4 superados |
| Android simulado | `node test/e2e/native.mjs` en 8 niveles de API | 16 pruebas, 51 ejecuciones | 51 superadas |
| APK | `android/tools/apkcheck.py` | APK oficial y de evaluación | correctos (ver abajo) |
| Teléfonos físicos y carretera | [`protocolo-dispositivos.md`](protocolo-dispositivos.md) | — | **sin ejecutar** |

Ninguna de estas pruebas sustituye a un teléfono real en un coche. Por eso la 2.0 no se publica como estable.

## Qué es cada conjunto y qué no demuestra

**Unitarias.** Funciones puras sin red ni interfaz: motor de navegación y desvíos, lectura de Valhalla y DATEX II, calidad de la posición y filtro de saltos, perfiles gráficos, enlaces `atajo://`, registro de funciones, Smart ETA, Smart Stops, Explore, salud de los servicios, validación de avisos compartidos y copias de seguridad.

**Navegador.** La compilación real de la app (`web/dist`) en Chromium sin ventana, con WebGL 2 por software (SwiftShader), pantalla táctil emulada y un puente de Android de prueba. No sale a internet: usa teselas vectoriales, lugares y calles del centro de Madrid guardados en local, un enrutador de prueba que imita las respuestas de Valhalla sobre ese recorte de calles, e imitaciones de cada servicio externo (`web/test/e2e/world.mjs`). Demuestra que la interfaz y la lógica funcionan juntas; no demuestra que los servicios reales respondan hoy igual, ni cómo se comporta el GPS de un teléfono.

**Actualización 1.0 → 2.0.** Atajo 1.0, compilada desde la etiqueta `v1.0.0`, guarda con su propia interfaz una casa, un favorito, tres ajustes y una zona sin conexión. Después se abre la 2.0 en el mismo origen y con el mismo almacenamiento, como ocurre en Android al instalar encima (mismo paquete, misma firma, mismo origen de la WebView). La 2.0 encuentra todo y los ajustes nuevos toman su valor inicial.

**Android simulado.** Las clases Java reales del APK, compiladas contra un `android.jar` convertido en clases que se pueden imitar, con imitaciones de GPS, voz, notificaciones, sensores y WebView (la WebView es Chromium cargando la app real). Se repite con los `android.jar` de los niveles 24, 26, 29, 30, 31, 33, 35 y 36 para recorrer las ramas que dependen de la versión. No demuestra el comportamiento del Android de un fabricante concreto, sus ahorradores de batería ni los diálogos de permisos reales.

**APK.** Lee el manifiesto, la firma v2, el código dex y los recursos de cada APK:

| APK | Paquete | Versión | Firma (SHA-256 del certificado) | SHA-256 del fichero |
| --- | --- | --- | --- | --- |
| `Atajo-2.0.0.apk` | `app.atajo` | 2.0.0 (20000), mínimo Android 7.0, objetivo 35 | `A5:8A:82:45:…:E2:0F:3B`, la misma que Atajo 1.0 | `41142b088e83658dc927241927a80de56f07d892faeffe533976f72ea8853027` |
| `Atajo-2.0.0-eval.apk` | `app.atajo.eval` | 2.0.0 (20000) | `2A:DA:EE:6D:…:46:F3:A1:53`, clave de evaluación | `182c085500e539a8675bd4d05114399742cbdf6a98118ea44fd2d6f9efc89132` |

El APK de evaluación se llama «Atajo Eval», se instala junto a la 1.0 o la 2.0 sin sustituirlas y no hereda sus datos.

## Lista de pruebas de navegador

| Área | Pruebas |
| --- | --- |
| Navegación | navegar con GPS hasta llegar; salirse recalcula una sola vez y sigue guiando; parar por el camino y compartir la llegada; corte de carretera: propone una ruta que lo esquiva; la ruta a medias se puede retomar, y terminarla la olvida |
| Sin destino | conducir sin destino avisa de radares y muestra el límite; sin destino se puede buscar, volver y elegir ruta |
| Avisos | avisar de un radar móvil y deshacer; dos móviles comparten un aviso por el servidor propio |
| Enlaces | un enlace en plena ruta pregunta si parar o ir; botón atrás y enlaces de otras apps; Navigation API: navigate arranca, en ruta pregunta, y lo inválido se rechaza |
| Mapa y conexión | si la versión semanal del mapa ya no existe, busca la nueva; sin conexión: el mapa visto sigue y la búsqueda lo explica; sin conexión: aviso al perderla y se quita al volver; descargar una zona y borrarla; sin WebGL 2 en la GPU lo explica en vez de quedarse en blanco |
| Pantallas y gestos | tablet de 8" y de 10" en horizontal: el panel lateral se desplaza con el dedo; vertical: se sube la hoja con el dedo y luego se desplaza la lista; nada queda bajo las barras del sistema (móvil con tres botones, móvil horizontal con botones a la derecha, tablet horizontal, coche 1024×600) |
| Rendimiento | el mapa quieto no gasta: sin bucle de animación con la posición puesta; perfiles gráficos: ahorro baja la resolución, quita el 3D y se explica en ajustes |
| Funciones 2.0 | qué ver cerca: lista, ficha con autor de la foto, guía e itinerario; paradas inteligentes: tras horas al volante propone un sitio, explica el motivo y lo añade como parada; paradas inteligentes: frecuencia a medida en una lista que cabe en el móvil; privacidad: exportar mis datos y borrar favoritos con confirmación; todas las categorías por grupos, con las nuevas |
| Otros | guardar casa desde la búsqueda y ruta a pie |

## Lista de pruebas del Android simulado

| Prueba | Niveles de API |
| --- | --- |
| primer arranque, permiso y posición | 24, 26, 29, 30, 31, 33, 35, 36 |
| navegar: voz, notificación, pantalla apagada y terminar | 24, 26, 29, 30, 31, 33, 35, 36 |
| cierre del proceso web: se recarga y ofrece seguir | 26, 30, 31, 33, 35, 36 |
| de conducir sin destino a una ruta, sin cortes | 24, 31, 35 |
| voces, dictado, teclado y llamadas | 24, 29, 35 |
| simular sin permiso de ubicación no rompe nada | 24, 35, 36 |
| posición guardada antigua: se avisa como antigua; Android 11+ pide una nueva al momento | 24, 30, 35 |
| batería y temperatura para los gráficos automáticos | 24, 29, 35 |
| arranque desde un acceso directo y desde un enlace compartido | 24, 30, 35 |
| solo ubicación aproximada: avisa y pide la precisa | 31, 35 |
| satélites y movimiento: sin señal se sabe, y parado en un túnel también | 24, 35 |
| red, ficheros, batería y enlaces `atajo://` | 24, 35 |
| WebView anticuado o ausente: lo explica en pantalla | 24, 35 |
| sin WebView: lo explica en pantalla | 35 |
| sin motor de voz sigue funcionando | 35 |
| denegar el permiso dos veces lleva a los ajustes de la app | 35 |

## Errores que encontraron las pruebas

Estas pruebas no son decorativas: durante la 2.0 detectaron fallos reales, que se corrigieron antes de entregar.

- En tablets de 8" y 10" en horizontal el panel lateral no se desplazaba con el dedo. La prueba falla con la 1.0 y pasa con la 2.0.
- Con el mapa quieto, la 1.0 dibujaba sin parar (120 llamadas de animación en 2 segundos).
- Un error 5xx de Overpass hacía creer a la app que no había conexión.
- El perfil gráfico automático cambiaba de ida y vuelta entre dos perfiles.
- Una comprobación de WebGL 2 creaba un contexto gráfico de más y retrasaba el arranque.
- Un enlace con solo coordenadas esperaba al turno de Nominatim (una petición por segundo) antes de enseñar la ficha. Ahora la ficha sale al momento y la dirección llega después.
- El resumen del itinerario escribía «1.9 h» en lugar de «1,9 h».
- El itinerario pedía ruta hasta un sitio que está en el mismo punto de salida.
- Al revisar las capturas del dossier: la frecuencia de las paradas inteligentes no cabía en un móvil de 393 dp y la última opción quedaba cortada. Ahora es una lista vertical y una prueba de navegador comprueba que cabe.

También se corrigió una prueba del Android simulado que fallaba de vez en cuando (2 de 51 ejecuciones en una pasada): esperaba solo 300 ms a que se cerrara un diálogo con el equipo cargado. Ahora espera a que se cierre, con un límite de 4 s.

## Cómo ejecutarlas

```bash
cd web
npm ci
npm run typecheck
npm test                                   # unitarias
(cd ../server && node --test)              # servidor de avisos

# Navegador y Android simulado: necesitan los datos de prueba (web/test/data/README.md)
export ATAJO_TESTDATA=/ruta/a/los/datos
node build.mjs                             # compila web/dist
node test/e2e/flows.mjs                    # todas; o un filtro: node test/e2e/flows.mjs 'tablet'
bash ../android/build.sh                   # compila las clases Java (y el APK)
bash ../android/simulator/build.sh         # compila el Android simulado
node test/e2e/native.mjs 24,26,29,30,31,33,35,36
```

### Actualización desde 1.0

```bash
git worktree add --detach /tmp/atajo-1.0 v1.0.0
(cd /tmp/atajo-1.0/web && npm ci && node build.mjs)
ATAJO_DIST_1_0=/tmp/atajo-1.0/web/dist node test/e2e/upgrade.mjs
```

### Rendimiento

El banco de medida y sus resultados están en [`rendimiento.md`](rendimiento.md).

## Lo que no cubren

- **Teléfonos físicos, tablets y coches reales.** Ninguna prueba se ha hecho en un dispositivo. El protocolo para hacerlas está en [`protocolo-dispositivos.md`](protocolo-dispositivos.md).
- **Servicios reales.** Las pruebas automáticas usan imitaciones. Los formatos imitados siguen la documentación de cada servicio, pero no se ha comprobado en estas pruebas que respondan hoy igual ni con qué límites.
- **GPS, brújula y acelerómetro reales.** Los túneles y la estima de posición se prueban con datos simulados; los umbrales están sin calibrar con datos de un coche.
- **Smart ETA con viajes reales.** El aprendizaje se prueba con viajes sintéticos.
- **Consumo de batería real** y comportamiento con los ahorradores de batería de cada fabricante.
- **Lectores de pantalla** (TalkBack) y navegación con teclado físico.
- **Órdenes de voz para Smart Stops:** no están implementadas ([`pendiente.md`](pendiente.md)).
- El texto con el coste de la ruta alternativa ante un corte («N min más · +X km») no tiene prueba automática propia; la prueba del corte comprueba que se propone y se aplica la ruta que lo esquiva.

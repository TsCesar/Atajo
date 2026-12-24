# Pruebas de Atajo 2.0

## 2.0.0-RC2 (23/12/2026)

Resultados de la **2.0.0-RC2** (`versionCode` 20002) en la rama `develop/v2.0-rc2`, ejecutados el
23/12/2026 con Node.js 22 y Chromium sobre la compilación final (la misma que va en los APK). Aquí solo
figura lo que se ha ejecutado de verdad. **Simuladas y reales van por separado**: las de navegador y
Android simulado usan datos e imitaciones locales; el banco de búsquedas y la generación de regiones
usan servicios y datos reales; **ninguna se ha hecho en un teléfono físico ni en carretera**.

| Conjunto | Qué ejecuta | Resultado | Tipo |
| --- | --- | --- | --- |
| Tipos | `npx tsc --noEmit` | sin errores | — |
| Unitarias web | `npm test` (`node:test`) | 140 de 140 | simulada |
| Servidor de avisos | `node --test` en `server/` (sin cambios en la RC2) | 9 de 9 | simulada |
| Navegador | `node test/e2e/flows.mjs` | 49 de 49 | simulada |
| Android simulado | `node test/e2e/native.mjs 24,35` (el código Java no cambia desde la RC1, que pasó en 8 niveles de API) | 29 ejecuciones de 17 pruebas (12 en API 24 y 17 en API 35): todas superadas | simulada |
| Actualización 1.0 → RC2 | `upgrade.mjs` con la 1.0 compilada | 4 de 4 | simulada |
| Actualización RC1 → RC2 | `upgrade-rc1.mjs` (nuevo) con los recursos web del APK de la RC1: casa, favorito, reciente, ajustes (también el perfil «Rendimiento», que ahora se llama «Máxima fluidez») y región descargada | 3 de 3 | simulada |
| Banco de búsquedas | 55 búsquedas y 3 categorías con servicios reales desde GitHub Actions, RC1 frente a RC2, seis pasadas | RC2 92,7 % a la primera (RC1 74,5 %), 96,4 % entre los cinco primeros, 3 falsos exactos (en la entrega de la RC2 se dijo 0, por error) (6.ª pasada) ([`busqueda.md`](busqueda-rc2.md)) | **real** |
| Regiones de España | Generación real en GitHub Actions y comprobación del catálogo publicado | 19 mapas, 52 provincias y red principal; 2,54 GB; SHA-256 de cada fichero en el catálogo ([`mapas-sin-conexion.md`](mapas-sin-conexion.md)) | **real** |
| Rendimiento | `measure.mjs` y `idle.mjs`, RC1 y RC2 en la misma sesión | sin diferencias que se puedan afirmar ([`rendimiento.md`](rendimiento-rc2.md)) | simulada |
| APK | `apkcheck.py`, `aapt2 dump badging`, certificados v2 con androguard | correctos (abajo) | — |
| Teléfonos, tablets y carretera | [`protocolo-dispositivos.md`](../protocolo-dispositivos.md), S.1-S.16 | **sin ejecutar** | física |

### Pruebas nuevas de la RC2

| Área | Unitarias | Navegador |
| --- | --- | --- |
| Universal Search | `search.test.ts`: Karting GP de León con datos reales de Overture y con el registro de CartoCiudad, «casa de campo», Photon caído → Nominatim, Albarracín, Alhambra y Mezquita (importancia), «Calle Ancha 1», Guggenheim Bilbao, palabras como «constructor» | búsqueda progresiva, coincidencias en parte, ayuda cuando no hay nada |
| Ámbitos de búsqueda | — | categorías con ámbitos, otro municipio, «Mostrar más» |
| España sin conexión | `pmtiles.test.ts` (lectura por rangos de un PMTiles real pequeño), unión de etapas entre provincias | «comunidad entera en una sola descarga», «comunidad con provincias sin publicar» |
| Perfiles gráficos | tope de píxeles en tablets | menú en tablet horizontal |
| Explore | secciones, ritmo, comida | qué ver cerca e itinerario |
| Voz | `voicecmd.test.ts` (órdenes del encargo, «sí» para terminar) | «pedir por voz en ruta» |
| Navigation API | `avoid` (valores válidos y rechazados, también «constructor») | — |

### Errores que encontraron las pruebas y el banco en la RC2

- **Banco real**: «kart» casaba con «art» y «Karter»; duplicados de una misma dirección; con nombres
  iguales ganaba lo cercano (Alhambra, Albarracín, Torre de Hércules); «constructor» en el nombre de un
  lugar dejaba sin resultados una celda entera del índice abierto (Barcelona). Todo corregido y con
  prueba de regresión.
- **Generación real**: dos descargas de Geofabrik fallaron (Cataluña y Madrid); se corrigió el flujo y
  se completaron.
- **Capturas del dossier**: «En familia» aparecía dos veces; los textos de lista vacía no tenían margen;
  los tamaños se partían en dos líneas. Corregido.
- **Revisión**: «cancela la ruta» por voz terminaba sin confirmar; pmtiles y fflate iban sin aviso de
  licencia. Corregido.

### APK de la RC2

| APK | Paquete | Versión | Firma v2 (SHA-256 del certificado) | SHA-256 del fichero |
| --- | --- | --- | --- | --- |
| `Atajo-2.0.0-RC2.apk` | `app.atajo` | 2.0.0-RC2 (20002), mínimo Android 7.0 (API 24), objetivo 35 | `A5:8A:82:45:59:90:A3:4A:BC:B6:4E:DA:52:E6:DD:F1:28:98:E6:D5:3B:B3:4B:18:0D:54:CB:E1:E0:E2:0F:3B`, la de la 1.0, 2.0.0 y RC1 | `bd8ea83ffbf7239de3b85ea515fad1b817cec9a80b1073a001a35e5a912245be` (1.388.893 bytes) |
| `Atajo-2.0.0-RC2-eval.apk` | `app.atajo.eval` («Atajo Eval») | 2.0.0-RC2 (20002) | `2A:DA:EE:6D:07:18:0D:22:E1:48:AC:0F:AF:A4:CD:36:A9:B8:DC:79:0E:82:9F:F2:F4:59:8D:C4:46:F3:A1:53`, clave de evaluación | `a6c5a0c640b5bb6e8fecf7c4455465e93444397cf08be186cfcd336fd7cca1fc` (1.389.479 bytes) |

Mismos permisos y servicios que la RC1 (el código nativo no cambia). `versionCode` 20002 > 20001:
Android acepta la RC2 como actualización de la RC1, la 2.0.0 y la 1.0. El de evaluación se instala
aparte, no hereda datos y **no es una actualización oficial**.

---

# Pruebas de Atajo 2.0.0-RC1 (histórico)

Resultados de la **2.0.0-RC1** (`versionCode` 20001) en la rama `develop/v2.0`, ejecutados el 22 y 23 de diciembre de 2026 con Node.js 22 y Chromium sobre la compilación final. Aquí solo figura lo que se ha ejecutado de verdad; lo que falta está al final.

## Resumen

| Conjunto | Qué ejecuta | Pruebas | Resultado |
| --- | --- | --- | --- |
| Tipos | `npx tsc --noEmit` (TypeScript) | todo `web/src` | sin errores |
| Unitarias web | `npm test` (`node:test`) | 113 en 16 ficheros | 113 superadas |
| Servidor de avisos | `node --test` en `server/` | 9 | 9 superadas |
| Navegador | `node test/e2e/flows.mjs` (Playwright + Chromium) | 46 ejecuciones de 40 pruebas | 46 superadas (ver nota) |
| Actualización 1.0 → RC1 | `upgrade.mjs` con la 1.0 compilada | 4 pasos | 4 superados |
| Actualización 2.0.0 → RC1 | `upgrade.mjs` con los recursos web del APK 2.0.0 publicado (reconstruidos idénticos desde `79cc7ce`) | 4 pasos | 4 superados |
| Android simulado | `node test/e2e/native.mjs` en 8 niveles de API (24-36) | 17 pruebas, 53 ejecuciones | 53 superadas (ver nota) |
| Contrato con servicios reales | respuesta real de Valhalla guardada (`fixtures/valhalla-osrm-real.json`) | 1 | superada |
| Servicios reales | [`servicios-reales.md`](servicios-reales.md) | 19 servicios | 13 responden con el formato esperado; 1 con límite superado; 4 no comprobables desde el entorno; TomTom sin clave |
| APK | `android/tools/apkcheck.py` y `aapt2 dump badging` | oficial y evaluación | correctos (ver abajo) |
| Teléfonos físicos y carretera | [`protocolo-dispositivos.md`](../protocolo-dispositivos.md) | — | **sin ejecutar** |

**Notas de la ejecución.**
- Navegador: en la pasada completa, 45 de 46 pasaron; «privacidad: exportar mis datos…» falló porque la prueba esperaba una descarga del navegador y, con el puente de Android de pruebas (que ahora tiene `saveFile` para los GPX), la exportación usa el selector de archivos como en el teléfono. Se corrigió **la prueba** (no la app) y se repitió: pasa.
- Android simulado: la primera pasada se cortó tras 33 ejecuciones superadas por un fallo del **arnés** (una petición tardía a una página ya cerrada); se corrigió el arnés y se ejecutaron las pruebas restantes en los 8 niveles: 21 superadas. Total, 53 ejecuciones distintas, todas superadas.
- Actualización desde la 2.0.0: los pasos se llaman «1.0 …» en la salida porque el guion es el mismo; los datos los guarda la interfaz de la 2.0.0.
- Las pruebas unitarias necesitan las dependencias instaladas (`npm ci`): cinco ficheros importan, a través de módulos de la app, la biblioteca de señales de Preact. La de avisos ya no (hallazgo de la auditoría independiente).

Ninguna de estas pruebas sustituye a un teléfono real en un coche. Por eso la RC1 no se publica como estable.

### Pruebas nuevas de la RC1

| Área | Unitarias | Navegador | Android simulado |
| --- | --- | --- | --- |
| Rutas y búsqueda sin conexión | `offline.test.ts` (10: grafo, giros prohibidos, 200 rutas reales de Leipzig sin violar restricciones, buscador, inverso) | sin conexión: busca, calcula y navega; la conexión va y vuelve tres veces | — |
| Descargas de regiones | — | busca zonas, mapa por partes con 4 peticiones, descargar y borrar | descarga reanudable, solo wifi, SHA-256, servir a la página y borrar (API 24 y 35) |
| GPS | voz prudente sin señal | diagnóstico de ubicación | — |
| Paradas inteligentes | ahorro real, categorías nuevas, respuesta de palabra | pausa durante el cálculo, mismo orden de paradas, «Ver detalles» | — |
| Búsqueda y fichas | `facts.test.ts` (conectores, fichas, filtros, horario del Ministerio) | filtros de búsqueda | — |
| Llegada según tus viajes | paradas largas, ajuste dinámico, exactitud, evaluación con viajes **sintéticos** | gráficos e historial | — |
| Qué ver cerca | precio y protección, motivos, horarios, presupuesto, varios días, orden | motivos, selección, orden y guía sin conexión | — |
| Rutas | `gpx.test.ts`, contrato con Valhalla real (acceso restringido) | GPX, reordenar y guardar; peticiones seguidas de la Navigation API | — |
| Free/Premium | derechos y límites, ajustes remotos, facturación sin transacciones | «Tu plan» e interruptor remoto | — |
| Servicios | fecha de la lista de radares | — | — |

## Qué es cada conjunto y qué no demuestra

**Unitarias.** Funciones puras sin red ni interfaz: motor de navegación y desvíos, lectura de Valhalla y DATEX II, calidad de la posición y filtro de saltos, perfiles gráficos, enlaces `atajo://`, registro de funciones, Smart ETA, Smart Stops, Explore, salud de los servicios, validación de avisos compartidos y copias de seguridad.

**Navegador.** La compilación real de la app (`web/dist`) en Chromium sin ventana, con WebGL 2 por software (SwiftShader), pantalla táctil emulada y un puente de Android de prueba. No sale a internet: usa teselas vectoriales, lugares y calles del centro de Madrid guardados en local, un enrutador de prueba que imita las respuestas de Valhalla sobre ese recorte de calles, e imitaciones de cada servicio externo (`web/test/e2e/world.mjs`). Demuestra que la interfaz y la lógica funcionan juntas; no demuestra que los servicios reales respondan hoy igual, ni cómo se comporta el GPS de un teléfono.

**Actualización 1.0 → 2.0.** Atajo 1.0, compilada desde la etiqueta `v1.0.0`, guarda con su propia interfaz una casa, un favorito, tres ajustes y una zona sin conexión. Después se abre la 2.0 en el mismo origen y con el mismo almacenamiento, como ocurre en Android al instalar encima (mismo paquete, misma firma, mismo origen de la WebView). La 2.0 encuentra todo y los ajustes nuevos toman su valor inicial.

**Android simulado.** Las clases Java reales del APK, compiladas contra un `android.jar` convertido en clases que se pueden imitar, con imitaciones de GPS, voz, notificaciones, sensores y WebView (la WebView es Chromium cargando la app real). Se repite con los `android.jar` de los niveles 24, 26, 29, 30, 31, 33, 35 y 36 para recorrer las ramas que dependen de la versión. No demuestra el comportamiento del Android de un fabricante concreto, sus ahorradores de batería ni los diálogos de permisos reales.

**APK.** Lee el manifiesto, la firma v2, el código dex y los recursos de cada APK:

| APK | Paquete | Versión | Firma (SHA-256 del certificado) | SHA-256 del fichero |
| --- | --- | --- | --- | --- |
| `Atajo-2.0.0-RC1.apk` | `app.atajo` | 2.0.0-RC1 (20001), mínimo Android 7.0 (API 24), objetivo 35 | `A5:8A:82:45:59:90:A3:4A:BC:B6:4E:DA:52:E6:DD:F1:28:98:E6:D5:3B:B3:4B:18:0D:54:CB:E1:E0:E2:0F:3B`, la misma que Atajo 1.0 y 2.0.0 | `a9c46bf34d5267808244c0d6448730995cae12012772935bee7b295a61fd2525` (1.358.677 bytes) |
| `Atajo-2.0.0-RC1-eval.apk` | `app.atajo.eval` («Atajo Eval») | 2.0.0-RC1 (20001) | `2A:DA:EE:6D:07:18:0D:22:E1:48:AC:0F:AF:A4:CD:36:A9:B8:DC:79:0E:82:9F:F2:F4:59:8D:C4:46:F3:A1:53`, clave de evaluación | `bc445ce8e784f41440cb8860c511c8a71085d64c32b7be785acebac6e7401bf3` (1.359.256 bytes) |
| `Atajo-2.0.0.apk` (anterior) | `app.atajo` | 2.0.0 (20000) | la oficial | `41142b088e83658dc927241927a80de56f07d892faeffe533976f72ea8853027` |

Los dos APK de la RC1 declaran los permisos de la 2.0.0 más `FOREGROUND_SERVICE_DATA_SYNC` (descargas de regiones), y los servicios `NavService` y `DownloadService`. Firma v2. `versionCode` 20001 > 20000: Android acepta la RC1 como actualización de la 2.0.0 y de la 1.0. El de evaluación se instala junto a las oficiales sin sustituirlas, no hereda sus datos y **no es una actualización oficial**.

**Compilación final.** Tras el último cambio de código (mover la validación de avisos a un módulo propio, sin efecto en el comportamiento) se recompilaron los dos APK y se repitió una selección sobre esa compilación: 7 pruebas de navegador (navegación completa, avisos local y compartido, paradas inteligentes, sin conexión, descargas, «Tu plan») y 6 ejecuciones de Android simulado (primer arranque, red y enlaces, regiones; API 24 y 35). Todas pasaron. Las pasadas completas de arriba se hicieron con la compilación inmediatamente anterior.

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

### Errores que encontraron las pruebas y la revisión en la RC1

- Una consulta de paradas inteligentes empezada antes de desactivarlas podía acabar en una tarjeta; al cambiar la ruta seguían valiendo candidatos con distancias de la ruta anterior; los precios que llegaban tarde se aplicaban igual; y el desvío se calculaba con la parada siempre en primer lugar (al aceptar se insertaba en su sitio). Las pruebas e2e de pausa y de orden lo cubren.
- Navigation API: con dos peticiones seguidas, una geocodificación lenta de la primera abría su destino después de la segunda, y un `plan` podía arrancar por un `navigate` anterior.
- Búsqueda sin conexión sin resultados locales: lista vacía en vez de explicar que no hay red (la prueba antigua «sin conexión: … la búsqueda lo explica» lo detectó).
- En un móvil de 360 px, «Añadir parada» se salía de la tarjeta (revisión de capturas).
- En el banco de pruebas, el panel de filtros quedaba dentro de la hoja de resultados a media altura y sus botones no se podían tocar (prueba e2e de filtros): ahora se pinta encima de todo.
- Comprobación real: Valhalla marca calles de acceso restringido y la lista de radares de la DGT tiene un año (ver servicios reales).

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

El banco de medida y sus resultados están en [`rendimiento.md`](rendimiento-rc2.md).

## Lo que no cubren

- **Teléfonos físicos, tablets y coches reales.** Ninguna prueba se ha hecho en un dispositivo. El protocolo para hacerlas está en [`protocolo-dispositivos.md`](../protocolo-dispositivos.md).
- **Servicios reales.** Las pruebas automáticas usan imitaciones, salvo la de contrato con una respuesta real de Valhalla. La comprobación con peticiones reales está en [`servicios-reales.md`](servicios-reales.md); Photon, Overpass, Ministerio y Nominatim no se pudieron comprobar desde el entorno. Antes decía: los formatos imitados siguen la documentación de cada servicio, pero no se ha comprobado en estas pruebas que respondan hoy igual ni con qué límites.
- **GPS, brújula y acelerómetro reales.** Los túneles y la estima de posición se prueban con datos simulados; los umbrales están sin calibrar con datos de un coche.
- **Smart ETA con viajes reales.** El aprendizaje se prueba con viajes sintéticos.
- **Consumo de batería real** y comportamiento con los ahorradores de batería de cada fabricante.
- **Lectores de pantalla** (TalkBack) y navegación con teclado físico.
- **Respuesta de palabra a Smart Stops:** se prueba la interpretación de las respuestas (unitaria) y que el botón existe; el dictado real de Android no se ejecuta en el banco.
- **Regiones reales de España**: el motor sin conexión se prueba con un recorte real de Leipzig (64.000 nodos, 1.158 giros prohibidos) y la región de prueba de Andorra; ninguna región de España se ha generado aquí.
- El texto con el coste de la ruta alternativa ante un corte («N min más · +X km») no tiene prueba automática propia; la prueba del corte comprueba que se propone y se aplica la ruta que lo esquiva.

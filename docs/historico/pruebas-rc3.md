# Pruebas de Atajo 2.0.0-RC3

Qué se ha ejecutado, con qué resultado y qué no demuestra. Las de versiones anteriores están en
[`historico/pruebas-rc2.md`](pruebas-rc2.md). Los casos obligatorios del encargo, uno a uno, en
[`casos-obligatorios.md`](../casos-obligatorios.md).

**Ninguna de estas pruebas es física.** Nadie ha usado la RC3 en un teléfono, un coche ni un camión: eso es el
[protocolo físico](../protocolo-dispositivos.md), que está **sin ejecutar**. Por eso es una candidata y no una versión estable.

## 1. Resumen

Compilación final: `versionCode` 20003, 25 de diciembre de 2026, rama `develop/v2.0-rc3`, Node.js 22 y Chromium.

| Conjunto | Qué ejecuta | Resultado | Con qué datos |
| --- | --- | --- | --- |
| Tipos | `npx tsc --noEmit` | Sin errores | — |
| Unitarias | `npm test` | 279 de 279 | De prueba, con muestras reales de cada fuente |
| Servidor de avisos | `node --test` en `server/` | 11 de 11 | De prueba |
| Generación de datos | `python3 -m unittest` en `tools/atlas/` | 8 de 8 | De prueba |
| Navegador | `flows.mjs`: la app compilada, con toques reales | 58 de 58 recorridos | Simulados |
| Navegador, sin WebGL 2 | Los mismos recorridos con el motor de mapa anterior | 58 de 58 recorridos | Simulados |
| Android simulado | `native.mjs`: las clases Java del APK en Android 7 y 15 | 33 de 33 | Simulados |
| Actualizar sin perder nada | Desde la 1.0, la RC1 y la RC2 | 12 de 12 comprobaciones | Guardados por cada versión de verdad |
| **App contra los servicios de verdad** | [`red.mjs`](../../web/test/harness/red.mjs): la app compilada en GitHub Actions, sin nada simulado salvo el teléfono | 13 de 13 recorridos, con Overpass, el tiempo y dos servicios de precios sin contestar a esa máquina | **Reales** |
| **Banco del buscador** | 500 búsquedas, RC2 y RC3 a la vez | [`busqueda.md`](busqueda-rc3.md) | **Reales** |
| **Casos obligatorios** | [`casos.ts`](../../tools/informes/casos.ts) con los ficheros publicados | 130 de 130 | **Reales** |
| **Cobertura de lugares** | 15 registros oficiales de cuatro países y la lista del Patrimonio Mundial | [`informe-live-places.md`](informe-live-places-rc3.md) | **Reales** |
| **Todos los países publicados** | [`mundo.ts`](../../tools/informes/mundo.ts): el código de la app en las ciudades más conocidas de cada país y en sus islas | 87 países, 173 ciudades y 67 islas. En todas las ciudades hay guía y los siete tipos de sitio probados; el primer sitio de la guía sale el primero al buscarlo en 171 de 173 | **Reales** |
| **Rutas de camión** | Diez rutas del servidor de Valhalla contra las restricciones publicadas | [`camiones-tecnico.md`](../camiones-tecnico.md) | **Reales** |
| **Tráfico de cada autoridad** | Sondas con la respuesta del momento | [`integraciones.md`](../integraciones.md) | **Reales** |
| Rendimiento | RC1, RC2 y RC3 alternadas en la misma máquina | [`rendimiento.md`](rendimiento-rc3.md) | Simulados |
| GPS | 20 viajes simulados con pérdidas de señal, RC2 y RC3 | RC2: 6 recálculos equivocados. RC3: ninguno | Simulados |
| APK | Paquete, versión, permisos, firma y código | Correcto en los dos | — |
| Teléfonos, tablets, coche y camión | [Protocolo](../protocolo-dispositivos.md) | **Sin ejecutar** | Físicas |

## 2. Qué demuestra cada una y qué no

**Unitarias.** Las piezas que deciden, sin pantalla ni red: nombres y poblaciones, fusión de fuentes, cierres y traslados,
horarios y festivos, itinerarios y presupuesto, restricciones de camión, jornadas, GPS, avisos y enlaces. No dicen nada de cómo
se ve ni de un aparato concreto.

**Navegador.** La app de verdad, la misma que va dentro del APK, en Chromium sin pantalla y con el dibujo por programa. Los
servicios están imitados y **con sus límites reales**: la matriz de tiempos, por ejemplo, rechaza más de cien parejas igual que
el servidor público. Comprueban recorridos enteros, seis tamaños de pantalla, barras del sistema y pérdida de conexión. No
demuestran la fluidez de un teléfono.

**Sin WebGL 2.** Los mismos recorridos con MapLibre 5. No sustituye a una tableta antigua de verdad.

**Android simulado.** El código Java del APK sobre un Android imitado (GPS, voz, notificaciones, descargas, WebView). No prueba
los ahorradores de batería de cada marca ni un GPS real.

**App contra los servicios de verdad.** La única que junta la app terminada con internet. Enseña lo que ninguna otra: qué pasa
cuando un servicio tarda, limita o cambia. Se ejecuta en un centro de datos, no en una red móvil.

**Casos con datos publicados.** Lo mismo que descarga quien usa la app: búsqueda, municipios, rutas entre países, camiones e
itinerarios.

## 3. Lo que han encontrado

Las pruebas con datos y servicios reales han encontrado casi todos los errores importantes. Los simulados pasaban:

| Error | Quién lo encontró | Qué pasaba | Arreglo |
| --- | --- | --- | --- |
| **Los tiempos entre visitas salían siempre aproximados** | App contra los servicios de verdad | El servidor público de rutas admite cien parejas por consulta (diez sitios) y se le pedían 29 sitios. Contestaba que no y el viaje usaba distancias en línea recta | Otro servicio público que admite muchos más y, si falla, por bloques de diez. La prueba simulada ahora tiene el mismo límite y exige tiempos reales |
| **Media Escandinavia era Rusia** | Repaso de los límites de cada país | El contorno de Rusia que llega al antimeridiano daba la vuelta al mundo: en Tromsø, Kiruna o el norte de Alaska la app buscaba en un país sin datos; en Cairns, en Fiyi | Los contornos se cuentan bien. Islas pequeñas, Ceuta y Melilla, que no estaban, también tienen país |
| **Buscar «Μυκήνες» o «東大寺» no daba nada** | Revisión de treinta destinos | Al comparar nombres se tiraba lo que no fuera de la «a» a la «z», y dos sitios vecinos con el nombre en griego se fundían en uno | Cada alfabeto se compara como toca, y los 87 países se han rehecho |
| **«Wall Street» era un edificio de apartamentos** | Repaso de 87 países | Un negocio con el nombre del sitio cerca se quedaba con su artículo de Wikipedia, y con él, la fama: «Siracusa» era un club de piragüismo | El artículo exige el mismo nombre; 1.806 sueltos en el Reino Unido, 286 en España |
| **La Torre Eiffel, sin foto** | Repaso de 87 países | En los datos, su foto era una dirección web, y la app espera el nombre del fichero | Se saca de la dirección; si es de otra web, manda la de Wikidata |
| Direcciones de Grecia o Túnez que no se pueden leer | Repaso de 87 países | El municipio llevaba solo el nombre del cartel, y en Portugal, «Municipio de Sintra» | El de su población principal, de los propios datos |
| Bolonia, Nantes o Ámsterdam, desconocidas | Revisión del nomenclátor | La lista de poblaciones salía de una clase de Wikidata en la que no están | 7.821 poblaciones más, y el punto de 5.848 en su centro de verdad |
| **Siete segundos por búsqueda** | Banco de 500 búsquedas | Con Photon caído se esperaba a que caducara su petición, y la app podía creerse sin cobertura | Se le esperan 2,5 s y descansa si falla |
| El Rijksmuseum, detrás de cualquier patio de Ámsterdam | Informe de turismo | Siete países no sabían qué es lo conocido: su consulta a Wikidata había fallado | Se completan con lo más conocido del mundo, por su posición |
| The Body Shop entre las farmacias; en Ceuta, la primera, el Colegio Oficial de Aparejadores | App contra los servicios de verdad | «Pharmacy» en los datos abiertos también es droguería, óptica o clínica, y un registro clasifica los colegios profesionales por el oficio de sus miembros | Lo decide además el nombre, en el idioma de cada país |
| Huecos en el mapa al cambiar la versión semanal | Navegador sin WebGL 2 | De las teselas que fallaban a la vez, solo la primera se volvía a pedir | Todas esperan la misma respuesta |
| Sitios abiertos en Navidad | App contra los servicios de verdad, el 24/12 | Un horario que no habla de festivos daba «Abierto» el 25 | En una fiesta nacional no se da nada por abierto, y la ficha lo dice |
| Negocios cerrados con fiabilidad alta | Revisión de los paquetes | «Bar X (cerrado)» o «Burton - CLOSED» salían como abiertos: nadie leía el propio nombre | Se entiende en más de veinte idiomas, sin confundir una *ferme* francesa ni la Cerrada de los Valles |
| El mismo negocio dos veces | Revisión de los paquetes | Cada fuente pone el punto con su callejero, a 200 o 500 m | Se unen por nombre y portal, o nombre, teléfono y calle: 38.900 en España |
| Alicante en su comarca, Berlín reducido a un barrio | Contornos reales de 87 países | «Todo el municipio» buscaba en otro sitio | Reglas nuevas, comprobadas con 9.147 poblaciones |
| Ocho de diez rutas de camión, «no aptas» | Rutas reales | La comprobación contaba las señales de los carriles de al lado | Solo cierra el paso lo de la propia vía |
| Residencias entre los talleres | Revisión de los paquetes | 3.300 fichas mal clasificadas en origen | Las clases críticas exigen que lo diga también el nombre |
| No poder publicar Canadá | Generación real | Una zona pasaba de 2 GB | Las regiones enormes se parten por superficie |

## 4. Lista de recorridos

**Navegador** (los mismos con los dos motores de mapa):

- Navegar con GPS hasta llegar
- Salirse recalcula una sola vez y sigue guiando
- Parar por el camino y compartir la llegada
- Corte de carretera: propone una ruta que lo esquiva
- Conducir sin destino avisa de radares y muestra el límite
- Sin destino se puede buscar, volver y elegir ruta
- Un enlace en plena ruta pregunta si parar o ir
- Avisar de un radar móvil y deshacer
- Dos móviles comparten un aviso por el servidor propio
- Si la versión semanal del mapa ya no existe, busca la nueva
- Sin conexión: el mapa visto sigue y la búsqueda lo explica
- Botón atrás y enlaces de otras apps
- Guardar casa desde la búsqueda y ruta a pie
- La ruta a medias se puede retomar, y terminarla la olvida
- Tablet 8" horizontal: el panel lateral se desplaza con el dedo
- Tablet 10" horizontal: el panel lateral se desplaza con el dedo
- Vertical: se sube la hoja con el dedo y luego se desplaza la lista
- Nada queda bajo las barras del sistema: móvil, tres botones
- Nada queda bajo las barras del sistema: móvil horizontal, botones a la derecha
- Nada queda bajo las barras del sistema: tablet horizontal, barra abajo
- Nada queda bajo las barras del sistema: coche 1024×600
- El mapa quieto no gasta: sin bucle de animación con la posición puesta
- Perfiles gráficos: ahorro baja la resolución, quita el 3D y se explica en ajustes
- Qué ver cerca: el mismo botón en el inicio y en el menú; carruseles, ficha con autor de la foto y guía por voz
- Navigation API: navigate arranca, en ruta pregunta, y lo inválido se rechaza
- Navigation API: peticiones seguidas, gana la última; un plan no arranca solo; add-stop sin ruta enseña el sitio
- Rutas: abrir un GPX, reordenar y ordenar paradas y guardar como GPX
- Sin conexión: aviso al perderla y se quita al volver
- Privacidad: copia con todo lo tuyo, se restaura en otro teléfono y se borra con confirmación
- Todas las categorías por grupos, con las nuevas
- Paradas inteligentes: tras horas al volante propone un sitio y lo añade como parada
- Paradas inteligentes: contestar sin tocar la pantalla, solo si se ha activado
- Paradas inteligentes: frecuencia a medida en una lista que cabe en el móvil
- Paradas inteligentes: pausarlas mientras se calcula el desvío no deja ninguna tarjeta
- Paradas inteligentes: el desvío se calcula con el mismo orden de paradas que al aceptarla
- Paradas inteligentes: «Ver detalles» enseña lo que se sabe y permite añadirla
- Diagnóstico de ubicación: proveedor, satélites y la red aparte del GPS
- Filtros de búsqueda: precio máximo y abierto ahora; lo que no se sabe no pasa
- Llegada según tus viajes: gráficos por vía y hora, viaje a viaje y borrar uno
- Qué ver: elegir sitios, itinerario por días con horas y presupuesto, y guía guardada para usarla sin conexión
- Tu plan: todo incluido y sin precios; un ajuste remoto apaga una función en el arranque siguiente
- Sin WebGL 2: arranca con el motor de mapa anterior, dibuja, busca y navega
- Sin ningún WebGL: lo explica en vez de quedarse en blanco
- Sin conexión: busca, calcula la ruta y navega con la región descargada
- Se va y vuelve la conexión tres veces en plena ruta: sigue guiando, recalcula sin red y se pone al día
- Mapas del mundo: un país entero es una sola descarga, con pausa, reanudación y borrado
- Mapas del mundo: una región con sus provincias, y varios países a la vez
- Mapas del mundo: lo que no está publicado se dice, y sin conexión se ve la última lista
- Mapa por partes: respeta 4 peticiones a la vez y descarga la parte elegida
- Descargar una zona del mapa y borrarla
- Pedir por voz en ruta: busca en la ruta y terminar la ruta pide un sí
- Lugares publicados: todo el municipio, sin cerrados, lo dudoso aparte y «Buscar aquí»
- Sitio nuevo y sugerir un cambio: se aplica en este móvil al momento y se puede retirar
- «Mezquita de Córdoba»: la de Córdoba primero, y el bar de Madrid nunca como exacto
- Camión: ruta propia; la que pasa por un puente bajo sale como no apta, detrás, y no se puede empezar
- Camión: si la única ruta pasa por el puente, se pide otra que lo evite
- Camión: si no hay ruta válida lo dice y no ofrece la de coche
- Ajustes: trece apartados, cada uno abre lo suyo, y volver no se pierde

**Android simulado** (API 24 es Android 7; API 35, Android 15):

- API 24  primer arranque, permiso y posición
- API 35  primer arranque, permiso y posición
- API 35  denegar el permiso dos veces lleva a los ajustes de la app
- API 24  navegar: voz, notificación, pantalla apagada y terminar
- API 35  navegar: voz, notificación, pantalla apagada y terminar
- API 24  de conducir sin destino a una ruta, sin cortes
- API 35  de conducir sin destino a una ruta, sin cortes
- API 35  solo ubicación aproximada: avisa y pide la precisa
- API 24  WebView anticuado o ausente: lo explica en pantalla
- API 35  WebView anticuado o ausente: lo explica en pantalla
- API 35  sin WebView: lo explica en pantalla
- API 24  satélites y movimiento: sin señal se sabe, y parado en un túnel también
- API 35  satélites y movimiento: sin señal se sabe, y parado en un túnel también
- API 24  posición guardada antigua: se avisa como antigua; Android 11+ pide una nueva al momento
- API 35  posición guardada antigua: se avisa como antigua; Android 11+ pide una nueva al momento
- API 24  red, ficheros, batería y enlaces atajo://
- API 35  red, ficheros, batería y enlaces atajo://
- API 24  batería y temperatura para los gráficos automáticos
- API 35  batería y temperatura para los gráficos automáticos
- API 24  simular sin permiso de ubicación no rompe nada
- API 35  simular sin permiso de ubicación no rompe nada
- API 24  arranque desde un acceso directo y desde un enlace compartido
- API 35  arranque desde un acceso directo y desde un enlace compartido
- API 24  botón de voz del manos libres: abre el dictado, con la app cerrada y con ella delante
- API 35  botón de voz del manos libres: abre el dictado, con la app cerrada y con ella delante
- API 35  cierre del proceso web: se recarga y ofrece seguir
- API 24  voces, dictado, teclado y llamadas
- API 35  voces, dictado, teclado y llamadas
- API 24  regiones: descarga reanudable, solo con wifi, comprobación SHA-256, servir a la página y borrar
- API 35  regiones: descarga reanudable, solo con wifi, comprobación SHA-256, servir a la página y borrar
- API 24  mapas del mundo: una zona por tramos de un solo fichero, con pausa y sin volver a bajar lo que no cambia
- API 35  mapas del mundo: una zona por tramos de un solo fichero, con pausa y sin volver a bajar lo que no cambia
- API 35  sin motor de voz sigue funcionando

**Actualizaciones**:

- 1.0 guarda casa, favorito, ajustes y una zona sin conexión
- 2.0 arranca con los datos de la 1.0
- 2.0 respeta los ajustes de la 1.0 y añade los nuevos con su valor inicial
- 2.0 conserva la zona sin conexión descargada con la 1.0
- RC1 guarda casa, favorito, reciente y ajustes
- La versión nueva arranca con todo lo de la RC1
- La versión nueva enseña el perfil gráfico elegido y conserva la región descargada
- RC2: se usa la app y deja sus datos
- RC3: arranca con casa, favorito, recientes y ajustes
- RC3: lo aprendido de Smart ETA sigue valiendo
- RC3: la región descargada en la RC2 sigue instalada
- RC3: los sitios elegidos y la guía de la RC2 se abren sin conexión

## 5. APK

| | Oficial | Evaluación |
| --- | --- | --- |
| Fichero | `Atajo-2.0.0-RC3.apk` | `Atajo-2.0.0-RC3-eval.apk` |
| Identificador y nombre | `app.atajo`, «Atajo» | `app.atajo.eval`, «Atajo Eval» |
| Versión | 2.0.0-RC3 (`versionCode` 20003); la RC2 era 20002 | La misma |
| Android | Mínimo 7.0 (API 24), objetivo 15 (API 35) | Igual |
| Tamaño | 3,1 MB | 3,1 MB |
| Firma v2, SHA-256 del certificado | `A5:8A:82:45:59:90:A3:4A:BC:B6:4E:DA:52:E6:DD:F1:28:98:E6:D5:3B:B3:4B:18:0D:54:CB:E1:E0:E2:0F:3B`, el de la 1.0 | `2A:DA:EE:6D:07:18:0D:22:E1:48:AC:0F:AF:A4:CD:36:A9:B8:DC:79:0E:82:9F:F2:F4:59:8D:C4:46:F3:A1:53` |
| SHA-256 del fichero | `b8400b6d9d9fb84793f97dd333afcfa8fa586c689b95559194c16e94041e05ca` | `3f07c5cd0147c797a2295e76c9d7f64c592dcd64241c5fe64bb773d7bfacc984` |
| Permisos | Ubicación, notificaciones, servicio en primer plano (ubicación y descargas), internet, estado de la red, vibrar y mantener la pantalla despierta | Los mismos |

Los dos llevan el mismo código, el de los recorridos de arriba. Dentro no hay claves de firma, contraseñas ni credenciales de ningún servicio.

## 6. Actualización desde la 1.0

Cada versión anterior, compilada de verdad, guarda con su propia interfaz casa, favoritos, ajustes, mapas o viajes. Después se
abre la RC3 sobre ese mismo almacenamiento, como al actualizar en el teléfono, y se comprueba que todo sigue ahí:

```bash
cd web
ATAJO_DIST_1_0=<www de la 1.0> node test/e2e/upgrade.mjs
ATAJO_DIST_RC1=<www de la RC1> node test/e2e/upgrade-rc1.mjs
ATAJO_DIST_RC2=<www de la RC2> node test/e2e/upgrade-rc2.mjs
```

El `www` de cada una se saca de su rama o de su APK (`assets/www`). Lo que esta prueba no cubre es la instalación en sí: la
firma y el `versionCode` se comprueban aparte, sobre los APK.

## 7. Repetirlas

```bash
cd web && npm ci && npx tsc --noEmit -p . && npm test
npm run build && node test/e2e/flows.mjs              # MOTOR=gl1 para el motor anterior
bash ../android/simulator/build.sh && node test/e2e/native.mjs 24,35
cd ../server && node --test server.test.mjs
```

Los recorridos necesitan los datos de prueba de [`web/test/data/`](../../web/test/data/README.md). La app contra los servicios de
verdad se lanza con `node test/harness/red.mjs <carpeta>` desde una máquina con salida a internet.

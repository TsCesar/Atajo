# Pruebas de Atajo 2.0.0-RC3

Qué se ha ejecutado, con qué resultado y qué no demuestra. Las de versiones anteriores están en
[`historico/pruebas-rc2.md`](historico/pruebas-rc2.md). Los casos obligatorios del encargo, uno a uno, en
[`casos-obligatorios.md`](casos-obligatorios.md).

**Ninguna de estas pruebas es física.** Nadie ha usado la RC3 en un teléfono, un coche ni un camión: eso es el
[protocolo físico](protocolo-dispositivos.md), que está **sin ejecutar**. Por eso es una candidata y no una versión estable.

## 1. Resumen

Compilación final: `versionCode` 20003, ⟦P_FECHA⟧, rama `develop/v2.0-rc3`, Node.js 22 y Chromium.

| Conjunto | Qué ejecuta | Resultado | Con qué datos |
| --- | --- | --- | --- |
| Tipos | `npx tsc --noEmit` | ⟦P_TSC⟧ | — |
| Unitarias | `npm test` | ⟦P_UNIT⟧ | De prueba, con muestras reales de cada fuente |
| Servidor de avisos | `node --test` en `server/` | ⟦P_SERVER⟧ | De prueba |
| Generación de datos | `python3 -m unittest` en `tools/atlas/` | ⟦P_PY⟧ | De prueba |
| Navegador | `flows.mjs`: la app compilada, con toques reales | ⟦P_E2E⟧ | Simulados |
| Navegador, sin WebGL 2 | Los mismos recorridos con el motor de mapa anterior | ⟦P_E2E1⟧ | Simulados |
| Android simulado | `native.mjs`: las clases Java del APK en Android 7 y 15 | ⟦P_NAT⟧ | Simulados |
| Actualizar sin perder nada | Desde la 1.0, la RC1 y la RC2 | ⟦P_UP⟧ | Guardados por cada versión de verdad |
| **App contra los servicios de verdad** | [`red.mjs`](../web/test/harness/red.mjs): la app compilada en GitHub Actions, sin nada simulado salvo el teléfono | ⟦P_RED⟧ | **Reales** |
| **Banco del buscador** | 500 búsquedas, RC2 y RC3 a la vez | [`busqueda.md`](busqueda.md) | **Reales** |
| **Casos obligatorios** | [`casos.ts`](../tools/informes/casos.ts) con los ficheros publicados | ⟦P_CASOS⟧ | **Reales** |
| **Cobertura de lugares** | 15 registros oficiales de cuatro países y la lista del Patrimonio Mundial | [`informe-live-places.md`](informe-live-places.md) | **Reales** |
| **Todos los países publicados** | [`mundo.ts`](../tools/informes/mundo.ts): el código de la app en las ciudades más conocidas de cada país y en sus islas | ⟦P_MUNDO⟧ | **Reales** |
| **Rutas de camión** | Diez rutas del servidor de Valhalla contra las restricciones publicadas | [`camiones-tecnico.md`](camiones-tecnico.md) | **Reales** |
| **Tráfico de cada autoridad** | Sondas con la respuesta del momento | [`integraciones.md`](integraciones.md) | **Reales** |
| Rendimiento | RC1, RC2 y RC3 alternadas en la misma máquina | [`rendimiento.md`](rendimiento.md) | Simulados |
| GPS | 20 viajes simulados con pérdidas de señal, RC2 y RC3 | RC2: 6 recálculos equivocados. RC3: ninguno | Simulados |
| APK | Paquete, versión, permisos, firma y código | ⟦P_APK⟧ | — |
| Teléfonos, tablets, coche y camión | [Protocolo](protocolo-dispositivos.md) | **Sin ejecutar** | Físicas |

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

⟦P_LISTA⟧

## 5. APK

⟦P_APKS⟧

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

Los recorridos necesitan los datos de prueba de [`web/test/data/`](../web/test/data/README.md). La app contra los servicios de
verdad se lanza con `node test/harness/red.mjs <carpeta>` desde una máquina con salida a internet.

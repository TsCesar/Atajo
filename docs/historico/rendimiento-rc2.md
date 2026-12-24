# Rendimiento de Atajo 2.0 (RC2)

La sección de la RC2 va primero; el resto del documento es la medición de la RC1 (22 de diciembre de 2026), que se conserva como referencia.

## RC2: RC1 y RC2 en la misma sesión

Medidas del 23 de diciembre de 2026, una compilación detrás de otra en la misma máquina, perfil por defecto (Automático), **una ejecución por versión y dispositivo**, sin GPU (el dibujo del mapa lo hace la CPU). La RC1 es la entregada (los recursos web de su APK). Datos: [`rendimiento/rc2/`](rendimiento/rc2/).

| Móvil (393×830, densidad 2,75) | RC1 | RC2 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 605 | 385 |
| Mapa asentado (ms) | 3.338 | 3.014 |
| Datos al arrancar (KB) | 1.008 | 828 |
| Imágenes por segundo con gestos | 30,3 | 29,8 |
| Imagen p95 con gestos (ms) | 83,3 | 83,3 |
| CPU de Chrome en los gestos (s) | 15,9 | 16,8 |
| Imágenes por segundo navegando | 12,9 | 13,2 |
| Memoria viva tras recoger la basura (MB) | 11,0 | 11,1 |

| Tablet (1280×800, densidad 1,5) | RC1 | RC2 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 352 | 416 |
| Mapa asentado (ms) | 5.003 | 4.362 |
| Imágenes por segundo con gestos | 11,6 | 11,9 |
| Imagen p95 con gestos (ms) | 183,4 | 183,4 |
| Imágenes por segundo navegando | 4,2 | 4,4 |
| Memoria viva tras recoger la basura (MB) | 16,7 | 16,8 |

| Mapa quieto, sin freno de CPU ([`idle.mjs`](../web/test/perf/idle.mjs), mediana de 3) | RC1 | RC2 |
| --- | ---: | ---: |
| CPU de todo Chrome (% de un núcleo) | 0,3 | 0,2 |
| Página en blanco de referencia | 0,2 | 0,1 |

**Cómo leerlo.** No hay ninguna diferencia que se pueda afirmar entre la RC1 y la RC2: con una ejecución, todas están dentro de la variación del banco. Las cifras absolutas de hoy son mucho mejores que las del día anterior para las dos versiones (el mismo banco dio 11,4 imágenes por segundo a la RC1 en el móvil y hoy 30,3), lo que confirma que la máquina compartida varía mucho de un día a otro: solo valen las comparaciones de la misma sesión. Lo que sí se mantiene: con el mapa quieto el mapa no se redibuja (0 dibujos en las dos) y la memoria viva no crece. La columna de CPU en reposo que calcula `measure.mjs` (85-87 %) no se usa: se mide con el freno de CPU puesto, que gasta casi un núcleo por sí solo; la buena es la de `idle.mjs`.

**Los cambios de la RC2 para tablets no se activan en este banco.** El navegador del banco dice tener 8 GB de memoria y densidad 1,5, y la regla nueva solo actúa con más de 2,6 millones de píxeles físicos y 4 GB o menos (o memoria desconocida). Por eso esta tabla no puede demostrar la mejora en tablets y no se anuncia ninguna: hay que medirla en una tablet real (protocolo S.10).

### Qué cambia la RC2 en tablets

- **Presupuesto de píxeles por perfil** ([`quality.ts`](../web/src/map/quality.ts)): Alta 7, Equilibrado 4, Máxima fluidez 2,4 y Ahorro 2 millones de píxeles como máximo. La densidad de dibujo del mapa baja hasta caber en el presupuesto, nunca por debajo de 1. En un móvil normal no cambia nada (393×830 a densidad 2 son 1,3 millones).
- **Automático en tablets grandes con poca memoria** elige «Máxima fluidez» (antes «Rendimiento») desde el arranque, sin esperar a medir tirones.
- **Menú inferior en horizontal**: el panel lateral mide `min(440px, 42vw)` y las filas de accesos rápidos bajan de línea en lugar de desplazarse; en la RC1 el tercer botón quedaba cortado. Comprobado con capturas a 1280×800 (dossier, página de diseño).

Píxeles que dibuja el mapa en dos pantallas típicas. Es un **cálculo** con la fórmula de `qualityFor`, no una medida de fluidez:

| Pantalla | Equilibrado RC1 | Equilibrado RC2 | Rendimiento RC1 | Máxima fluidez RC2 |
| --- | ---: | ---: | ---: | ---: |
| Tablet 10" (1280×800 a densidad 2) | 4,1 M | 4,0 M | 2,3 M | 2,3 M |
| Tablet 12" (1920×1200 a densidad 1,5) | 5,2 M | 4,0 M | 5,2 M | 2,4 M |

El efecto real sobre las imágenes por segundo depende de la GPU de cada tablet y está sin medir.

## RC1: medidas del 22 de diciembre de 2026

Medidas del 22 de diciembre de 2026 en un banco de pruebas reproducible, sin teléfono. Todas las cifras salen de los ficheros de [`docs/rendimiento/`](rendimiento/); no hay porcentajes estimados. Lo que no se ha podido medir está al final.

## Resumen

- **Con el mapa quieto**, la 1.0 gastaba un 8,4 % de un núcleo de CPU sin hacer nada: su bucle de animación dibujaba sin parar. La 2.0 gasta un 0 %, lo mismo que una página en blanco en el mismo navegador (0,1–0,2 %). Es la mejora que más se notará en la batería, porque un navegador pasa la mayor parte del tiempo con el mapa quieto.
- **Moviendo el mapa en el móvil**, con el perfil Equilibrado, la imagen más lenta de cada 20 (p95) pasa de 483 a 300 ms y Chrome usa 60,4 s de CPU en lugar de 87,2 s para los mismos gestos. El motivo principal: Equilibrado limita la densidad de dibujo a 2 en un teléfono de densidad 2,75, que es casi la mitad de píxeles.
- **Navegando en el móvil**, el mapa pasa de 2,6 a 3,5 imágenes por segundo en el banco, y la imagen p95 de 467 a 383 ms.
- **Arranque**: sin diferencia que se pueda afirmar. La mediana es 850 ms en la 1.0 y 902 ms en la 2.0, y las tres ejecuciones de la 2.0 van de 711 a 1.654 ms.
- **Tablet**: las cifras no comparan lo mismo. En la 2.0 la tablet horizontal usa el panel lateral y el mapa ocupa más pantalla, con 206 llamadas de dibujo por imagen frente a 141. Las imágenes por segundo son parecidas (3,2 frente a 3,3) y navegando algo peores (1,7 frente a 1,5).

## 1.0, 2.0.0 y RC1 en la misma sesión

Las tres compilaciones medidas seguidas en la misma máquina el 22-23 de diciembre de 2026, con el perfil por defecto (Automático) y **una ejecución por versión y dispositivo** (el banco tarda varios minutos por ejecución). La 2.0.0 es exactamente la entregada (los recursos web del APK). Datos: [`rendimiento/rc1/`](rendimiento/rc1/).

| Móvil (393×830, densidad 2,75) | 1.0 | 2.0.0 | RC1 |
| --- | ---: | ---: | ---: |
| Interfaz visible (ms) | 1.669 | 1.257 | 1.154 |
| Mapa asentado (ms) | 12.481 | 9.451 | 10.606 |
| Imágenes por segundo con gestos | 5,0 | 13,3 | 11,4 |
| Imagen p95 con gestos (ms) | 450 | 200 | 233 |
| CPU de Chrome en los gestos (s) | 75,1 | 31,4 | 35,0 |
| Imágenes por segundo navegando | 2,5 | 3,8 | 4,2 |
| Imagen p95 navegando (ms) | 500 | 383 | 333 |
| Memoria viva tras recoger la basura (MB) | 13,1 | 10,9 | 11,0 |
| Datos al arrancar (KB) | 1.011 | 985 | 985 |

| Tablet (1280×800, densidad 1,5) | 1.0 | 2.0.0 | RC1 |
| --- | ---: | ---: | ---: |
| Interfaz visible (ms) | 764 | 1.055 | 1.017 |
| Imágenes por segundo con gestos | 3,5 | 5,2 | 4,7 |
| Imagen p95 con gestos (ms) | 550 | 500 | 500 |
| CPU de Chrome en los gestos (s) | 100,3 | 71,3 | 83,0 |
| Imágenes por segundo navegando | 1,6 | 1,5 | 1,5 |
| Memoria usada al acabar (MB) | 17,6 | 37,5 | 18,2 |
| Memoria viva tras recoger la basura (MB) | 16,2 | 15,5 | 16,9 |

| Mapa quieto con la posición puesta, sin freno de CPU | 1.0 | 2.0.0 | RC1 |
| --- | ---: | ---: | ---: |
| CPU de todo Chrome (% de un núcleo, mediana de 3) | 8,4 | 0 | 0,3 |
| Página en blanco de referencia | 0,2 | 0,1 | 0,2 |

**Cómo leerlo.** Entre la 2.0.0 y la RC1 no hay diferencias que se puedan afirmar: van en los dos sentidos y son menores que la variación del banco (la misma 2.0.0 medida el día anterior dio 6,8 imágenes por segundo con gestos en el móvil, y hoy 13,3). Con una sola ejecución no se puede concluir más. Lo que sí se mantiene en todas las medidas: la 1.0 gasta CPU con el mapa quieto y la 2.x no; y la memoria viva no ha crecido. La «memoria usada al acabar» de la tablet (37,5 MB en la 2.0.0 y 18,2 MB en la RC1, mismo comportamiento) confirma que esa cifra depende de cuándo pasa el recolector.

**Rutas y búsqueda sin conexión** (motor en el teléfono, medido en Node.js en el entorno de desarrollo, no en un móvil): 200 rutas aleatorias sobre el recorte real de Leipzig (64.172 nodos, 170.911 tramos) en unos 67 ms de media y 341 ms la más lenta; abrir el grafo, 1,4 ms; ruta completa con alternativa, 155-170 ms. Las peticiones online dependen de la red y no se han medido.

## RC1: la memoria de la tablet, explicada

La 2.0.0 se entregó con una cifra preocupante: en la tablet, la memoria JS tras los gestos subía de 20,9 MB (1.0) a 39,3 MB. Para la RC1 se midió de otra forma: además de la memoria usada en ese momento, la **memoria viva** después de forzar la recolección de basura (`heap_live_mb`, nueva en `measure.mjs`), y una sonda aparte sin freno de CPU ([`web/test/perf/memory.mjs`](../web/test/perf/memory.mjs)) que repite gestos en la tablet (1280×800, densidad 1,5) y mide ambas cosas.

| Sonda de memoria en tablet (MB, dos tandas de gestos) | 1.0 | 2.0 |
| --- | ---: | ---: |
| Memoria usada al acabar los gestos | 40,6 y 27,3 | 26,2 y 22,1 |
| Memoria viva tras recoger la basura | 17,7 y 16,2 | 14,2 y 14,7 |

Con el mismo código (perfil Ahorro), la memoria «usada» varió entre 17,8 y 50,9 MB de una tanda a otra, mientras la viva se quedó entre 14,4 y 16,6 MB. **Conclusión: los 39,3 MB eran basura pendiente de recoger en el momento de medir, no memoria retenida; la memoria viva de la 2.0 es igual o menor que la de la 1.0.** El dato «Memoria JS tras los gestos» de las tablas de abajo depende de cuándo pase el recolector y no sirve para comparar versiones; se mantiene solo por continuidad. Se limitó la caché de teselas del perfil Ahorro a 60 en tablets y móviles modestos, sin una mejora medible en este banco (no se anuncia ninguna). Falta confirmarlo en una tablet real.

## Método

**Banco de gestos y navegación** ([`web/test/perf/measure.mjs`](../web/test/perf/measure.mjs)). Abre la compilación web en Chromium sin ventana, con la GPU por software (SwiftShader) y la CPU frenada 4 veces, sobre los mismos datos de prueba locales (teselas, lugares y rutas del centro de Madrid, sin red). Mide el arranque, mueve el mapa con gestos reales de rueda y arrastre durante unos 40 s y simula una navegación. Cada medida es la mediana de 3 ejecuciones. Dispositivos: móvil de 393×830 con densidad 2,75 y tablet de 1280×800 con densidad 1,5.

**Reposo** ([`web/test/perf/idle.mjs`](../web/test/perf/idle.mjs)). Con la posición puesta y el mapa quieto, suma durante 10 s la CPU de todos los procesos de Chrome leyendo `/proc`, sin freno de CPU, y mide `about:blank` como referencia del propio navegador. Tres ejecuciones.

**Por qué el reposo se mide aparte.** El freno de CPU de Chrome consume por sí solo un 92 % de un núcleo, incluso en una página en blanco. Con el freno puesto, la diferencia entre 8 % y 0 % desaparece bajo ese ruido. Por la misma razón, la columna «CPU navegando» del banco (alrededor del 157 % en todas las versiones) no sirve para comparar.

**Límites del banco.** Dibujar por software es mucho más lento que la GPU de un teléfono: los tiempos por imagen son peores que en la realidad y solo valen para comparar versiones y perfiles entre sí. Como el banco está limitado por la CPU, los topes de 30 y 20 imágenes por segundo de los perfiles Rendimiento y Ahorro no se notan. La memoria JS tras los gestos depende de cuándo pase el recolector de basura y varía entre ejecuciones (de 14 a 26 MB en el móvil).

## 1.0 frente a 2.0.0

Compilaciones: la 1.0 desde la etiqueta `v1.0.0`; la 2.0.0 es la entregada, con el perfil Equilibrado. Datos: [`v1.0.json`](rendimiento/v1.0.json), [`v2.0.0.json`](rendimiento/v2.0.0.json) y [`reposo.json`](rendimiento/reposo.json).

### Móvil (393×830, densidad 2,75)

| Medida | 1.0 | 2.0.0 |
| --- | ---: | ---: |
| CPU con el mapa quieto, sin freno (% de un núcleo) | 8,4 | 0 |
| Página en blanco de referencia (% de un núcleo) | 0,2 | 0,1 |
| Interfaz visible (ms) | 850 | 902 |
| Mapa asentado (ms) | 13.499 | 10.695 |
| Datos al arrancar (KB) | 936 | 982 |
| Imágenes por segundo con gestos | 4,1 | 6,8 |
| Imagen p50 con gestos (ms) | 317 | 217 |
| Imagen p95 con gestos (ms) | 483 | 300 |
| CPU de Chrome en los gestos (s) | 87,2 | 60,4 |
| Hilo principal ocupado en los gestos (s) | 56,4 | 36,9 |
| Imágenes por segundo navegando | 2,6 | 3,5 |
| Imagen p95 navegando (ms) | 467 | 383 |
| Memoria JS tras los gestos (MB) | 15,3 | 16,6 |
| Llamadas de dibujo por imagen | 141 | 141 |

### Tablet (1280×800, densidad 1,5)

Distinta disposición en cada versión (ver el resumen): sirve para vigilar que la 2.0 no empeore mucho, no para afirmar mejoras.

| Medida | 1.0 | 2.0.0 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 898 | 976 |
| Imágenes por segundo con gestos | 3,2 | 3,3 |
| Imagen p95 con gestos (ms) | 583 | 567 |
| CPU de Chrome en los gestos (s) | 114,1 | 112,8 |
| Imágenes por segundo navegando | 1,7 | 1,5 |
| Imagen p95 navegando (ms) | 733 | 850 |
| Memoria JS tras los gestos (MB) | 20,9 | 39,3 |
| Llamadas de dibujo por imagen | 141 | 206 |

~~La memoria de la tablet en la 2.0 (39,3 MB) es la cifra que más empeora.~~ **Corregido en la RC1**: era basura sin recoger en el momento de medir; la memoria viva no ha subido (ver «RC1: la memoria de la tablet, explicada»).

## Perfiles gráficos

Medidos con la compilación del commit `15e551b`, que ya tenía los perfiles; las funciones añadidas después no cambian el dibujo del mapa. Equilibrado con 3 ejecuciones y el resto con 2. Datos en [`rendimiento/perfiles/`](rendimiento/perfiles/).

| Perfil | Qué cambia |
| --- | --- |
| Alta calidad | Densidad de dibujo hasta 2,4, 60 imágenes por segundo, 3D, relieve y transiciones |
| Equilibrado | Densidad hasta 2, 60 imágenes por segundo, respeta los ajustes de 3D y relieve |
| Rendimiento | Densidad hasta 1,5, 30 imágenes por segundo, sin 3D, relieve ni transiciones |
| Ahorro de batería | Densidad hasta 1,5, 20 imágenes por segundo, sin adornos |
| Automático | Elige según el modo ahorro de Android, la batería, la temperatura, la memoria y los tirones medidos del mapa |

### Móvil (393×830, densidad 2,75)

| Medida | Alta | Equilibrado | Rendimiento | Ahorro |
| --- | ---: | ---: | ---: | ---: |
| Imágenes por segundo con gestos | 4,8 | 5,8 | 13,1 | 12,9 |
| Imagen p50 con gestos (ms) | 300 | 233 | 150 | 150 |
| Imagen p95 con gestos (ms) | 417 | 317 | 217 | 200 |
| CPU de Chrome en los gestos (s) | 84,6 | 63,2 | 32,8 | 32,7 |
| Hilo principal ocupado en los gestos (s) | 52,1 | 38,7 | 20,1 | 20,2 |
| Imágenes por segundo navegando | 2,7 | 3,2 | 5,1 | 4,5 |
| Imagen p95 navegando (ms) | 483 | 433 | 367 | 333 |

En la tablet (densidad 1,5) los perfiles apenas cambian la densidad de dibujo y las diferencias quedan dentro de la variación entre ejecuciones, salvo la CPU de los gestos, que baja de 112,9 s con Alta a 72,5 s con Ahorro.

## Qué cambió en el código

- **El bucle de animación se duerme.** En la 1.0, el bucle que anima el marcador de tu posición corría en cada refresco de pantalla (hasta 60 veces por segundo) aunque nada se moviera. En la 2.0 solo corre mientras algo se mueve, y navegando no se redibuja si nada ha cambiado. Lo comprueba una prueba de navegador que falla con la 1.0 (120 llamadas en 2 segundos) y pasa con la 2.0.
- **Perfiles gráficos** con densidad de dibujo, tope de imágenes por segundo y adornos según el perfil ([`web/src/map/quality.ts`](../web/src/map/quality.ts)).
- **Automático sin vaivenes.** Si el mapa va lento, baja de perfil y no vuelve a subir en ese uso, para no alternar entre dos perfiles.
- **Arranque sin contexto gráfico de más.** La comprobación de WebGL 2 ya no crea un contexto propio: el fallo se detecta al crear el mapa.

## Lo que no se ha medido

- Consumo de batería real (mAh por hora navegando), temperatura y GPU de teléfonos reales.
- Arranque en frío en un teléfono, con la WebView de cada fabricante.
- Datos móviles reales: el banco usa datos de prueba locales.
- La memoria de la tablet en una tablet real.

El protocolo para medirlo en dispositivos está en [`protocolo-dispositivos.md`](protocolo-dispositivos.md).

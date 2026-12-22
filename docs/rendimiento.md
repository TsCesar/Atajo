# Rendimiento de Atajo 2.0

Medidas del 22 de diciembre de 2026 en un banco de pruebas reproducible, sin teléfono. Todas las cifras salen de los ficheros de [`docs/rendimiento/`](rendimiento/); no hay porcentajes estimados. Lo que no se ha podido medir está al final.

## Resumen

- **Con el mapa quieto**, la 1.0 gastaba un 8,4 % de un núcleo de CPU sin hacer nada: su bucle de animación dibujaba sin parar. La 2.0 gasta un 0 %, lo mismo que una página en blanco en el mismo navegador (0,1–0,2 %). Es la mejora que más se notará en la batería, porque un navegador pasa la mayor parte del tiempo con el mapa quieto.
- **Moviendo el mapa en el móvil**, con el perfil Equilibrado, la imagen más lenta de cada 20 (p95) pasa de 483 a 300 ms y Chrome usa 60,4 s de CPU en lugar de 87,2 s para los mismos gestos. El motivo principal: Equilibrado limita la densidad de dibujo a 2 en un teléfono de densidad 2,75, que es casi la mitad de píxeles.
- **Navegando en el móvil**, el mapa pasa de 2,6 a 3,5 imágenes por segundo en el banco, y la imagen p95 de 467 a 383 ms.
- **Arranque**: sin diferencia que se pueda afirmar. La mediana es 850 ms en la 1.0 y 902 ms en la 2.0, y las tres ejecuciones de la 2.0 van de 711 a 1.654 ms.
- **Tablet**: las cifras no comparan lo mismo. En la 2.0 la tablet horizontal usa el panel lateral y el mapa ocupa más pantalla, con 206 llamadas de dibujo por imagen frente a 141. Las imágenes por segundo son parecidas (3,2 frente a 3,3) y navegando algo peores (1,7 frente a 1,5).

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

La memoria de la tablet en la 2.0 (39,3 MB) es la cifra que más empeora. Coincide con más mapa a la vista y más elementos por imagen; queda anotada para revisarla en una tablet real ([`pendiente.md`](pendiente.md)).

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

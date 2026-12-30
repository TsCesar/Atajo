# Rendimiento de Atajo 2.0.0-RC4

RC3 y RC4 medidas con el mismo banco, en la misma máquina y alternándose. Las medidas anteriores están en
[`historico/rendimiento-rc3.md`](rendimiento-rc3.md) y los datos en bruto de estas, en [`rendimiento/rc4/`](../rendimiento/rc4/).

**Qué dicen y qué no.** El ordenador del banco no tiene tarjeta gráfica: dibuja el mapa con el procesador, mucho más despacio que un teléfono.
Sirve para saber si una versión es más ligera que otra. **No dice a cuántas imágenes por segundo irá en un teléfono**: eso se mide con el
[protocolo físico](../protocolo-dispositivos.md).

## 1. En una página

- **Mover el mapa cuesta menos.** En el móvil, 36 imágenes por segundo frente a 31 y un 14 % menos de procesador; en la tablet de 10", 14,9 frente a
  11,3 y un 21 % menos; en la de 12", 12,1 frente a 9,8 y un 21 % menos. En el móvil modesto la mediana también mejora (32 frente a 30), pero los
  intervalos se cruzan y no se puede afirmar.
- **Escribir una búsqueda ya no para la pantalla**: de 558 milisegundos de mediana a ninguno. La peor parada, de 540 a 81.
- **La interfaz aparece un poco más tarde en los móviles**: 352 milisegundos frente a 337, y 464 frente a 429 en el modesto. En las tablets, igual.
- **Memoria**: medio megabyte más en los móviles y entre 0,8 y 1,5 menos en las tablets.
- **Con el mapa quieto no gasta**: un 0,1 % de un núcleo, como una página en blanco.
- **GPS**: con las mismas trazas simuladas, los mismos resultados que la RC3. No ha empeorado.

## 2. Las dos versiones

Cinco vueltas por versión y aparato, intercaladas: una de cada antes de repetir, y al revés en la vuelta siguiente. Así, lo que cambie en la
máquina durante la sesión afecta a las dos por igual. Cada celda es la mediana, con el mínimo y el máximo.

<!-- tablas -->
| Móvil (393×830, densidad 2,75; CPU frenada 4 veces) | RC3 | RC4 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 337 <small>(326–384)</small> | 352 <small>(340–397)</small> |
| Mapa asentado (ms) | 3.041 <small>(2.968–3.532)</small> | 2.799 <small>(2.704–3.095)</small> |
| Datos al arrancar (KB) | 677 <small>(605–707)</small> | 541 <small>(184–681)</small> |
| Imágenes por segundo con gestos | 31,1 <small>(29,1–31,8)</small> | 36,3 <small>(34,7–37,9)</small> |
| Imagen p95 con gestos (ms) | 83 <small>(67–83)</small> | 67 <small>(67–83)</small> |
| CPU de Chrome en los gestos (s) | 16,0 <small>(15,4–16,8)</small> | 13,8 <small>(12,9–14,0)</small> |
| Imágenes por segundo navegando | 12,8 <small>(11,9–13,9)</small> | 13,6 <small>(11,9–14,2)</small> |
| Memoria viva (MB) | 11,6 <small>(11,5–11,6)</small> | 12,2 <small>(12,1–12,7)</small> |

| Móvil modesto (2 GB de memoria; CPU frenada 6 veces) | RC3 | RC4 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 429 <small>(413–441)</small> | 464 <small>(445–498)</small> |
| Mapa asentado (ms) | 3.794 <small>(3.265–3.830)</small> | 3.747 <small>(3.644–4.176)</small> |
| Datos al arrancar (KB) | 651 <small>(605–681)</small> | 654 <small>(429–756)</small> |
| Imágenes por segundo con gestos | 29,5 <small>(27,8–32,0)</small> | 32,4 <small>(27,3–35,2)</small> |
| Imagen p95 con gestos (ms) | 100 <small>(100–133)</small> | 100 <small>(83–133)</small> |
| CPU de Chrome en los gestos (s) | 15,4 <small>(14,2–16,4)</small> | 13,7 <small>(12,2–14,6)</small> |
| Imágenes por segundo navegando | 12,3 <small>(11,8–12,9)</small> | 12,5 <small>(11,4–16,0)</small> |
| Memoria viva (MB) | 12,6 <small>(12,6–12,6)</small> | 13,0 <small>(13,0–13,0)</small> |

| Tablet de 10" en horizontal (1280×800) | RC3 | RC4 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 361 <small>(338–549)</small> | 362 <small>(341–375)</small> |
| Mapa asentado (ms) | 4.764 <small>(3.573–5.596)</small> | 4.226 <small>(3.674–4.655)</small> |
| Datos al arrancar (KB) | 981 <small>(915–1.154)</small> | 1.220 <small>(862–1.223)</small> |
| Imágenes por segundo con gestos | 11,3 <small>(11,0–11,4)</small> | 14,9 <small>(13,9–16,7)</small> |
| Imagen p95 con gestos (ms) | 217 <small>(217–250)</small> | 167 <small>(150–183)</small> |
| CPU de Chrome en los gestos (s) | 36,6 <small>(36,1–37,0)</small> | 28,8 <small>(26,7–30,1)</small> |
| Imágenes por segundo navegando | 3,9 <small>(3,5–4,3)</small> | 4,8 <small>(4,5–5,2)</small> |
| Memoria viva (MB) | 17,4 <small>(17,3–17,7)</small> | 16,6 <small>(16,6–16,6)</small> |

| Tablet de 12" en horizontal (1920×1200, 4 GB) | RC3 | RC4 |
| --- | ---: | ---: |
| Interfaz visible (ms) | 345 <small>(317–359)</small> | 356 <small>(316–891)</small> |
| Mapa asentado (ms) | 6.380 <small>(5.819–6.802)</small> | 5.231 <small>(4.678–7.691)</small> |
| Datos al arrancar (KB) | 1.546 <small>(921–1.814)</small> | 1.575 <small>(920–1.814)</small> |
| Imágenes por segundo con gestos | 9,8 <small>(9,4–9,9)</small> | 12,1 <small>(10,5–15,1)</small> |
| Imagen p95 con gestos (ms) | 250 <small>(250–267)</small> | 233 <small>(217–233)</small> |
| CPU de Chrome en los gestos (s) | 43,3 <small>(42,6–45,5)</small> | 34,4 <small>(28,3–37,7)</small> |
| Imágenes por segundo navegando | 3,1 <small>(2,7–3,1)</small> | 3,9 <small>(3,3–3,9)</small> |
| Memoria viva (MB) | 20,2 <small>(20,1–20,2)</small> | 18,7 <small>(18,7–18,9)</small> |

| Mapa quieto, sin freno de CPU (mediana de 3) | RC3 | RC4 |
| --- | ---: | ---: |
| CPU de todo Chrome (% de un núcleo) | 0,1 | 0,1 |
| Página en blanco de referencia | 0,1 | 0,1 |

| Escribir una búsqueda letra a letra, con paquetes de verdad (CPU frenada 4 veces, 3 vueltas) | RC3 | RC4 |
| --- | ---: | ---: |
| Pantalla parada por búsqueda, mediana (ms) | 558 | 0 |
| La parada más larga de cada búsqueda, mediana (ms) | 237 | 0 |
| La parada más larga de todas (ms) | 540 | 81 |
| Hasta el primer resultado, sin frenar la CPU (ms) | 313 | 310 |
<!-- /tablas -->

**Cómo leerlas.** «Datos al arrancar» son los trozos de mapa de prueba que da tiempo a pedir, no lo que gasta la aplicación en internet. Una diferencia
solo se afirma cuando los intervalos no se cruzan.

## 3. La primera búsqueda

En los emuladores de Android la primera búsqueda tras instalar tardaba entre 10 y 14 segundos, y en el ordenador no se veía. No era una sola cosa:

| Causa | Arreglo |
| --- | --- |
| Siete lecturas en cadena: catálogo, cabecera, directorio, nombres…, cada una con su redirección | El principio del paquete se pide de una vez y la dirección final se recuerda |
| Preparar el nomenclátor y las reglas de tipos de sitio al pulsar la primera letra | Se hace a ratos, poco después de abrir la aplicación, y del todo al tocar el buscador |
| Dos piezas pedían lo mismo a la vez | Lo que está en camino se comparte |

| Primera búsqueda después de instalar | Antes | RC4 |
| --- | ---: | ---: |
| Emuladores de Android (dibujan y calculan con el procesador) | 10–14 s | unos 7 s (la mediana de cada una de las ocho últimas pasadas va de 6,0 a 7,7 s; el peor aparato, 16,8 s) |
| Navegador del ordenador, CPU frenada 6 veces y 250 ms de espera por petición, pulsando Intro al momento | 3,3–3,5 s | **2,2 s** |
| Lo mismo, escribiendo a velocidad normal | 3,3–3,5 s | **1,3 s** |

Lo que queda en los emuladores es cálculo, no red: van sin aceleración gráfica y con dos núcleos. En un teléfono hay que medirlo.

## 4. Qué ha cambiado en la RC4

| Zona | Cambio | Efecto |
| --- | --- | --- |
| Buscador | Corre en su propio hilo | Escribir ya no para la pantalla (última tabla del apartado 2) |
| Mapa al mover y ampliar | Si el aparato no llega, dibuja con menos puntos mientras se mueve y vuelve a la nitidez entera al parar | Más imágenes por segundo en todos los tamaños |
| Capas | Las que no tienen nada que enseñar están apagadas | Menos operaciones por imagen |
| Ampliar | Se aprovechan las teselas que ya hay antes de pedir otras | Menos trabajo al acercarse |
| Empezar una ruta | El mapa del camino solo se guarda si no está ya descargado | Hasta 1.600 teselas menos por la red |
| Pantallas opacas | Debajo de los ajustes, la guía o el buscador no se dibuja mapa, y abrir el teclado no lo rehace | Menos gasto y menos esperas |
| Conducir | En recta el mapa avanza menos de un punto por imagen: se dibuja a la mitad de ritmo. La ruta se recorta cada ocho puntos y no en cada posición | Menos procesador en viajes largos |
| Arranque | La tarjeta de ubicación ya no obliga a recalcular la página entera | Se corrigió un retraso de unos 100 ms que había aparecido en la propia RC4 |

La información para conducir (maniobra, carril, límite, avisos) no se recorta en ningún perfil.

## 5. GPS

[`gps.ts`](../../web/test/perf/gps.ts) pasa las mismas trazas simuladas por el guiado de la RC3 y el de la RC4: túneles de 1 a 6 km con cambios de velocidad
dentro, señal con ruido y paradas largas sin cobertura.

| | RC3 | RC4 |
| --- | ---: | ---: |
| Pérdidas de señal fuera de túnel tras las que recalcula sin haberse salido | 0 de 20 | 0 de 20 |
| Túneles tras los que recalcula sin haberse salido | 0 de 28 | 0 de 28 |
| Segundos hasta volver a situarse, el peor caso | 1 | 1 |
| Error medio de la posición con señal regular (el GPS solo, 11,2 m) | 5,5 m | 5,5 m |
| Saltos hacia atrás por cada 1.000 posiciones | 1,5 | 1,5 |
| Desvíos falsos con señal regular | 0 | 0 |

Es lo que se buscaba: la RC4 cambia cómo se sale de un túnel con giros, cómo se retoma un viaje cortado y qué se avisa, y nada de eso ha estropeado lo que ya
funcionaba. Lo nuevo tiene sus propias pruebas (`gps.test.ts`).

Son trazas simuladas, con el ruido que se les ha puesto. En un coche el resultado puede ser otro, y hay que medirlo.

## 6. Lo que baja un teléfono

| | RC3 | RC4 |
| --- | ---: | ---: |
| Actualizar los lugares de Portugal, una semana después | 65,3 MB | **0,9 MB** |
| Actualizar los lugares de Luxemburgo, una semana después | 5,1 MB | **0,24 MB** |

Medido con dos generaciones reales de cada país ([`live-places.md`](../live-places.md#actualizar-bajando-solo-lo-que-cambia)).

## 7. Calcular en el teléfono

Rutas reales con los mapas publicados, medidas en Node.js en este ordenador y no en un móvil. Los tiempos y las rutas están en
[`casos-obligatorios.md`](../casos-obligatorios.md).

## 8. Lo que no se ha medido

- Imágenes por segundo, temperatura y batería en un teléfono o una tablet.
- La memoria que gastan las zonas más grandes en aparatos de 2 o 3 GB.
- Cuánto se ahorra al actualizar un mapa por trozos: solo hay una generación de cada país.

## 9. Repetirlo

```bash
cd web && npm run build
node test/perf/compare.mjs --rounds 5 --out ../docs/rendimiento/rc4 RC3=<www de la RC3> RC4=dist
node test/perf/idle.mjs --dist dist --label RC4 --runs 3
node test/perf/busqueda.mjs --dist dist --label RC4 --packs <carpeta con los paquetes de España>
python3 ../tools/informes/rendimiento.py ../docs/rendimiento/rc4 | python3 ../tools/informes/insertar.py ../docs/rendimiento.md tablas
```

Con la máquina ocupada las cifras no valen: hay que dejarla sola mientras mide.

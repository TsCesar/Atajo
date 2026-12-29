# Rendimiento de Atajo 2.0.0-RC3

RC1, RC2 y RC3 medidas con el mismo banco, en la misma máquina y alternándose. Las medidas de versiones anteriores están en
[`historico/rendimiento-rc2.md`](rendimiento-rc2.md) y los datos en bruto de estas, en
[`rendimiento/rc3/`](../rendimiento/rc3/).

**Qué dicen y qué no.** El ordenador del banco no tiene tarjeta gráfica: dibuja el mapa con el procesador, mucho más despacio que
un teléfono. Sirve para saber si una versión es más ligera que otra. **No dice a cuántas imágenes por segundo irá en un
teléfono**: eso se mide con el [protocolo físico](../protocolo-dispositivos.md).

## 1. En una página

- **La interfaz aparece antes**: en el móvil modesto, 0,48 segundos frente a 0,85 de la RC2; en el normal, 0,36 frente a 0,50; en
  la tablet de 10", 0,35 frente a 0,59. El mapa termina de asentarse en un tiempo parecido.
- **Mover el mapa va parecido a la RC2**: las diferencias caben en lo que varía cada medida. En la tablet de 12" se mantiene lo
  ganado en la RC2: el doble de imágenes por segundo que la RC1 (7,9 frente a 3,7).
- **La memoria casi no crece**: medio megabyte más que la RC2, con todo lo que se ha añadido.
- **Con el mapa quieto no gasta**: un 0,2 % de un núcleo.
- **GPS**: tras perder la señal, ningún recálculo equivocado (la RC2, en 6 de 20 viajes simulados).

Una medida intermedia de la RC3 daba el resultado contrario: tardaba más que la RC2 en enseñar la interfaz (0,85 segundos frente a
0,65 en el móvil modesto). De ahí salió el cambio de orden del arranque.

## 2. Las tres versiones

Cinco vueltas por versión y aparato, intercaladas: una de cada antes de repetir, y al revés en la vuelta siguiente. Así, lo
que cambie en la máquina durante la sesión afecta a todas por igual. Cada celda es la mediana, con el mínimo y el máximo.

<!-- tablas -->
| Móvil (393×830, densidad 2,75; CPU frenada 4 veces) | RC1 | RC2 | RC3 |
| --- | ---: | ---: | ---: |
| Interfaz visible (ms) | 551 <small>(502–723)</small> | 504 <small>(458–715)</small> | 360 <small>(315–461)</small> |
| Mapa asentado (ms) | 4.207 <small>(3.941–4.573)</small> | 3.798 <small>(3.729–5.319)</small> | 3.758 <small>(3.499–4.677)</small> |
| Datos al arrancar (KB) | 985 <small>(546–1.038)</small> | 1.008 <small>(550–1.012)</small> | 677 <small>(654–681)</small> |
| Imágenes por segundo con gestos | 26,7 <small>(22,2–27,8)</small> | 26,6 <small>(21,9–27,0)</small> | 25,9 <small>(19,7–27,0)</small> |
| Imagen p95 con gestos (ms) | 100 <small>(100–117)</small> | 100 <small>(100–133)</small> | 100 <small>(100–167)</small> |
| CPU de Chrome en los gestos (s) | 18,5 <small>(17,6–20,9)</small> | 18,5 <small>(17,9–21,0)</small> | 18,7 <small>(17,5–21,6)</small> |
| Imágenes por segundo navegando | 11,5 <small>(7,4–12,0)</small> | 11,1 <small>(7,8–11,7)</small> | 10,3 <small>(8,0–10,5)</small> |
| Memoria viva (MB) | 11,0 <small>(11,0–11,0)</small> | 11,1 <small>(11,1–11,1)</small> | 11,4 <small>(11,4–11,5)</small> |

| Móvil modesto (2 GB de memoria; CPU frenada 6 veces) | RC1 | RC2 | RC3 |
| --- | ---: | ---: | ---: |
| Interfaz visible (ms) | 765 <small>(642–958)</small> | 848 <small>(713–939)</small> | 478 <small>(423–603)</small> |
| Mapa asentado (ms) | 5.204 <small>(4.010–6.251)</small> | 4.641 <small>(4.162–5.553)</small> | 4.735 <small>(3.493–4.914)</small> |
| Datos al arrancar (KB) | 654 <small>(519–707)</small> | 680 <small>(658–707)</small> | 658 <small>(538–704)</small> |
| Imágenes por segundo con gestos | 23,8 <small>(20,3–27,9)</small> | 23,7 <small>(22,1–26,1)</small> | 25,7 <small>(23,9–27,3)</small> |
| Imagen p95 con gestos (ms) | 133 <small>(117–167)</small> | 133 <small>(117–167)</small> | 150 <small>(117–150)</small> |
| CPU de Chrome en los gestos (s) | 18,4 <small>(16,1–20,8)</small> | 18,5 <small>(16,6–19,2)</small> | 17,6 <small>(15,4–18,2)</small> |
| Imágenes por segundo navegando | 8,7 <small>(7,6–9,8)</small> | 9,0 <small>(8,1–11,0)</small> | 9,5 <small>(8,5–10,3)</small> |
| Memoria viva (MB) | 12,0 <small>(12,0–12,0)</small> | 12,1 <small>(12,1–12,1)</small> | 12,5 <small>(12,5–12,5)</small> |

| Tablet de 10" en horizontal (1280×800) | RC1 | RC2 | RC3 |
| --- | ---: | ---: | ---: |
| Interfaz visible (ms) | 536 <small>(452–733)</small> | 586 <small>(450–635)</small> | 353 <small>(327–364)</small> |
| Mapa asentado (ms) | 6.022 <small>(5.474–9.273)</small> | 5.985 <small>(5.302–6.883)</small> | 5.509 <small>(4.958–6.613)</small> |
| Datos al arrancar (KB) | 1.148 <small>(862–1.223)</small> | 919 <small>(510–1.223)</small> | 1.084 <small>(461–1.193)</small> |
| Imágenes por segundo con gestos | 10,1 <small>(7,5–10,6)</small> | 10,4 <small>(8,5–11,0)</small> | 9,4 <small>(8,7–10,6)</small> |
| Imagen p95 con gestos (ms) | 250 <small>(217–433)</small> | 233 <small>(233–283)</small> | 267 <small>(250–283)</small> |
| CPU de Chrome en los gestos (s) | 40,5 <small>(37,6–45,5)</small> | 39,9 <small>(38,6–45,1)</small> | 42,4 <small>(41,1–45,4)</small> |
| Imágenes por segundo navegando | 3,3 <small>(2,8–3,7)</small> | 3,4 <small>(2,8–3,7)</small> | 3,0 <small>(2,9–3,9)</small> |
| Memoria viva (MB) | 16,7 <small>(16,6–17,1)</small> | 16,8 <small>(16,8–16,8)</small> | 17,2 <small>(17,2–17,3)</small> |

| Tablet de 12" en horizontal (1920×1200, 4 GB) | RC1 | RC2 | RC3 |
| --- | ---: | ---: | ---: |
| Interfaz visible (ms) | 630 <small>(492–663)</small> | 583 <small>(462–709)</small> | 388 <small>(322–890)</small> |
| Mapa asentado (ms) | 14.174 <small>(10.817–16.816)</small> | 7.500 <small>(6.130–9.218)</small> | 8.171 <small>(6.417–10.632)</small> |
| Datos al arrancar (KB) | 1.461 <small>(1.310–1.787)</small> | 1.261 <small>(844–1.784)</small> | 1.593 <small>(1.295–1.787)</small> |
| Imágenes por segundo con gestos | 3,7 <small>(3,3–3,9)</small> | 8,0 <small>(6,7–9,5)</small> | 7,9 <small>(7,4–8,6)</small> |
| Imagen p95 con gestos (ms) | 483 <small>(467–550)</small> | 317 <small>(250–367)</small> | 333 <small>(317–350)</small> |
| CPU de Chrome en los gestos (s) | 101,8 <small>(95,0–113,8)</small> | 48,6 <small>(42,8–55,3)</small> | 50,8 <small>(47,3–53,2)</small> |
| Imágenes por segundo navegando | 1,5 <small>(1,3–1,8)</small> | 2,2 <small>(2,1–2,6)</small> | 2,2 <small>(1,6–2,4)</small> |
| Memoria viva (MB) | 19,8 <small>(19,0–21,5)</small> | 19,6 <small>(19,5–21,2)</small> | 20,1 <small>(20,0–20,1)</small> |

| Mapa quieto, sin freno de CPU (mediana de 3) | RC1 | RC2 | RC3 |
| --- | ---: | ---: | ---: |
| CPU de todo Chrome (% de un núcleo) | 0,2 | 0,2 | 0,2 |
| Página en blanco de referencia | 0,0 | 0,1 | 0,0 |
<!-- /tablas -->

**Cómo leerlas.** En los movimientos del mapa los intervalos de la RC2 y la RC3 se cruzan en todos los aparatos: no hay una
diferencia que se pueda afirmar. En la tablet de 10" la mediana de la RC3 es un punto menor (9,4 frente a 10,4) y en el móvil modesto,
dos mayor (25,7 frente a 23,7), con las mismas operaciones de dibujo por imagen en las dos versiones (214 y 138). «Datos al
arrancar» son los trozos de mapa de prueba que da tiempo a pedir, no lo que gasta la app en internet.

## 3. Qué ha cambiado en la RC3

| Zona | Cambio | Efecto |
| --- | --- | --- |
| Arranque | Se pinta la interfaz y justo después se crea el mapa, que es lo más lento. Las rutas y los avisos van dentro del estilo del mapa, sin añadirlos capa a capa. Los contornos de los países se guardan plegados | Se puede tocar el buscador antes, sobre todo en móviles modestos |
| Lugares | Las celdas y los nombres se leen por trozos, se guardan y se piden juntos los que van seguidos | Abrir «Farmacias» no depende de un servidor saturado. Peticiones por búsqueda, en [`busqueda.md`](busqueda-rc3.md) |
| Listas largas | Se pintan por páginas y el mapa agrupa en puntos lo que está muy junto | Una ciudad con 12.000 restaurantes no se dibuja entera |
| Fotos | Se piden solo al asomar a la pantalla y al tamaño de la tarjeta | La guía no baja lo que no se ve |
| Píxeles | Tope por perfil según los píxeles de la pantalla | En tablets grandes el mapa dibuja menos puntos, sin tocar textos ni botones |
| Móviles modestos | Con poca memoria o pocos núcleos se empieza en «Máxima fluidez»: sin 3D, sin sombras y con menos rótulos | Menos trabajo por imagen, sin esperar a notar tirones |
| Sin WebGL 2 | Un motor de mapa anterior, solo para quien lo necesita | Antes la app no pasaba de un aviso |
| Datos grandes | Rutas y paquetes se leen en segundo plano | La interfaz no se para |
| Mapa quieto | Sin bucle de dibujo | Gasto casi nulo |

La información para conducir (maniobra, carril, límite, avisos) no se recorta en ningún perfil.

## 4. Equipos sin WebGL 2

Se estudiaron tres salidas (decisión D46 en [`DECISIONES.md`](../DECISIONES.md)):

| Salida | A favor | En contra |
| --- | --- | --- |
| Teselas de imagen | Funciona en cualquier sitio | Otro proveedor, sin mapas descargados, sin girar ni inclinar |
| MapLibre 5 para todos | Un solo motor | Se pierden las mejoras de la 6 en los equipos que sí pueden |
| **Los dos motores** | Cada equipo usa el mejor que admite; el resto no carga el otro | 0,75 MB más de APK |

Todos los recorridos automáticos se pasan con los dos. Uno de ellos destapó un fallo que afectaba también al motor normal (el
mapa se quedaba con huecos el día que cambia la versión semanal).

## 5. GPS

[`gps.ts`](../../web/test/perf/gps.ts) pasa las mismas 20 trazas simuladas por el guiado de la RC2 y el de la RC3: túneles de 1 a
6 km con cambios de velocidad dentro, señal con ruido y paradas largas sin cobertura.

| | RC2 | RC3 |
| --- | ---: | ---: |
| Pérdidas de señal fuera de túnel tras las que recalcula sin haberse salido | 6 de 20 | **0 de 20** |
| Segundos hasta volver a situarse, el peor caso | 99 | **1** |
| Error al salir de un túnel (28 túneles), mediana | 8 m | **0 m** |
| Error medio de la posición con señal regular (el GPS solo, 11,2 m) | 10,8 m | **5,5 m** |
| Saltos hacia atrás por cada 1.000 posiciones | 95,7 | **1,5** |
| Desvíos falsos con señal regular | 0 | 0 |

Son trazas simuladas, con el ruido que se les ha puesto. En un coche el resultado puede ser otro, y hay que medirlo.

## 6. Calcular en el teléfono

Rutas reales con los mapas publicados, medidas en Node.js en este ordenador y no en un móvil. Los tiempos y las rutas están en
[`casos-obligatorios.md`](../casos-obligatorios.md).

## 7. Consumo

El mapa quieto es lo que más importa en la batería cuando se lleva la app abierta. Se mide aparte, sin frenar el procesador,
sumando durante diez segundos el trabajo de todos los procesos de Chrome (la última tabla de arriba). El consumo real, con GPS,
pantalla y voz, solo se puede medir en un teléfono.

## 8. Lo que no se ha medido

- Imágenes por segundo, temperatura y batería en un teléfono o una tablet.
- La memoria que gastan las zonas más grandes en aparatos de 2 o 3 GB.
- El arranque en frío dentro del WebView de Android.

## 9. Repetirlo

```bash
cd web && npm run build
node test/perf/compare.mjs --rounds 5 --out ../docs/rendimiento/rc3 RC1=<www> RC2=<www> RC3=dist
node test/perf/idle.mjs --dist dist --label RC3 --runs 3
python3 ../tools/informes/rendimiento.py ../docs/rendimiento/rc3 | python3 ../tools/informes/insertar.py ../docs/rendimiento.md tablas
```

Con la máquina ocupada las cifras no valen: hay que dejarla sola mientras mide.

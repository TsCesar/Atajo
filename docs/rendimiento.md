# Rendimiento de Atajo 2.0.0-RC4

RC3 y RC4 medidas con el mismo banco, en la misma máquina y alternándose. Las medidas anteriores están en
[`historico/rendimiento-rc3.md`](historico/rendimiento-rc3.md) y los datos en bruto de estas, en [`rendimiento/rc4/`](rendimiento/rc4/).

**Qué dicen y qué no.** El ordenador del banco no tiene tarjeta gráfica: dibuja el mapa con el procesador, mucho más despacio que un teléfono.
Sirve para saber si una versión es más ligera que otra. **No dice a cuántas imágenes por segundo irá en un teléfono**: eso se mide con el
[protocolo físico](protocolo-dispositivos.md).

## 1. En una página

⟦perf-resumen⟧

## 2. Las dos versiones

Cinco vueltas por versión y aparato, intercaladas: una de cada antes de repetir, y al revés en la vuelta siguiente. Así, lo que cambie en la
máquina durante la sesión afecta a las dos por igual. Cada celda es la mediana, con el mínimo y el máximo.

<!-- tablas -->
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
| Emuladores de Android, según el tamaño (dibujan y calculan con el procesador) | 10–14 s | ⟦emu-ahora⟧ s |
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
| Pantallas opacas | Debajo de los ajustes, la guía o el buscador no se dibuja mapa, y abrir el teclado no lo rehace | Menos gasto y menos esperas |
| Conducir | En recta el mapa avanza menos de un punto por imagen: se dibuja a la mitad de ritmo. La ruta se recorta cada ocho puntos y no en cada posición | Menos procesador en viajes largos |
| Arranque | La tarjeta de ubicación ya no obliga a recalcular la página entera | Se corrigió un retraso de unos 100 ms que había aparecido en la propia RC4 |

La información para conducir (maniobra, carril, límite, avisos) no se recorta en ningún perfil.

## 5. GPS

[`gps.ts`](../web/test/perf/gps.ts) pasa las mismas trazas simuladas por el guiado de la RC3 y el de la RC4: túneles de 1 a 6 km con cambios de velocidad
dentro, señal con ruido y paradas largas sin cobertura.

⟦gps⟧

Son trazas simuladas, con el ruido que se les ha puesto. En un coche el resultado puede ser otro, y hay que medirlo.

## 6. Lo que baja un teléfono

| | RC3 | RC4 |
| --- | ---: | ---: |
| Actualizar los lugares de Portugal, una semana después | 65,3 MB | **0,9 MB** |
| Actualizar los lugares de Luxemburgo, una semana después | 5,1 MB | **0,24 MB** |

Medido con dos generaciones reales de cada país ([`live-places.md`](live-places.md#actualizar-bajando-solo-lo-que-cambia)).

## 7. Calcular en el teléfono

Rutas reales con los mapas publicados, medidas en Node.js en este ordenador y no en un móvil. Los tiempos y las rutas están en
[`casos-obligatorios.md`](casos-obligatorios.md).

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

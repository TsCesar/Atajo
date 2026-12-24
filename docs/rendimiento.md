# Rendimiento de Atajo 2.0.0-RC3

RC1, RC2 y RC3 medidas con el mismo banco, en la misma máquina y alternándose. Las medidas de versiones anteriores están en
[`historico/rendimiento-rc2.md`](historico/rendimiento-rc2.md) y los datos en bruto de estas, en
[`rendimiento/rc3/`](rendimiento/rc3/).

**Qué dicen y qué no.** El ordenador del banco no tiene tarjeta gráfica: dibuja el mapa con el procesador, mucho más despacio que
un teléfono. Sirve para saber si una versión es más ligera que otra. **No dice a cuántas imágenes por segundo irá en un
teléfono**: eso se mide con el [protocolo físico](protocolo-dispositivos.md).

## 1. En una página

⟦R_RESUMEN⟧

## 2. Las tres versiones

⟦R_VUELTAS⟧ vueltas por versión y aparato, intercaladas: una de cada antes de repetir, y al revés en la vuelta siguiente. Así, lo
que cambie en la máquina durante la sesión afecta a todas por igual. Cada celda es la mediana, con el mínimo y el máximo.

<!-- tablas -->
<!-- /tablas -->

⟦R_LECTURA⟧

## 3. Qué ha cambiado en la RC3

| Zona | Cambio | Efecto |
| --- | --- | --- |
| Arranque | Se pinta la interfaz y justo después se crea el mapa, que es lo más lento. Las rutas y los avisos van dentro del estilo del mapa, sin añadirlos capa a capa. Los contornos de los países se guardan plegados | Se puede tocar el buscador antes, sobre todo en móviles modestos |
| Lugares | Las celdas y los nombres se leen por trozos, se guardan y se piden juntos los que van seguidos | Abrir «Farmacias» no depende de un servidor saturado. Peticiones por búsqueda, en [`busqueda.md`](busqueda.md) |
| Listas largas | Se pintan por páginas y el mapa agrupa en puntos lo que está muy junto | Una ciudad con 12.000 restaurantes no se dibuja entera |
| Fotos | Se piden solo al asomar a la pantalla y al tamaño de la tarjeta | La guía no baja lo que no se ve |
| Píxeles | Tope por perfil según los píxeles de la pantalla | En tablets grandes el mapa dibuja menos puntos, sin tocar textos ni botones |
| Móviles modestos | Con poca memoria o pocos núcleos se empieza en «Máxima fluidez»: sin 3D, sin sombras y con menos rótulos | Menos trabajo por imagen, sin esperar a notar tirones |
| Sin WebGL 2 | Un motor de mapa anterior, solo para quien lo necesita | Antes la app no pasaba de un aviso |
| Datos grandes | Rutas y paquetes se leen en segundo plano | La interfaz no se para |
| Mapa quieto | Sin bucle de dibujo | Gasto casi nulo |

La información para conducir (maniobra, carril, límite, avisos) no se recorta en ningún perfil.

## 4. Equipos sin WebGL 2

Se estudiaron tres salidas (decisión D46 en [`DECISIONES.md`](DECISIONES.md)):

| Salida | A favor | En contra |
| --- | --- | --- |
| Teselas de imagen | Funciona en cualquier sitio | Otro proveedor, sin mapas descargados, sin girar ni inclinar |
| MapLibre 5 para todos | Un solo motor | Se pierden las mejoras de la 6 en los equipos que sí pueden |
| **Los dos motores** | Cada equipo usa el mejor que admite; el resto no carga el otro | 0,75 MB más de APK |

Todos los recorridos automáticos se pasan con los dos. Uno de ellos destapó un fallo que afectaba también al motor normal (el
mapa se quedaba con huecos el día que cambia la versión semanal).

## 5. GPS

[`gps.ts`](../web/test/perf/gps.ts) pasa las mismas 20 trazas simuladas por el guiado de la RC2 y el de la RC3: túneles de 1 a
6 km con cambios de velocidad dentro, señal con ruido y paradas largas sin cobertura.

⟦R_GPS⟧

## 6. Calcular en el teléfono

Rutas reales con los mapas publicados, medidas en Node.js en este ordenador y no en un móvil. Los tiempos y las rutas están en
[`casos-obligatorios.md`](casos-obligatorios.md).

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

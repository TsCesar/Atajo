# Comprobar la RC5 en un aparato

Para saber si lo que falló con la RC4 está arreglado de verdad. Empieza por lo más grave: **si falla algo del bloque 1, no hace falta seguir**.

La primera parte se hace en casa en unos 40 minutos, y la del GPS sin internet necesita una hora aparte. Sirve cualquier teléfono o tablet con Android 7 o posterior; si
puede ser, el mismo aparato en el que falló la RC4 y otro más. Lo demás está en el [protocolo de aparatos](protocolo-dispositivos.md) y en el [de carretera](protocolo-carretera.md).

**Qué apuntar.** ✓ o ✗ en cada línea. En cada ✗, qué hiciste, qué pasó y la hora. Lo del GPS se apunta solo: Ajustes › Navegación › Diagnóstico de ubicación ›
Copiar el informe. Lleva horas, esperas y satélites, y no dice dónde has estado.

**Instala `Atajo-2.0.0-RC5.apk` encima de la que tengas.** Conserva los datos.

## 1. El mapa

| # | Haz esto | Tiene que pasar | Incidencia |
| ---: | --- | --- | --- |
| 1 | Abre Atajo y arrastra el mapa con un dedo, nada más salir | Va pegado al dedo y sigue un poco al soltar | 002 |
| 2 | Junta y separa dos dedos diez veces, deprisa y despacio | Amplía y aleja sin quedarse parado | 016 |
| 3 | Mientras mueves el mapa, mira los iconos y los nombres | Igual de nítidos que con el mapa quieto | 003 |
| 4 | Busca «restaurantes». Con la lista abierta, mueve el mapa y pulsa «Buscar aquí» | El botón contesta a la primera | 010 |
| 5 | Repite del 1 al 4 con cada perfil de Ajustes › Almacenamiento y rendimiento | En ninguno se bloquea, tampoco en Ahorro | 002, 004 |
| 6 | Con una ruta simulada en marcha, arrastra el mapa y pulsa «Centrar» | Se mueve y vuelve | 002 |

## 2. Minimizar y ventanas

| # | Haz esto | Tiene que pasar | Incidencia |
| ---: | --- | --- | --- |
| 7 | Con una lista de resultados a medias, sal al inicio de Android y vuelve a los diez segundos | Vuelves a la misma lista, por donde ibas. Cuenta los segundos | 031 |
| 8 | Lo mismo tras diez minutos usando otras aplicaciones | Lo mismo | 031 |
| 9 | Con una ruta simulada, minimiza | Sale la ventana pequeña con la ruta entera, **sin tener que tocarla** | 030 |
| 10 | Pantalla partida, y mueve la línea que separa las dos | El mapa ocupa siempre su hueco, sin franjas ni estirones | 032 |
| 11 | Ventana flotante o libre, si tu aparato la tiene: cambia el tamaño por una esquina | Lo mismo | 032 |
| 12 | Gira el aparato en el mapa, en una ficha y en Ajustes | Todo se recoloca | 030 |

## 3. Sin internet

| # | Haz esto | Tiene que pasar | Incidencia |
| ---: | --- | --- | --- |
| 13 | Menú completo › Mapas sin conexión. Descarga tu comunidad autónoma | Una sola descarga, y se ve por dónde va | 022, 023 |
| 14 | A mitad, quita la wifi y ponla otra vez | Dice que se ha parado y sigue donde iba | 023 |
| 15 | Busca allí un pueblo, una isla y un país pequeño | Aparecen, o dice que no hay datos | 024 |
| 16 | Pon el modo avión, enciende la ubicación y mira el mapa de lo descargado | Se ve el mapa con sus calles, **no en blanco** | 025 |
| 17 | En modo avión, busca «farmacias» y calcula una ruta de 50 km | Cuenta los segundos de cada cosa | 025 |

## 4. El GPS sin internet

Esta es la que no se ha podido reproducir en ningún emulador, así que es la que más falta hace. Al aire libre, o en un coche **con otra persona conduciendo**.

| # | Haz esto | Tiene que pasar | Incidencia |
| ---: | --- | --- | --- |
| 18 | Por la mañana, con el aparato parado desde el día anterior, pon el modo avión y abre Atajo al aire libre. **No lo cierres** | La posición sale sola. Sin internet puede tardar un par de minutos: apunta cuántos | 026 |
| 19 | Con lo descargado, en modo avión y con la ubicación encendida, empieza una ruta y muévete 15 minutos | No dice «Sin señal GPS» si hay cielo a la vista | 026 |
| 20 | Sigue hasta una hora, a ratos con la pantalla apagada | La posición no se queda clavada | 033 |
| 21 | Métete en un garaje o un túnel y sal | Dentro dice que la posición es calculada; al salir se corrige sola | 026 |
| 22 | Quita el modo avión sin parar la ruta | Sigue guiando, sin cortes | — |

Falle o no, al acabar abre Ajustes › Navegación › Diagnóstico de ubicación y pulsa «Copiar el informe». El apartado «Cómo ha ido la señal» dice cuántas posiciones han llegado con y sin
internet, cuál ha sido la espera más larga y, en cada hueco, cuántos satélites se veían y qué lo causaba. **Con ese texto se puede cerrar la incidencia 033 o encontrar la causa.**

## 5. El buscador

| # | Escribe | Tiene que salir | Incidencia |
| ---: | --- | --- | --- |
| 23 | karting gp león · karting de valdesogo | «Karting GP León», el primero las dos veces. Mira si el punto es el del circuito: es el del mapa del IGN | 007 |
| 24 | bar de barrillos del curueño | Los bares de Barrillos. **«El Gato Negro» no saldrá**: no está en ninguna fuente abierta | 008 |
| 25 | chinos | Bazares y restaurantes, por separado | 013 |
| 26 | shushi · italianos · farmasia de guardia | Sushi, restaurantes italianos y farmacias de guardia o abiertas | 009, 015 |
| 27 | gasolinera de la a-6 · restaurante cerca de la catedral | Las de esa carretera; los de al lado de la catedral | 008 |
| 28 | Cinco negocios de tu barrio, mal escritos a propósito | El tuyo, y no uno de otro país | 015 |
| 29 | pharmacy near me · Apotheke in Berlin | Farmacias de aquí, y de Berlín | 012 |

## 6. Ver y viajar

| # | Haz esto | Tiene que pasar | Incidencia |
| ---: | --- | --- | --- |
| 30 | Abre «Qué ver cerca», ciérralo y ábrelo otra vez | La primera vez se ve cómo encuentra sitios; la segunda sale al momento | 021, 029 |
| 31 | Busca «Torre Eiffel» y «museos de Roma» desde aquí | Los de París y Roma, con su guía | 020 |
| 32 | Prepara un viaje de un día | Se ve lo que va haciendo y se puede cancelar | 017 |
| 33 | Arrastra una visita por el asa, quita otra y deshaz | Cambian el orden y las horas | 018 |
| 34 | Empieza el día y simula la llegada a la primera visita | Para, te enseña el sitio y sigue cuando lo pides | 019 |

## 7. Ajustes, idiomas y entrada

| # | Haz esto | Tiene que pasar | Incidencia |
| ---: | --- | --- | --- |
| 35 | Baja en Ajustes, entra en un apartado, abre una opción y vuelve | Estás donde estabas | 005 |
| 36 | Mira «Cómo aciertan tus viajes» y los demás apartados | Todo alineado | 001, 006 |
| 37 | Ajustes › General › Idioma: elige inglés, date una vuelta y vuelve al español | Todo cambia, también la voz | 011 |
| 38 | Cierra Atajo del todo y ábrelo tres veces | La línea del icono se dibuja y no molesta. Cuenta los segundos hasta poder tocar | 027 |
| 39 | Empieza una ruta | El trazo recorre la pantalla mientras baja la cámara, sin esperar | 028 |

## Lo que cerraría cada cosa

| | Hace falta |
| --- | --- |
| Las seis críticas del mapa y del GPS | Los bloques 1, 3 y 4 en verde en **dos aparatos distintos** |
| Las de ventanas | El bloque 2 en el aparato donde falló |
| Batería y temperatura | Una hora de ruta con la pantalla encendida: porcentaje al empezar y al acabar, y si quema al tocarlo. Repetir con la RC3 o con otra aplicación en las mismas condiciones |
| Camiones | El [protocolo de carretera](protocolo-carretera.md) con conductores profesionales |

**Atajo no se da por estable hasta entonces.**

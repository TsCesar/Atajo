# Cobertura mundial: qué hay en cada país y qué falta

Escrito desde lo publicado con [`cobertura_mundial.py`](../tools/informes/cobertura_mundial.py). Mapas del 30/12/2026 y lugares del
30/12/2026. Los tamaños y las versiones de cada fichero están en [`catalogo-mapas.md`](catalogo-mapas.md).

## 1. En una página

| | RC3 (25/12/2026) | RC4 (29/12/2026) | RC5 |
| --- | ---: | ---: | ---: |
| Países y territorios con mapa, rutas y búsqueda sin conexión | 87 | 235 | **239** |
| Países y territorios con lugares | 87 | 235 | **239** |
| Lugares | 102 millones | 117,8 millones | **117,8 millones** |
| Zonas de mapa | 1.502 | 2.224 | **2.228** |
| Redes de carreteras entre países | 18 | 30 | **30** |
| Parejas de países entre los que se calcula una ruta sin conexión | — | 1.251 | **1.251**, 18 de ellas con transbordador |

El catálogo son los países y territorios que tienen datos propios en OpenStreetMap: 240. Falta Isla Bouvet.

**Que un país esté no quiere decir que esté completo.** Los mapas, los sentidos, los límites y los negocios son los que alguien ha registrado allí
en datos abiertos. La tabla dice de cada territorio lo que se sabe medir; lo que no, que es si falta una calle o un negocio, solo se
ve comparando con otra fuente ([`informe-live-places.md`](informe-live-places.md)).

## 2. Qué funciona en todas partes

En todos los de la tabla: mapa con calles y nombres, rutas en coche, moto, bici, a pie y en vehículo grande, navegación por voz en los nueve idiomas de la aplicación, búsqueda de
sitios y direcciones en 66 idiomas, tipos de sitio, guía de qué ver, y todo ello también sin conexión si se descarga.

## 3. Qué solo hay en algunos

| Función | Dónde |
| --- | --- |
| Portales comprobados en un servicio oficial | España, Estados Unidos, Francia, Noruega, Países Bajos, Reino Unido, Suiza (en el Reino Unido, códigos postales) |
| Registros oficiales de establecimientos | España, Portugal (Lisboa), Francia, Reino Unido, Irlanda, Italia (gasolineras y Milán), Alemania (puntos de recarga), Estados Unidos (alimentación y cuatro ciudades), Canadá (tres ciudades), México, Argentina (Buenos Aires), Japón (los municipios que lo publican), Singapur (centros de comida) y Australia (Melbourne). En 49 países de África, los centros públicos de salud |
| Precio del combustible | España |
| Incidencias oficiales en directo | España, Francia, Países Bajos, Alemania (autopistas), Finlandia y Londres |
| Atascos en directo | Donde llega TomTom, con una clave propia |
| Calendario de restricciones a camiones por tramos | España (2026), sin Cataluña |
| Prohibiciones generales a camiones | Alemania, Francia, Italia, Suiza |
| Límites de velocidad propios de camiones, furgonetas y remolques | 31 países de Europa: Alemania, Austria, Bulgaria, Bélgica, Chequia, Chipre, Croacia, Dinamarca, Eslovaquia, Eslovenia, España, Estonia, Finlandia, Francia, Grecia, Hungría, Irlanda, Italia, Letonia, Liechtenstein, Lituania, Luxemburgo, Noruega, Países Bajos, Polonia, Portugal, Reino Unido, Rumanía, Serbia, Suecia, Suiza |
| Zonas de bajas emisiones | España (54), Francia (37), Alemania (32), Países Bajos (21), Reino Unido (12), Italia (8), Grecia (6), Bélgica (4), Dinamarca (4), Polonia (4), Irán (3), Bulgaria (3), China (3), Tailandia (2), Portugal (2), Bolivia (1), Lituania (1), Indonesia (1), Kazajistán (1) |
| Agenda de actos | Castilla y León, Euskadi, Cataluña, Madrid y Francia |
| Radares | En todas partes **menos en Alemania, Francia, Suiza**, donde no está permitido avisar de ellos |

## 4. Avisos

| | Significa | Territorios |
| --- | --- | ---: |
| **H** | Casi ningún sitio dice su horario (menos del 2 %) | 102 |
| **F** | Casi nada de lo que ver tiene foto (menos del 1 %) | 118 |
| **C** | Menos de cincuenta restricciones para vehículos grandes registradas: no hay con qué comprobar una ruta de camión, y la aplicación lo dice | 113 |
| **M** | Sin límites de municipios: se busca por cercanía, no por municipio | 12 |
| **I** | Sin carreteras publicadas a otro país: islas, fronteras cerradas o pasos con permiso especial (a una isla se llega en transbordador si se descargan las dos orillas, apartado 6) | 85 |

«Otros países» es a cuántos se puede ir con una ruta calculada sin conexión (los de su lado, en el apartado 6). «Con horario» es sobre todos los
lugares, también los que no lo tienen por naturaleza, como un parque o un aparcamiento. Fechas: del mapa y de los lugares.

## 5. País por país

### Europa (53)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Albania | 95 MB | 38 | 78.441 | 3,9 % | 12.585 | 778 | 1.960 | 22/12/2026 · 29/12/2026 |  |
| Alemania | 6,21 GB | 38 | 8.641.457 | 7,7 % | 1.476.670 | 384.221 | 336.037 | 23/12/2026 · 29/12/2026 |  |
| Andorra | 5 MB | 38 | 6.718 | 2,5 % | 1.606 | 333 | 22 | 29/12/2026 · 29/12/2026 | C |
| Austria | 1,12 GB | 38 | 1.013.051 | 7,5 % | 202.209 | 67.576 | 28.106 | 22/12/2026 · 28/12/2026 |  |
| Bélgica | 751 MB | 38 | 1.014.009 | 4,6 % | 115.290 | 21.794 | 29.003 | 07/12/2026 · 28/12/2026 |  |
| Bielorrusia | 707 MB | 42 | 278.853 | 18,6 % | 30.620 | 255 | 33.961 | 27/12/2026 · 28/12/2026 | F |
| Bosnia y Herzegovina | 257 MB | 38 | 116.794 | 3,8 % | 22.507 | 1.267 | 1.438 | 22/12/2026 · 24/12/2026 |  |
| Bulgaria | 340 MB | 38 | 293.349 | 8,4 % | 46.510 | 3.733 | 7.012 | 22/12/2026 · 29/12/2026 |  |
| Chequia | 1,08 GB | 38 | 889.909 | 7,7 % | 279.250 | 161.738 | 39.105 | 22/12/2026 · 28/12/2026 |  |
| Chipre | 61 MB | 0 | 92.104 | 3,4 % | 13.214 | 436 | 998 | 22/12/2026 · 29/12/2026 | I |
| Croacia | 396 MB | 38 | 294.766 | 5,1 % | 60.919 | 3.231 | 3.524 | 22/12/2026 · 28/12/2026 |  |
| Dinamarca | 548 MB | 38 | 613.507 | 3,7 % | 109.378 | 12.127 | 5.761 | 23/12/2026 · 28/12/2026 |  |
| Eslovaquia | 469 MB | 38 | 414.055 | 9,4 % | 82.172 | 13.560 | 16.924 | 22/12/2026 · 28/12/2026 |  |
| Eslovenia | 354 MB | 38 | 148.248 | 5,5 % | 43.520 | 5.216 | 3.258 | 22/12/2026 · 28/12/2026 |  |
| España | 2,72 GB | 38 | 4.326.530 | 2,2 % | 565.698 | 107.560 | 76.337 | 28/12/2026 · 30/12/2026 |  |
| Estonia | 232 MB | 42 | 110.933 | 8,3 % | 25.727 | 3.554 | 1.528 | 22/12/2026 · 29/12/2026 |  |
| Finlandia | 1,55 GB | 42 | 588.684 | 4,7 % | 136.947 | 8.921 | 7.638 | 28/12/2026 · 28/12/2026 |  |
| Francia | 6,01 GB | 38 | 7.282.863 | 6,3 % | 786.234 | 199.377 | 122.561 | 22/12/2026 · 29/12/2026 |  |
| Georgia | 221 MB | 18 | 123.521 | 9,0 % | 21.326 | 1.706 | 821 | 23/12/2026 · 29/12/2026 |  |
| Gibraltar | 749 kB | 0 | 2.767 | 2,0 % | 615 | 0 | 15 | 27/12/2026 · 28/12/2026 | H F C I |
| Grecia | 626 MB | 38 | 674.030 | 2,8 % | 120.586 | 8.290 | 5.353 | 22/12/2026 · 28/12/2026 |  |
| Guayana Francesa | 24 MB | 10 | 10.610 | 11,0 % | 1.398 | 0 | 59 | 27/12/2026 · 28/12/2026 | F |
| Guernsey | 2 MB | 0 | 3.417 | 2,1 % | 549 | 14 | 44 | 28/12/2026 · 28/12/2026 | C I |
| Hungría | 549 MB | 38 | 560.948 | 8,5 % | 96.403 | 7.008 | 15.874 | 22/12/2026 · 29/12/2026 |  |
| Irlanda | 467 MB | 1 | 388.948 | 3,3 % | 63.924 | 6.255 | 3.719 | 22/12/2026 · 28/12/2026 |  |
| Isla de Man | 8 MB | 0 | 7.715 | 4,3 % | 1.627 | 72 | 247 | 27/12/2026 · 28/12/2026 | I |
| Islandia | 184 MB | 0 | 46.742 | 6,4 % | 14.451 | 966 | 588 | 22/12/2026 · 28/12/2026 | I |
| Islas Feroe | 13 MB | 0 | 7.923 | 3,1 % | 1.352 | 28 | 97 | 27/12/2026 · 28/12/2026 | I |
| Italia | 3,04 GB | 38 | 5.213.506 | 2,2 % | 643.609 | 98.608 | 59.447 | 22/12/2026 · 29/12/2026 |  |
| Jersey | 3 MB | 0 | 5.313 | 8,8 % | 863 | 29 | 44 | 27/12/2026 · 28/12/2026 | C I |
| Kosovo | 55 MB | 38 | 44.946 | 8,6 % | 4.944 | 375 | 107 | 22/12/2026 · 29/12/2026 |  |
| Letonia | 250 MB | 42 | 203.065 | 5,1 % | 30.774 | 8.571 | 2.460 | 22/12/2026 · 29/12/2026 |  |
| Liechtenstein | 4 MB | 38 | 4.459 | 5,7 % | 795 | 117 | 57 | 27/12/2026 · 29/12/2026 |  |
| Lituania | 418 MB | 42 | 155.703 | 6,4 % | 28.412 | 4.719 | 3.409 | 22/12/2026 · 29/12/2026 |  |
| Luxemburgo | 52 MB | 38 | 54.558 | 6,8 % | 8.745 | 1.684 | 4.246 | 22/12/2026 · 28/12/2026 |  |
| Macedonia del Norte | 58 MB | 38 | 67.918 | 2,6 % | 13.782 | 2.497 | 465 | 22/12/2026 · 29/12/2026 |  |
| Malta | 10 MB | 0 | 32.389 | 5,2 % | 5.313 | 1.131 | 206 | 22/12/2026 · 29/12/2026 | I |
| Moldavia | 173 MB | 38 | 75.974 | 7,9 % | 11.839 | 1.309 | 618 | 22/12/2026 · 29/12/2026 |  |
| Mónaco | 867 kB | 0 | 3.285 | 7,8 % | 446 | 17 | 148 | 27/12/2026 · 28/12/2026 | I |
| Montenegro | 62 MB | 38 | 49.325 | 4,9 % | 12.343 | 324 | 258 | 22/12/2026 · 29/12/2026 |  |
| Noruega | 2,23 GB | 42 | 711.076 | 3,6 % | 219.628 | 16.136 | 7.579 | 28/12/2026 · 28/12/2026 |  |
| Países Bajos | 1,23 GB | 38 | 1.732.182 | 4,5 % | 180.334 | 3.247 | 30.076 | 22/12/2026 · 28/12/2026 |  |
| Polonia | 2,98 GB | 38 | 2.267.132 | 7,4 % | 361.708 | 82.942 | 187.005 | 23/12/2026 · 28/12/2026 |  |
| Portugal | 735 MB | 38 | 708.480 | 5,5 % | 104.200 | 14.385 | 4.891 | 22/12/2026 · 29/12/2026 |  |
| Reino Unido | 3,03 GB | 1 | 5.941.486 | 2,3 % | 986.271 | 211.360 | 70.002 | 22/12/2026 · 28/12/2026 |  |
| Rumanía | 702 MB | 38 | 528.415 | 5,1 % | 85.784 | 5.616 | 21.665 | 22/12/2026 · 28/12/2026 |  |
| Rusia | 9,41 GB | 10 | 2.826.067 | 17,1 % | 421.994 | 2.546 | 25.439 | 27/12/2026 · 28/12/2026 | F |
| San Marino | 2 MB | 38 | 3.294 | 2,5 % | 412 | 7 | 6 | 29/12/2026 · 28/12/2026 | C |
| Serbia | 383 MB | 38 | 203.216 | 12,0 % | 36.338 | 4.223 | 5.532 | 22/12/2026 · 29/12/2026 |  |
| Suecia | 2,25 GB | 38 | 1.032.497 | 3,2 % | 163.665 | 1.569 | 70.742 | 22/12/2026 · 28/12/2026 | F |
| Suiza | 888 MB | 38 | 1.058.981 | 5,9 % | 130.177 | 30.282 | 18.040 | 22/12/2026 · 28/12/2026 |  |
| Turquía | 1,38 GB | 46 | 2.361.907 | 1,1 % | 265.420 | 811 | 5.591 | 22/12/2026 · 28/12/2026 | H F |
| Ucrania | 1,78 GB | 42 | 802.632 | 10,0 % | 127.587 | 1.195 | 11.667 | 28/12/2026 · 29/12/2026 | F | 

### Norteamérica (8)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Bermudas | 2 MB | 0 | 4.007 | 2,5 % | 1.249 | 14 | 5 | 27/12/2026 · 29/12/2026 | C I |
| Canadá | 10,78 GB | 2 | 2.564.256 | 2,8 % | 387.937 | 1.154 | 108.195 | 23/12/2026 · 28/12/2026 | F |
| Estados Unidos | 19,46 GB | 2 | 10.044.818 | 5,6 % | 1.836.443 | 143.880 | 1.222.966 | 23/12/2026 · 29/12/2026 |  |
| Groenlandia | 129 MB | 0 | 13.187 | 1,3 % | 9.691 | 19 | 2 | 27/12/2026 · 28/12/2026 | H F C I |
| Islas Vírgenes de EE. UU. | 4 MB | 0 | 5.950 | 1,1 % | 1.385 | 5 | 0 | 27/12/2026 · 28/12/2026 | H F C I |
| México | 1,54 GB | 9 | 3.566.783 | 0,6 % | 281.599 | 74 | 8.530 | 22/12/2026 · 28/12/2026 | H F |
| Puerto Rico | 70 MB | 0 | 135.158 | 1,4 % | 20.867 | 22 | 30 | 22/12/2026 · 29/12/2026 | H F C I |
| San Pedro y Miquelón | 2 MB | 0 | 752 | 5,7 % | 180 | 4 | 0 | 27/12/2026 · 28/12/2026 | C I | 

### Sudamérica (13)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Argentina | 1,04 GB | 10 | 1.236.413 | 1,9 % | 160.706 | 4.778 | 11.726 | 22/12/2026 · 29/12/2026 | H |
| Bolivia | 425 MB | 10 | 201.749 | 3,3 % | 35.206 | 636 | 1.171 | 23/12/2026 · 29/12/2026 |  |
| Brasil | 4,18 GB | 10 | 6.630.876 | 0,8 % | 689.648 | 10.641 | 26.665 | 23/12/2026 · 29/12/2026 | H |
| Chile | 624 MB | 10 | 556.575 | 1,3 % | 93.441 | 3.983 | 6.784 | 22/12/2026 · 29/12/2026 | H |
| Colombia | 614 MB | 10 | 910.406 | 1,2 % | 100.056 | 129 | 6.157 | 28/12/2026 · 29/12/2026 | H F |
| Ecuador | 288 MB | 10 | 383.666 | 4,0 % | 40.998 | 491 | 814 | 22/12/2026 · 29/12/2026 |  |
| Guyana | 27 MB | 1 | 12.671 | 2,0 % | 1.875 | 4 | 19 | 27/12/2026 · 28/12/2026 | H F C |
| Islas Malvinas | 12 MB | 0 | 1.923 | 0,5 % | 1.176 | 4 | 0 | 27/12/2026 · 28/12/2026 | H F C M I |
| Paraguay | 150 MB | 10 | 159.804 | 1,8 % | 18.138 | 111 | 351 | 23/12/2026 · 29/12/2026 | H F |
| Perú | 609 MB | 10 | 706.434 | 0,9 % | 85.248 | 2.412 | 3.587 | 22/12/2026 · 29/12/2026 | H |
| Surinam | 32 MB | 1 | 12.840 | 2,7 % | 1.105 | 11 | 8 | 27/12/2026 · 28/12/2026 | F C |
| Uruguay | 92 MB | 10 | 90.272 | 2,7 % | 12.698 | 1.841 | 296 | 22/12/2026 · 29/12/2026 |  |
| Venezuela | 295 MB | 10 | 181.763 | 4,2 % | 35.062 | 1.161 | 15.274 | 22/12/2026 · 29/12/2026 |  | 

### Asia (49)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Afganistán | 211 MB | 13 | 45.616 | 0,6 % | 25.025 | 187 | 171 | 27/12/2026 · 29/12/2026 | H F |
| Arabia Saudí | 371 MB | 7 | 251.706 | 1,7 % | 45.567 | 111 | 4.777 | 27/12/2026 · 29/12/2026 | H F |
| Armenia | 78 MB | 8 | 60.178 | 9,7 % | 9.034 | 1.854 | 293 | 27/12/2026 · 29/12/2026 |  |
| Azerbaiyán | 134 MB | 8 | 91.249 | 5,5 % | 10.984 | 1.094 | 440 | 28/12/2026 · 29/12/2026 |  |
| Bangladés | 367 MB | 3 | 360.830 | 1,2 % | 38.579 | 952 | 335 | 27/12/2026 · 29/12/2026 | H |
| Baréin | 34 MB | 7 | 26.203 | 1,0 % | 2.871 | 45 | 4.739 | 27/12/2026 · 29/12/2026 | H |
| Birmania (Myanmar) | 634 MB | 11 | 212.230 | 1,7 % | 42.967 | 40 | 60 | 23/12/2026 · 28/12/2026 | H F |
| Brunéi | 24 MB | 1 | 15.487 | 3,6 % | 1.349 | 79 | 7.720 | 27/12/2026 · 29/12/2026 |  |
| Bután | 46 MB | 3 | 11.576 | 2,9 % | 1.930 | 73 | 8 | 27/12/2026 · 29/12/2026 | C |
| Camboya | 87 MB | 6 | 136.387 | 1,3 % | 9.000 | 72 | 57 | 27/12/2026 · 28/12/2026 | H F |
| Catar | 71 MB | 0 | 36.011 | 1,4 % | 3.975 | 52 | 4.739 | 23/12/2026 · 29/12/2026 | H I |
| China | 5,58 GB | 7 | 1.693.298 | 1,2 % | 308.612 | 1.289 | 18.943 | 27/12/2026 · 28/12/2026 | H F |
| Corea del Norte | 167 MB | 0 | 13.870 | 0,8 % | 3.449 | 394 | 111 | 27/12/2026 · 29/12/2026 | H I |
| Corea del Sur | 760 MB | 0 | 1.026.990 | 1,4 % | 133.070 | 3.815 | 19.115 | 22/12/2026 · 29/12/2026 | H I |
| Emiratos Árabes Unidos | 153 MB | 7 | 214.173 | 2,6 % | 19.080 | 147 | 4.739 | 23/12/2026 · 29/12/2026 | F |
| Filipinas | 748 MB | 0 | 1.561.906 | 1,6 % | 175.760 | 1.373 | 15.790 | 23/12/2026 · 29/12/2026 | H F I |
| Hong Kong | 41 MB | 0 | 180.738 | 1,8 % | 24.686 | 117 | 4.262 | 27/12/2026 · 28/12/2026 | H F I |
| India | 4,21 GB | 3 | 5.614.228 | 0,8 % | 469.740 | 1.221 | 13.670 | 23/12/2026 · 29/12/2026 | H F |
| Indonesia | 2,18 GB | 2 | 2.637.417 | 0,8 % | 357.703 | 2.308 | 2.608 | 23/12/2026 · 29/12/2026 | H F |
| Irak | 300 MB | 15 | 225.323 | 5,4 % | 21.615 | 167 | 983 | 27/12/2026 · 28/12/2026 | F |
| Irán | 802 MB | 8 | 383.210 | 9,4 % | 62.998 | 299 | 3.242 | 27/12/2026 · 28/12/2026 | F |
| Israel | 166 MB | 5 | 234.860 | 1,3 % | 37.622 | 3.599 | 906 | 23/12/2026 · 29/12/2026 | H |
| Japón | 3,38 GB | 0 | 5.359.863 | 2,0 % | 568.029 | 62.497 | 11.107 | 22/12/2026 · 29/12/2026 | I |
| Jordania | 57 MB | 12 | 87.901 | 1,0 % | 7.567 | 212 | 286 | 23/12/2026 · 29/12/2026 | H |
| Kazajistán | 556 MB | 20 | 176.426 | 9,7 % | 24.047 | 813 | 671 | 27/12/2026 · 29/12/2026 |  |
| Kirguistán | 159 MB | 11 | 41.732 | 7,6 % | 6.726 | 38 | 104 | 27/12/2026 · 28/12/2026 | F |
| Kuwait | 53 MB | 7 | 38.138 | 1,7 % | 4.630 | 29 | 4.777 | 27/12/2026 · 29/12/2026 | H F |
| Laos | 121 MB | 11 | 53.929 | 2,6 % | 6.276 | 123 | 36 | 27/12/2026 · 29/12/2026 | C |
| Líbano | 65 MB | 5 | 72.399 | 1,1 % | 10.731 | 314 | 34 | 25/12/2026 · 29/12/2026 | H C |
| Macao | 3 MB | 0 | 17.133 | 3,6 % | 2.082 | 4 | 416 | 27/12/2026 · 28/12/2026 | F I |
| Malasia | 484 MB | 8 | 1.060.937 | 1,4 % | 94.889 | 759 | 7.647 | 23/12/2026 · 29/12/2026 | H F |
| Maldivas | 5 MB | 0 | 7.566 | 5,1 % | 2.648 | 2 | 1 | 28/12/2026 · 28/12/2026 | F C M I |
| Mongolia | 137 MB | 16 | 55.012 | 3,0 % | 5.828 | 64 | 64 | 27/12/2026 · 28/12/2026 |  |
| Nepal | 529 MB | 10 | 226.840 | 3,9 % | 20.607 | 87 | 333 | 27/12/2026 · 28/12/2026 | F |
| Omán | 96 MB | 7 | 40.054 | 2,3 % | 5.943 | 26 | 4.777 | 27/12/2026 · 28/12/2026 | F |
| Pakistán | 514 MB | 8 | 339.902 | 1,1 % | 28.713 | 176 | 254 | 27/12/2026 · 28/12/2026 | H F |
| Singapur | 91 MB | 6 | 366.137 | 5,7 % | 49.167 | 314 | 7.720 | 27/12/2026 · 29/12/2026 | F M |
| Siria | 203 MB | 13 | 57.771 | 2,1 % | 11.272 | 208 | 46 | 27/12/2026 · 28/12/2026 | C |
| Sri Lanka | 195 MB | 0 | 183.000 | 1,3 % | 22.941 | 558 | 105 | 27/12/2026 · 29/12/2026 | H I |
| Tailandia | 854 MB | 6 | 2.450.175 | 0,7 % | 224.975 | 3.747 | 2.131 | 22/12/2026 · 29/12/2026 | H |
| Taiwán | 511 MB | 0 | 1.156.567 | 3,6 % | 106.334 | 216 | 2.200 | 28/12/2026 · 28/12/2026 | F I |
| Tayikistán | 104 MB | 5 | 20.699 | 4,5 % | 3.579 | 34 | 51 | 27/12/2026 · 28/12/2026 | F |
| Territorio Británico del Océano Índico | 384 kB | 0 | 322 | 1,2 % | 223 | 1 | 0 | 29/12/2026 · 29/12/2026 | H F C M I |
| Territorios Palestinos | 176 MB | 5 | 45.519 | 3,6 % | 5.789 | 382 | 906 | 27/12/2026 · 28/12/2026 |  |
| Timor-Leste | 22 MB | 1 | 8.326 | 1,8 % | 1.049 | 9 | 0 | 27/12/2026 · 28/12/2026 | H F C |
| Turkmenistán | 58 MB | 5 | 12.698 | 7,2 % | 1.570 | 29 | 20 | 27/12/2026 · 28/12/2026 | C |
| Uzbekistán | 282 MB | 5 | 104.067 | 10,6 % | 7.963 | 95 | 1.266 | 27/12/2026 · 28/12/2026 |  |
| Vietnam | 875 MB | 11 | 1.721.737 | 0,5 % | 83.859 | 526 | 7.285 | 23/12/2026 · 29/12/2026 | H F |
| Yemen | 185 MB | 7 | 112.671 | 1,4 % | 9.965 | 19 | 15 | 27/12/2026 · 28/12/2026 | H F C | 

### África (57)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Angola | 177 MB | 9 | 45.345 | 1,8 % | 5.394 | 97 | 3.569 | 27/12/2026 · 29/12/2026 | H |
| Argelia | 410 MB | 1 | 236.753 | 5,2 % | 34.949 | 369 | 286 | 23/12/2026 · 29/12/2026 |  |
| Benín | 71 MB | 14 | 38.398 | 1,0 % | 3.373 | 132 | 9 | 27/12/2026 · 29/12/2026 | H C |
| Botsuana | 109 MB | 9 | 20.583 | 1,3 % | 2.616 | 11 | 10 | 27/12/2026 · 29/12/2026 | H F C |
| Burkina Faso | 178 MB | 14 | 47.179 | 0,7 % | 5.289 | 72 | 30 | 27/12/2026 · 29/12/2026 | H C |
| Burundi | 68 MB | 9 | 9.459 | 3,6 % | 1.762 | 20 | 1 | 27/12/2026 · 29/12/2026 | C |
| Cabo Verde | 16 MB | 0 | 9.742 | 2,6 % | 2.620 | 76 | 1 | 23/12/2026 · 29/12/2026 | C I |
| Camerún | 402 MB | 7 | 71.181 | 0,9 % | 8.086 | 54 | 12 | 27/12/2026 · 29/12/2026 | H F C |
| Chad | 179 MB | 7 | 34.336 | 0,6 % | 3.154 | 16 | 1 | 27/12/2026 · 29/12/2026 | H F C |
| Comoras | 4 MB | 0 | 2.305 | 1,8 % | 679 | 14 | 0 | 27/12/2026 · 29/12/2026 | H C I |
| Congo | 59 MB | 7 | 12.393 | 1,0 % | 1.431 | 6 | 1 | 27/12/2026 · 29/12/2026 | H F C |
| Costa de Marfil | 145 MB | 14 | 93.856 | 2,3 % | 7.843 | 24 | 965 | 27/12/2026 · 29/12/2026 | F |
| Egipto | 440 MB | 11 | 357.471 | 0,7 % | 29.777 | 2.097 | 69 | 22/12/2026 · 29/12/2026 | H |
| Eritrea | 36 MB | 12 | 3.631 | 0,9 % | 1.250 | 13 | 6 | 27/12/2026 · 29/12/2026 | H C |
| Esuatini | 29 MB | 9 | 5.229 | 0,4 % | 561 | 2 | 1 | 27/12/2026 · 29/12/2026 | H F C |
| Etiopía | 276 MB | 12 | 64.479 | 5,0 % | 14.482 | 84 | 10 | 27/12/2026 · 29/12/2026 | F C |
| Gabón | 50 MB | 7 | 10.357 | 6,1 % | 1.318 | 17 | 25 | 27/12/2026 · 29/12/2026 | C |
| Gambia | 34 MB | 14 | 5.402 | 1,9 % | 732 | 4 | 42 | 27/12/2026 · 29/12/2026 | H F C |
| Ghana | 193 MB | 14 | 87.141 | 4,9 % | 14.536 | 50 | 96 | 27/12/2026 · 29/12/2026 | F |
| Guinea | 194 MB | 14 | 34.077 | 1,6 % | 2.816 | 8 | 21 | 27/12/2026 · 29/12/2026 | H F C |
| Guinea Ecuatorial | 10 MB | 7 | 2.015 | 1,7 % | 436 | 8 | 0 | 28/12/2026 · 29/12/2026 | H C |
| Guinea-Bisáu | 22 MB | 14 | 2.678 | 0,7 % | 366 | 2 | 1 | 28/12/2026 · 29/12/2026 | H F C |
| Kenia | 451 MB | 9 | 190.183 | 3,5 % | 16.699 | 175 | 66 | 23/12/2026 · 29/12/2026 |  |
| Lesoto | 116 MB | 9 | 21.735 | 1,8 % | 2.553 | 30 | 14 | 27/12/2026 · 29/12/2026 | H C |
| Liberia | 55 MB | 14 | 42.200 | 10,0 % | 1.933 | 25 | 0 | 27/12/2026 · 29/12/2026 | C |
| Libia | 145 MB | 6 | 68.116 | 3,9 % | 10.196 | 32 | 16 | 27/12/2026 · 28/12/2026 | F C |
| Madagascar | 639 MB | 0 | 63.628 | 1,1 % | 6.567 | 54 | 61 | 27/12/2026 · 29/12/2026 | H F I |
| Malaui | 189 MB | 9 | 22.113 | 3,3 % | 2.343 | 14 | 2 | 27/12/2026 · 29/12/2026 | F C |
| Mali | 365 MB | 14 | 54.466 | 1,2 % | 3.303 | 22 | 8 | 27/12/2026 · 29/12/2026 | H F C |
| Marruecos | 490 MB | 1 | 214.674 | 1,1 % | 34.750 | 1.034 | 235 | 22/12/2026 · 29/12/2026 | H |
| Mauricio | 13 MB | 0 | 27.596 | 1,4 % | 3.503 | 11 | 45 | 27/12/2026 · 29/12/2026 | H F C I |
| Mauritania | 56 MB | 15 | 14.464 | 1,4 % | 2.561 | 14 | 1 | 27/12/2026 · 29/12/2026 | H F C |
| Mayotte | 8 MB | 0 | 6.617 | 14,5 % | 1.054 | 0 | 20 | 27/12/2026 · 28/12/2026 | F C I |
| Mozambique | 308 MB | 9 | 32.045 | 6,2 % | 4.262 | 15 | 8 | 27/12/2026 · 29/12/2026 | F C |
| Namibia | 109 MB | 9 | 27.669 | 3,3 % | 4.827 | 43 | 44 | 27/12/2026 · 29/12/2026 | F C |
| Níger | 156 MB | 14 | 39.175 | 4,2 % | 2.578 | 9 | 116 | 27/12/2026 · 29/12/2026 | F |
| Nigeria | 829 MB | 21 | 238.035 | 0,6 % | 25.158 | 37 | 63 | 27/12/2026 · 29/12/2026 | H F |
| República Centroafricana | 223 MB | 7 | 10.474 | 0,2 % | 2.018 | 4 | 1 | 27/12/2026 · 29/12/2026 | H F C |
| República Democrática del Congo | 608 MB | 7 | 79.478 | 1,6 % | 14.107 | 44 | 39 | 27/12/2026 · 29/12/2026 | H F C |
| Reunión | 26 MB | 0 | 34.653 | 6,3 % | 4.764 | 210 | 126 | 27/12/2026 · 28/12/2026 | I |
| Ruanda | 85 MB | 9 | 10.725 | 1,9 % | 1.236 | 22 | 9 | 27/12/2026 · 29/12/2026 | H C |
| Santa Elena | 2 MB | 0 | 629 | 6,8 % | 309 | 5 | 0 | 27/12/2026 · 28/12/2026 | C I |
| Santo Tomé y Príncipe | 3 MB | 0 | 1.726 | 0,8 % | 480 | 6 | 0 | 28/12/2026 · 29/12/2026 | H C I |
| Senegal | 193 MB | 14 | 45.618 | 3,1 % | 6.223 | 49 | 42 | 23/12/2026 · 29/12/2026 | F C |
| Seychelles | 3 MB | 0 | 3.785 | 5,2 % | 971 | 2 | 3 | 28/12/2026 · 29/12/2026 | F C I |
| Sierra Leona | 63 MB | 14 | 19.778 | 1,5 % | 1.398 | 5 | 0 | 27/12/2026 · 29/12/2026 | H F C |
| Somalia | 382 MB | 9 | 21.845 | 1,0 % | 3.496 | 7 | 2 | 27/12/2026 · 29/12/2026 | H F C |
| Sudáfrica | 816 MB | 9 | 777.126 | 1,4 % | 76.778 | 1.694 | 1.564 | 22/12/2026 · 29/12/2026 | H |
| Sudán | 319 MB | 6 | 49.128 | 0,8 % | 14.867 | 23 | 2 | 27/12/2026 · 29/12/2026 | H F C |
| Sudán del Sur | 141 MB | 12 | 13.011 | 1,9 % | 1.587 | 5 | 2 | 27/12/2026 · 29/12/2026 | H F C |
| Tanzania | 924 MB | 9 | 181.875 | 24,3 % | 13.650 | 144 | 243 | 23/12/2026 · 29/12/2026 |  |
| Togo | 64 MB | 14 | 29.001 | 7,7 % | 3.739 | 10 | 13 | 27/12/2026 · 29/12/2026 | F C |
| Túnez | 198 MB | 1 | 108.250 | 1,2 % | 15.103 | 1.169 | 48 | 05/12/2026 · 29/12/2026 | H C |
| Uganda | 400 MB | 9 | 187.906 | 9,3 % | 9.656 | 32 | 156 | 25/12/2026 · 29/12/2026 | F |
| Yibuti | 9 MB | 12 | 3.513 | 1,5 % | 1.470 | 8 | 11 | 27/12/2026 · 29/12/2026 | H F C |
| Zambia | 316 MB | 9 | 54.867 | 1,7 % | 5.377 | 26 | 45 | 27/12/2026 · 29/12/2026 | H F C |
| Zimbabue | 177 MB | 9 | 43.229 | 2,1 % | 4.676 | 17 | 25 | 27/12/2026 · 29/12/2026 | F C | 

### Oceanía (24)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Australia | 1,95 GB | 0 | 1.927.794 | 2,5 % | 329.488 | 15.863 | 23.798 | 28/12/2026 · 29/12/2026 | I |
| Fiyi | 22 MB | 0 | 12.888 | 1,1 % | 2.670 | 5 | 0 | 28/12/2026 · 28/12/2026 | H F C I |
| Guam | 3 MB | 0 | 5.067 | 2,4 % | 993 | 3 | 2 | 27/12/2026 · 28/12/2026 | F C I |
| Islas Cook | 2 MB | 0 | 1.511 | 3,6 % | 338 | 1 | 0 | 29/12/2026 · 28/12/2026 | F C I |
| Islas Marianas del Norte | 2 MB | 0 | 1.503 | 0,9 % | 335 | 2 | 2 | 27/12/2026 · 28/12/2026 | H F C I |
| Islas Marshall | 2 MB | 0 | 2.407 | 0,8 % | 1.019 | 0 | 0 | 28/12/2026 · 28/12/2026 | H F C M I |
| Islas Pitcairn | 206 kB | 0 | 75 | 0,0 % | 44 | 0 | 0 | 28/12/2026 · 28/12/2026 | H F C M I |
| Islas Salomón | 19 MB | 0 | 3.577 | 0,6 % | 1.776 | 3 | 0 | 28/12/2026 · 28/12/2026 | H F C I |
| Kiribati | 3 MB | 0 | 1.074 | 4,7 % | 353 | 17 | 0 | 28/12/2026 · 29/12/2026 | C M I |
| Micronesia | 3 MB | 0 | 2.102 | 2,1 % | 788 | 2 | 1 | 29/12/2026 · 28/12/2026 | F C M I |
| Nauru | 336 kB | 0 | 336 | 5,1 % | 73 | 3 | 0 | 27/12/2026 · 28/12/2026 | C I |
| Niue | 689 kB | 0 | 377 | 6,1 % | 101 | 0 | 0 | 27/12/2026 · 28/12/2026 | F C I |
| Nueva Caledonia | 22 MB | 0 | 14.498 | 4,0 % | 2.579 | 2 | 89 | 28/12/2026 · 28/12/2026 | F I |
| Nueva Zelanda | 595 MB | 0 | 344.734 | 4,4 % | 76.465 | 8.830 | 2.073 | 22/12/2026 · 28/12/2026 | I |
| Palaos | 2 MB | 0 | 1.244 | 1,8 % | 433 | 1 | 0 | 28/12/2026 · 28/12/2026 | H F C I |
| Papúa Nueva Guinea | 124 MB | 0 | 35.827 | 0,5 % | 6.540 | 15 | 1 | 28/12/2026 · 28/12/2026 | H F C I |
| Polinesia Francesa | 19 MB | 0 | 13.827 | 4,1 % | 3.574 | 6 | 10 | 29/12/2026 · 28/12/2026 | F C I |
| Samoa | 4 MB | 0 | 4.951 | 0,5 % | 1.403 | 2 | 0 | 27/12/2026 · 28/12/2026 | H F C I |
| Samoa Americana | 1 MB | 0 | 1.018 | 0,7 % | 419 | 0 | 2 | 27/12/2026 · 29/12/2026 | H F C I |
| Tokelau | 476 kB | 0 | 155 | 0,0 % | 117 | 1 | 0 | 28/12/2026 · 28/12/2026 | H F C I |
| Tonga | 4 MB | 0 | 2.693 | 1,6 % | 855 | 3 | 0 | 28/12/2026 · 28/12/2026 | H F C I |
| Tuvalu | 483 kB | 0 | 277 | 2,5 % | 115 | 1 | 0 | 28/12/2026 · 28/12/2026 | F C I |
| Vanuatu | 9 MB | 0 | 4.344 | 1,6 % | 897 | 8 | 0 | 28/12/2026 · 28/12/2026 | H F C I |
| Wallis y Futuna | 795 kB | 0 | 456 | 1,8 % | 190 | 1 | 0 | 28/12/2026 · 28/12/2026 | H F C M I | 

### América Central y Caribe (33)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Anguila | 1 MB | 0 | 921 | 3,3 % | 226 | 1 | 1 | 27/12/2026 · 29/12/2026 | F C M I |
| Antigua y Barbuda | 3 MB | 0 | 3.656 | 1,7 % | 830 | 20 | 1 | 05/12/2026 · 29/12/2026 | H C I |
| Aruba | 4 MB | 0 | 8.073 | 2,4 % | 1.116 | 98 | 2 | 27/12/2026 · 29/12/2026 | C I |
| Bahamas | 18 MB | 0 | 15.467 | 2,1 % | 4.061 | 77 | 14 | 28/12/2026 · 29/12/2026 | C I |
| Barbados | 7 MB | 0 | 9.571 | 2,4 % | 1.495 | 53 | 3 | 09/12/2026 · 29/12/2026 | C I |
| Belice | 34 MB | 7 | 17.845 | 2,3 % | 2.656 | 92 | 40 | 28/12/2026 · 28/12/2026 | C |
| Caribe neerlandés | 3 MB | 0 | 2.876 | 3,6 % | 477 | 9 | 6 | 09/12/2026 · 29/12/2026 | C M I |
| Costa Rica | 79 MB | 7 | 186.249 | 2,0 % | 26.664 | 237 | 62 | 22/12/2026 · 29/12/2026 | H F |
| Cuba | 119 MB | 0 | 89.216 | 11,2 % | 13.144 | 497 | 326 | 22/12/2026 · 29/12/2026 | I |
| Curazao | 6 MB | 0 | 9.218 | 3,6 % | 1.343 | 6 | 21 | 27/12/2026 · 28/12/2026 | F C M I |
| Dominica | 3 MB | 0 | 2.704 | 1,9 % | 419 | 4 | 0 | 27/12/2026 · 28/12/2026 | H F C I |
| El Salvador | 48 MB | 7 | 88.254 | 1,7 % | 12.908 | 154 | 43 | 22/12/2026 · 29/12/2026 | H C |
| Granada (Caribe) | 3 MB | 0 | 2.916 | 3,0 % | 573 | 2 | 1 | 27/12/2026 · 28/12/2026 | F C I |
| Guadalupe | 19 MB | 0 | 18.929 | 6,1 % | 2.927 | 11 | 124 | 27/12/2026 · 28/12/2026 | F I |
| Guatemala | 205 MB | 7 | 144.230 | 1,3 % | 16.746 | 269 | 84 | 22/12/2026 · 29/12/2026 | H |
| Haití | 77 MB | 1 | 40.747 | 5,3 % | 5.212 | 17 | 110 | 27/12/2026 · 28/12/2026 | F |
| Honduras | 100 MB | 7 | 76.337 | 1,2 % | 11.133 | 81 | 39 | 22/12/2026 · 29/12/2026 | H F C |
| Islas Caimán | 2 MB | 0 | 4.499 | 2,6 % | 644 | 4 | 0 | 05/12/2026 · 29/12/2026 | F C I |
| Islas Turcas y Caicos | 2 MB | 0 | 2.143 | 1,3 % | 425 | 0 | 0 | 27/12/2026 · 28/12/2026 | H F C I |
| Islas Vírgenes Británicas | 2 MB | 0 | 1.671 | 0,8 % | 357 | 0 | 0 | 29/12/2026 · 28/12/2026 | H F C I |
| Jamaica | 35 MB | 0 | 27.907 | 1,5 % | 5.257 | 7 | 9 | 27/12/2026 · 28/12/2026 | H F C I |
| Martinica | 15 MB | 0 | 13.822 | 4,2 % | 2.041 | 3 | 170 | 27/12/2026 · 28/12/2026 | F I |
| Montserrat | 622 kB | 0 | 380 | 4,5 % | 88 | 1 | 0 | 27/12/2026 · 28/12/2026 | C I |
| Nicaragua | 107 MB | 7 | 99.708 | 1,3 % | 13.609 | 117 | 28 | 22/12/2026 · 29/12/2026 | H F C |
| Panamá | 65 MB | 7 | 64.430 | 1,9 % | 10.293 | 353 | 248 | 22/12/2026 · 29/12/2026 | H |
| República Dominicana | 69 MB | 1 | 134.702 | 1,3 % | 14.996 | 155 | 110 | 22/12/2026 · 29/12/2026 | H |
| San Bartolomé | 1 MB | 0 | 1.030 | 2,2 % | 207 | 0 | 1 | 09/12/2026 · 28/12/2026 | F C I |
| San Cristóbal y Nieves | 2 MB | 0 | 3.160 | 8,4 % | 641 | 29 | 0 | 09/12/2026 · 29/12/2026 | C I |
| San Martín (Francia) | 2 MB | 0 | 2.471 | 2,1 % | 319 | 1 | 0 | 27/12/2026 · 28/12/2026 | F C I |
| San Vicente y las Granadinas | 3 MB | 0 | 2.632 | 4,3 % | 586 | 1 | 0 | 29/12/2026 · 28/12/2026 | F C I |
| Santa Lucía | 4 MB | 0 | 6.219 | 9,0 % | 985 | 30 | 0 | 25/12/2026 · 29/12/2026 | C I |
| Sint Maarten | 1 MB | 0 | 3.044 | 1,8 % | 351 | 0 | 2 | 27/12/2026 · 28/12/2026 | H F C I |
| Trinidad y Tobago | 20 MB | 0 | 34.096 | 2,1 % | 3.683 | 4 | 12 | 05/12/2026 · 28/12/2026 | F C I | 

### Antártida (2)

| País o territorio | Mapa y rutas | Otros países | Lugares | Con horario | Qué ver | Con foto | Restricciones | Datos del | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Georgia del Sur y Sandwich del Sur | 4 MB | 0 | 864 | 0,0 % | 555 | 7 | 0 | 29/12/2026 · 29/12/2026 | H C I |
| Territorios Australes Franceses | 2 MB | 0 | 81 | 0,0 % | 47 | 1 | 0 | 29/12/2026 · 29/12/2026 | H C I | 

## 6. Entre qué países se calcula una ruta sin conexión

Hacen falta los dos países descargados y la red que los une, que la aplicación propone sola. Se ha comprobado en cada red publicada, no en la
lista de países: dos de un mismo grupo tienen carretera de uno a otro, y vuelta. Si dos países no comparten grupo en ninguna fila se dice que no se
puede, y no se dibuja nada en su lugar. **Que haya carretera no quiere decir que la frontera esté abierta.**

| Red | Países unidos por carretera | Además, con transbordador | En la red, sin paso | Tamaño |
| --- | --- | --- | --- | ---: |
| Carreteras de la República Dominicana y Haití | Haití, República Dominicana | — | — | 527 kB |
| Carreteras del Reino Unido e Irlanda | Irlanda, Reino Unido | — | — | 18 MB |
| Grandes carreteras de Norteamérica | Canadá, Estados Unidos, México | — | — | 91 MB |
| Carreteras de Malasia, Brunéi, Indonesia y Timor Oriental | Indonesia, Timor-Leste **/** Indonesia, Malasia **/** Brunéi, Malasia | — | — | 21 MB |
| Carreteras de Turquía y el Cáucaso | Armenia, Georgia, Turquía | — | Azerbaiyán | 10 MB |
| Carreteras de Argentina, Chile, Uruguay, Paraguay y Bolivia | Argentina, Bolivia, Chile, Paraguay, Uruguay | — | — | 11 MB |
| Carreteras de Colombia, Venezuela, Ecuador, Perú y Bolivia | Bolivia, Colombia, Ecuador, Perú, Venezuela | — | — | 14 MB |
| Carreteras de España, Portugal, Andorra, Gibraltar y Francia | Andorra, España, Francia, Portugal | — | Gibraltar | 53 MB |
| Carreteras del Magreb | Marruecos, Mauritania **/** Argelia, Túnez | — | Libia | 7 MB |
| Carreteras de Asia central y Afganistán | Afganistán, Kazajistán, Kirguistán, Tayikistán, Turkmenistán, Uzbekistán | — | — | 4 MB |
| Carreteras de Oriente Próximo | Egipto, Israel, Jordania, Líbano, Siria, Territorios Palestinos | — | — | 6 MB |
| Grandes carreteras de la India y sus vecinos | Bangladés, Bután, India, Nepal **/** Afganistán, Pakistán | — | — | 30 MB |
| Carreteras de Egipto, Sudán y sus vecinos | Egipto, Eritrea, Etiopía, Libia, Sudán, Sudán del Sur, Yibuti | — | — | 5 MB |
| Carreteras del Sudeste Asiático | Birmania (Myanmar), Camboya, Laos, Malasia, Singapur, Tailandia, Vietnam | — | — | 24 MB |
| Carreteras de México y Centroamérica | Belice, Costa Rica, El Salvador, Guatemala, Honduras, México, Nicaragua, Panamá | — | — | 11 MB |
| Carreteras de África central | Camerún, Chad, Congo, Gabón, Guinea Ecuatorial, Nigeria, República Centroafricana | Camerún, Chad, Congo, Gabón, Guinea Ecuatorial, Nigeria, República Centroafricana, República Democrática del Congo | — | 6 MB |
| Grandes carreteras de China y sus vecinos | Birmania (Myanmar), China, Kazajistán, Kirguistán, Laos, Mongolia, Nepal, Vietnam | — | — | 56 MB |
| Carreteras de la península arábiga, Irak y Jordania | Arabia Saudí, Baréin, Emiratos Árabes Unidos, Irak, Jordania, Kuwait, Omán, Yemen | — | Catar | 10 MB |
| Grandes carreteras de Turquía, el Cáucaso, Irak, Irán, Afganistán y Pakistán | Afganistán, Armenia, Azerbaiyán, Georgia, Irak, Irán, Pakistán, Siria, Turquía | — | — | 23 MB |
| Carreteras de Ucrania, Bielorrusia y sus vecinos | Bielorrusia, Eslovaquia, Estonia, Hungría, Letonia, Lituania, Moldavia, Polonia, Rumanía, Ucrania | — | — | 25 MB |
| Carreteras de África oriental | Burundi, Eritrea, Etiopía, Kenia, Ruanda, Somalia, Sudán del Sur, Tanzania, Uganda, Yibuti | — | — | 4 MB |
| Carreteras del sur de África | Angola, Botsuana, Esuatini, Lesoto, Malaui, Mozambique, Namibia, Sudáfrica, Zambia, Zimbabue | — | — | 5 MB |
| Grandes carreteras de Europa central | Alemania, Austria, Chequia, Croacia, Eslovaquia, Eslovenia, Hungría, Italia, Liechtenstein, Polonia, Suiza | — | — | 60 MB |
| Grandes carreteras de Europa del norte | Alemania, Bélgica, Dinamarca, Estonia, Finlandia, Letonia, Lituania, Luxemburgo, Noruega, Países Bajos, Polonia, Suecia | — | — | 40 MB |
| Grandes carreteras de Rusia y sus vecinos | Bielorrusia, Estonia, Finlandia, Georgia, Kazajistán, Letonia, Lituania, Mongolia, Noruega, Rusia, Ucrania | — | Azerbaiyán | 35 MB |
| Grandes carreteras de Sudamérica | Argentina, Bolivia, Brasil, Chile, Colombia, Ecuador, Paraguay, Perú, Uruguay, Venezuela | Argentina, Bolivia, Brasil, Chile, Colombia, Ecuador, Guayana Francesa, Paraguay, Perú, Uruguay, Venezuela **/** Guyana, Surinam | — | 50 MB |
| Grandes carreteras de Europa occidental | Alemania, Andorra, Austria, Bélgica, España, Francia, Italia, Liechtenstein, Luxemburgo, Países Bajos, Portugal, San Marino, Suiza | — | Mónaco | 87 MB |
| Carreteras de África occidental | Benín, Burkina Faso, Costa de Marfil, Gambia, Ghana, Guinea, Guinea-Bisáu, Liberia, Mali, Mauritania, Nigeria, Níger, Senegal, Sierra Leona, Togo | — | — | 5 MB |
| Grandes carreteras de los Balcanes | Albania, Austria, Bosnia y Herzegovina, Bulgaria, Croacia, Eslovenia, Grecia, Hungría, Italia, Kosovo, Macedonia del Norte, Moldavia, Montenegro, Rumanía, Serbia, Turquía | — | — | 56 MB |
| Grandes carreteras de toda Europa | Albania, Alemania, Andorra, Austria, Bielorrusia, Bosnia y Herzegovina, Bulgaria, Bélgica, Chequia, Croacia, Dinamarca, Eslovaquia, Eslovenia, España, Estonia, Finlandia, Francia, Grecia, Hungría, Italia, Kosovo, Letonia, Liechtenstein, Lituania, Luxemburgo, Macedonia del Norte, Moldavia, Montenegro, Noruega, Países Bajos, Polonia, Portugal, Rumanía, San Marino, Serbia, Suecia, Suiza, Turquía, Ucrania **/** Irlanda, Reino Unido | — | Mónaco | 141 MB |

**Por mar.** Las redes son de carreteras. A una isla, o a la otra orilla, se va en transbordador si están descargadas las zonas de los dos puertos y la línea
figura en OpenStreetMap como apta para coches: Barcelona–Palma, Algeciras–Ceuta, Calais–Dover, Helsinki–Tallin o Atenas–Heraclión se han calculado con
los ficheros publicados ([casos](casos-obligatorios.md)). Si el puerto está en otra zona, la aplicación dice cuál falta. No sabe de horarios.

## 7. Si el mapa llega a todas las ciudades

Se han buscado las 39.464 poblaciones de más de 10.000 habitantes de GeoNames en las zonas publicadas: 39.452 están en una zona de su país o en su borde, y 12 se quedan a unos
kilómetros de la más cercana, que es la que se propone. Antes de la RC4 faltaban ciudades enteras, como Ceuta y Melilla.

## 8. Lo que esta tabla no dice

- Si las calles y los negocios de un sitio concreto están al día.
- Si una ruta es buena: eso lo prueban los [casos calculados con lo publicado](casos-obligatorios.md) y, de verdad, conducir
  ([protocolo](protocolo-carretera.md)).
- Cuánta memoria gastan las zonas más grandes en teléfonos de 2 o 3 GB.


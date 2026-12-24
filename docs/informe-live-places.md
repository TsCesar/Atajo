# Cobertura y actualización de Live Places

Informe generado el 24/12/2026 con `tools/informes/lugares.py` a partir de lo publicado. Cómo funciona el sistema está
en [`live-places.md`](live-places.md); la cobertura turística, en [`informe-turismo.md`](informe-turismo.md).

**No están todos los establecimientos, y no se afirma.** Este informe dice cuántos hay, cuántos faltan donde se ha podido
comprobar, cuántos sobran y qué parte está al día.

## 1. Lo publicado

| | |
| --- | ---: |
| Países | 87 y un paquete con lo más conocido del mundo |
| Sitios | 102.497.980 |
| Contrastados (registro oficial o varias fuentes recientes) | 20 % |
| De una sola fuente | 74 % |
| Información antigua | 6,7 % |
| Constan cerrados, contradictorios o cerrados por un tiempo | 0,09 % |
| Con dirección · teléfono · web · horario | 69 % · 58 % · 36 % · 4 % |
| Tamaño | 8,89 GB |

## 2. Cuánto falta: comparación con registros independientes

Se toma una muestra al azar de cada registro y se busca cada local en lo publicado, a menos de 150 metros y con el mismo nombre.
Un rótulo que no es el nombre comercial cuenta como que falta, así que **son cifras a la baja**.

### Registros que Atajo no usa como fuente

| Registro | País | Comprobados | Están | Antes de esta versión |
| --- | --- | ---: | ---: | ---: |
| Estaciones de Renfe | España | 1.021 | **97,5 %** | 97,5 % |
| Francia, Alim'confiance (inspecciones recientes) | Francia | 4.000 | **50,7 %** | 50,8 % |
| Estaciones de SNCF | Francia | 2.789 | **99,9 %** | 99,9 % |
| Reino Unido, Food Hygiene Rating | Reino Unido | 4.000 | **72,8 %** | 72,5 % |
| Nueva York, restaurantes inspeccionados en 2026 | Estados Unidos | 4.000 | **73,0 %** | — |
| Chicago, licencias de actividad | Estados Unidos | 2.500 | **51,6 %** | — |
| Chicago, aperturas desde julio de 2026 | Estados Unidos | 1.232 | **22,2 %** | — |

### Registros que ahora son fuente

Antes de usarlos se midió cuánto había de ellos sin mirarlos (última columna): **esa es la medida honesta** de lo que se puede
esperar en una ciudad sin registro abierto. La otra solo dice que la fusión los encuentra.

| Registro | País | Comprobados | Están ahora | Sin usarlo |
| --- | --- | ---: | ---: | ---: |
| Censo de locales de Madrid | España | 5.000 | **97,7 %** | 51,7 % |
| Censo de locales de Barcelona | España | 4.000 | **99,7 %** | 67,6 % |
| Euskadi, restaurantes | España | 709 | **100,0 %** | 79,1 % |
| Euskadi, alojamientos | España | 863 | **99,5 %** | 79,1 % |

### Cerrados que siguen saliendo

El censo de Madrid da por cerrados 9.530 locales con rótulo. Se busca cada uno a menos de 60 metros con el mismo nombre
([`cierres.ts`](../tools/informes/cierres.ts)):

| | Con la primera versión de la regla | Ahora |
| --- | ---: | ---: |
| No están en lo publicado | 7.699 | 7.700 |
| El censo tiene abierto otro local que se llama igual al lado | 522 | 522 |
| Salen como cerrados | 868 | 909 |
| Salen con un aviso: puede haber cerrado, o información antigua | 119 | 235 |
| **Salen como si estuvieran abiertos** | 322 | 164 |

En una ciudad sin censo abierto no se sabe tanto. Antes de usarlo, y con un criterio más amplio (150 metros y nombre parecido), se
enseñaban como abiertos 562 de 2.500 cerrados (22,5 %): **allí, uno de cada cinco cierres no se sabe**.

## 3. Cuánto sobra: lo que acierta cada fuente

Lo contrario de lo anterior: se cogen los bares y restaurantes de Madrid publicados antes de usar el censo y se mira cuántos están
en él. Todos tienen rótulo a la calle, así que lo que aparece dice cuánto existe de verdad. El listón es lo editado hace poco en
OpenStreetMap, del que se encuentra el 32 %: el resto se llama de otra forma en el rótulo.

| Quién lo dice | Sitios | En el censo con ese nombre | Existen, aproximadamente |
| --- | ---: | ---: | ---: |
| Meta | 7.230 | 20 % | 61 % |
| Registro mercantil | 4.452 | 17 % | 53 % |
| OpenStreetMap + Meta | 3.947 | 65 % | casi todos |
| OpenStreetMap | 3.083 | 32 % | 92 % |
| Foursquare | 2.399 | 16 % | 45 % |
| OpenStreetMap + Registro mercantil | 1.653 | 56 % | casi todos |
| OpenStreetMap + Foursquare | 642 | 46 % | casi todos |
| Microsoft | 524 | 14 % | 42 % |
| OpenStreetMap + Microsoft | 257 | 49 % | casi todos |
| OpenStreetMap + Meta + Registro mercantil | 162 | 64 % | casi todos |
| OpenStreetMap + Meta + Foursquare | 157 | 73 % | casi todos |
| Meta + Registro mercantil | 143 | 28 % | — |
| Meta + Foursquare | 89 | 33 % | casi todos |
| OpenStreetMap + Foursquare + Registro mercantil | 59 | 64 % | casi todos |

**Qué se ha hecho con esto.** Los pesos de la fiabilidad salen de esta tabla, no de lo que cada fuente dice de sí misma. Lo que
solo da una fuente de las que más fallan queda «sin confirmar»: no sale en las listas por tipo salvo que se pida, y se sigue
encontrando por su nombre. En los bares y restaurantes de Madrid eso aparta 5.000 fichas, de las que existe una de cada tres; de
las que quedan existe alrededor del 82 %, antes el 72 %. Es una estimación con un solo censo y un solo tipo de negocio: en otros
países puede ser distinto.

### Lo que se ha quitado de en medio

Los datos abiertos traen el mismo negocio varias veces, cierres que solo dice el nombre («Burton - CLOSED») y textos rotos. Contado en
los 87 países:

| | Todos | España |
| --- | ---: | ---: |
| El mismo negocio dos veces, con el punto en dos sitios | 192.302 | 38.923 |
| El mismo monumento o museo dos veces | 1.249 | 611 |
| Cierres que decía el propio nombre | 1.077 | 46 |
| Nombres y direcciones ilegibles o mal escritos, arreglados | 35.666 | 87 |
| Fichas sin un nombre de verdad («-», «test», «Rótulo no informado») | 1.431 | 135 |

## 4. Por país

| País | Sitios | Contrastados | Teléfono | Horario | Municipios con algún sitio | Paquete | Datos del |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Estados Unidos | 9.307.949 | 23 % | 45 % | 6,0 % | 34.883 | 679,5 MB | 23/12/2026 |
| Alemania | 8.300.885 | 24 % | 63 % | 7,7 % | 4.970 | 809,7 MB | 23/12/2026 |
| Francia | 6.654.345 | 32 % | 55 % | 6,6 % | 36.533 | 569,6 MB | 23/12/2026 |
| Brasil | 6.563.824 | 9 % | 75 % | 0,8 % | 6.230 | 556,1 MB | 23/12/2026 |
| Reino Unido | 5.694.860 | 22 % | 67 % | 2,4 % | 20.167 | 496,6 MB | 23/12/2026 |
| India | 5.596.674 | 11 % | 61 % | 0,8 % | 1.227 | 486,3 MB | 23/12/2026 |
| Japón | 5.573.866 | 13 % | 50 % | 1,9 % | 1.889 | 293,0 MB | 23/12/2026 |
| Italia | 5.101.095 | 18 % | 65 % | 2,3 % | 8.503 | 469,6 MB | 23/12/2026 |
| España | 4.177.068 | 34 % | 54 % | 2,2 % | 8.104 | 366,7 MB | 23/12/2026 |
| México | 3.551.277 | 9 % | 71 % | 0,6 % | 2.557 | 310,6 MB | 23/12/2026 |
| Indonesia | 2.626.696 | 14 % | 56 % | 0,8 % | 558 | 237,2 MB | 23/12/2026 |
| Canadá | 2.471.930 | 19 % | 66 % | 2,9 % | 6.918 | 233,2 MB | 23/12/2026 |
| Tailandia | 2.458.243 | 5 % | 59 % | 0,7 % | 888 | 164,4 MB | 23/12/2026 |
| Turquía | 2.331.059 | 12 % | 55 % | 1,1 % | 970 | 215,0 MB | 23/12/2026 |
| Polonia | 2.181.488 | 26 % | 47 % | 7,6 % | 2.573 | 219,7 MB | 23/12/2026 |
| Australia | 1.865.474 | 16 % | 67 % | 2,6 % | 13.103 | 176,9 MB | 23/12/2026 |
| Vietnam | 1.715.851 | 5 % | 81 % | 0,5 % | 2.966 | 145,4 MB | 23/12/2026 |
| Países Bajos | 1.662.439 | 13 % | 65 % | 4,7 % | 342 | 151,3 MB | 23/12/2026 |
| Filipinas | 1.545.630 | 16 % | 52 % | 1,6 % | 1.337 | 150,7 MB | 23/12/2026 |
| Argentina | 1.197.240 | 15 % | 63 % | 1,9 % | 2.167 | 117,7 MB | 23/12/2026 |
| Malasia | 1.051.854 | 9 % | 60 % | 1,4 % | 609 | 110,9 MB | 23/12/2026 |
| Corea del Sur | 1.022.434 | 13 % | 43 % | 1,0 % | 174 | 52,7 MB | 23/12/2026 |
| Suiza | 1.019.652 | 21 % | 58 % | 6,1 % | 2.122 | 104,7 MB | 23/12/2026 |
| Suecia | 989.082 | 30 % | 42 % | 3,3 % | 301 | 75,4 MB | 23/12/2026 |
| Bélgica | 985.951 | 17 % | 66 % | 4,6 % | 2.211 | 104,3 MB | 23/12/2026 |
| Austria | 971.487 | 30 % | 53 % | 7,8 % | 2.211 | 105,4 MB | 19/12/2026 |
| Colombia | 895.914 | 17 % | 61 % | 1,2 % | 1.133 | 82,8 MB | 23/12/2026 |
| Chequia | 838.434 | 41 % | 37 % | 8,0 % | 6.259 | 88,8 MB | 23/12/2026 |
| Ucrania | 788.406 | 24 % | 33 % | 10,2 % | 20.675 | 50,7 MB | 23/12/2026 |
| Sudáfrica | 744.662 | 9 % | 69 % | 1,4 % | 189 | 75,4 MB | 23/12/2026 |
| Perú | 695.474 | 24 % | 53 % | 0,9 % | 1.973 | 63,8 MB | 23/12/2026 |
| Portugal | 690.936 | 24 % | 55 % | 5,6 % | 321 | 70,9 MB | 23/12/2026 |
| Noruega | 685.881 | 41 % | 43 % | 3,6 % | 359 | 56,7 MB | 23/12/2026 |
| Grecia | 675.424 | 19 % | 58 % | 2,8 % | 329 | 57,3 MB | 23/12/2026 |
| Dinamarca | 583.961 | 20 % | 61 % | 3,9 % | 98 | 53,5 MB | 23/12/2026 |
| Finlandia | 570.145 | 29 % | 44 % | 4,8 % | 402 | 47,9 MB | 23/12/2026 |
| Chile | 542.120 | 20 % | 53 % | 1,3 % | 321 | 52,8 MB | 23/12/2026 |
| Hungría | 539.095 | 23 % | 52 % | 8,7 % | 3.161 | 58,6 MB | 23/12/2026 |
| Rumanía | 517.032 | 21 % | 53 % | 5,2 % | 3.216 | 54,0 MB | 23/12/2026 |
| Eslovaquia | 397.414 | 50 % | 30 % | 9,7 % | 2.910 | 33,6 MB | 23/12/2026 |
| Ecuador | 376.161 | 17 % | 56 % | 4,1 % | 278 | 37,7 MB | 23/12/2026 |
| Irlanda | 376.100 | 39 % | 37 % | 3,4 % | 696 | 32,3 MB | 23/12/2026 |
| Egipto | 356.022 | 8 % | 73 % | 0,7 % | 639 | 32,1 MB | 23/12/2026 |
| Nueva Zelanda | 330.293 | 26 % | 56 % | 4,6 % | 2.227 | 34,0 MB | 23/12/2026 |
| Bulgaria | 294.983 | 17 % | 47 % | 8,3 % | 272 | 22,4 MB | 23/12/2026 |
| Croacia | 284.636 | 30 % | 42 % | 5,2 % | 586 | 26,8 MB | 23/12/2026 |
| Argelia | 232.386 | 21 % | 38 % | 5,3 % | 1.611 | 22,9 MB | 23/12/2026 |
| Israel | 228.322 | 9 % | 64 % | 1,3 % | 1.145 | 17,6 MB | 23/12/2026 |
| Emiratos Árabes Unidos | 211.842 | 9 % | 60 % | 2,6 % | 282 | 22,2 MB | 23/12/2026 |
| Marruecos | 211.730 | 22 % | 44 % | 1,2 % | 1.590 | 21,0 MB | 23/12/2026 |
| Serbia | 199.702 | 21 % | 50 % | 12,1 % | 57 | 22,1 MB | 23/12/2026 |
| Letonia | 197.629 | 55 % | 23 % | 5,2 % | 1.940 | 15,3 MB | 23/12/2026 |
| Bolivia | 193.545 | 28 % | 44 % | 3,4 % | 162 | 19,0 MB | 23/12/2026 |
| Kenia | 183.541 | 20 % | 45 % | 3,6 % | 1.556 | 17,0 MB | 23/12/2026 |
| Costa Rica | 181.078 | 19 % | 53 % | 2,0 % | 93 | 17,9 MB | 23/12/2026 |
| Venezuela | 178.050 | 40 % | 30 % | 4,3 % | 454 | 15,9 MB | 23/12/2026 |
| Tanzania | 174.348 | 46 % | 31 % | 25,4 % | 339 | 12,3 MB | 23/12/2026 |
| Paraguay | 157.104 | 13 % | 57 % | 1,9 % | 559 | 16,6 MB | 23/12/2026 |
| Lituania | 147.829 | 35 % | 45 % | 6,7 % | 75 | 15,0 MB | 23/12/2026 |
| Guatemala | 142.099 | 15 % | 55 % | 1,3 % | 317 | 14,4 MB | 23/12/2026 |
| Eslovenia | 142.097 | 38 % | 35 % | 5,7 % | 339 | 14,7 MB | 23/12/2026 |
| República Dominicana | 132.531 | 12 % | 52 % | 1,3 % | 155 | 13,8 MB | 23/12/2026 |
| Puerto Rico | 126.365 | 16 % | 65 % | 1,5 % | 78 | 14,0 MB | 22/12/2026 |
| Georgia | 120.786 | 21 % | 41 % | 9,2 % | 822 | 9,9 MB | 23/12/2026 |
| Bosnia y Herzegovina | 116.804 | 34 % | 36 % | 3,8 % | 134 | 10,5 MB | 23/12/2026 |
| Túnez | 107.495 | 16 % | 53 % | 1,2 % | 1.872 | 12,2 MB | 23/12/2026 |
| Estonia | 105.621 | 31 % | 40 % | 8,7 % | 78 | 9,7 MB | 23/12/2026 |
| Nicaragua | 95.643 | 38 % | 39 % | 1,3 % | 154 | 9,2 MB | 23/12/2026 |
| Chipre | 90.072 | 15 % | 52 % | 3,4 % | 563 | 9,7 MB | 23/12/2026 |
| Uruguay | 88.472 | 18 % | 65 % | 2,8 % | 744 | 9,2 MB | 23/12/2026 |
| Jordania | 87.870 | 9 % | 72 % | 1,0 % | 86 | 7,6 MB | 23/12/2026 |
| Cuba | 87.110 | 29 % | 23 % | 11,4 % | 218 | 8,2 MB | 23/12/2026 |
| El Salvador | 86.417 | 18 % | 55 % | 1,8 % | 268 | 9,3 MB | 23/12/2026 |
| Albania | 77.278 | 24 % | 42 % | 3,9 % | 78 | 7,0 MB | 23/12/2026 |
| Honduras | 73.893 | 21 % | 50 % | 1,3 % | 300 | 7,4 MB | 23/12/2026 |
| Moldavia | 72.542 | 29 % | 37 % | 8,2 % | 981 | 7,0 MB | 23/12/2026 |
| Macedonia del Norte | 68.698 | 19 % | 43 % | 2,5 % | 1.745 | 6,6 MB | 23/12/2026 |
| Panamá | 62.641 | 23 % | 39 % | 1,9 % | 88 | 5,9 MB | 23/12/2026 |
| Luxemburgo | 51.660 | 24 % | 52 % | 7,0 % | 101 | 5,5 MB | 23/12/2026 |
| Montenegro | 48.484 | 37 % | 28 % | 5,0 % | 256 | 3,7 MB | 23/12/2026 |
| Islandia | 44.340 | 32 % | 33 % | 6,7 % | 62 | 3,4 MB | 23/12/2026 |
| Kosovo | 44.187 | 20 % | 51 % | 8,8 % | 47 | 4,1 MB | 23/12/2026 |
| Senegal | 43.102 | 39 % | 28 % | 3,3 % | 543 | 3,8 MB | 23/12/2026 |
| Catar | 35.458 | 9 % | 55 % | 1,4 % | 47 | 3,6 MB | 23/12/2026 |
| Malta | 31.860 | 21 % | 61 % | 5,3 % | 12 | 3,9 MB | 23/12/2026 |
| Cabo Verde | 9.323 | 34 % | 31 % | 2,6 % | 40 | 0,8 MB | 23/12/2026 |
| Andorra | 6.580 | 22 % | 49 % | 2,6 % | 7 | 0,6 MB | 23/12/2026 |

## 5. Por tipo

| Tipo | Todos los países | España |
| --- | ---: | ---: |
| Restaurantes | 5.815.654 | 195.553 |
| Cafeterías | 1.839.844 | 57.554 |
| Bares | 1.382.493 | 134.758 |
| Comida rápida | 1.089.002 | 20.473 |
| Alojamientos | 2.825.588 | 116.904 |
| Campings | 242.240 | 5.203 |
| Supermercados y alimentación | 2.103.772 | 76.292 |
| Centros comerciales | 153.225 | 2.792 |
| Panaderías | 653.576 | 26.394 |
| Farmacias | 695.626 | 29.903 |
| Hospitales | 250.189 | 1.850 |
| Centros médicos | 1.520.285 | 41.908 |
| Gasolineras | 650.796 | 17.583 |
| Cargadores | 250.837 | 7.601 |
| Aparcamientos | 6.688.517 | 127.333 |
| Talleres | 1.611.122 | 59.600 |
| Bancos | 743.548 | 29.938 |
| Cajeros | 432.572 | 6.303 |
| Centros educativos | 3.470.678 | 75.334 |
| Deporte | 1.706.313 | 69.644 |
| Museos | 174.391 | 7.550 |
| Monumentos y lugares históricos | 3.064.012 | 127.086 |
| Miradores | 232.739 | 13.574 |
| Parques | 403.001 | 10.376 |
| Playas | 166.100 | 11.530 |
| Policía | 145.314 | 4.383 |
| Bomberos | 150.312 | 1.080 |
| Correos | 257.996 | 3.395 |
| Estaciones de tren | 103.520 | 2.900 |
| Estaciones de autobús | 53.077 | 870 |
| Aeropuertos y aeródromos | 63.564 | 929 |
| Con categoría reconocida o no, en total | 102.497.980 | 4.177.068 |

### España, por provincias

<!-- regiones -->
Sitios que no constan cerrados, por provincia. «Por mil» es por cada mil habitantes.

| Provincia | Sitios | Por mil | Contrastados | Con teléfono | Bares y restaurantes | Farmacias | Gasolineras | Supermercados | Alojamientos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Álava | 31.759 | 94 | 46 % | 43 % | 2.503 | 149 | 127 | 388 | 402 |
| Albacete | 38.667 | 100 | 43 % | 47 % | 2.825 | 347 | 273 | 644 | 839 |
| Alicante | 162.844 | 81 | 16 % | 67 % | 22.354 | 1.124 | 697 | 2.953 | 6.966 |
| Almería | 57.828 | 83 | 27 % | 55 % | 6.146 | 460 | 340 | 1.266 | 2.076 |
| Asturias | 107.876 | 107 | 43 % | 45 % | 9.900 | 593 | 379 | 1.536 | 3.897 |
| Ávila | 30.186 | 224 | 65 % | 31 % | 1.649 | 169 | 105 | 374 | 1.543 |
| Badajoz | 58.088 | 88 | 35 % | 53 % | 4.370 | 506 | 460 | 1.266 | 904 |
| Barcelona | 438.290 | 74 | 28 % | 64 % | 45.895 | 3.039 | 1.079 | 10.571 | 6.583 |
| Burgos | 66.627 | 204 | 60 % | 28 % | 3.796 | 305 | 229 | 667 | 1.575 |
| Cáceres | 45.204 | 121 | 47 % | 41 % | 2.998 | 365 | 240 | 812 | 1.529 |
| Cádiz | 86.394 | 69 | 21 % | 63 % | 11.092 | 697 | 432 | 2.165 | 4.181 |
| Cantabria | 58.520 | 99 | 38 % | 51 % | 5.463 | 367 | 227 | 1.033 | 2.602 |
| Castellón | 57.416 | 92 | 33 % | 54 % | 5.584 | 417 | 289 | 881 | 1.705 |
| Ceuta | 2.904 | 35 | 19 % | 66 % | 275 | 39 | 15 | 77 | 40 |
| Ciudad Real | 39.596 | 79 | 38 % | 52 % | 2.726 | 393 | 350 | 709 | 777 |
| Comunidad de Madrid | 448.748 | 63 | 29 % | 64 % | 51.465 | 3.827 | 1.288 | 8.480 | 4.802 |
| Córdoba | 55.383 | 73 | 25 % | 64 % | 4.742 | 556 | 343 | 1.228 | 1.705 |
| Cuenca | 39.664 | 225 | 68 % | 24 % | 1.484 | 214 | 232 | 382 | 928 |
| Gerona | 90.915 | 111 | 33 % | 52 % | 9.231 | 469 | 373 | 1.669 | 4.820 |
| Granada | 85.604 | 92 | 30 % | 56 % | 8.338 | 753 | 417 | 1.894 | 3.908 |
| Guadalajara | 36.286 | 135 | 64 % | 27 % | 1.505 | 183 | 136 | 307 | 685 |
| Guipúzcoa | 57.027 | 79 | 30 % | 51 % | 5.675 | 393 | 209 | 989 | 1.266 |
| Huelva | 38.799 | 73 | 33 % | 54 % | 4.024 | 329 | 223 | 992 | 1.150 |
| Huesca | 42.874 | 205 | 55 % | 31 % | 2.173 | 160 | 188 | 481 | 1.896 |
| Islas Baleares | 116.612 | 94 | 23 % | 60 % | 17.343 | 600 | 334 | 2.382 | 7.580 |
| Jaén | 51.431 | 84 | 34 % | 52 % | 4.122 | 406 | 340 | 1.319 | 1.528 |
| La Coruña | 122.236 | 108 | 48 % | 41 % | 10.049 | 797 | 428 | 1.810 | 2.676 |
| La Rioja | 30.759 | 100 | 35 % | 53 % | 2.455 | 181 | 130 | 474 | 772 |
| Las Palmas | 82.185 | 70 | 16 % | 63 % | 12.108 | 546 | 370 | 1.976 | 6.547 |
| León | 65.404 | 152 | 59 % | 36 % | 4.314 | 437 | 268 | 790 | 1.846 |
| Lérida | 64.000 | 147 | 56 % | 36 % | 3.593 | 267 | 271 | 866 | 1.648 |
| Lugo | 59.913 | 185 | 66 % | 26 % | 2.761 | 260 | 207 | 660 | 1.382 |
| Málaga | 151.512 | 86 | 17 % | 67 % | 20.453 | 1.031 | 497 | 2.753 | 10.523 |
| Melilla | 3.206 | 37 | 18 % | 68 % | 344 | 33 | 18 | 79 | 31 |
| Navarra | 71.589 | 107 | 48 % | 40 % | 4.060 | 685 | 382 | 1.078 | 1.871 |
| Ourense | 44.267 | 146 | 61 % | 30 % | 2.469 | 266 | 160 | 477 | 743 |
| Palencia | 31.005 | 220 | 71 % | 25 % | 1.344 | 132 | 121 | 295 | 550 |
| Pontevedra | 84.130 | 89 | 35 % | 54 % | 7.986 | 683 | 320 | 1.327 | 2.459 |
| Región de Murcia | 96.212 | 60 | 18 % | 69 % | 10.385 | 853 | 691 | 1.985 | 1.992 |
| Salamanca | 47.108 | 168 | 57 % | 38 % | 3.053 | 338 | 169 | 662 | 1.432 |
| Santa Cruz de Tenerife | 86.036 | 80 | 20 % | 61 % | 12.588 | 620 | 386 | 2.042 | 4.800 |
| Segovia | 31.245 | 222 | 63 % | 29 % | 1.533 | 136 | 102 | 319 | 1.061 |
| Sevilla | 122.878 | 62 | 19 % | 69 % | 13.742 | 1.200 | 717 | 2.859 | 3.022 |
| Soria | 29.824 | 373 | 79 % | 17 % | 793 | 81 | 69 | 199 | 769 |
| Tarragona | 80.626 | 93 | 35 % | 50 % | 8.084 | 456 | 357 | 1.553 | 2.707 |
| Teruel | 28.200 | 241 | 63 % | 28 % | 1.166 | 129 | 160 | 388 | 1.084 |
| Toledo | 56.109 | 75 | 35 % | 54 % | 4.116 | 506 | 470 | 1.076 | 1.109 |
| Valencia | 182.877 | 66 | 18 % | 69 % | 20.143 | 1.594 | 902 | 3.026 | 2.905 |
| Valladolid | 46.483 | 92 | 47 % | 52 % | 3.957 | 354 | 228 | 678 | 680 |
| Vizcaya | 80.155 | 69 | 27 % | 58 % | 8.759 | 594 | 178 | 1.445 | 1.225 |
| Zamora | 33.111 | 265 | 70 % | 26 % | 1.470 | 206 | 158 | 397 | 704 |
| Zaragoza | 75.272 | 84 | 34 % | 54 % | 6.397 | 594 | 416 | 1.350 | 1.025 |
| **Total** | **4.151.884** | **86** | **34 %** | **54 %** | **405.800** | **29.839** | **17.500** | **76.029** | **121.450** |

**Dónde falta más.** Con menos sitios por habitante: Ceuta, Melilla, Región de Murcia, Sevilla, Comunidad de Madrid. Con menos bares y restaurantes por habitante: Ceuta, Melilla, Ciudad Real, Toledo, Guadalajara. Con menos
información contrastada: Las Palmas, Alicante, Málaga, Melilla, Valencia. En 12 de 8.103 municipios hay menos de diez sitios: casi todos son pueblos muy pequeños.
<!-- /regiones -->

## 6. Qué cambia de una generación a otra

Cambios detectados en la última generación de cada país frente a la anterior:

| Cambio | Cuántos |
| --- | ---: |
| Sitios nuevos | 131.349 |
| Sucursales nuevas de una marca | 2.855 |
| Cierres definitivos | 4.195 |
| Cierres temporales | 96 |
| Reaperturas | 2.968 |
| Traslados | 639 |
| Coordenadas corregidas | 622 |
| Cambios de nombre | 161.458 |
| Cambios de dirección | 699.060 |
| Horarios nuevos | 1.653 |
| Teléfonos nuevos | 434.133 |
| Servicios (accesible, para llevar, combustibles…) | 1.616 |
| Faltan en las fuentes: se conservan como antiguos | 342.935 |
| Retirados tras faltar dos generaciones o haber cerrado | 52.948 |

Ejemplos reales:

| Cambio | Sitio | Dónde | Antes | Ahora |
| --- | --- | --- | --- | --- |
| Cierre | Cueva del Hielo | La Orotava, España | abierto y contrastado | cerrado |
| Cierre | La Paz | Puerto de la Cruz, España | abierto, según una fuente | cerrado |
| Cierre | Restaurante X | La Orotava, España | abierto, según una fuente | cerrado |
| Horario | La Esperanza | Madrid, España | Mo-Su 12:00-23:00 | Sa-We 13:00-02:00; Th-Fr 13:00-00:30 |
| Horario | Santa Bárbara | Madrid, España | Mo-Fr 10:00-20:00 | Mo-Th 08:00-24:00, Fr 08:00-01:00, Sa 09:00-01:00, Su 09:00-24:00 |
| Horario | La Bodegueta De Sant Andreu | Barcelona, España | Mo-Th 19:00-23:30; Fr, Sa 12:00-12:00; Su 12:00-23:30 | Mo-Th 18:00-00:00; Fr-Su 12:00-00:00 |
| Nombre | Зегин | Cкoпje, Macedonia del Norte | BETTY | Зегин |
| Nombre | Montenegro 3 | Gostivar, Macedonia del Norte | Mega Market Montenegro | Montenegro 3 |
| Nombre | Archaeological Museum of Macedonia | Skopie, Macedonia del Norte | Археолошки музеј на Македонија | Archaeological Museum of Macedonia |
| Sucursal nueva | DPD | Medvode, Eslovenia | — | DPD Pickup Station |
| Sucursal nueva | PS Paketomat | Medvode, Eslovenia | — | PS Paketomat |
| Sucursal nueva | Srijaya | Kudus, Indonesia | — | Polygon |
| Traslado | Sportium Apuestas Deportivas | Villanueva de Arosa, España | Calle Xeito, 1-Locales 2-3 (-8.82978, 42.56213) | Avenida do Recheo, 6 a 238 m |
| Traslado | Admission and Registration Unit - The University of Jordan | Amán, Jordania | Queen Rania St 220 (35.87343, 32.01102) | Queen Rania St a 213 m |
| Traslado | Dra. Yess Odontologa | Santa Cruz de la Sierra, Bolivia | 0000 (-63.21494, -17.80737) | Av.Radial 17 y medio 4To anillo #4180 a 255 m |

Entre dos generaciones del mismo día casi todo lo que cambia son correcciones de la fusión, no del mundo. Para ver cambios de
verdad se comparó España con datos de enero y de diciembre de 2026: 315.536 sitios nuevos, 30.641 movidos, 27.583 con otro nombre,
490 cierres, 343 reaperturas y 84.398 que ya no estaban en ninguna fuente y se conservaron como antiguos.

## 7. Cada cuánto se actualiza

| Dato | De dónde | Cada cuánto conviene |
| --- | --- | --- |
| Horarios, cierres temporales, teléfono | OpenStreetMap, registros y la web del negocio | Al abrir la ficha se mira en el momento; en los paquetes, cada semana |
| Aperturas y cierres | Overture, OpenStreetMap y censos | Cada mes, con cada versión de Overture |
| Precios de combustible | Ministerio | En directo |
| Monumentos, museos, naturaleza | OpenStreetMap y Wikidata | Cada mes o dos |
| Poblaciones y municipios | Overture | Cada seis meses |

**Hoy se lanza a mano.** Está todo programado, pero GitHub solo ejecuta tareas periódicas desde la rama principal, y añadirlas ahí
necesita la autorización del propietario. La app mira si hay versión nueva cada seis horas; no hace falta otro APK.

## 8. Lo que falta y cómo crecer

1. **Negocios pequeños sin presencia en internet.** Es el hueco grande. Lo que más ayuda son los censos municipales abiertos: con
   el de Madrid y el de Barcelona la mejora es inmediata. Siguientes candidatos: otras ciudades españolas con censo abierto, el
   registro francés de establecimientos (SIRENE) y las licencias de Nueva York y Chicago.
2. **Cierres.** Sin censo se escapa uno de cada cinco. Aquí es donde más valen los avisos de la gente, y para eso hace falta
   poner en marcha el servidor de moderación.
3. **Horarios.** Solo los tiene el 3,6 % de los sitios. La ficha lo dice en vez de suponerlo.
4. **Países sin paquete.** Usan los buscadores públicos y el paquete del mundo: menos negocios y sin garantías.
5. **Lo conocido, a medias en 26 países.** La consulta completa a Wikidata tarda horas y el servicio público la limita. En Argelia, Bolivia, Brasil, Cabo Verde, Canadá, Catar, Colombia, Emiratos Árabes Unidos, Estados Unidos, Filipinas, Georgia, India, Indonesia, Israel, Jordania, Kenia, Malasia, Paraguay, Países Bajos, Puerto Rico, Senegal, Suecia, Tanzania, Turquía, Ucrania, Vietnam la fama, las fotos y los
   textos salen solo de los 41.658 sitios más conocidos del mundo. Lo demás está, sin saber cuánto se visita. Se completa en la siguiente
   generación.
6. **Valoraciones y fotos de negocios**: no hay fuente abierta ([`costes.md`](costes.md)).

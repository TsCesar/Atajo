# Cobertura y actualización de Live Places

Informe del 30/12/2026, con `tools/informes/lugares.py` a partir de lo publicado (comparación con los registros, del 29/12/2026). Cómo funciona el sistema está
en [`live-places.md`](live-places.md); la cobertura turística, en [`informe-turismo.md`](informe-turismo.md).

**No están todos los establecimientos, y no se afirma.** Este informe dice cuántos hay, cuántos faltan donde se ha podido
comprobar, cuántos sobran y qué parte está al día.

## 1. Lo publicado

| | |
| --- | ---: |
| Países | 239 y un paquete con lo más conocido del mundo |
| Sitios | 117.826.154 |
| Contrastados (registro oficial o varias fuentes recientes) | 21 % |
| De una sola fuente | 71 % |
| Información antigua | 8,0 % |
| Constan cerrados, contradictorios o cerrados por un tiempo | 0,09 % |
| Con dirección · teléfono · web · horario | 65 % · 54 % · 33 % · 4 % |
| Tamaño | 10,62 GB |

## 2. Cuánto falta: comparación con registros independientes

Se toma una muestra al azar de cada registro y se busca cada local en lo publicado, a menos de 150 metros y con el mismo nombre.
Un rótulo que no es el nombre comercial cuenta como que falta, así que **son cifras a la baja**.

### Registros que Atajo no usa como fuente

| Registro | País | Comprobados | Están | En la RC3 |
| --- | --- | ---: | ---: | ---: |
| Estaciones de Renfe | España | 1.021 | **97,6 %** | 97,5 % |
| Francia, Alim'confiance (inspecciones recientes) | Francia | 4.000 | **58,3 %** | 50,7 % |
| Estaciones de SNCF | Francia | 2.789 | **99,9 %** | 99,9 % |
| Chicago, licencias de actividad | Estados Unidos | 2.500 | **52,8 %** | 51,6 % |
| Chicago, aperturas desde julio de 2026 | Estados Unidos | 1.238 | **22,0 %** | 22,2 % |

### Registros que ahora son fuente

Antes de usarlos se midió cuánto había de ellos sin mirarlos (última columna): **esa es la medida honesta** de lo que se puede
esperar en una ciudad sin registro abierto. La otra solo dice que la fusión los encuentra.

| Registro | País | Comprobados | Están ahora | Sin usarlo |
| --- | --- | ---: | ---: | ---: |
| Censo de locales de Madrid | España | 5.000 | **97,7 %** | 97,7 % |
| Censo de locales de Barcelona | España | 4.000 | **99,6 %** | 99,7 % |
| Euskadi, restaurantes | España | 709 | **100,0 %** | 100,0 % |
| Euskadi, alojamientos | España | 863 | **99,4 %** | 99,5 % |
| Reino Unido, Food Hygiene Rating | Reino Unido | 4.000 | **99,1 %** | 72,8 % |
| Nueva York, restaurantes inspeccionados en 2026 | Estados Unidos | 4.000 | **99,5 %** | 73,0 % |

Los once últimos, del 29/12/2026, no se han comprobado así. De cada uno se sabe cuántos de los sitios de las [búsquedas de prueba](busqueda.md) estaban ya en los datos
antes de añadirlo: **101 de 240**. Son muestras pequeñas, pero dicen lo mismo: donde no hay registro abierto falta más de la mitad.

| Registro | País | Sitios de la muestra | Ya estaban |
| --- | --- | ---: | ---: |
| Melbourne, cafés y restaurantes | Australia | 21 | 17 (81 %) |
| Austin, restaurantes | Estados Unidos | 15 | 10 (67 %) |
| València, monumentos y recursos turísticos | España | 24 | 15 (62 %) |
| París, terrazas | Francia | 36 | 21 (58 %) |
| Boston, restaurantes | Estados Unidos | 16 | 8 (50 %) |
| Singapur, centros de comida | Singapur | 11 | 4 (36 %) |
| Buenos Aires, restaurantes | Argentina | 24 | 8 (33 %) |
| San Francisco, comercios | Estados Unidos | 33 | 9 (27 %) |
| Milán, bares y comercios | Italia | 16 | 4 (25 %) |
| Oita, locales de comida | Japón | 18 | 3 (17 %) |
| Centros públicos de salud | África | 26 | 2 (8 %) |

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
enseñaban como abiertos 534 de 2.500 cerrados (21,4 %): **allí, uno de cada cinco cierres no se sabe**.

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
los 239 países:

| | Todos | España |
| --- | ---: | ---: |
| Cierres que decía el propio nombre | 3.607 | 183 |
| Nombres y direcciones ilegibles o mal escritos, arreglados | 179.856 | 4.051 |
| Fichas sin un nombre de verdad («-», «test», «Rótulo no informado») | 3.782 | 169 |

Los repetidos se unen al construir cada país, pero en estas generaciones no se apuntó cuántos eran.

## 4. Por país

| País | Sitios | Contrastados | Teléfono | Horario | Municipios con algún sitio | Paquete | Datos del |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Estados Unidos | 10.044.818 | 23 % | 42 % | 5,6 % | 34.707 | 720,1 MB | 28/12/2026 |
| Alemania | 8.641.457 | 24 % | 61 % | 7,7 % | 4.999 | 837,7 MB | 27/12/2026 |
| Francia | 7.282.863 | 30 % | 50 % | 6,3 % | 36.472 | 611,2 MB | 27/12/2026 |
| Brasil | 6.630.876 | 9 % | 75 % | 0,8 % | 5.775 | 564,0 MB | 28/12/2026 |
| Reino Unido | 5.941.486 | 25 % | 64 % | 2,3 % | 20.105 | 514,1 MB | 27/12/2026 |
| India | 5.614.228 | 11 % | 61 % | 0,8 % | 1.374 | 502,8 MB | 28/12/2026 |
| Japón | 5.359.863 | 17 % | 51 % | 2,0 % | 1.738 | 454,3 MB | 27/12/2026 |
| Italia | 5.213.506 | 18 % | 63 % | 2,2 % | 8.393 | 478,6 MB | 27/12/2026 |
| España | 4.326.530 | 34 % | 53 % | 2,2 % | 8.104 | 375,9 MB | 27/12/2026 |
| México | 3.566.783 | 8 % | 71 % | 0,6 % | 2.512 | 311,3 MB | 27/12/2026 |
| Rusia | 2.826.067 | 29 % | 28 % | 17,1 % | 122.067 | 214,1 MB | 27/12/2026 |
| Indonesia | 2.637.417 | 15 % | 56 % | 0,8 % | 641 | 239,1 MB | 28/12/2026 |
| Canadá | 2.564.256 | 19 % | 64 % | 2,8 % | 6.841 | 238,6 MB | 27/12/2026 |
| Tailandia | 2.450.175 | 5 % | 59 % | 0,7 % | 891 | 252,1 MB | 28/12/2026 |
| Turquía | 2.361.907 | 11 % | 54 % | 1,1 % | 940 | 216,8 MB | 23/12/2026 |
| Polonia | 2.267.132 | 25 % | 45 % | 7,4 % | 2.449 | 221,4 MB | 27/12/2026 |
| Australia | 1.927.794 | 16 % | 65 % | 2,5 % | 13.067 | 179,6 MB | 28/12/2026 |
| Países Bajos | 1.732.182 | 12 % | 62 % | 4,5 % | 411 | 155,7 MB | 27/12/2026 |
| Vietnam | 1.721.737 | 5 % | 80 % | 0,5 % | 2.932 | 150,2 MB | 28/12/2026 |
| China | 1.693.298 | 56 % | 4 % | 1,2 % | 5.127 | 115,0 MB | 27/12/2026 |
| Filipinas | 1.561.906 | 16 % | 51 % | 1,6 % | 1.437 | 153,7 MB | 28/12/2026 |
| Argentina | 1.236.413 | 15 % | 61 % | 1,9 % | 2.164 | 119,6 MB | 28/12/2026 |
| Taiwán | 1.156.567 | 10 % | 67 % | 3,6 % | 3.327 | 110,5 MB | 27/12/2026 |
| Malasia | 1.060.937 | 10 % | 60 % | 1,4 % | 430 | 114,2 MB | 28/12/2026 |
| Suiza | 1.058.981 | 21 % | 56 % | 5,9 % | 2.119 | 108,4 MB | 27/12/2026 |
| Suecia | 1.032.497 | 29 % | 41 % | 3,2 % | 298 | 77,7 MB | 27/12/2026 |
| Corea del Sur | 1.026.990 | 15 % | 43 % | 1,4 % | 168 | 77,7 MB | 28/12/2026 |
| Bélgica | 1.014.009 | 16 % | 64 % | 4,6 % | 2.126 | 106,3 MB | 27/12/2026 |
| Austria | 1.013.051 | 28 % | 51 % | 7,5 % | 2.210 | 111,0 MB | 27/12/2026 |
| Colombia | 910.406 | 16 % | 60 % | 1,2 % | 1.120 | 84,1 MB | 23/12/2026 |
| Chequia | 889.909 | 39 % | 35 % | 7,7 % | 6.258 | 93,6 MB | 27/12/2026 |
| Ucrania | 802.632 | 25 % | 32 % | 10,0 % | 19.393 | 82,6 MB | 28/12/2026 |
| Sudáfrica | 777.126 | 10 % | 66 % | 1,4 % | 245 | 76,8 MB | 27/12/2026 |
| Noruega | 711.076 | 40 % | 41 % | 3,6 % | 359 | 56,9 MB | 27/12/2026 |
| Portugal | 708.480 | 23 % | 54 % | 5,5 % | 319 | 71,7 MB | 27/12/2026 |
| Perú | 706.434 | 24 % | 52 % | 0,9 % | 1.970 | 64,7 MB | 28/12/2026 |
| Grecia | 674.030 | 20 % | 57 % | 2,8 % | 311 | 76,4 MB | 27/12/2026 |
| Dinamarca | 613.507 | 19 % | 58 % | 3,7 % | 98 | 54,1 MB | 27/12/2026 |
| Finlandia | 588.684 | 28 % | 42 % | 4,7 % | 379 | 49,1 MB | 27/12/2026 |
| Hungría | 560.948 | 22 % | 50 % | 8,5 % | 3.161 | 60,6 MB | 28/12/2026 |
| Chile | 556.575 | 20 % | 51 % | 1,3 % | 317 | 53,8 MB | 28/12/2026 |
| Rumanía | 528.415 | 21 % | 52 % | 5,1 % | 3.182 | 55,5 MB | 27/12/2026 |
| Eslovaquia | 414.055 | 48 % | 29 % | 9,4 % | 2.907 | 34,7 MB | 27/12/2026 |
| Irlanda | 388.948 | 38 % | 35 % | 3,3 % | 697 | 33,3 MB | 27/12/2026 |
| Ecuador | 383.666 | 16 % | 55 % | 4,0 % | 228 | 38,1 MB | 28/12/2026 |
| Irán | 383.210 | 34 % | 17 % | 9,4 % | 6.093 | 44,2 MB | 27/12/2026 |
| Singapur | 366.137 | 20 % | 35 % | 5,7 % | — | 34,8 MB | 28/12/2026 |
| Bangladés | 360.830 | 12 % | 55 % | 1,2 % | 324 | 45,5 MB | 28/12/2026 |
| Egipto | 357.471 | 8 % | 73 % | 0,7 % | 598 | 48,9 MB | 28/12/2026 |
| Nueva Zelanda | 344.734 | 25 % | 54 % | 4,4 % | 2.239 | 34,8 MB | 27/12/2026 |
| Pakistán | 339.902 | 19 % | 57 % | 1,1 % | 1.091 | 39,2 MB | 27/12/2026 |
| Croacia | 294.766 | 29 % | 41 % | 5,1 % | 557 | 27,6 MB | 27/12/2026 |
| Bulgaria | 293.349 | 19 % | 46 % | 8,4 % | 265 | 33,9 MB | 28/12/2026 |
| Bielorrusia | 278.853 | 39 % | 22 % | 18,6 % | 21.451 | 25,7 MB | 27/12/2026 |
| Arabia Saudí | 251.706 | 20 % | 34 % | 1,7 % | 88 | 27,1 MB | 27/12/2026 |
| Nigeria | 238.035 | 17 % | 54 % | 0,6 % | 2.979 | 23,9 MB | 28/12/2026 |
| Argelia | 236.753 | 23 % | 37 % | 5,2 % | 1.559 | 28,8 MB | 28/12/2026 |
| Israel | 234.860 | 11 % | 62 % | 1,3 % | 1.102 | 31,0 MB | 28/12/2026 |
| Nepal | 226.840 | 29 % | 41 % | 3,9 % | 912 | 24,4 MB | 27/12/2026 |
| Irak | 225.323 | 27 % | 31 % | 5,4 % | 376 | 32,3 MB | 27/12/2026 |
| Marruecos | 214.674 | 21 % | 43 % | 1,1 % | 1.581 | 24,4 MB | 27/12/2026 |
| Emiratos Árabes Unidos | 214.173 | 9 % | 59 % | 2,6 % | 234 | 23,5 MB | 28/12/2026 |
| Birmania (Myanmar) | 212.230 | 52 % | 29 % | 1,7 % | 3.665 | 22,3 MB | 23/12/2026 |
| Serbia | 203.216 | 22 % | 48 % | 12,0 % | 78 | 23,6 MB | 28/12/2026 |
| Letonia | 203.065 | 53 % | 22 % | 5,1 % | 1.935 | 15,7 MB | 28/12/2026 |
| Bolivia | 201.749 | 28 % | 42 % | 3,3 % | 168 | 19,3 MB | 23/12/2026 |
| Kenia | 190.183 | 19 % | 43 % | 3,5 % | 1.518 | 17,0 MB | 28/12/2026 |
| Uganda | 187.906 | 55 % | 19 % | 9,3 % | 207 | 12,9 MB | 28/12/2026 |
| Costa Rica | 186.249 | 19 % | 52 % | 2,0 % | 119 | 18,3 MB | 28/12/2026 |
| Sri Lanka | 183.000 | 17 % | 63 % | 1,3 % | 44 | 18,3 MB | 28/12/2026 |
| Tanzania | 181.875 | 44 % | 29 % | 24,3 % | 363 | 12,5 MB | 28/12/2026 |
| Venezuela | 181.763 | 39 % | 29 % | 4,2 % | 447 | 16,0 MB | 28/12/2026 |
| Hong Kong | 180.738 | 10 % | 63 % | 1,8 % | 56 | 21,9 MB | 27/12/2026 |
| Kazajistán | 176.426 | 23 % | 31 % | 9,7 % | 3.608 | 15,1 MB | 28/12/2026 |
| Paraguay | 159.804 | 13 % | 56 % | 1,8 % | 531 | 16,9 MB | 28/12/2026 |
| Lituania | 155.703 | 33 % | 43 % | 6,4 % | 69 | 15,4 MB | 28/12/2026 |
| Eslovenia | 148.248 | 36 % | 34 % | 5,5 % | 338 | 15,6 MB | 27/12/2026 |
| Guatemala | 144.230 | 15 % | 54 % | 1,3 % | 318 | 14,5 MB | 28/12/2026 |
| Camboya | 136.387 | 8 % | 73 % | 1,3 % | 300 | 16,2 MB | 27/12/2026 |
| Puerto Rico | 135.158 | 14 % | 62 % | 1,4 % | 78 | 14,3 MB | 28/12/2026 |
| República Dominicana | 134.702 | 11 % | 52 % | 1,3 % | 152 | 14,0 MB | 28/12/2026 |
| Georgia | 123.521 | 22 % | 39 % | 9,0 % | 827 | 13,8 MB | 28/12/2026 |
| Bosnia y Herzegovina | 116.794 | 34 % | 36 % | 3,8 % | 137 | 10,7 MB | 23/12/2026 |
| Yemen | 112.671 | 79 % | 8 % | 1,4 % | 394 | 13,1 MB | 27/12/2026 |
| Estonia | 110.933 | 29 % | 38 % | 8,3 % | 79 | 10,2 MB | 28/12/2026 |
| Túnez | 108.250 | 16 % | 53 % | 1,2 % | 1.515 | 13,8 MB | 28/12/2026 |
| Uzbekistán | 104.067 | 34 % | 24 % | 10,6 % | 3.578 | 10,5 MB | 27/12/2026 |
| Nicaragua | 99.708 | 40 % | 37 % | 1,3 % | 154 | 9,5 MB | 28/12/2026 |
| Costa de Marfil | 93.856 | 23 % | 21 % | 2,3 % | 454 | 6,9 MB | 28/12/2026 |
| Chipre | 92.104 | 15 % | 50 % | 3,4 % | 528 | 10,6 MB | 28/12/2026 |
| Azerbaiyán | 91.249 | 29 % | 29 % | 5,5 % | 3.327 | 8,1 MB | 28/12/2026 |
| Uruguay | 90.272 | 17 % | 64 % | 2,7 % | 641 | 9,3 MB | 28/12/2026 |
| Cuba | 89.216 | 29 % | 23 % | 11,2 % | 164 | 8,3 MB | 28/12/2026 |
| El Salvador | 88.254 | 18 % | 54 % | 1,7 % | 260 | 9,3 MB | 28/12/2026 |
| Jordania | 87.901 | 9 % | 72 % | 1,0 % | 84 | 12,2 MB | 28/12/2026 |
| Ghana | 87.141 | 26 % | 37 % | 4,9 % | 273 | 8,1 MB | 28/12/2026 |
| República Democrática del Congo | 79.478 | 41 % | 10 % | 1,6 % | 707 | 5,3 MB | 28/12/2026 |
| Albania | 78.441 | 24 % | 42 % | 3,9 % | 63 | 7,0 MB | 28/12/2026 |
| Honduras | 76.337 | 21 % | 49 % | 1,2 % | 299 | 7,5 MB | 29/12/2026 |
| Moldavia | 75.974 | 28 % | 35 % | 7,9 % | 906 | 7,6 MB | 28/12/2026 |
| Líbano | 72.399 | 12 % | 58 % | 1,1 % | 801 | 7,9 MB | 28/12/2026 |
| Camerún | 71.181 | 34 % | 24 % | 0,9 % | 386 | 5,5 MB | 28/12/2026 |
| Libia | 68.116 | 23 % | 37 % | 3,9 % | 229 | 9,7 MB | 27/12/2026 |
| Macedonia del Norte | 67.918 | 20 % | 43 % | 2,6 % | 1.715 | 7,6 MB | 28/12/2026 |
| Etiopía | 64.479 | 52 % | 14 % | 5,0 % | 203 | 4,9 MB | 29/12/2026 |
| Panamá | 64.430 | 22 % | 38 % | 1,9 % | 90 | 5,9 MB | 28/12/2026 |
| Madagascar | 63.628 | 51 % | 16 % | 1,1 % | 1.143 | 4,4 MB | 28/12/2026 |
| Armenia | 60.178 | 19 % | 47 % | 9,7 % | 1.023 | 6,2 MB | 28/12/2026 |
| Siria | 57.771 | 38 % | 25 % | 2,1 % | 247 | 7,8 MB | 27/12/2026 |
| Mongolia | 55.012 | 11 % | 36 % | 3,0 % | 512 | 5,3 MB | 27/12/2026 |
| Zambia | 54.867 | 14 % | 35 % | 1,7 % | 161 | 4,2 MB | 28/12/2026 |
| Luxemburgo | 54.558 | 23 % | 49 % | 6,8 % | 101 | 5,7 MB | 27/12/2026 |
| Mali | 54.466 | 61 % | 7 % | 1,2 % | 76 | 3,6 MB | 28/12/2026 |
| Laos | 53.929 | 25 % | 36 % | 2,6 % | 190 | 5,9 MB | 28/12/2026 |
| Montenegro | 49.325 | 37 % | 27 % | 4,9 % | 236 | 3,9 MB | 28/12/2026 |
| Sudán | 49.128 | 63 % | 9 % | 0,8 % | 266 | 4,7 MB | 28/12/2026 |
| Burkina Faso | 47.179 | 47 % | 16 % | 0,7 % | 135 | 2,6 MB | 28/12/2026 |
| Islandia | 46.742 | 31 % | 32 % | 6,4 % | 62 | 3,3 MB | 27/12/2026 |
| Senegal | 45.618 | 37 % | 26 % | 3,1 % | 526 | 3,8 MB | 28/12/2026 |
| Afganistán | 45.616 | 55 % | 13 % | 0,6 % | 491 | 4,5 MB | 28/12/2026 |
| Territorios Palestinos | 45.519 | 18 % | 43 % | 3,6 % | 60 | 6,7 MB | 27/12/2026 |
| Angola | 45.345 | 20 % | 29 % | 1,8 % | 204 | 4,3 MB | 28/12/2026 |
| Kosovo | 44.946 | 19 % | 50 % | 8,6 % | 47 | 4,2 MB | 28/12/2026 |
| Zimbabue | 43.229 | 18 % | 54 % | 2,1 % | 94 | 4,3 MB | 28/12/2026 |
| Liberia | 42.200 | 42 % | 11 % | 10,0 % | 182 | 2,1 MB | 28/12/2026 |
| Kirguistán | 41.732 | 32 % | 21 % | 7,6 % | 1.461 | 4,0 MB | 27/12/2026 |
| Haití | 40.747 | 39 % | 18 % | 5,3 % | 142 | 3,6 MB | 27/12/2026 |
| Omán | 40.054 | 25 % | 29 % | 2,3 % | 146 | 4,5 MB | 27/12/2026 |
| Níger | 39.175 | 65 % | 4 % | 4,2 % | 47 | 2,1 MB | 28/12/2026 |
| Benín | 38.398 | 50 % | 17 % | 1,0 % | 315 | 2,7 MB | 28/12/2026 |
| Kuwait | 38.138 | 12 % | 41 % | 1,7 % | 69 | 4,6 MB | 28/12/2026 |
| Catar | 36.011 | 9 % | 54 % | 1,4 % | 13 | 3,9 MB | 28/12/2026 |
| Papúa Nueva Guinea | 35.827 | 76 % | 7 % | 0,5 % | 122 | 2,5 MB | 27/12/2026 |
| Reunión | 34.653 | 19 % | 51 % | 6,3 % | 32 | 3,4 MB | 27/12/2026 |
| Chad | 34.336 | 78 % | 3 % | 0,6 % | 157 | 2,0 MB | 28/12/2026 |
| Trinidad y Tobago | 34.096 | 14 % | 59 % | 2,1 % | 27 | 3,9 MB | 05/12/2026 |
| Guinea | 34.077 | 51 % | 16 % | 1,6 % | 102 | 2,0 MB | 28/12/2026 |
| Malta | 32.389 | 20 % | 60 % | 5,2 % | 67 | 4,0 MB | 28/12/2026 |
| Mozambique | 32.045 | 24 % | 39 % | 6,2 % | 253 | 3,1 MB | 28/12/2026 |
| Togo | 29.001 | 29 % | 21 % | 7,7 % | 69 | 2,3 MB | 28/12/2026 |
| Jamaica | 27.907 | 26 % | 46 % | 1,5 % | 54 | 2,9 MB | 27/12/2026 |
| Namibia | 27.669 | 32 % | 36 % | 3,3 % | 170 | 2,6 MB | 28/12/2026 |
| Mauricio | 27.596 | 14 % | 56 % | 1,4 % | 200 | 2,9 MB | 28/12/2026 |
| Baréin | 26.203 | 9 % | 43 % | 1,0 % | 13 | 2,6 MB | 28/12/2026 |
| Malaui | 22.113 | 26 % | 26 % | 3,3 % | 101 | 1,5 MB | 28/12/2026 |
| Somalia | 21.845 | 63 % | 23 % | 1,0 % | 149 | 1,6 MB | 28/12/2026 |
| Lesoto | 21.735 | 53 % | 13 % | 1,8 % | 85 | 1,3 MB | 28/12/2026 |
| Tayikistán | 20.699 | 40 % | 11 % | 4,5 % | 267 | 1,8 MB | 27/12/2026 |
| Botsuana | 20.583 | 15 % | 45 % | 1,3 % | 44 | 1,9 MB | 28/12/2026 |
| Sierra Leona | 19.778 | 58 % | 13 % | 1,5 % | 43 | 1,2 MB | 28/12/2026 |
| Guadalupe | 18.929 | 25 % | 45 % | 6,1 % | 32 | 1,8 MB | 27/12/2026 |
| Belice | 17.845 | 27 % | 42 % | 2,3 % | 39 | 1,8 MB | 27/12/2026 |
| Macao | 17.133 | 7 % | 58 % | 3,6 % | 8 | 2,5 MB | 27/12/2026 |
| Brunéi | 15.487 | 16 % | 40 % | 3,6 % | 90 | 1,8 MB | 28/12/2026 |
| Bahamas | 15.467 | 24 % | 42 % | 2,1 % | 36 | 1,4 MB | 29/12/2026 |
| Nueva Caledonia | 14.498 | 26 % | 39 % | 4,0 % | 32 | 1,2 MB | 27/12/2026 |
| Mauritania | 14.464 | 42 % | 10 % | 1,4 % | 89 | 1,1 MB | 28/12/2026 |
| Corea del Norte | 13.870 | 74 % | 1 % | 0,8 % | 65 | 1,3 MB | 28/12/2026 |
| Polinesia Francesa | 13.827 | 39 % | 31 % | 4,1 % | 105 | 1,2 MB | 27/12/2026 |
| Martinica | 13.822 | 22 % | 53 % | 4,2 % | 36 | 1,4 MB | 27/12/2026 |
| Groenlandia | 13.187 | 80 % | 6 % | 1,3 % | 17 | 0,8 MB | 27/12/2026 |
| Sudán del Sur | 13.011 | 30 % | 12 % | 1,9 % | 157 | 1,0 MB | 29/12/2026 |
| Fiyi | 12.888 | 25 % | 37 % | 1,1 % | 120 | 1,2 MB | 27/12/2026 |
| Surinam | 12.840 | 18 % | 55 % | 2,7 % | 75 | 1,2 MB | 27/12/2026 |
| Turkmenistán | 12.698 | 41 % | 10 % | 7,2 % | 164 | 1,2 MB | 27/12/2026 |
| Guyana | 12.671 | 30 % | 40 % | 2,0 % | 282 | 1,3 MB | 27/12/2026 |
| Congo | 12.393 | 28 % | 21 % | 1,0 % | 71 | 0,9 MB | 28/12/2026 |
| Bután | 11.576 | 33 % | 31 % | 2,9 % | 772 | 1,0 MB | 28/12/2026 |
| Ruanda | 10.725 | 30 % | 36 % | 1,9 % | 372 | 1,0 MB | 28/12/2026 |
| Guayana Francesa | 10.610 | 34 % | 35 % | 11,0 % | 24 | 1,0 MB | 27/12/2026 |
| República Centroafricana | 10.474 | 61 % | 3 % | 0,2 % | 78 | 0,6 MB | 28/12/2026 |
| Gabón | 10.357 | 27 % | 29 % | 6,1 % | 97 | 0,9 MB | 28/12/2026 |
| Cabo Verde | 9.742 | 34 % | 29 % | 2,6 % | 39 | 0,9 MB | 27/12/2026 |
| Barbados | 9.571 | 25 % | 49 % | 2,4 % | 89 | 0,9 MB | 09/12/2026 |
| Burundi | 9.459 | 41 % | 14 % | 3,6 % | 127 | 0,6 MB | 28/12/2026 |
| Curazao | 9.218 | 22 % | 44 % | 3,6 % | — | 0,8 MB | 27/12/2026 |
| Timor-Leste | 8.326 | 55 % | 12 % | 1,8 % | 70 | 0,6 MB | 27/12/2026 |
| Aruba | 8.073 | 16 % | 54 % | 2,4 % | 6 | 0,8 MB | 27/12/2026 |
| Islas Feroe | 7.923 | 48 % | 23 % | 3,1 % | 85 | 0,4 MB | 27/12/2026 |
| Isla de Man | 7.715 | 33 % | 37 % | 4,3 % | 33 | 0,7 MB | 27/12/2026 |
| Maldivas | 7.566 | 32 % | 10 % | 5,1 % | — | 0,5 MB | 27/12/2026 |
| Andorra | 6.718 | 22 % | 47 % | 2,5 % | 7 | 0,6 MB | 28/12/2026 |
| Mayotte | 6.617 | 26 % | 35 % | 14,5 % | 17 | 0,5 MB | 27/12/2026 |
| Santa Lucía | 6.219 | 26 % | 37 % | 9,0 % | 10 | 0,6 MB | 25/12/2026 |
| Islas Vírgenes de EE. UU. | 5.950 | 22 % | 50 % | 1,1 % | 6 | 0,6 MB | 27/12/2026 |
| Gambia | 5.402 | 40 % | 27 % | 1,9 % | 204 | 0,5 MB | 28/12/2026 |
| Jersey | 5.313 | 22 % | 53 % | 8,8 % | 53 | 0,5 MB | 27/12/2026 |
| Esuatini | 5.229 | 22 % | 48 % | 0,4 % | 54 | 0,5 MB | 28/12/2026 |
| Guam | 5.067 | 14 % | 54 % | 2,4 % | 32 | 0,5 MB | 27/12/2026 |
| Samoa | 4.951 | 48 % | 15 % | 0,5 % | 248 | 0,4 MB | 27/12/2026 |
| Islas Caimán | 4.499 | 16 % | 58 % | 2,6 % | 6 | 0,4 MB | 05/12/2026 |
| Liechtenstein | 4.459 | 16 % | 44 % | 5,7 % | 11 | 0,4 MB | 28/12/2026 |
| Vanuatu | 4.344 | 49 % | 24 % | 1,6 % | 154 | 0,3 MB | 27/12/2026 |
| Bermudas | 4.007 | 26 % | 43 % | 2,5 % | 11 | 0,3 MB | 27/12/2026 |
| Seychelles | 3.785 | 28 % | 28 % | 5,2 % | 22 | 0,3 MB | 28/12/2026 |
| Antigua y Barbuda | 3.656 | 22 % | 41 % | 1,7 % | 7 | 0,3 MB | 05/12/2026 |
| Eritrea | 3.631 | 54 % | 2 % | 0,9 % | 126 | 0,4 MB | 28/12/2026 |
| Islas Salomón | 3.577 | 74 % | 12 % | 0,6 % | 71 | 0,2 MB | 27/12/2026 |
| Yibuti | 3.513 | 50 % | 17 % | 1,5 % | 19 | 0,4 MB | 28/12/2026 |
| Guernsey | 3.417 | 22 % | 40 % | 2,1 % | 10 | 0,3 MB | 27/12/2026 |
| San Marino | 3.294 | 21 % | 56 % | 2,5 % | 9 | 0,3 MB | 27/12/2026 |
| Mónaco | 3.285 | 18 % | 62 % | 7,8 % | 1 | 0,3 MB | 27/12/2026 |
| San Cristóbal y Nieves | 3.160 | 20 % | 39 % | 8,4 % | 14 | 0,3 MB | 09/12/2026 |
| Sint Maarten | 3.044 | 14 % | 45 % | 1,8 % | 2 | 0,3 MB | 27/12/2026 |
| Granada (Caribe) | 2.916 | 24 % | 45 % | 3,0 % | 7 | 0,3 MB | 27/12/2026 |
| Caribe neerlandés | 2.876 | 21 % | 41 % | 3,6 % | — | 0,2 MB | 09/12/2026 |
| Gibraltar | 2.767 | 18 % | 46 % | 2,0 % | 1 | 0,3 MB | 27/12/2026 |
| Dominica | 2.704 | 47 % | 27 % | 1,9 % | 12 | 0,2 MB | 27/12/2026 |
| Tonga | 2.693 | 50 % | 18 % | 1,6 % | 42 | 0,2 MB | 27/12/2026 |
| Guinea-Bisáu | 2.678 | 55 % | 14 % | 0,7 % | 144 | 0,2 MB | 28/12/2026 |
| San Vicente y las Granadinas | 2.632 | 30 % | 34 % | 4,3 % | 8 | 0,2 MB | 27/12/2026 |
| San Martín (Francia) | 2.471 | 16 % | 39 % | 2,1 % | 1 | 0,2 MB | 27/12/2026 |
| Islas Marshall | 2.407 | 87 % | 0 % | 0,8 % | — | 0,1 MB | 27/12/2026 |
| Comoras | 2.305 | 43 % | 15 % | 1,8 % | 68 | 0,2 MB | 27/12/2026 |
| Islas Turcas y Caicos | 2.143 | 17 % | 44 % | 1,3 % | 4 | 0,2 MB | 27/12/2026 |
| Micronesia | 2.102 | 77 % | 4 % | 2,1 % | — | 0,1 MB | 27/12/2026 |
| Guinea Ecuatorial | 2.015 | 27 % | 19 % | 1,7 % | 34 | 0,2 MB | 28/12/2026 |
| Islas Malvinas | 1.923 | 83 % | 5 % | 0,5 % | — | 0,1 MB | 27/12/2026 |
| Santo Tomé y Príncipe | 1.726 | 54 % | 17 % | 0,8 % | 21 | 0,1 MB | 28/12/2026 |
| Islas Vírgenes Británicas | 1.671 | 21 % | 46 % | 0,8 % | 5 | 0,2 MB | 27/12/2026 |
| Islas Cook | 1.511 | 36 % | 34 % | 3,6 % | 5 | 0,1 MB | 27/12/2026 |
| Islas Marianas del Norte | 1.503 | 17 % | 48 % | 0,9 % | 6 | 0,2 MB | 27/12/2026 |
| Palaos | 1.244 | 46 % | 25 % | 1,8 % | 13 | 0,1 MB | 27/12/2026 |
| Kiribati | 1.074 | 61 % | 2 % | 4,7 % | — | 0,1 MB | 28/12/2026 |
| San Bartolomé | 1.030 | 28 % | 39 % | 2,2 % | 1 | 0,1 MB | 09/12/2026 |
| Samoa Americana | 1.018 | 29 % | 29 % | 0,7 % | 68 | 0,1 MB | 27/12/2026 |
| Anguila | 921 | 22 % | 50 % | 3,3 % | — | 0,1 MB | 27/12/2026 |
| Georgia del Sur y Sandwich del Sur | 864 | 90 % | 0 % | 0,0 % | 2 | 0,1 MB | 29/12/2026 |
| San Pedro y Miquelón | 752 | 35 % | 23 % | 5,7 % | 2 | 0,1 MB | 27/12/2026 |
| Santa Elena | 629 | 60 % | 8 % | 6,8 % | 4 | 0,1 MB | 27/12/2026 |
| Wallis y Futuna | 456 | 58 % | 5 % | 1,8 % | — | 0,0 MB | 27/12/2026 |
| Montserrat | 380 | 40 % | 20 % | 4,5 % | 3 | 0,0 MB | 27/12/2026 |
| Niue | 377 | 63 % | 14 % | 6,1 % | 13 | 0,0 MB | 27/12/2026 |
| Nauru | 336 | 62 % | 5 % | 5,1 % | 14 | 0,0 MB | 27/12/2026 |
| Territorio Británico del Océano Índico | 322 | 70 % | 0 % | 1,2 % | — | 0,0 MB | 29/12/2026 |
| Tuvalu | 277 | 61 % | 9 % | 2,5 % | 2 | 0,0 MB | 27/12/2026 |
| Tokelau | 155 | 94 % | 1 % | 0,0 % | 3 | 0,0 MB | 27/12/2026 |
| Territorios Australes Franceses | 81 | 43 % | 0 % | 0,0 % | 4 | 0,0 MB | 29/12/2026 |
| Islas Pitcairn | 75 | 76 % | 0 % | 0,0 % | — | 0,0 MB | 27/12/2026 |

## 5. Por tipo

| Tipo | Todos los países | España |
| --- | ---: | ---: |
| Restaurantes | 6.515.881 | 201.494 |
| Cafeterías | 2.095.645 | 57.820 |
| Bares | 1.497.098 | 148.924 |
| Comida rápida | 1.246.085 | 20.422 |
| Alojamientos | 3.139.648 | 120.550 |
| Campings | 283.234 | 5.211 |
| Supermercados y alimentación | 2.569.388 | 78.501 |
| Centros comerciales | 194.660 | 2.762 |
| Panaderías | 723.359 | 27.331 |
| Farmacias | 812.558 | 29.542 |
| Hospitales | 346.415 | 1.849 |
| Centros médicos | 1.789.754 | 42.262 |
| Gasolineras | 791.457 | 17.740 |
| Cargadores | 303.830 | 7.607 |
| Aparcamientos | 7.240.571 | 127.664 |
| Talleres | 1.768.801 | 61.123 |
| Bancos | 864.516 | 29.941 |
| Cajeros | 493.623 | 6.294 |
| Centros educativos | 4.028.816 | 73.463 |
| Deporte | 1.815.065 | 69.428 |
| Museos | 201.247 | 7.554 |
| Monumentos y lugares históricos | 3.372.339 | 127.505 |
| Miradores | 272.926 | 13.590 |
| Parques | 415.155 | 10.020 |
| Playas | 175.148 | 11.326 |
| Policía | 205.929 | 4.381 |
| Bomberos | 166.495 | 1.077 |
| Correos | 307.767 | 3.393 |
| Estaciones de tren | 147.136 | 2.896 |
| Estaciones de autobús | 81.229 | 867 |
| Aeropuertos y aeródromos | 77.000 | 899 |
| Con categoría reconocida o no, en total | 117.826.154 | 4.326.530 |

### España, por provincias

<!-- regiones -->
<!-- /regiones -->

## 6. Qué cambia de una generación a otra

Cambios detectados en la última generación de cada país frente a la anterior:

| Cambio | Cuántos |
| --- | ---: |
| Sitios nuevos | 1.264.404 |
| Sucursales nuevas de una marca | 3.876 |
| Cierres definitivos | 1.116 |
| Cierres temporales | 24 |
| Reaperturas | 161 |
| Traslados | 2.379 |
| Coordenadas corregidas | 2.266 |
| Cambios de nombre | 82.139 |
| Cambios de dirección | 83.376 |
| Horarios nuevos | 1.417 |
| Teléfonos nuevos | 31.069 |
| Servicios (accesible, para llevar, combustibles…) | 40.140 |
| Faltan en las fuentes: se conservan como antiguos | 39.376 |
| Retirados tras faltar dos generaciones o haber cerrado | 11.224 |

Ejemplos reales:

| Cambio | Sitio | Dónde | Antes | Ahora |
| --- | --- | --- | --- | --- |
| Cierre | Burbia | Vega de Espinareda, España | abierto y contrastado | cerrado |
| Cierre | Restoran Kale | Skopie, Macedonia del Norte | abierto, según una fuente | cerrado |
| Cierre | Amica | Skopie, Macedonia del Norte | abierto, según una fuente | cerrado |
| Horario | منارة | Amán, Jordania | Mo-Sa 09:00-23:00 | Mo-Sa 09:00-24:00 |
| Horario | Д-р Румен Михов | Sofía, Bulgaria | Mo-Th 08:30-16:30; Jan 01-31/2,Feb 01-29/2,Mar 01-31/2,Apr 01-30/2,May | Mo-Th 08:30-16:30; Jan 01-31/2,Feb 01-29/2,Mar 01-31/2,Apr 01-30/2,May |
| Horario | EasyPay | Sofía, Bulgaria | Mo-Sa 09:00-21:00; Su 09:00-20:00 | Mo-Sa 09:00-13:00,13:30-16:00,16:30-21:00; Su 09:00-13:00,13:30-16:00, |
| Nombre | Matías Carbó Psicoterapeuta Terapia Santa Cruz Tenerife | Santa Cruz de Tenerife, España | Saisha Yoga & Terapias | Matías Carbó Psicoterapeuta Terapia Santa Cruz Tenerife |
| Nombre | Marina Suite | Santa Cruz de Tenerife, España | Apartamentos De Alquiler En Santa Cruz De Tenerife Suite Wagner | Marina Suite |
| Nombre | Codere Apuestas Corner en Cafe Pub Don Carlos | Orense, España | Codere Apuestas Corner en Bar Restaurante El Coto | Codere Apuestas Corner en Cafe Pub Don Carlos |
| Sucursal nueva | Cesta y Setas | Torrent, España | — | Cesta y Setas |
| Sucursal nueva | Viajes Marvel | Torrent, España | — | Viajes Marvel |
| Sucursal nueva | Viajes Tour Habana | Torrent, España | — | Viajes Tour Habana |
| Traslado | Marina Suite | Santa Cruz de Tenerife, España | Calle Imeldo Seris 40 (-16.25041, 28.4661) | Calle Villalba Hervás 1 a 284 m |
| Traslado | Jabali | Hermisende, España | Calle Souto (-6.89555, 41.96881) | Calle Souto, San Ciprián a 1334 m |
| Traslado | Álvarez | Hermisende, España | Calle Touza (-6.89555, 41.96881) | Calle Touza, La Tejera a 4253 m |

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

**Se hace solo.** Una tarea diaria en la rama principal, autorizada para esta versión, rehace los países a los que les toca: España, Portugal y
Andorra, los lunes; los demás, una vez al mes, repartidos por días. El día 2 de cada mes se consulta Wikidata. Cada país se compara con lo
anterior y se publica solo si pasa las comprobaciones ([`cambios-github.md`](cambios-github.md)). La app mira si hay versión nueva cada seis horas;
no hace falta otro APK.

## 8. Lo que falta y cómo crecer

1. **Negocios pequeños sin presencia en internet.** Es el hueco grande. Lo que más ayuda son los registros oficiales abiertos. En esta versión
   se han sumado los de Cataluña, Aragón, Francia, Reino Unido, Irlanda, México, Estados Unidos, tres ciudades de Canadá y Lisboa. Siguientes
   candidatos: Comunitat Valenciana, Galicia, Canarias, Italia y Alemania.
2. **Cierres.** Sin censo se escapa uno de cada cinco. Aquí es donde más valen los avisos de la gente, y para eso hace falta
   poner en marcha el servidor de moderación.
3. **Horarios.** Solo los tiene el 3,9 % de los sitios. La ficha lo dice en vez de suponerlo.
4. **Lo conocido, a medias en 145 países y territorios.** La consulta completa a Wikidata tarda horas y el servicio público la limita. En ellos la
   fama, las fotos y los textos salen solo de los 41.600 sitios más conocidos del mundo; lo demás está, sin foto ni saber cuánto se visita. La tarea del
   día 2 de cada mes la va completando. Son Arabia Saudí, Argelia, Belice, Bielorrusia, Birmania (Myanmar), Bolivia, Botsuana, Brasil, Cabo Verde, Camboya, Camerún, Canadá, Caribe neerlandés, Catar, Chad, China, Colombia, Congo, Costa de Marfil, Curazao, Dominica, Emiratos Árabes Unidos, Eritrea, Esuatini, Etiopía, Filipinas, Fiyi, Gabón, Gambia, Georgia, Georgia del Sur y Sandwich del Sur, Ghana, Gibraltar, Granada (Caribe), Groenlandia, Guadalupe, Guam, Guayana Francesa, Guernsey, Guinea, Guinea Ecuatorial, Guinea-Bisáu, Guyana, Haití, Hong Kong, India, Indonesia, Irak, Irán, Isla de Man, Islas Cook, Islas Feroe, Islas Malvinas, Islas Marianas del Norte, Islas Marshall, Islas Pitcairn, Islas Salomón, Islas Turcas y Caicos, Islas Vírgenes Británicas, Islas Vírgenes de EE. UU., Israel, Jamaica, Jersey, Jordania, Kenia, Kirguistán, Libia, Macao, Madagascar, Malasia, Malaui, Maldivas, Mali, Martinica, Mauricio, Mauritania, Mayotte, Micronesia, Mongolia, Montserrat, Mozambique, Mónaco, Namibia, Nauru, Nepal, Nigeria, Niue, Nueva Caledonia, Níger, Omán, Pakistán, Palaos, Papúa Nueva Guinea, Paraguay, Países Bajos, Polinesia Francesa, Puerto Rico, República Centroafricana, República Democrática del Congo, Reunión, Ruanda, Rusia, Samoa, San Bartolomé, San Marino, San Martín (Francia), San Pedro y Miquelón, San Vicente y las Granadinas, Santa Elena, Santo Tomé y Príncipe, Senegal, Seychelles, Sierra Leona, Singapur, Sint Maarten, Siria, Somalia, Sudán, Sudán del Sur, Suecia, Surinam, Taiwán, Tanzania, Tayikistán, Territorio Británico del Océano Índico, Territorios Australes Franceses, Territorios Palestinos, Timor-Leste, Togo, Tokelau, Tonga, Trinidad y Tobago, Turkmenistán, Turquía, Tuvalu, Ucrania, Uganda, Uzbekistán, Vanuatu, Vietnam, Wallis y Futuna, Yemen, Yibuti, Zambia, Zimbabue.
5. **Valoraciones y fotos de negocios**: no hay fuente abierta ([`costes.md`](costes.md)).

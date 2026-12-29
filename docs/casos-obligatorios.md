# Casos obligatorios comprobados con datos publicados

Los hace `tools/informes/casos.ts` con **los ficheros publicados y el código de la app**, en un ordenador: no es una prueba en un
teléfono ni en carretera. Todos los casos de abajo salen bien. Los que necesitan un aparato (túneles,
pantalla apagada, tablets) están en [`pruebas.md`](pruebas.md) con su prueba automática y en el
[protocolo físico](protocolo-dispositivos.md). Generado el 29/12/2026.

## Buscador

Solo con los paquetes publicados, sin ningún servidor de búsqueda: es lo mínimo que se encuentra.

| Se escribe | Desde | Primer resultado | A qué distancia de donde está | Otros «exactos» fuera de sitio | Tiempo |  |
| --- | --- | --- | --- | --- | --- | --- |
| «Karting GP de León» | León | Indoor Kart Leon, Carretera Villarroañe, Km 2700, Villaturiel | 3,9 km | ninguno | 633 ms | Bien |
| «Karting León» | León | Indoor Kart Leon, Carretera Villarroañe, Km 2700, Villaturiel | 3,9 km | ninguno | 284 ms | Bien |
| «Mezquita de Córdoba» | León | Mezquita-Catedral de Córdoba, Calle del Cardenal Herrero, 1, Córdoba | 20 m | ninguno | 511 ms | Bien |
| «Mezquita de Córdoba» | Madrid | Mezquita-Catedral de Córdoba, Calle del Cardenal Herrero, 1, Córdoba | 20 m | ninguno | 313 ms | Bien |
| «Sagrada Familia Barcelona» | León | Basílica de la Sagrada Familia, Mallorca, 401, Barcelona | 10 m | Sagrada Família (45 km), Sagrada Familia Barcelona (34 km) | 410 ms | Bien |
| «Sagrada Famila» | León | Basílica de la Sagrada Familia, Mallorca, 401, Barcelona | 10 m | ninguno | 402 ms | Bien |
| «Alhambra» | León | Alhambra, Granada | 90 m | Alhambra (197 km), Alhambra (626 km), Alhambra (9595 km) | 127 ms | Bien |
| «Burger King Astorga» (no consta en ninguna fuente) | León | Burger King, Calle San Francisco, 18, León (parecido) | 43 km | ninguno | 171 ms | Bien |
| «Iglesia de San Sebastián Madrid» | León | Parroquia de San Sebastián, Calle de Atocha, 39, Madrid | 170 m | ninguno | 1210 ms | Bien |
| «Torre Eiffel» | León | Torre Eiffel, París, Francia | 10 m | Torre Eiffel (989 km), Torre Eiffel (1040 km), La torre Eiffel (1077 km) | 92 ms | Bien |
| «Coliseo Roma» | León | Coliseo, Piazza del Colosseo, Roma | 20 m | ninguno | 354 ms | Bien |
| «Museo Británico» | León | Museo Británico, Londres, Reino Unido | 0 m | ninguno | 304 ms | Bien |
| «Estatua de la Libertad» | León | Estatua de la Libertad, Nueva York, Estados Unidos | 10 m | Estatua de la Libertad (7013 km), Estatua de la Libertad (5305 km), Estatua de la Libertad (5774 km) | 237 ms | Bien |
| «Machu Picchu» | León | Machu Picchu, Perú | 70 m | Machu Picchu (9240 km), Machu Picchu (9629 km) | 85 ms | Bien |
| «Taj Mahal» | León | Taj Mahal, Agra, India | 20 m | Taj Mahal de Bangladés (1313 km), Taj Mahal (7474 km), Taj Mahal (7369 km) | 84 ms | Bien |
| «Aeropuerto de Tokio Haneda» | León | Aeropuerto Internacional de Haneda, Tokio, Japón | 450 m | ninguno | 326 ms | Bien |
| «Aeropuerto JFK» | León | Aeropuerto Internacional John F. Kennedy, Nueva York, Estados Unidos | 220 m | ninguno | 257 ms | Bien |

## Otros países, nombres ambiguos, otros idiomas y sitios cerrados

| Se escribe | Desde | Lo que sale, por países | ¿Se da por seguro? |  |
| --- | --- | --- | --- | --- |
| «Lion Crep» | León | **ES** Lion Crep, Calle Pilotos Regueral, 2, León; Lion Crep, Avenida San Juan de Sahagún, León | No: hay varios | Bien |
| «León, México» | León | **MX** León, León de Los Aldama; Leon, León de Los Aldama y 18 más | Sí | Bien |
| «Plaza Mayor Salamanca» | León | **ES** Hostal Plaza Mayor, Plaza del Corrillo 19-20 1º, Salamanca; Plaza Mayor, Plaza Mayor, 11, Salamanca y 8 más | Sí | Bien |
| «Colosseo» | León | **IT** Coliseo, Piazza del Colosseo, Roma; Colosseo, Roma y 6 más<br>**ES** Colosseo, Salou; Colosseo, Calle La Cruz, 16, Nerja y 2 más<br>**DE** Colosseo, Deutschhausstraße, 35, Marburgo; Colosseo, Weiskircher Weg, 1, Heusenstamm y 6 más | Sí | Bien |
| «Brandenburger Tor» | León | **DE** Puerta de Brandeburgo, Berlín, Alemania; Puerta de Brandeburgo, Potsdam, Alemania<br>**RU** Puerta de Brandeburgo, Kaliningrado, Rusia | Sí | Bien |
| «清水寺» | León | **JP** Kiyomizu-dera, Kioto; Kiyomizu-dera, 瀬高町本吉1117-4, Miyama y 7 más | Sí | Bien |
| «Μυκήνες» | León | **GR** Micenas, Μυκήνες, Argos; Museo Arqueológico de Micenas, Μυκήνες, Argos y 6 más<br>**ES** Lo De Layo, Calle Nalona 3, Langreo | Sí | Bien |
| «Fin de Siglo» (consta cerrado) | Madrid | **ES** Fin De Siglo, Plaza de la Villa, 2, Villamuriel de Cerrato; Fin de Siglo, Calle de Ventura de la Vega, 19, Madrid (cerrado) y 4 más<br>**MX** Fin de Siglo, Calle Miguel Hidalgo 1, Santa Rosa Jáuregui; Fin de siglo, Heroica Matamoros | No: hay varios | Bien |

## Tipos de sitio escritos en el buscador, sin elegir ninguna sugerencia

Desde León. Es lo mismo que hace la app al pulsar Buscar, con los paquetes publicados. «Abierto ahora» y «barato» se aplican después, con el horario de cada ficha y los precios oficiales.

| Se escribe | Dónde busca | Sitios | El más cercano | Tiempo |  |
| --- | --- | --- | --- | --- | --- |
| «veterinarios» | León | 35 | Cv San Pedro, a 280 m | 18 ms | Bien |
| «farmacias» | León | 93 | Alonso Núñez, a 60 m | 7 ms | Bien |
| «restaurantes» | León | 482 | Topo, a 10 m | 9 ms | Bien |
| «cafeterías» | León | 275 | Albany, a 30 m | 7 ms | Bien |
| «gasolineras» | León | 28 | Estación de servicio Cepsa, a 360 m | 5 ms | Bien |
| «parkings» | León | 106 | Parking Plaza Mayor, a 180 m | 4 ms | Bien |
| «hospitales» | León | 7 | Hospital HM Regla, a 210 m | 3 ms | Bien |
| «supermercados» | León | 184 | ALDI, a 10 m | 14 ms | Bien |
| «Veterinarios cerca de mí» | León | 35 | Cv San Pedro, a 280 m | 12 ms | Bien |
| «Farmacias abiertas ahora» | León (abiertos) | 93 | Alonso Núñez, a 60 m | 4 ms | Bien |
| «Restaurantes italianos en León» | León (restaurantes italianos) | 61 | Topo, a 10 m | 71 ms | Bien |
| «Parkings en Madrid» | Madrid | 978 | Aparcamiento, a 273 km | 154 ms | Bien |
| «Gasolineras baratas» | León (baratos) | 28 | Estación de servicio Cepsa, a 360 m | 4 ms | Bien |
| «Cargadores eléctricos en Francia» | Francia | 79 y siguen por páginas | Bornes de recharge EFFIA, a 319 km | 40 ms | Bien |
| «Restaurantes en Roma» | Roma | 11.949 | Ristorante Dell'Agriturismo Casale Delle Ginestre, a 1463 km | 239 ms | Bien |
| «farmacias en Villablino» | Villablino | 8 | Farmacia Susana Alonso Beltrán, a 68 km | 51 ms | Bien |

## Búsqueda por municipios

| Municipio | Farmacias | Restaurantes | Gasolineras | Supermercados | Talleres | Fuera del municipio |  |
| --- | --- | --- | --- | --- | --- | --- | --- |
| León | 93 | 482 | 28 | 184 | 155 | 0 | Bien |
| Astorga | 9 | 70 | 4 | 25 | 23 | 0 | Bien |
| Ponferrada | 46 | 250 | 28 | 122 | 100 | 0 | Bien |
| Villaturiel | 2 | 7 | 2 | 2 | 8 | 0 | Bien |
| Madrid | 732 | 9.061 | 117 | 856 | 706 | 0 | Bien |
| Córdoba | 253 | 1.238 | 82 | 426 | 451 | 0 | Bien |
| Santiago de Compostela | 92 | 694 | 40 | 204 | 167 | 0 | Bien |

## Información antigua o sin confirmar (León y alrededores)

| Estado | Sitios | Lo que dice la app |
| --- | --- | --- |
| Una sola fuente | 7.625 | Información sin contrastar |
| Varias fuentes o un registro | 2.519 | Información contrastada |
| Hace años que nadie lo revisa | 810 | Información antigua |
| Cerrado | 23 | Consta como cerrado |
| Las fuentes no coinciden | 8 | Información contradictoria |
| Cerrado por un tiempo | 4 | Consta como cerrado temporalmente |

Con horario conocido, 627 de 10.989 (6 %). En los demás la ficha dice «Horario sin confirmar» y nunca «Abierto».

## Descargas

| Selección | Ficheros | Tamaño | Publicados con el tamaño anunciado |  |
| --- | --- | --- | --- | --- |
| Castilla y León (nueve provincias) | 9 | 367 MB | 9 de 9 | Bien |
| España entera, con su red de carreteras | 55 | 2,72 GB | 55 de 55 | Bien |
| Afganistán | 4 | 211 MB | 4 de 4 | Bien |
| Albania | 1 | 95 MB | 1 de 1 | Bien |
| Alemania | 68 | 6,21 GB | 68 de 68 | Bien |
| Andorra | 1 | 5 MB | 1 de 1 | Bien |
| Angola | 1 | 177 MB | 1 de 1 | Bien |
| Anguila | 1 | 1 MB | 1 de 1 | Bien |
| Antigua y Barbuda | 1 | 3 MB | 1 de 1 | Bien |
| Arabia Saudí | 14 | 371 MB | 14 de 14 | Bien |
| Argelia | 5 | 410 MB | 5 de 5 | Bien |
| Argentina | 26 | 1,04 GB | 26 de 26 | Bien |
| Armenia | 1 | 78 MB | 1 de 1 | Bien |
| Aruba | 1 | 4 MB | 1 de 1 | Bien |
| Australia | 21 | 1,95 GB | 21 de 21 | Bien |
| Austria | 13 | 1,12 GB | 13 de 13 | Bien |
| Azerbaiyán | 4 | 134 MB | 4 de 4 | Bien |
| Bahamas | 1 | 18 MB | 1 de 1 | Bien |
| Bangladés | 9 | 367 MB | 9 de 9 | Bien |
| Barbados | 1 | 7 MB | 1 de 1 | Bien |
| Baréin | 5 | 34 MB | 5 de 5 | Bien |
| Bélgica | 8 | 751 MB | 8 de 8 | Bien |
| Belice | 1 | 34 MB | 1 de 1 | Bien |
| Benín | 1 | 71 MB | 1 de 1 | Bien |
| Bermudas | 1 | 2 MB | 1 de 1 | Bien |
| Bielorrusia | 8 | 707 MB | 8 de 8 | Bien |
| Birmania (Myanmar) | 18 | 634 MB | 18 de 18 | Bien |
| Bolivia | 10 | 425 MB | 10 de 10 | Bien |
| Bosnia y Herzegovina | 1 | 257 MB | 1 de 1 | Bien |
| Botsuana | 1 | 109 MB | 1 de 1 | Bien |
| Brasil | 42 | 4,18 GB | 42 de 42 | Bien |
| Brunéi | 5 | 24 MB | 5 de 5 | Bien |
| Bulgaria | 5 | 340 MB | 5 de 5 | Bien |
| Burkina Faso | 14 | 178 MB | 14 de 14 | Bien |
| Burundi | 1 | 68 MB | 1 de 1 | Bien |
| Bután | 1 | 46 MB | 1 de 1 | Bien |
| Cabo Verde | 1 | 16 MB | 1 de 1 | Bien |
| Camboya | 1 | 87 MB | 1 de 1 | Bien |
| Camerún | 11 | 402 MB | 11 de 11 | Bien |
| Canadá | 43 | 10,78 GB | 43 de 43 | Bien |
| Catar | 9 | 71 MB | 9 de 9 | Bien |
| Chad | 1 | 179 MB | 1 de 1 | Bien |
| Chequia | 15 | 1,08 GB | 15 de 15 | Bien |
| Chile | 17 | 624 MB | 17 de 17 | Bien |
| China | 44 | 5,58 GB | 44 de 44 | Bien |
| Chipre | 1 | 61 MB | 1 de 1 | Bien |
| Colombia | 7 | 614 MB | 7 de 7 | Bien |
| Comoras | 1 | 4 MB | 1 de 1 | Bien |
| Congo | 1 | 59 MB | 1 de 1 | Bien |
| Corea del Norte | 1 | 167 MB | 1 de 1 | Bien |
| Corea del Sur | 17 | 760 MB | 17 de 17 | Bien |
| Costa Rica | 1 | 79 MB | 1 de 1 | Bien |
| Costa de Marfil | 1 | 145 MB | 1 de 1 | Bien |
| Croacia | 22 | 396 MB | 22 de 22 | Bien |
| Cuba | 1 | 119 MB | 1 de 1 | Bien |
| Curazao | 1 | 6 MB | 1 de 1 | Bien |
| Dinamarca | 8 | 548 MB | 8 de 8 | Bien |
| Dominica | 1 | 3 MB | 1 de 1 | Bien |
| Ecuador | 25 | 288 MB | 25 de 25 | Bien |
| Egipto | 10 | 440 MB | 10 de 10 | Bien |
| El Salvador | 1 | 48 MB | 1 de 1 | Bien |
| Emiratos Árabes Unidos | 8 | 153 MB | 8 de 8 | Bien |
| Eritrea | 1 | 36 MB | 1 de 1 | Bien |
| Eslovaquia | 9 | 469 MB | 9 de 9 | Bien |
| Eslovenia | 4 | 354 MB | 4 de 4 | Bien |
| Estados Unidos | 228 | 19,46 GB | 228 de 228 | Bien |
| Estonia | 16 | 232 MB | 16 de 16 | Bien |
| Esuatini | 1 | 29 MB | 1 de 1 | Bien |
| Etiopía | 15 | 276 MB | 15 de 15 | Bien |
| Filipinas | 19 | 748 MB | 19 de 19 | Bien |
| Finlandia | 21 | 1,55 GB | 21 de 21 | Bien |
| Fiyi | 1 | 22 MB | 1 de 1 | Bien |
| Francia | 52 | 6,01 GB | 52 de 52 | Bien |
| Gabón | 1 | 50 MB | 1 de 1 | Bien |
| Gambia | 8 | 34 MB | 8 de 8 | Bien |
| Georgia | 13 | 221 MB | 13 de 13 | Bien |
| Ghana | 17 | 193 MB | 17 de 17 | Bien |
| Gibraltar | 1 | 1 MB | 1 de 1 | Bien |
| Granada (Caribe) | 1 | 3 MB | 1 de 1 | Bien |
| Grecia | 15 | 626 MB | 15 de 15 | Bien |
| Groenlandia | 1 | 129 MB | 1 de 1 | Bien |
| Guadalupe | 1 | 19 MB | 1 de 1 | Bien |
| Guam | 1 | 3 MB | 1 de 1 | Bien |
| Guatemala | 23 | 205 MB | 23 de 23 | Bien |
| Guayana Francesa | 1 | 24 MB | 1 de 1 | Bien |
| Guernsey | 1 | 2 MB | 1 de 1 | Bien |
| Guinea | 9 | 194 MB | 9 de 9 | Bien |
| Guinea Ecuatorial | 1 | 10 MB | 1 de 1 | Bien |
| Guinea-Bisáu | 1 | 22 MB | 1 de 1 | Bien |
| Guyana | 1 | 27 MB | 1 de 1 | Bien |
| Haití | 11 | 77 MB | 11 de 11 | Bien |
| Honduras | 1 | 100 MB | 1 de 1 | Bien |
| Hong Kong | 1 | 41 MB | 1 de 1 | Bien |
| Hungría | 21 | 549 MB | 21 de 21 | Bien |
| India | 68 | 4,21 GB | 68 de 68 | Bien |
| Indonesia | 48 | 2,18 GB | 48 de 48 | Bien |
| Irak | 20 | 300 MB | 20 de 20 | Bien |
| Irán | 32 | 802 MB | 32 de 32 | Bien |
| Irlanda | 10 | 467 MB | 10 de 10 | Bien |
| Isla de Man | 1 | 8 MB | 1 de 1 | Bien |
| Islandia | 1 | 184 MB | 1 de 1 | Bien |
| Islas Caimán | 1 | 2 MB | 1 de 1 | Bien |
| Islas Cook | 1 | 2 MB | 1 de 1 | Bien |
| Islas Feroe | 1 | 13 MB | 1 de 1 | Bien |
| Islas Malvinas | 1 | 12 MB | 1 de 1 | Bien |
| Islas Marianas del Norte | 1 | 2 MB | 1 de 1 | Bien |
| Islas Marshall | 1 | 2 MB | 1 de 1 | Bien |
| Islas Pitcairn | 1 | 0 MB | 1 de 1 | Bien |
| Islas Salomón | 1 | 19 MB | 1 de 1 | Bien |
| Islas Turcas y Caicos | 1 | 2 MB | 1 de 1 | Bien |
| Islas Vírgenes Británicas | 1 | 2 MB | 1 de 1 | Bien |
| Islas Vírgenes de EE. UU. | 1 | 4 MB | 1 de 1 | Bien |
| Israel | 7 | 166 MB | 7 de 7 | Bien |
| Italia | 30 | 3,04 GB | 30 de 30 | Bien |
| Jamaica | 1 | 35 MB | 1 de 1 | Bien |
| Japón | 55 | 3,38 GB | 55 de 55 | Bien |
| Jersey | 1 | 3 MB | 1 de 1 | Bien |
| Jordania | 1 | 57 MB | 1 de 1 | Bien |
| Kazajistán | 21 | 556 MB | 21 de 21 | Bien |
| Kenia | 5 | 451 MB | 5 de 5 | Bien |
| Kirguistán | 1 | 159 MB | 1 de 1 | Bien |
| Kiribati | 1 | 3 MB | 1 de 1 | Bien |
| Kosovo | 1 | 55 MB | 1 de 1 | Bien |
| Kuwait | 7 | 53 MB | 7 de 7 | Bien |
| Laos | 1 | 121 MB | 1 de 1 | Bien |
| Lesoto | 1 | 116 MB | 1 de 1 | Bien |
| Letonia | 4 | 250 MB | 4 de 4 | Bien |
| Líbano | 1 | 65 MB | 1 de 1 | Bien |
| Liberia | 1 | 55 MB | 1 de 1 | Bien |
| Libia | 24 | 145 MB | 24 de 24 | Bien |
| Liechtenstein | 1 | 4 MB | 1 de 1 | Bien |
| Lituania | 11 | 418 MB | 11 de 11 | Bien |
| Luxemburgo | 1 | 52 MB | 1 de 1 | Bien |
| Macao | 1 | 3 MB | 1 de 1 | Bien |
| Macedonia del Norte | 1 | 58 MB | 1 de 1 | Bien |
| Madagascar | 25 | 639 MB | 25 de 25 | Bien |
| Malasia | 18 | 484 MB | 18 de 18 | Bien |
| Malaui | 4 | 189 MB | 4 de 4 | Bien |
| Maldivas | 1 | 5 MB | 1 de 1 | Bien |
| Mali | 21 | 365 MB | 21 de 21 | Bien |
| Malta | 1 | 10 MB | 1 de 1 | Bien |
| Marruecos | 14 | 490 MB | 14 de 14 | Bien |
| Martinica | 1 | 15 MB | 1 de 1 | Bien |
| Mauricio | 1 | 13 MB | 1 de 1 | Bien |
| Mauritania | 1 | 56 MB | 1 de 1 | Bien |
| Mayotte | 1 | 8 MB | 1 de 1 | Bien |
| México | 34 | 1,54 GB | 34 de 34 | Bien |
| Micronesia | 1 | 3 MB | 1 de 1 | Bien |
| Moldavia | 4 | 173 MB | 4 de 4 | Bien |
| Mónaco | 1 | 1 MB | 1 de 1 | Bien |
| Mongolia | 1 | 137 MB | 1 de 1 | Bien |
| Montenegro | 1 | 62 MB | 1 de 1 | Bien |
| Montserrat | 1 | 1 MB | 1 de 1 | Bien |
| Mozambique | 12 | 308 MB | 12 de 12 | Bien |
| Namibia | 1 | 109 MB | 1 de 1 | Bien |
| Nauru | 1 | 0 MB | 1 de 1 | Bien |
| Nepal | 8 | 529 MB | 8 de 8 | Bien |
| Nicaragua | 1 | 107 MB | 1 de 1 | Bien |
| Níger | 1 | 156 MB | 1 de 1 | Bien |
| Nigeria | 11 | 829 MB | 11 de 11 | Bien |
| Niue | 1 | 1 MB | 1 de 1 | Bien |
| Noruega | 17 | 2,23 GB | 17 de 17 | Bien |
| Nueva Caledonia | 1 | 22 MB | 1 de 1 | Bien |
| Nueva Zelanda | 18 | 595 MB | 18 de 18 | Bien |
| Omán | 12 | 96 MB | 12 de 12 | Bien |
| Países Bajos | 14 | 1,23 GB | 14 de 14 | Bien |
| Pakistán | 11 | 514 MB | 11 de 11 | Bien |
| Palaos | 1 | 2 MB | 1 de 1 | Bien |
| Panamá | 1 | 65 MB | 1 de 1 | Bien |
| Papúa Nueva Guinea | 1 | 124 MB | 1 de 1 | Bien |
| Paraguay | 1 | 150 MB | 1 de 1 | Bien |
| Perú | 6 | 609 MB | 6 de 6 | Bien |
| Polinesia Francesa | 1 | 19 MB | 1 de 1 | Bien |
| Polonia | 30 | 2,98 GB | 30 de 30 | Bien |
| Portugal | 21 | 735 MB | 21 de 21 | Bien |
| Puerto Rico | 1 | 70 MB | 1 de 1 | Bien |
| Reino Unido | 38 | 3,03 GB | 38 de 38 | Bien |
| República Centroafricana | 1 | 223 MB | 1 de 1 | Bien |
| República Democrática del Congo | 5 | 608 MB | 5 de 5 | Bien |
| República Dominicana | 4 | 69 MB | 4 de 4 | Bien |
| Reunión | 1 | 26 MB | 1 de 1 | Bien |
| Ruanda | 1 | 85 MB | 1 de 1 | Bien |
| Rumanía | 6 | 702 MB | 6 de 6 | Bien |
| Rusia | 111 | 9,41 GB | 111 de 111 | Bien |
| Samoa | 1 | 4 MB | 1 de 1 | Bien |
| Samoa Americana | 1 | 1 MB | 1 de 1 | Bien |
| San Bartolomé | 1 | 1 MB | 1 de 1 | Bien |
| San Cristóbal y Nieves | 1 | 2 MB | 1 de 1 | Bien |
| San Marino | 1 | 2 MB | 1 de 1 | Bien |
| San Martín (Francia) | 1 | 2 MB | 1 de 1 | Bien |
| San Pedro y Miquelón | 1 | 2 MB | 1 de 1 | Bien |
| San Vicente y las Granadinas | 1 | 3 MB | 1 de 1 | Bien |
| Santa Elena | 1 | 2 MB | 1 de 1 | Bien |
| Santa Lucía | 1 | 4 MB | 1 de 1 | Bien |
| Santo Tomé y Príncipe | 1 | 3 MB | 1 de 1 | Bien |
| Senegal | 15 | 193 MB | 15 de 15 | Bien |
| Serbia | 4 | 383 MB | 4 de 4 | Bien |
| Seychelles | 1 | 3 MB | 1 de 1 | Bien |
| Sierra Leona | 1 | 63 MB | 1 de 1 | Bien |
| Singapur | 6 | 91 MB | 6 de 6 | Bien |
| Sint Maarten | 1 | 1 MB | 1 de 1 | Bien |
| Siria | 16 | 203 MB | 16 de 16 | Bien |
| Somalia | 20 | 382 MB | 20 de 20 | Bien |
| Sri Lanka | 10 | 195 MB | 10 de 10 | Bien |
| Sudáfrica | 13 | 816 MB | 13 de 13 | Bien |
| Sudán | 19 | 319 MB | 19 de 19 | Bien |
| Sudán del Sur | 1 | 141 MB | 1 de 1 | Bien |
| Suecia | 23 | 2,25 GB | 23 de 23 | Bien |
| Suiza | 27 | 888 MB | 27 de 27 | Bien |
| Surinam | 1 | 32 MB | 1 de 1 | Bien |
| Tailandia | 17 | 854 MB | 17 de 17 | Bien |
| Taiwán | 23 | 511 MB | 23 de 23 | Bien |
| Tanzania | 32 | 924 MB | 32 de 32 | Bien |
| Tayikistán | 1 | 104 MB | 1 de 1 | Bien |
| Territorios Palestinos | 3 | 176 MB | 3 de 3 | Bien |
| Timor-Leste | 1 | 22 MB | 1 de 1 | Bien |
| Togo | 1 | 64 MB | 1 de 1 | Bien |
| Tokelau | 1 | 0 MB | 1 de 1 | Bien |
| Tonga | 1 | 4 MB | 1 de 1 | Bien |
| Trinidad y Tobago | 1 | 20 MB | 1 de 1 | Bien |
| Túnez | 25 | 198 MB | 25 de 25 | Bien |
| Turkmenistán | 1 | 58 MB | 1 de 1 | Bien |
| Turquía | 15 | 1,38 GB | 15 de 15 | Bien |
| Tuvalu | 1 | 0 MB | 1 de 1 | Bien |
| Ucrania | 28 | 1,78 GB | 28 de 28 | Bien |
| Uganda | 5 | 400 MB | 5 de 5 | Bien |
| Uruguay | 1 | 92 MB | 1 de 1 | Bien |
| Uzbekistán | 15 | 282 MB | 15 de 15 | Bien |
| Vanuatu | 1 | 9 MB | 1 de 1 | Bien |
| Venezuela | 4 | 295 MB | 4 de 4 | Bien |
| Vietnam | 35 | 875 MB | 35 de 35 | Bien |
| Wallis y Futuna | 1 | 1 MB | 1 de 1 | Bien |
| Yemen | 1 | 185 MB | 1 de 1 | Bien |
| Yibuti | 1 | 9 MB | 1 de 1 | Bien |
| Zambia | 11 | 316 MB | 11 de 11 | Bien |
| Zimbabue | 1 | 177 MB | 1 de 1 | Bien |
| Redes internacionales | 30 | 909 MB | 30 de 30 | Bien |

## Rutas sin conexión con paradas en zonas y países distintos

| Ruta | Etapas | Distancia | Tiempo al volante | Indicaciones | Cálculo |  |
| --- | --- | --- | --- | --- | --- | --- |
| León – Oviedo | 1 | 131 km | 1 h 27 min | 38 | 1,2 s | Bien |
| León – Madrid | 1 | 343 km | 3 h 36 min | 53 | 1,1 s | Bien |
| León – Barcelona – Valencia – Sevilla | 3 | 1.815 km | 18 h 33 min | 150 | 2,6 s | Bien |
| León – Oporto – Lisboa | 2 | 721 km | 7 h 19 min | 106 | 2,0 s | Bien |
| Lisboa – Madrid – París | 2 | 1.909 km | 18 h 37 min | 91 | 3,7 s | Bien |
| Barcelona – Niza – Milán – Zúrich | 3 | 1.323 km | 14 h 21 min | 226 | 5,1 s | Bien |

## Camiones: altura, peso, mercancías peligrosas y rutas imposibles

La ruta la calcula el motor sin conexión con las restricciones del mapa descargado, por el mismo camino que la app. La «comprobación aparte» cruza después el recorrido con el fichero de restricciones del país, sin fiarse del motor.

| Vehículo | Ruta | Distancia y tiempo | Restricciones cruzadas | Comprobación aparte | Resultado |  |
| --- | --- | --- | --- | --- | --- | --- |
| Articulado de 4 m y 38 t | León – Oviedo | 131 km, 1 h 43 min | 127 en el motor | 96, ninguna impide el paso | Pasa por donde cabe | Bien |
| Igual, de 4,5 m de alto | León – Oviedo | 131 km, 1 h 49 min | 110 en el motor | 92, ninguna impide el paso | Evita el paso de la ruta anterior por el que no cabe | Bien |
| Igual, de 44 t | León – Oviedo | 131 km, 1 h 43 min | 127 en el motor | 96, ninguna impide el paso | La ruta anterior también le valía | Bien |
| Igual, con mercancías peligrosas (túneles B) | León – Oviedo | 131 km, 1 h 43 min | 127 en el motor | 96, ninguna impide el paso | La ruta anterior también le valía | Bien |
| Articulado de 4 m y 38 t | León – Madrid | 343 km, 4 h 22 min | 229 en el motor | 223, ninguna impide el paso | Entre dos zonas descargadas | Bien |
| Articulado de 4 m y 38 t | León – Barcelona – Valencia | 1.135 km, 15 h 3 min | 381 en el motor | 491, ninguna impide el paso | Con una parada en otra comunidad | Bien |
| Articulado de 4 m y 38 t | Oviedo – acceso urgencias, 3,25 m de altura (León) | sin ruta | — | — | No hay una ruta apta para tu camión con los mapas descargados. | Bien |
| Articulado de 4 m y 38 t | 11 destinos de León con prohibición o gálibo bajo | — | — | 0 pasan por la restricción | 9 acaban en la calle permitida más cercana y 2 se quedan sin ruta | Bien |

## Itinerario en León: tiempos de calle y presupuesto que se acumula

| Caso | Visitas | Andando | En línea recta sería | Entradas | Comidas | Noche | Total por persona |  |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dos días, sin tope | 13 | 91 min | 65 min | 0,00 € (13 sin precio conocido) | 30 € | 27,50 € | 57,50 € | Bien |
| Dos días con 90 € por persona | 13 | 91 min | 65 min | 0,00 € (13 sin precio conocido) | 30 € | 27,50 € | 57,50 € | Bien |
| Un día con 20 € por persona | 6 | 24 min | 16 min | 0,00 € (6 sin precio conocido) | 15 € | 0,00 € | 15,00 € | Bien |

## De una orilla a otra, en transbordador y sin conexión

El tiempo es el de la travesía según OpenStreetMap: no cuenta horarios, embarque ni esperas, y la app lo avisa.

| Ruta | Zonas descargadas | Distancia | Tiempo | En barco |  |
| --- | --- | --- | --- | --- | --- |
| León – Palma | León, Palma, Barcelona | 1.045 km | 15 h 2 min | Barcelona – Alcúdia, 201 km | Bien |
| Barcelona – Palma | Barcelona, Palma | 262 km | 7 h 38 min | Barcelona – Alcúdia, 201 km | Bien |
| Algeciras – Ceuta | Algeciras, Ceuta | 41 km | 1 h 15 min | Algeciras - Ceuta, 34 km | Bien |
| Málaga – Melilla | Málaga, Melilla, Almería | 382 km | 7 h 54 min | Almería - Melilla ألميريا - مليلية, 179 km | Bien |
| Málaga – Melilla | Málaga, Melilla | sin ruta | — | Por tierra no se llega. Para ir en ferry sin conexión falta descargar «Almería» (España), donde está el puerto. Puedes hacerlo en «Mapas sin conexión». | Bien |
| Algeciras – Tánger | Algeciras, Tánger | 59 km | 1 h 11 min | Tanger - Tarifa / طنجة - طريفة, 31 km | Bien |
| Nápoles – Palermo | Nápoles, Palermo | 574 km | 13 h 11 min | Messina - Salerno, 295 km | Bien |
| Calais – Dover | Calais, Dover | 51 km | 1 h 58 min | Dover (UK) - Calais (F), 43 km | Bien |
| Dublín – Holyhead | Dublín, Holyhead | 120 km | 3 h 9 min | Dublin - Holyhead (Irish Ferries) (fast), 109 km | Bien |
| Helsinki – Tallin | Helsinki, Tallin | 88 km | 2 h 24 min | Helsinki (FIN) – Tallinn (EST), 82 km | Bien |
| Atenas – Heraclión | Atenas, Heraclión | 343 km | 8 h 56 min | Πειραιάς - Ηράκλειο, 329 km | Bien |

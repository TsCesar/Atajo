# Casos obligatorios comprobados con datos publicados

Los hace `tools/informes/casos.ts` con **los ficheros publicados y el código de la app**, en un ordenador: no es una prueba en un
teléfono ni en carretera. Todos los casos de abajo salen bien. Los que necesitan un aparato (túneles,
pantalla apagada, tablets) están en [`pruebas.md`](pruebas.md) con su prueba automática y en el
[protocolo físico](protocolo-dispositivos.md). Generado el 25/12/2026.

## Buscador

Solo con los paquetes publicados, sin ningún servidor de búsqueda: es lo mínimo que se encuentra.

| Se escribe | Desde | Primer resultado | A qué distancia de donde está | Otros «exactos» fuera de sitio | Tiempo |  |
| --- | --- | --- | --- | --- | --- | --- |
| «Karting GP de León» | León | Indoor Kart Leon, Carretera Villarroañe, Km 2700, Villaturiel | 3,9 km | ninguno | 349 ms | Bien |
| «Karting León» | León | Indoor Kart Leon, Carretera Villarroañe, Km 2700, Villaturiel | 3,9 km | ninguno | 136 ms | Bien |
| «Mezquita de Córdoba» | León | Mezquita-Catedral de Córdoba, Calle del Cardenal Herrero, 1, Córdoba | 20 m | ninguno | 286 ms | Bien |
| «Mezquita de Córdoba» | Madrid | Mezquita-Catedral de Córdoba, Calle del Cardenal Herrero, 1, Córdoba | 20 m | ninguno | 219 ms | Bien |
| «Sagrada Familia Barcelona» | León | Basílica de la Sagrada Familia, Mallorca, 401, Barcelona | 10 m | Sagrada Família (45 km), Sagrada Familia Barcelona (34 km) | 266 ms | Bien |
| «Sagrada Famila» | León | Basílica de la Sagrada Familia, Mallorca, 401, Barcelona | 10 m | ninguno | 481 ms | Bien |
| «Alhambra» | León | Alhambra, Granada | 90 m | Alhambra (626 km), Alhambra (197 km), Alhambra (235 km) | 112 ms | Bien |
| «Burger King Astorga» (no consta en ninguna fuente) | León | Burger King, Calle San Francisco, 18, León (parecido) | 43 km | ninguno | 484 ms | Bien |
| «Iglesia de San Sebastián Madrid» | León | Parroquia de San Sebastián, Calle de Atocha, 39, Madrid | 170 m | ninguno | 756 ms | Bien |
| «Torre Eiffel» | León | Torre Eiffel, París, Francia | 10 m | Torre Eiffel (989 km), Torre Eiffel (1040 km), La torre Eiffel (1077 km) | 58 ms | Bien |
| «Coliseo Roma» | León | Coliseo, Roma, Italia | 10 m | ninguno | 100 ms | Bien |
| «Museo Británico» | León | Museo Británico, Londres, Reino Unido | 0 m | ninguno | 231 ms | Bien |
| «Estatua de la Libertad» | León | Estatua de la Libertad, Nueva York, Estados Unidos | 10 m | Estatua de la Libertad (7013 km) | 94 ms | Bien |
| «Machu Picchu» | León | Machu Picchu, Perú | 70 m | Machu Picchu (9240 km), Machu Picchu (9629 km) | 53 ms | Bien |
| «Taj Mahal» | León | Taj Mahal, Agra, India | 20 m | Taj Mahal de Bangladés (1313 km), Taj Mahal (7474 km), Taj Mahal (7369 km) | 55 ms | Bien |
| «Aeropuerto de Tokio Haneda» | León | Aeropuerto Internacional de Haneda, Tokio, Japón | 450 m | ninguno | 184 ms | Bien |
| «Aeropuerto JFK» | León | Aeropuerto Internacional John F. Kennedy, Nueva York, Estados Unidos | 220 m | ninguno | 178 ms | Bien |

## Búsqueda por municipios

| Municipio | Farmacias | Restaurantes | Gasolineras | Supermercados | Talleres | Fuera del municipio |  |
| --- | --- | --- | --- | --- | --- | --- | --- |
| León | 93 | 481 | 28 | 184 | 155 | 0 | Bien |
| Astorga | 9 | 70 | 4 | 25 | 23 | 0 | Bien |
| Ponferrada | 46 | 250 | 28 | 122 | 100 | 0 | Bien |
| Villaturiel | 2 | 7 | 2 | 2 | 8 | 0 | Bien |
| Madrid | 723 | 11.829 | 125 | 964 | 692 | 0 | Bien |
| Córdoba | 253 | 1.234 | 82 | 426 | 451 | 0 | Bien |
| Santiago de Compostela | 92 | 695 | 40 | 204 | 167 | 0 | Bien |

## Negocios nuevos, trasladados, cerrados y horarios

| Cambio detectado entre dos generaciones reales de España | Cuántos | Un ejemplo |
| --- | --- | --- |
| Sucursal nueva de una marca | 45 | Euronet, Adeje |
| Cierre | 1.037 | Puntilla BAR, Las Palmas de Gran Canaria |
| Cierre temporal | 2 | Metro-Fontana, Barcelona |
| Reapertura | 15 | Realista Real Estate Marbella, Marbella |
| Cambio de nombre | 3.541 | Shana Los Llanos De Aridane, Los Llanos de Aridane: Sana Sana → Shana Los Llanos De Aridane |
| Traslado | 160 | Sportium Apuestas Deportivas, Vilanova de Arousa: Avenida do Recheo, 6 (-8.82707, 42.56136) → Calle Xeito, 1-Locales 2-3 a 238 m |
| Punto corregido en el mapa | 429 | Diamond Canarias, Adeje: -16.73387, 28.09188 → a 169 m |
| Cambio de dirección | 38.370 | Shana Los Llanos De Aridane, Los Llanos de Aridane: Avenida Carlos Francisco Lorenzo Navarro 13 → Avenida Enrique Mederos 17 |
| Cambio de horario | 208 | Collado Lindo, Burgos: Mo-Fr 07:30-15:30; Sa 08:00-15:00 → Mo-Th 08:30-15:00; Sa 08:30-15:00 |
| Cambio de teléfono | 1.703 | Shana Los Llanos De Aridane, Los Llanos de Aridane: +34665769445 → +34822665673 |
| Cambio de servicios | 53 | The Vegan Roll, Madrid: cuisine=latin_american → cuisine=japanese;sushi; diet:vegan=only |
| Ya no está en las fuentes: se conserva | 2.552 | Banco Santander, Santiago de Compostela |
| Sale: ya estaba cerrado, lo sustituye otro en el mismo punto o falta por tercera vez | 80.750 | El Nacimiento del Hombre Nuevo, Sevilla |

## Información antigua o sin confirmar (León y alrededores)

| Estado | Sitios | Lo que dice la app |
| --- | --- | --- |
| Una sola fuente | 6.344 | Información sin contrastar |
| Varias fuentes o un registro | 2.205 | Información contrastada |
| Hace años que nadie lo revisa | 904 | Información antigua |
| Cerrado | 21 | Consta como cerrado |
| Las fuentes no coinciden | 10 | Información contradictoria |
| Cerrado por un tiempo | 3 | Consta como cerrado temporalmente |

Con horario conocido, 565 de 9.487 (6 %). En los demás la ficha dice «Horario sin confirmar» y nunca «Abierto».

## Descargas

| Selección | Ficheros | Tamaño | Publicados con el tamaño anunciado |  |
| --- | --- | --- | --- | --- |
| Castilla y León (nueve provincias) | 9 | 367 MB | 9 de 9 | Bien |
| España entera, con su red de carreteras | 53 | 2,71 GB | 53 de 53 | Bien |
| Albania | 1 | 95 MB | 1 de 1 | Bien |
| Alemania | 68 | 6,21 GB | 68 de 68 | Bien |
| Andorra | 1 | 5 MB | 1 de 1 | Bien |
| Argelia | 5 | 410 MB | 5 de 5 | Bien |
| Argentina | 26 | 1,04 GB | 26 de 26 | Bien |
| Australia | 18 | 1,95 GB | 18 de 18 | Bien |
| Austria | 13 | 1,12 GB | 13 de 13 | Bien |
| Bélgica | 8 | 751 MB | 8 de 8 | Bien |
| Bolivia | 10 | 425 MB | 10 de 10 | Bien |
| Bosnia y Herzegovina | 1 | 257 MB | 1 de 1 | Bien |
| Brasil | 42 | 4,18 GB | 42 de 42 | Bien |
| Bulgaria | 5 | 340 MB | 5 de 5 | Bien |
| Cabo Verde | 1 | 16 MB | 1 de 1 | Bien |
| Canadá | 43 | 10,78 GB | 43 de 43 | Bien |
| Catar | 9 | 71 MB | 9 de 9 | Bien |
| Chequia | 15 | 1,08 GB | 15 de 15 | Bien |
| Chile | 17 | 624 MB | 17 de 17 | Bien |
| Chipre | 1 | 61 MB | 1 de 1 | Bien |
| Colombia | 7 | 613 MB | 7 de 7 | Bien |
| Corea del Sur | 17 | 760 MB | 17 de 17 | Bien |
| Costa Rica | 1 | 79 MB | 1 de 1 | Bien |
| Croacia | 22 | 396 MB | 22 de 22 | Bien |
| Cuba | 1 | 119 MB | 1 de 1 | Bien |
| Dinamarca | 8 | 548 MB | 8 de 8 | Bien |
| Ecuador | 25 | 288 MB | 25 de 25 | Bien |
| Egipto | 10 | 440 MB | 10 de 10 | Bien |
| El Salvador | 1 | 48 MB | 1 de 1 | Bien |
| Emiratos Árabes Unidos | 8 | 153 MB | 8 de 8 | Bien |
| Eslovaquia | 9 | 469 MB | 9 de 9 | Bien |
| Eslovenia | 4 | 354 MB | 4 de 4 | Bien |
| Estados Unidos | 228 | 19,46 GB | 228 de 228 | Bien |
| Estonia | 16 | 232 MB | 16 de 16 | Bien |
| Filipinas | 19 | 748 MB | 19 de 19 | Bien |
| Finlandia | 20 | 1,52 GB | 20 de 20 | Bien |
| Francia | 52 | 6,01 GB | 52 de 52 | Bien |
| Georgia | 13 | 221 MB | 13 de 13 | Bien |
| Grecia | 15 | 626 MB | 15 de 15 | Bien |
| Guatemala | 23 | 205 MB | 23 de 23 | Bien |
| Honduras | 1 | 100 MB | 1 de 1 | Bien |
| Hungría | 21 | 549 MB | 21 de 21 | Bien |
| India | 68 | 4,21 GB | 68 de 68 | Bien |
| Indonesia | 48 | 2,18 GB | 48 de 48 | Bien |
| Irlanda | 10 | 467 MB | 10 de 10 | Bien |
| Islandia | 1 | 184 MB | 1 de 1 | Bien |
| Israel | 7 | 166 MB | 7 de 7 | Bien |
| Italia | 30 | 3,04 GB | 30 de 30 | Bien |
| Japón | 55 | 3,38 GB | 55 de 55 | Bien |
| Jordania | 1 | 57 MB | 1 de 1 | Bien |
| Kenia | 5 | 451 MB | 5 de 5 | Bien |
| Kosovo | 1 | 55 MB | 1 de 1 | Bien |
| Letonia | 4 | 250 MB | 4 de 4 | Bien |
| Lituania | 11 | 418 MB | 11 de 11 | Bien |
| Luxemburgo | 1 | 52 MB | 1 de 1 | Bien |
| Macedonia del Norte | 1 | 58 MB | 1 de 1 | Bien |
| Malasia | 18 | 484 MB | 18 de 18 | Bien |
| Malta | 1 | 10 MB | 1 de 1 | Bien |
| Marruecos | 14 | 490 MB | 14 de 14 | Bien |
| México | 34 | 1,54 GB | 34 de 34 | Bien |
| Moldavia | 4 | 173 MB | 4 de 4 | Bien |
| Montenegro | 1 | 62 MB | 1 de 1 | Bien |
| Nicaragua | 1 | 107 MB | 1 de 1 | Bien |
| Noruega | 16 | 2,20 GB | 16 de 16 | Bien |
| Nueva Zelanda | 18 | 595 MB | 18 de 18 | Bien |
| Países Bajos | 14 | 1,23 GB | 14 de 14 | Bien |
| Panamá | 1 | 65 MB | 1 de 1 | Bien |
| Paraguay | 1 | 150 MB | 1 de 1 | Bien |
| Perú | 6 | 609 MB | 6 de 6 | Bien |
| Polonia | 30 | 2,98 GB | 30 de 30 | Bien |
| Portugal | 21 | 735 MB | 21 de 21 | Bien |
| Puerto Rico | 1 | 70 MB | 1 de 1 | Bien |
| Reino Unido | 38 | 3,03 GB | 38 de 38 | Bien |
| República Dominicana | 4 | 69 MB | 4 de 4 | Bien |
| Rumanía | 6 | 702 MB | 6 de 6 | Bien |
| Senegal | 15 | 193 MB | 15 de 15 | Bien |
| Serbia | 4 | 383 MB | 4 de 4 | Bien |
| Sudáfrica | 13 | 816 MB | 13 de 13 | Bien |
| Suecia | 23 | 2,25 GB | 23 de 23 | Bien |
| Suiza | 27 | 888 MB | 27 de 27 | Bien |
| Tailandia | 17 | 854 MB | 17 de 17 | Bien |
| Tanzania | 32 | 924 MB | 32 de 32 | Bien |
| Túnez | 25 | 198 MB | 25 de 25 | Bien |
| Turquía | 15 | 1,38 GB | 15 de 15 | Bien |
| Ucrania | 27 | 1,77 GB | 27 de 27 | Bien |
| Uruguay | 1 | 92 MB | 1 de 1 | Bien |
| Venezuela | 4 | 295 MB | 4 de 4 | Bien |
| Vietnam | 35 | 875 MB | 35 de 35 | Bien |
| Redes internacionales | 18 | 658 MB | 18 de 18 | Bien |

## Rutas sin conexión con paradas en zonas y países distintos

| Ruta | Etapas | Distancia | Tiempo al volante | Indicaciones | Cálculo |  |
| --- | --- | --- | --- | --- | --- | --- |
| León – Oviedo | 1 | 131 km | 1 h 27 min | 38 | 1,2 s | Bien |
| León – Madrid | 1 | 343 km | 3 h 36 min | 53 | 0,7 s | Bien |
| León – Barcelona – Valencia – Sevilla | 3 | 1.815 km | 18 h 33 min | 152 | 2,6 s | Bien |
| León – Oporto – Lisboa | 2 | 721 km | 7 h 19 min | 106 | 1,6 s | Bien |
| Lisboa – Madrid – París | 2 | 1.909 km | 18 h 37 min | 91 | 3,3 s | Bien |
| Barcelona – Niza – Milán – Zúrich | 3 | 1.323 km | 14 h 21 min | 229 | 4,3 s | Bien |

## Camiones: altura, peso, mercancías peligrosas y rutas imposibles

La ruta la calcula el motor sin conexión con las restricciones del mapa descargado, por el mismo camino que la app. La «comprobación aparte» cruza después el recorrido con el fichero de restricciones del país, sin fiarse del motor.

| Vehículo | Ruta | Distancia y tiempo | Restricciones cruzadas | Comprobación aparte | Resultado |  |
| --- | --- | --- | --- | --- | --- | --- |
| Articulado de 4 m y 38 t | León – Oviedo | 131 km, 1 h 43 min | 127 en el motor | 96, ninguna impide el paso | Pasa por donde cabe | Bien |
| Igual, de 4,5 m de alto | León – Oviedo | 131 km, 1 h 49 min | 110 en el motor | 92, ninguna impide el paso | Evita el paso de la ruta anterior por el que no cabe | Bien |
| Igual, de 44 t | León – Oviedo | 131 km, 1 h 43 min | 127 en el motor | 96, ninguna impide el paso | La ruta anterior también le valía | Bien |
| Igual, con mercancías peligrosas (túneles B) | León – Oviedo | 131 km, 1 h 43 min | 127 en el motor | 96, ninguna impide el paso | La ruta anterior también le valía | Bien |
| Articulado de 4 m y 38 t | León – Madrid | 343 km, 4 h 22 min | 229 en el motor | 223, ninguna impide el paso | Entre dos zonas descargadas | Bien |
| Articulado de 4 m y 38 t | León – Barcelona – Valencia | 1.135 km, 15 h 4 min | 381 en el motor | 490, ninguna impide el paso | Con una parada en otra comunidad | Bien |
| Articulado de 4 m y 38 t | Oviedo – acceso urgencias, 3,25 m de altura (León) | sin ruta | — | — | No hay una ruta apta para tu camión con los mapas descargados. | Bien |
| Articulado de 4 m y 38 t | 11 destinos de León con prohibición o gálibo bajo | — | — | 0 pasan por la restricción | 9 acaban en la calle permitida más cercana y 2 se quedan sin ruta | Bien |

## Itinerario en León: tiempos de calle y presupuesto que se acumula

| Caso | Visitas | Andando | En línea recta sería | Entradas | Comidas | Noche | Total por persona |  |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dos días, sin tope | 13 | 91 min | 65 min | 0,00 € (13 sin precio conocido) | 30 € | 27,50 € | 57,50 € | Bien |
| Dos días con 90 € por persona | 13 | 91 min | 65 min | 0,00 € (13 sin precio conocido) | 30 € | 27,50 € | 57,50 € | Bien |
| Un día con 20 € por persona | 6 | 24 min | 16 min | 0,00 € (6 sin precio conocido) | 15 € | 0,00 € | 15,00 € | Bien |

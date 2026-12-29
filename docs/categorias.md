# Todos los tipos de sitio, uno por uno

Lo escribe [`tools/informes/categorias.ts`](../tools/informes/categorias.ts) con los paquetes publicados y el código de la aplicación. De cada tipo se prueban todas las
formas de pedirlo que tiene el catálogo (4963 expresiones) y se busca alrededor de 11 ciudades de 10 países: León, Madrid, París, Londres, Roma, Lisboa, Berlín, Ámsterdam, Ciudad de México, Nueva York, Tokio.

- Tipos: 230. Con alguna expresión que no se entiende: 1. Sin ningún resultado en ninguna ciudad: 1.
- Cada búsqueda por tipo, de media: 14 ms leyendo del disco.

Expresiones que hoy se entienden de otra manera:

- Jardineros: jardinería → garden

| Grupo | Tipo | Se entiende | Ciudades con resultados | El más cercano | |
| --- | --- | --- | --- | --- | --- |
| Transporte | Gasolineras | 16 de 16 | 11 de 11 | León: Estación de servicio Cepsa, a 360 m · París: PETROLIER SANS-MARQUE, a 890 m | Bien |
| Transporte | Parking | 17 de 17 | 11 de 11 | León: Parking Plaza Mayor, a 180 m · París: Indigo, a 100 m | Bien |
| Comida | Restaurantes | 16 de 16 | 11 de 11 | León: Topo, a 10 m · París: Chamas Tacos, a 0 m | Bien |
| Comida | Cafeterías | 16 de 16 | 11 de 11 | León: Albany, a 30 m · París: Marlette, a 100 m | Bien |
| Compras | Supermercados | 14 de 14 | 11 de 11 | León: ALDI, a 10 m · París: Picard Arago, a 0 m | Bien |
| Transporte | Cargadores | 25 de 25 | 11 de 11 | León: Parking Plaza Mayor, a 170 m · París: Belib' Charging Station, a 120 m | Bien |
| Salud y emergencias | Farmacias | 7 de 7 | 11 de 11 | León: Alonso Núñez, a 60 m · París: Alliance Santé, a 0 m | Bien |
| Salud y emergencias | Hospitales | 3 de 3 | 11 de 11 | León: Hospital HM Regla, a 210 m · París: Hôtel-Dieu, a 330 m | Bien |
| Servicios | Cajeros | 7 de 7 | 11 de 11 | León: ING, a 80 m · París: SG, a 110 m | Bien |
| Alojamiento | Hoteles | 17 de 17 | 11 de 11 | León: Globetrotter Hostel, a 30 m · París: Taylor Gestion, a 0 m | Bien |
| Servicios | Aseos | 16 de 16 | 11 de 11 | León: Aseos, a 500 m · París: Aseos, a 80 m | Bien |
| Transporte | Áreas de servicio y descanso | 5 de 5 | 10 de 11 | León: Area de descanso de peregrinos, a 5,4 km · París: Área de descanso, a 2,7 km | Bien |
| Transporte | Aparcamiento gratis | 12 de 12 | 11 de 11 | León: Aparcamiento, a 570 m · París: Parking Méditerranée, a 2,2 km | Bien |
| Transporte | Parking de pago | 9 de 9 | 11 de 11 | León: San Pedro - Catedral, a 280 m · París: Q-Park Marais Lobau Notre Dame, a 110 m | Bien |
| Transporte | Áreas de autocaravanas | 14 de 14 | 9 de 11 | León: Aparcamiento autocaravanas de La Granja, a 930 m | Bien |
| Transporte | Talleres | 15 de 15 | 11 de 11 | León: Talleres Guerrero, a 390 m · París: Renault-Cergy Pontoise Cedex, a 0 m | Bien |
| Transporte | Lavado de coches | 25 de 25 | 11 de 11 | León: Camaleón Detail, a 460 m · París: Luxe Auto, a 40 m | Bien |
| Transporte | Alquiler de coches | 30 de 30 | 11 de 11 | León: Alquiler De Coches En León, Espagne, a 490 m · París: Twiztour, a 110 m | Bien |
| Transporte | Aeropuertos | 5 de 5 | 11 de 11 | León: Aeropuerto de León, a 6,4 km · París: St Agnant Airport, a 790 m | Bien |
| Transporte | Estaciones de tren | 14 de 14 | 11 de 11 | León: León-Padre Isla, a 770 m · París: 大堂站, a 360 m | Bien |
| Transporte | Estaciones de autobús | 7 de 7 | 10 de 11 | León: Estacion De Autobuses, a 1,1 km · París: Noctilien Gare d'Austerlitz [N01,N02,N22,N31,N131,N133], a 1,7 km | Bien |
| Comida | Comida rápida | 9 de 9 | 11 de 11 | León: Heladería Yolthy, a 40 m · París: Chamas Tacos, a 0 m | Bien |
| Comida | Bares | 18 de 18 | 11 de 11 | León: La Catedral, a 50 m · París: L'antares, a 0 m | Bien |
| Compras | Panaderías | 11 de 11 | 11 de 11 | León: Nazaré Hojaldrería, a 110 m · París: Patisserie V Jacquemot, a 0 m | Bien |
| Compras | Centros comerciales | 6 de 6 | 11 de 11 | León: Plaza Circular, a 670 m · París: Rue des Ecouffes - le Marais, a 470 m | Bien |
| Salud y emergencias | Centros de salud | 22 de 22 | 11 de 11 | León: Área Dental La Catedral, a 160 m · París: Parking T Roc, a 70 m | Bien |
| Salud y emergencias | Urgencias | 7 de 7 | 11 de 11 | León: Hospital HM Regla, a 210 m · París: Hôtel-Dieu, a 330 m | Bien |
| Salud y emergencias | Policía y Guardia Civil | 10 de 10 | 11 de 11 | León: C.N.P. - Comisaria Provincial de León, a 630 m · París: Compagnies motocyclistes de la préfecture de police de Paris, a 290 m | Bien |
| Salud y emergencias | Bomberos | 19 de 19 | 11 de 11 | León: Bomberos, a 1,1 km · París: Centre de secours Sévigné, a 710 m | Bien |
| Servicios | Correos | 8 de 8 | 11 de 11 | León: Oficina de Correos, a 560 m · París: La Poste, a 70 m | Bien |
| Servicios | Ayuntamientos | 7 de 7 | 11 de 11 | León: Ayuntamiento de León, a 350 m · París: Ayuntamiento de París, a 30 m | Bien |
| Servicios | Lavanderías | 34 de 34 | 11 de 11 | León: Lavandería Autoservicio El Lavadero, a 440 m · París: Laverie Revolution Laundry, a 230 m | Bien |
| Alojamiento | Campings | 10 de 10 | 11 de 11 | León: Camping Ciudad de Leon, a 1,1 km · París: Cacc, a 170 m | Bien |
| Servicios | Polígonos industriales | 30 de 30 | 11 de 11 | León: Antiguos depósitos de agua, a 1,6 km · París: Soutes à déchets dangereux / Soutes à solvants, a 1,1 km | Bien |
| Camión | Aparcar el camión | 24 de 24 | 11 de 11 | León: Area de descanso de peregrinos, a 5,4 km · París: Área de descanso, a 2,7 km | Bien |
| Camión | Aparcamiento vigilado para camiones | 9 de 9 | 2 de 11 | París: Parking des bus, a 4,3 km | Bien |
| Camión | Gasóleo para camiones | 8 de 8 | 9 de 11 | León: La Torre del Valle, a 58 km · París: Chez Jungfer, a 3,5 km | Bien |
| Camión | AdBlue | 3 de 3 | 9 de 11 | León: Estación de Servicio Valcarce Villaquilambre, a 1,5 km · París: TotalEnergies, a 5,1 km | Bien |
| Camión | Duchas | 4 de 4 | 11 de 11 | León: Duchas, a 3,2 km · París: Bains-Douches Saint-Merri, a 260 m | Bien |
| Camión | Restaurantes con sitio para camiones | 6 de 6 | 0 de 11 | — | **Revisar** |
| Camión | Talleres de camiones | 12 de 12 | 11 de 11 | León: Tecvetrucks S.l. Servicio Oficial Volvo Trucks & Buses En León, a 4,5 km · París: Ets Piaraly, a 4,4 km | Bien |
| Camión | Lavadero de camiones | 8 de 8 | 2 de 11 | Londres: Lavado de coches, a 41 km | Bien |
| Camión | Básculas | 18 de 18 | 11 de 11 | León: Báscula, a 10 km · París: Báscula, a 1,5 km | Bien |
| Camión | Centros logísticos | 17 de 17 | 11 de 11 | León: Esteban Mateos Caballero, a 130 m · París: OUIGO, a 140 m | Bien |
| Turismo y ocio | Museos | 3 de 3 | 11 de 11 | León: Centro de Interpretación de las Tres Culturas, a 0 m · París: Londres. Museo. Britanico, a 0 m | Bien |
| Turismo y ocio | Miradores | 4 de 4 | 11 de 11 | León: Mirador de Las Lomas 3, a 2,2 km · París: Centre Pompidou, a 390 m | Bien |
| Turismo y ocio | Parques | 7 de 7 | 11 de 11 | León: Parque del Cid, a 280 m · París: Real Madrid, a 100 m | Bien |
| Turismo y ocio | Playas | 5 de 5 | 11 de 11 | León: Playa De Torimbia, a 540 m · París: La Crêperie De Paris Plage, a 160 m | Bien |
| Servicios | Bancos | 11 de 11 | 11 de 11 | León: Banco Mediolanum, a 190 m · París: Viaxel, a 100 m | Bien |
| Turismo y ocio | Deporte | 39 de 39 | 11 de 11 | León: Plaza De La Catedral León, a 40 m · París: Haras de Stel, a 0 m | Bien |
| Turismo y ocio | Kartings | 19 de 19 | 10 de 11 | León: Indoor Kart Leon, a 11 km · París: Isefac Kart Team, a 1,9 km | Bien |
| Servicios | Colegios | 17 de 17 | 11 de 11 | León: Seminario Conciliar San Froilán, a 50 m · París: Institut Sounnah, a 0 m | Bien |
| Salud y emergencias | Veterinarios | 29 de 29 | 11 de 11 | León: Cv San Pedro, a 280 m · París: Masurel Patrick, a 550 m | Bien |
| Salud y emergencias | Dentistas | 25 de 25 | 11 de 11 | León: Venedent, a 370 m · París: Dr. Patrick Sultan, a 220 m | Bien |
| Salud y emergencias | Ópticas | 21 de 21 | 11 de 11 | León: Perez Bravo, a 110 m · París: Eye's Contact, a 150 m | Bien |
| Salud y emergencias | Fisioterapeutas | 23 de 23 | 11 de 11 | León: Clínica La Inmaculada, a 90 m · París: Andriane Andriamampianina, a 150 m | Bien |
| Salud y emergencias | Psicólogos | 18 de 18 | 11 de 11 | León: Estela Barrachina López, Psicóloga, a 230 m · París: Virginie Coulombe Psychologist Psychotherapist Paris, a 100 m | Bien |
| Salud y emergencias | Podólogos | 12 de 12 | 11 de 11 | León: Clínica Podológica David Y Ana, a 360 m · París: Marion Naudy, a 170 m | Bien |
| Salud y emergencias | Dermatólogos | 10 de 10 | 11 de 11 | León: Clínica Dermatológica Dr. Caunedo García, a 630 m · París: Dr Lallemand Francis, a 180 m | Bien |
| Salud y emergencias | Ginecólogos | 10 de 10 | 11 de 11 | León: Jose Luis Diez Fernandez, a 540 m · París: Dr Corinne Drescher Zaninger, a 380 m | Bien |
| Salud y emergencias | Pediatras | 10 de 10 | 10 de 11 | León: Fele Integra, a 430 m · París: Dr Pierre Bitoun, a 800 m | Bien |
| Salud y emergencias | Oftalmólogos | 14 de 14 | 11 de 11 | León: José María Álvarez Vizán, a 410 m · París: Dr Bernard Attal, a 150 m | Bien |
| Salud y emergencias | Traumatólogos | 10 de 10 | 11 de 11 | León: Francisco Manuel Del Cantó Fernández Traumatologo, a 410 m · París: Lecerf Franck, a 550 m | Bien |
| Salud y emergencias | Cardiólogos | 8 de 8 | 10 de 11 | León: Consulta Cardiología Dr. Lastra, a 170 m · París: Assouline Kotiel, a 420 m | Bien |
| Salud y emergencias | Psiquiatras | 9 de 9 | 11 de 11 | León: Velilla Díez, L.T, a 430 m · París: Favrot Claire, a 180 m | Bien |
| Salud y emergencias | Nutricionistas | 10 de 10 | 11 de 11 | León: Edasnut, a 370 m · París: Rouig Nicolas, a 340 m | Bien |
| Salud y emergencias | Laboratorios de análisis | 11 de 11 | 11 de 11 | León: Eurofins Megalab Laboratorio Ciriaco Díez, a 490 m · París: Imagerie Médicale Beaubourg, Nouvelle Adresse Du Cabinet Imagerie République, a 550 m | Bien |
| Salud y emergencias | Centros auditivos | 12 de 12 | 10 de 11 | León: GAESCentrosAuditivos, a 410 m · París: Vivason, a 200 m | Bien |
| Salud y emergencias | Ortopedias | 9 de 9 | 11 de 11 | León: El Capricho Bello, a 410 m · París: Vivason Chatelet, a 210 m | Bien |
| Salud y emergencias | Herbolarios | 16 de 16 | 11 de 11 | León: Miel Hadas Del Bosque, a 280 m · París: A L'OLIVIER, a 340 m | Bien |
| Salud y emergencias | Residencias de mayores | 28 de 28 | 11 de 11 | León: Centro de día San Isidoro, a 280 m · París: Confort Loisirs Eveil, a 450 m | Bien |
| Salud y emergencias | Osteopatía y terapias naturales | 33 de 33 | 11 de 11 | León: Statera Core, a 400 m · París: Giriat Christine, a 100 m | Bien |
| Salud y emergencias | Logopedas | 14 de 14 | 9 de 11 | León: Marta Muñiz Cimas, a 440 m · París: Sellier Aude, a 380 m | Bien |
| Salud y emergencias | Otorrinos | 9 de 9 | 9 de 11 | León: Dr. Jesús Alonso Alonso, a 440 m · París: Tran Quang Loc, a 840 m | Bien |
| Salud y emergencias | Urólogos | 8 de 8 | 10 de 11 | León: Dr. Rafael Guerreiro González, a 1,3 km · París: docteur François-Xavier Madec, urologue expert en sténoses de l’urètre, chirurgie pénienne et andrologie reconstructive, a 250 m | Bien |
| Salud y emergencias | Neurólogos | 8 de 8 | 10 de 11 | Madrid: Neuron Las Mercedes / Especialistas en rehabilitación neurológica, a 1,1 km · París: Dr Andrej Vranic, a 730 m | Bien |
| Salud y emergencias | Alergólogos | 9 de 9 | 10 de 11 | León: Begoña Blanco Reinosa, a 530 m · París: Dr Isabelle Bagdassarian Begon, a 910 m | Bien |
| Salud y emergencias | Cirugía estética | 12 de 12 | 11 de 11 | León: Clinica Burgo Nuevo, a 430 m · París: Dr Tabrez Suffee, a 540 m | Bien |
| Salud y emergencias | Ayuda a domicilio | 11 de 11 | 11 de 11 | León: Centro De Mayores León Ii, a 250 m · París: Laurent Véronique, a 240 m | Bien |
| Belleza y bienestar | Peluquerías y barberías | 44 de 44 | 11 de 11 | León: Layback barberia, a 30 m · París: A l'Hair du Temps, a 0 m | Bien |
| Belleza y bienestar | Centros de estética | 41 de 41 | 11 de 11 | León: Peluquería Galería, a 150 m · París: Djeny coiffure, a 20 m | Bien |
| Belleza y bienestar | Spas, balnearios y masajes | 28 de 28 | 11 de 11 | León: Naturleon. Centro de naturopatia, a 160 m · París: Thai Traditional Massage Ras Al Khaimah, a 100 m | Bien |
| Belleza y bienestar | Estudios de tatuaje | 19 de 19 | 11 de 11 | León: Tattoo Artte, a 80 m · París: Abraxas, a 300 m | Bien |
| Compras | Carnicerías | 31 de 31 | 11 de 11 | León: A Cuchillo, a 150 m · París: Maison David, a 450 m | Bien |
| Compras | Pescaderías | 21 de 21 | 11 de 11 | León: Pescadería La Ría, a 390 m · París: L'Huîtrerie, a 390 m | Bien |
| Compras | Fruterías | 26 de 26 | 11 de 11 | León: Frutería San Juan, a 400 m · París: Le Temple du Fruit, a 370 m | Bien |
| Compras | Pastelerías y confiterías | 33 de 33 | 11 de 11 | León: Ribontis, a 80 m · París: Boulangerie Patisserie 3 G, a 0 m | Bien |
| Comida | Heladerías | 26 de 26 | 11 de 11 | León: Jijonenca, a 100 m · París: La Fabrique Givrée, a 120 m | Bien |
| Compras | Vinos y licores | 24 de 24 | 11 de 11 | León: Buscadordecervezas.com, a 370 m · París: La Cave De La Bonne Franquette, a 130 m | Bien |
| Compras | Delicatessen y queserías | 22 de 22 | 11 de 11 | León: La Despensa de Fer, a 150 m · París: Coopérative Agricole Fromagère de St Maurice en Montagne Société, a 0 m | Bien |
| Compras | Mercados y mercadillos | 34 de 34 | 11 de 11 | León: Mercado del Conde Luna, a 200 m · París: Marché Baudoyer, a 240 m | Bien |
| Compras | Tiendas de ropa | 39 de 39 | 11 de 11 | León: Las Camisetas, a 40 m · París: Jaby, a 0 m | Bien |
| Compras | Zapaterías | 28 de 28 | 11 de 11 | León: Calzados Sabugo, a 90 m · París: Foot Locker, a 30 m | Bien |
| Compras | Joyerías y relojerías | 32 de 32 | 11 de 11 | León: Joyería Relojería Ángel, a 50 m · París: Glamulet International Limited, a 0 m | Bien |
| Compras | Muebles y hogar | 38 de 38 | 11 de 11 | León: Muebles El Condado, a 200 m · París: Carré Blanc, a 120 m | Bien |
| Compras | Ferreterías y bricolaje | 35 de 35 | 11 de 11 | León: Inmotec Norte, a 160 m · París: Ebéniste Eric Trombert, a 0 m | Bien |
| Compras | Viveros y jardinería | 26 de 26 | 11 de 11 | León: DEFENSA DEL CAMPO, a 550 m · París: Au Jardin d'Edgar, a 360 m | Bien |
| Compras | Floristerías | 25 de 25 | 11 de 11 | León: Sabática Concept Store & Speciality Coffee, a 110 m · París: Fleurs D'ici, a 150 m | Bien |
| Compras | Electrónica y electrodomésticos | 23 de 23 | 11 de 11 | León: Cristobal Fontanillo Domingo, a 30 m · París: Dock & Play, a 120 m | Bien |
| Compras | Informática y reparación | 17 de 17 | 11 de 11 | León: Leonesa De Informática, a 410 m · París: I-Motik, a 0 m | Bien |
| Compras | Telefonía y móviles | 23 de 23 | 11 de 11 | León: Vodafone España, a 220 m · París: Bouygues Télécom, a 160 m | Bien |
| Compras | Librerías | 33 de 33 | 11 de 11 | León: ANTISOUVENIR®, a 40 m · París: Seljo, a 0 m | Bien |
| Compras | Papelerías y copisterías | 33 de 33 | 11 de 11 | León: Impresión Punto Y Seguido, a 250 m · París: NEON Sign, a 0 m | Bien |
| Compras | Jugueterías | 25 de 25 | 11 de 11 | León: Exclusivas Cervantes, a 170 m · París: Le Coin des Barons, a 160 m | Bien |
| Compras | Tiendas de animales y peluquería canina | 32 de 32 | 11 de 11 | León: Leon Suite, a 300 m · París: Educ'o'poil, a 270 m | Bien |
| Compras | Tiendas de deporte | 25 de 25 | 11 de 11 | León: Armería Castro, a 280 m · París: basket4ballers, a 120 m | Bien |
| Compras | Estancos | 30 de 30 | 11 de 11 | León: Estanco Nº 1, a 160 m · París: Pôle emploi, a 120 m | Bien |
| Compras | Quioscos y prensa | 25 de 25 | 11 de 11 | León: Kiosko Thais, a 110 m · París: Siramag - Le Magazine Afro Pour Faire Découvrir L'afrique Autrement !, a 150 m | Bien |
| Compras | Loterías | 17 de 17 | 10 de 11 | León: Administración De Lotería N° 9 ("botines"), a 210 m · París: Point Fdj (française Des Jeux) À Paris Gare De Lyon, a 1,7 km | Bien |
| Compras | Perfumerías y droguerías | 24 de 24 | 11 de 11 | León: Perfumerias If, a 110 m · París: MAC Cosmetics, a 0 m | Bien |
| Compras | Regalos y recuerdos | 35 de 35 | 11 de 11 | León: Fotografía J.r, a 40 m · París: Paris boutique, a 60 m | Bien |
| Compras | Bazares y todo a cien | 19 de 19 | 11 de 11 | León: jop!, a 120 m · París: Paris Discount, a 460 m | Bien |
| Compras | Grandes almacenes | 17 de 17 | 11 de 11 | León: El Corte Inglés, a 910 m · París: Le NoËL Du Bazar, a 90 m | Bien |
| Compras | Segunda mano y antigüedades | 38 de 38 | 11 de 11 | León: LABORAL Kutxa Leon - Santa Ana, a 110 m · París: Free P Star, a 160 m | Bien |
| Compras | Instrumentos y discos | 24 de 24 | 11 de 11 | León: Music Center León S.L, a 130 m · París: Lucky Records, a 230 m | Bien |
| Compras | Mercerías, telas y arreglos de ropa | 42 de 42 | 11 de 11 | León: Almacenes San Froilán, a 230 m · París: Toiles de Mayenne, a 140 m | Bien |
| Compras | Tiendas | 24 de 24 | 11 de 11 | León: ALDI, a 10 m · París: Asesoria Vector, a 0 m | Bien |
| Transporte | Concesionarios | 34 de 34 | 11 de 11 | León: Astorauto Seat Ponferrada, a 10 m · París: Baskets Depot - Quad&Scoot, a 310 m | Bien |
| Transporte | Motos: tiendas y talleres | 21 de 21 | 11 de 11 | León: Bikers Bros Garage, a 570 m · París: New Scmotors, a 150 m | Bien |
| Transporte | ITV | 25 de 25 | 5 de 11 | León: ITV Onzonilla, a 5,8 km · París: ITV Studios France, a 910 m | Bien |
| Transporte | Neumáticos | 31 de 31 | 11 de 11 | León: Red de talleres Eurotaller, a 410 m · París: Controle Technique Republique, a 1,4 km | Bien |
| Transporte | Recambios de coche | 22 de 22 | 11 de 11 | León: Recambios Carma, S.l., a 490 m · París: Castelnau Pièces Auto C.P.A.-S.A.R.L., a 0 m | Bien |
| Transporte | Desguaces | 24 de 24 | 6 de 11 | León: Desguaces León, a 6,6 km · París: Débarras Tout À La Rue, a 260 m | Bien |
| Transporte | Grúas y asistencia | 22 de 22 | 7 de 11 | León: Felix Grúas Y Maquinaria, a 2,6 km · París: Dépannage Informatique, a 500 m | Bien |
| Transporte | Autoescuelas | 22 de 22 | 11 de 11 | León: Racc Autoescuela Colón, a 400 m · París: Auto Ecole du Plessis, a 0 m | Bien |
| Transporte | Paradas de taxi | 20 de 20 | 11 de 11 | León: Taxi Valle De Valdeón, a 430 m · París: Batobus Paris, a 30 m | Bien |
| Transporte | Metro y tranvía | 34 de 34 | 10 de 11 | Madrid: Sol, a 40 m · París: Hôtel de Ville, a 120 m | Bien |
| Transporte | Paradas de autobús | 23 de 23 | en vivo | — | Bien |
| Transporte | Terminales de ferri | 23 de 23 | 9 de 11 | Madrid: La Perla Negra, a 210 m · París: Hôtel-de-Ville, a 240 m | Bien |
| Transporte | Puertos deportivos | 18 de 18 | 9 de 11 | Madrid: Oppo Poppo Ropa Vintage En Venta, a 790 m · París: Port de l'Hôtel-de-Ville, a 290 m | Bien |
| Transporte | Alquiler de bicicletas | 25 de 25 | 11 de 11 | León: San Pedro, a 250 m · París: Lobau - Hôtel de Ville, a 90 m | Bien |
| Transporte | Tiendas y talleres de bicicletas | 33 de 33 | 11 de 11 | León: Bicicletas Carlos, a 480 m · París: Shiftbikes, a 120 m | Bien |
| Servicios | Bibliotecas | 25 de 25 | 11 de 11 | León: Biblioteca Azcrate Digital, a 80 m · París: Centre de recherches critiques sur le droit, a 0 m | Bien |
| Servicios | Universidades | 21 de 21 | 11 de 11 | León: Colegio Leonés, a 340 m · París: Master 122 - Droits et responsabilité sociétale des entreprises, a 100 m | Bien |
| Servicios | Guarderías y escuelas infantiles | 35 de 35 | 11 de 11 | León: Centro Infantil Mi Casita, a 270 m · París: Crèche municipale Moussy, a 250 m | Bien |
| Servicios | Academias e idiomas | 36 de 36 | 11 de 11 | León: Escuela de Danza Diana Mendoza, a 150 m · París: Studio Super Chroma, a 20 m | Bien |
| Servicios | Centros sociales y culturales | 35 de 35 | 11 de 11 | León: Ateneo Varillas, a 100 m · París: La Cité Des Consciences, a 300 m | Bien |
| Servicios | Juzgados | 21 de 21 | 10 de 11 | León: Audiencia Provincial Sección 3ª Penal, a 310 m · París: Tribunal des activités économiques de paris, a 410 m | Bien |
| Servicios | Oficinas públicas | 33 de 33 | 11 de 11 | León: Procurador del Común de Castilla y León, a 110 m · París: 巴黎市政廳, a 20 m | Bien |
| Servicios | Embajadas y consulados | 25 de 25 | 11 de 11 | León: Consulado Honorario de Portugal, a 940 m · París: Délégation de la Polynésie française, a 770 m | Bien |
| Servicios | Iglesias | 32 de 32 | 11 de 11 | León: Seminario Diocesano LEON, a 80 m · París: Eglise Saint-Gervais-Saint-Protais, a 90 m | Bien |
| Servicios | Mezquitas | 19 de 19 | 10 de 11 | Madrid: Mezquita Al-Huda, a 560 m · París: Centre Culturel Islamique, a 1,6 km | Bien |
| Servicios | Sinagogas | 10 de 10 | 9 de 11 | Madrid: La Sinagoga de Toledo, a 770 m · París: Synagogue Beit Yossef, a 490 m | Bien |
| Servicios | Templos de otras religiones | 15 de 15 | 11 de 11 | León: Torii, a 1,8 km · París: Église évangélique baptiste, a 1,7 km | Bien |
| Servicios | Protectoras de animales | 18 de 18 | 11 de 11 | León: Colonia Felina Feve., a 810 m · París: Destruction des Animaux Nuisibles, a 480 m | Bien |
| Servicios | Cibercafés | 10 de 10 | 10 de 11 | León: Oh My Game León, a 370 m · París: Webcafe' - Printer Paris-Cy, a 390 m | Bien |
| Servicios | Cementerios | 22 de 22 | 11 de 11 | León: Cementerio de León, a 2,6 km · París: Cimetière Saint-Landry, a 240 m | Bien |
| Servicios | Tanatorios y funerarias | 25 de 25 | 11 de 11 | León: Tanatorio - Serfunle, a 1,6 km · París: Maison Warga, a 680 m | Bien |
| Servicios | Puntos limpios | 30 de 30 | 10 de 11 | León: Punto Limpio, a 1,7 km · París: Collaborative Recycling, a 150 m | Bien |
| Servicios | Fuentes de agua potable | 35 de 35 | 11 de 11 | León: Fuente de agua, a 110 m · París: Fuente de agua, a 40 m | Bien |
| Servicios | Duchas | 19 de 19 | 10 de 11 | León: Duchas, a 3,2 km · París: Bains-Douches Saint-Merri, a 260 m | Bien |
| Servicios | Taquillas y recogida de paquetes | 21 de 21 | 11 de 11 | León: Always, a 310 m · París: Amazon Locker - Trompette, a 570 m | Bien |
| Servicios | Mensajería y paquetería | 26 de 26 | 11 de 11 | León: Vinted Go Parcel Shop, a 120 m · París: Vinted Go Locker, a 220 m | Bien |
| Servicios | Consignas de equipaje | 22 de 22 | 11 de 11 | León: Radical - Luggage Storage Estación Feve León, a 800 m · París: Radical Storage - Luggage Storage The Centre Pompidou, a 200 m | Bien |
| Servicios | Cambio de moneda y envío de dinero | 25 de 25 | 11 de 11 | León: Western Union, a 470 m · París: Rivoli Exchange, a 160 m | Bien |
| Servicios | Trasteros | 19 de 19 | 11 de 11 | León: Trasteros Identia, a 470 m · París: LOCKALL Paris 8 - Garde meuble, a 450 m | Bien |
| Servicios | Espacios de coworking | 12 de 12 | 11 de 11 | León: Espacio San Martín, a 230 m · París: Les Films du Tambour, a 170 m | Bien |
| Servicios | Parques infantiles | 23 de 23 | 11 de 11 | León: Parque infantil, a 290 m · París: Parque infantil, a 170 m | Bien |
| Servicios | Parques para perros | 20 de 20 | 11 de 11 | León: Parque para perros, a 560 m · París: Paris Dog Park, a 890 m | Bien |
| Servicios | Merenderos y zonas de picnic | 27 de 27 | 11 de 11 | León: Merendero, a 710 m · París: Merendero, a 250 m | Bien |
| Profesionales y oficios | Abogados | 39 de 39 | 11 de 11 | León: Reclamaciones Zero, a 210 m · París: Ricard Page Demeure, a 160 m | Bien |
| Profesionales y oficios | Notarías | 24 de 24 | 11 de 11 | León: José Antonio Bollo De Miguel, a 400 m · París: Etude Du Marais - Hugounenc Guillaume Notaire, a 250 m | Bien |
| Profesionales y oficios | Gestorías y asesorías | 35 de 35 | 11 de 11 | León: Alfonso Campomanes / Asesoramiento Financiero, a 190 m · París: ECG Paris, a 0 m | Bien |
| Profesionales y oficios | Inmobiliarias | 27 de 27 | 11 de 11 | León: Soluciones Inmobiliarias Del Norte, a 170 m · París: Paris Midi, a 120 m | Bien |
| Profesionales y oficios | Seguros | 29 de 29 | 11 de 11 | León: Allianz Seguros - Agente Antonio Panero Martinez, a 400 m · París: Le Comparateur, a 250 m | Bien |
| Profesionales y oficios | Agencias de viajes | 22 de 22 | 11 de 11 | León: Turis León, a 50 m · París: Free Tour París Español, a 40 m | Bien |
| Profesionales y oficios | Arquitectos | 26 de 26 | 11 de 11 | León: Maria del Carmen Vicario Nicolas, a 180 m · París: Architecture Consultant, a 110 m | Bien |
| Profesionales y oficios | Fontaneros | 27 de 27 | 11 de 11 | León: Fetosal, a 410 m · París: Nely Saint-merri, a 150 m | Bien |
| Profesionales y oficios | Electricistas | 20 de 20 | 11 de 11 | León: Electricidad Rueda S/l, a 110 m · París: M.E.S, a 480 m | Bien |
| Profesionales y oficios | Cerrajeros y copia de llaves | 26 de 26 | 11 de 11 | León: Cerrajeria Santa Ana, a 530 m · París: Intervention Moins Cher, a 120 m | Bien |
| Profesionales y oficios | Zapateros y reparación de calzado | 23 de 23 | 11 de 11 | León: Taller Del Valle Zapatería, a 440 m · París: La Cordonnerie Bernard Services, a 280 m | Bien |
| Profesionales y oficios | Carpinterías | 47 de 47 | 11 de 11 | León: Cristalería Salvador del Nido, a 150 m · París: Akena, a 0 m | Bien |
| Profesionales y oficios | Pintores | 22 de 22 | 11 de 11 | León: Pintores R5, a 520 m · París: N Emile, a 170 m | Bien |
| Profesionales y oficios | Reformas y construcción | 39 de 39 | 11 de 11 | León: Decolux, a 140 m · París: Monalisa Rénovation - Entreprise Rénovation Appartement Paris, a 230 m | Bien |
| Profesionales y oficios | Calefacción y aire acondicionado | 28 de 28 | 11 de 11 | León: M24 Mantenimientos S.l., a 300 m · París: OLERE COMPAGNIE, a 400 m | Bien |
| Profesionales y oficios | Reparación de electrodomésticos | 14 de 14 | 11 de 11 | León: Cedytronic, a 450 m · París: Atelier D'horlogerie D.Bitan, a 1,1 km | Bien |
| Profesionales y oficios | Empresas de limpieza | 22 de 22 | 11 de 11 | León: Limpiezas Llamas, a 210 m · París: Aubaine Nettoyage, a 10 m | Bien |
| Profesionales y oficios | Mudanzas | 21 de 21 | 11 de 11 | León: Mudanzas Argüello, a 110 m · París: Cdp Global Express, a 280 m | Bien |
| Profesionales y oficios | Fotógrafos y tiendas de fotografía | 24 de 24 | 11 de 11 | León: Ibáñez Producciones, a 260 m · París: Photomaton, a 120 m | Bien |
| Profesionales y oficios | Jardineros | 25 de 26 | 11 de 11 | León: Ailes Jardinería Y Exteriorismo, a 640 m · París: Michel Desvigne Paysagiste, a 290 m | **Revisar** |
| Profesionales y oficios | Catering y banquetes | 26 de 26 | 11 de 11 | León: El Gallo Wine Fest, a 90 m · París: Мафія 4 Rue Saint-Martin, a 220 m | Bien |
| Profesionales y oficios | Empresas de trabajo temporal | 21 de 21 | 11 de 11 | León: Laboralista: Ignacio Casas Pesquera, a 450 m · París: Conseils Cv, a 120 m | Bien |
| Profesionales y oficios | Empresas | 27 de 27 | 11 de 11 | León: Intermon Oxfam, a 100 m · París: David Assal, a 0 m | Bien |
| Profesionales y oficios | Publicidad, diseño y web | 23 de 23 | 11 de 11 | León: 24 Siete Producciones, a 50 m · París: Jvweb, a 110 m | Bien |
| Profesionales y oficios | Interioristas | 13 de 13 | 11 de 11 | León: Jaloren, a 80 m · París: Sixtine Raymond｜architecte D'intérieur Paris, a 290 m | Bien |
| Profesionales y oficios | Paneles solares | 14 de 14 | 11 de 11 | León: Senae Energy, a 2,9 km · París: Sungen, a 1,4 km | Bien |
| Profesionales y oficios | Empresas de transporte | 17 de 17 | 11 de 11 | León: Esteban Mateos Caballero, a 130 m · París: OUIGO, a 140 m | Bien |
| Profesionales y oficios | Traductores | 17 de 17 | 11 de 11 | León: Sheila Lindo - Traducción Jurada, a 410 m · París: Gomes Carminda, a 400 m | Bien |
| Profesionales y oficios | Alquiler de maquinaria | 13 de 13 | 11 de 11 | León: Ips Technology, a 540 m · París: Toboro, a 530 m | Bien |
| Profesionales y oficios | Asociaciones y ONG | 19 de 19 | 11 de 11 | León: Fundación Sierra-Pambley, a 90 m · París: Les Arches Citoyennes, a 150 m | Bien |
| Comida | Cervecerías | 23 de 23 | 11 de 11 | León: La Catedral, a 50 m · París: Ritz Carlton Paris Hemingway Bar, a 130 m | Bien |
| Comida | Bodegas | 32 de 32 | 10 de 11 | León: Bodega Cobertizo, a 140 m · París: Une Bonne Nature, a 330 m | Bien |
| Turismo y ocio | Discotecas y ocio nocturno | 34 de 34 | 11 de 11 | León: Sala Om, a 60 m · París: A.F.E.D.D Assoc Française Exploitants Discothèques Dancings, a 0 m | Bien |
| Turismo y ocio | Casinos y salones de juego | 29 de 29 | 11 de 11 | León: Sportium Apuestas Deportivas, a 140 m · París: Un Instant de Rêve, a 530 m | Bien |
| Turismo y ocio | Cines | 21 de 21 | 11 de 11 | León: Cine maria, a 800 m · París: Le Nouveau Latina, a 240 m | Bien |
| Turismo y ocio | Teatros y auditorios | 27 de 27 | 11 de 11 | León: Black Bourbon, a 220 m · París: Dans Mon Hall, a 60 m | Bien |
| Turismo y ocio | Galerías de arte | 27 de 27 | 11 de 11 | León: El escribano, a 270 m · París: Bétonsalon - Centre D'art Et De Recherche, a 100 m | Bien |
| Turismo y ocio | Gimnasios | 30 de 30 | 11 de 11 | León: Plaza De La Catedral León, a 40 m · París: Bsport, a 0 m | Bien |
| Turismo y ocio | Artes marciales | 19 de 19 | 11 de 11 | León: Club Kyoto, a 370 m · París: Dojo Club Du Marais, a 490 m | Bien |
| Turismo y ocio | Yoga y pilates | 21 de 21 | 11 de 11 | León: El Hilo Rojo Yoga & Movimiento, a 90 m · París: Ambre Ferrante, a 280 m | Bien |
| Turismo y ocio | Piscinas | 30 de 30 | 11 de 11 | León: Salvio Barrioluengo, a 730 m · París: Centre sportif Saint-Merri, a 270 m | Bien |
| Turismo y ocio | Pádel y tenis | 32 de 32 | 11 de 11 | León: Pista deportiva, a 1,3 km · París: Yonex Shop Paris, a 450 m | Bien |
| Turismo y ocio | Campos de fútbol | 27 de 27 | 11 de 11 | León: Campos de Fútbol, a 1,2 km · París: Terrain de sport des jardins Saint-Paul, a 690 m | Bien |
| Turismo y ocio | Campos de golf | 19 de 19 | 11 de 11 | León: Campo de Golf Municipal, a 5,0 km · París: Old Golf of Chantilly Paris, a 210 m | Bien |
| Turismo y ocio | Estaciones de esquí | 21 de 21 | 6 de 11 | León: Valgrande Pajares, a 1,3 km | Bien |
| Turismo y ocio | Estadios | 20 de 20 | 11 de 11 | León: San Silvestre Popular Ciudad de León, a 290 m · París: Vilenuve Saint Georges, a 90 m | Bien |
| Turismo y ocio | Boleras | 17 de 17 | 9 de 11 | León: León Bowling Plus, a 2,3 km | Bien |
| Turismo y ocio | Rocódromos | 19 de 19 | 11 de 11 | León: Salvio Barrioluengo, a 730 m · París: centre sportif Jean Talbot, a 1,0 km | Bien |
| Turismo y ocio | Hípicas | 29 de 29 | 10 de 11 | León: Centro Ecuestre Mirantes, a 5,7 km · París: Poney Rides, a 1,6 km | Bien |
| Turismo y ocio | Salas de escape y ocio en grupo | 16 de 16 | 11 de 11 | León: Escape Room León, a 370 m · París: Live Escape Game Géant - Gamescape, a 550 m | Bien |
| Turismo y ocio | Zoos y acuarios | 35 de 35 | 11 de 11 | León: Zona Esparcimiento Canino Villaquilambre, a 4,8 km · París: Aquarium De Paris, a 480 m | Bien |
| Turismo y ocio | Parques de atracciones y acuáticos | 36 de 36 | 11 de 11 | León: Indiana Bill, a 420 m · París: Les News de Disneyland paris, a 110 m | Bien |
| Turismo y ocio | Castillos y fortalezas | 33 de 33 | 11 de 11 | León: Torre de los Ponce, a 120 m · París: Petit Châtelet, a 380 m | Bien |
| Turismo y ocio | Monumentos y lugares históricos | 30 de 30 | 11 de 11 | León: Legio, a 20 m · París: Arenes de Lutece, a 0 m | Bien |
| Turismo y ocio | Espacios naturales | 29 de 29 | 11 de 11 | León: Cueva De La Palombeira, a 3,5 km · París: Preservr, a 930 m | Bien |
| Turismo y ocio | Cascadas | 24 de 24 | 11 de 11 | León: Cascada, a 32 km · París: Cascada, a 3,2 km | Bien |
| Turismo y ocio | Cuevas | 19 de 19 | 6 de 11 | León: Cueva de San Martín, a 3,6 km · París: Grotte artificielle du parc des Buttes-Chaumont, a 3,5 km | Bien |
| Turismo y ocio | Zonas de baño | 20 de 20 | 9 de 11 | León: Lago De Sahechores, a 800 m | Bien |
| Turismo y ocio | Granjas y productores | 24 de 24 | 10 de 11 | León: Innovación Y Desarrollo Medioambiental, S.l., a 190 m · París: Lda Art & Métiers, a 380 m | Bien |
| Turismo y ocio | Oficinas de turismo | 26 de 26 | 11 de 11 | León: Oficina de Turismo, a 50 m · París: Paris Today, a 140 m | Bien |
| Turismo y ocio | Catedrales | 15 de 15 | 10 de 11 | León: Catedral de León, a 90 m · París: Catedral de San Esteban de París, a 430 m | Bien |
| Turismo y ocio | Monasterios y conventos | 29 de 29 | 9 de 11 | León: Convento De San Marcos, a 220 m · París: Couvent Sainte-Croix-de-la-Bretonnerie, a 250 m | Bien |
| Turismo y ocio | Palacios | 17 de 17 | 11 de 11 | León: Palacio de Doña Berenguela, a 190 m · París: Palais épiscopal de Paris, a 430 m | Bien |
| Turismo y ocio | Jardines | 21 de 21 | 11 de 11 | León: Jardín de la Era del Moro, a 510 m · París: Jardin du 13 Novembre 2015, a 140 m | Bien |
| Turismo y ocio | Rutas a pie | 50 de 50 | 11 de 11 | León: La Cuevona, a 150 m · París: de Paris à Versailles, a 500 m | Bien |
| Turismo y ocio | Montañas | 19 de 19 | 11 de 11 | León: Atalaya De Valporquero De Torio, a 280 m · París: Montaña Santa Genoveva, a 1,4 km | Bien |
| Turismo y ocio | Faros | 17 de 17 | 7 de 11 | Madrid: The Lighthouse Team, a 720 m | Bien |
| Alojamiento | Albergues y refugios | 35 de 35 | 11 de 11 | León: Globetrotter Hostel, a 30 m · París: Auberge Maubuisson, a 270 m | Bien |
| Alojamiento | Casas rurales | 31 de 31 | 11 de 11 | León: Pozo Albany, a 140 m · París: Bletor Real Estate, a 100 m | Bien |
| Alojamiento | Apartamentos turísticos | 29 de 29 | 11 de 11 | León: Apartamentos 19 Living, a 30 m · París: Sweet Inn Apartments Le Marais, a 160 m | Bien |

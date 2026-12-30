# Proveedores de datos y servicios

Qué usa Atajo, con qué licencia, qué recibe y qué pasa si falla. Condiciones consultadas entre el 22 y el 30 de diciembre de 2026
en las páginas oficiales; hay que volver a mirarlas antes de una distribución comercial. En la aplicación no se enseñan estos
nombres durante el uso: solo donde la licencia obliga (el mapa, las fotos y **Acerca de Atajo**) y en el diagnóstico.

## 1. Datos que Atajo prepara y publica

Se generan en GitHub Actions y se publican en Releases de datos del repositorio. El teléfono los lee por trozos o los descarga.

| Dato | Fuentes | Licencia del resultado |
| --- | --- | --- |
| Lugares por país | OpenStreetMap, Overture Maps (Meta, Microsoft, Foursquare, AllThePlaces y otros), registros oficiales de 14 países y centros públicos de salud de 49 de África, Wikidata, OurAirports | ODbL 1.0 |
| Callejero para situar los registros que solo dan la dirección | Overture Maps, tema «addresses» (en España, los portales del Instituto Geográfico Nacional) | No se publica: solo el punto de cada sitio, y si es del portal, de la calle o del pueblo |
| Palabras del buscador en otros idiomas | iD Tagging Schema (ISC) y Organic Maps (Apache 2.0), dentro de la aplicación | Las suyas |
| Nombres de ciudades y regiones en otros idiomas | Overture Maps, Wikidata y GeoNames, dentro de la aplicación | ODbL, CC0 y CC BY 4.0 |
| Índice mundial de palabras | Los nombres de los paquetes de lugares | ODbL 1.0 |
| Mapas, rutas y búsqueda sin conexión | OpenStreetMap (extractos de Geofabrik y de OpenStreetMap Francia), esquema OpenMapTiles | ODbL 1.0; esquema, CC BY 4.0 |
| Redes internacionales | OpenStreetMap | ODbL 1.0 |
| Calendario de restricciones a camiones | Resoluciones de tráfico publicadas en el BOE | Información pública, citando la fuente |
| Zonas de bajas emisiones | Base nacional francesa ([transport.data.gouv.fr](https://transport.data.gouv.fr)) y OpenStreetMap | ODbL 1.0 |

El detalle de cada fuente de lugares está en [`live-places.md`](live-places.md).

## 2. Servicios que la app consulta

| Uso | Servicio | Condiciones | Qué recibe | Si no contesta |
| --- | --- | --- | --- | --- |
| Lugares y catálogos | GitHub (Releases del proyecto). Se puede cambiar de sitio al compilar, sin tocar la aplicación ([`compilacion.md`](compilacion.md)) | Sin garantía como red de distribución | Qué trozo se lee (una zona o unas letras) | Lo guardado o lo descargado |
| Mapa en línea | [OpenFreeMap](https://openfreemap.org/tos/) | Gratis, sin límite ni garantía | Zona del mapa | Mapa descargado o ya visto |
| Rutas de coche, moto, bici, a pie y camión | [Valhalla de FOSSGIS](https://valhalla.openstreetmap.de) | Uno por segundo, sin uso intensivo | Salida, paradas, destino y medidas del vehículo | OSRM de FOSSGIS (no para camión) y motor propio con mapa descargado |
| Nombres y direcciones | [Photon](https://photon.komoot.io) y [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Uso razonable; Nominatim, una petición por segundo entre todos los usuarios | Lo escrito y la zona aproximada | Los demás buscadores y lo publicado |
| Direcciones oficiales | CartoCiudad (España), Géoplateforme (Francia), PDOK (Países Bajos), swisstopo (Suiza), Kartverket (Noruega), Census (Estados Unidos) | Abiertos | Lo escrito; en España, también el tipo de sitio y el municipio cuando en los paquetes hay menos de tres | Los demás buscadores |
| Sitios que no constan en ningún paquete | Wikipedia, [registro de empresas de Francia](https://recherche-entreprises.api.gouv.fr) y [Food Standards Agency](https://ratings.food.gov.uk) del Reino Unido | Abiertos; permiten guardar el resultado | Lo escrito | Se dice que no se ha encontrado |
| Tiempos entre visitas | [OSRM de FOSSGIS](https://routing.openstreetmap.de) | Uso moderado | Los sitios del viaje | Valhalla, por bloques, o distancias aproximadas, y se dice |
| Sitios por tipo donde no hay paquete | Overpass, dos instancias en la Unión Europea | Uso moderado | Zona y tipo | Se dice que no se ha podido buscar |
| Ficha al día | OpenStreetMap | Uso moderado | Identificador público del sitio | Se queda lo publicado |
| Precios de combustible | [Ministerio (Geoportal de Gasolineras)](https://geoportalgasolineras.es) | Citar la fuente y la fecha | Provincia | Sin precios; las gasolineras siguen saliendo |
| Incidencias en España | DGT, Servei Català de Trànsit, Gobierno Vasco, Ayuntamiento de Madrid | Información pública | Nada propio | Lo último leído, con su hora, y caduca |
| Incidencias en otros países | Francia, Alemania (autopistas), Países Bajos, Finlandia, Londres | Abiertas | Zona o nada | Igual |
| Fotos y textos de turismo | Wikimedia Commons, Wikipedia, Wikidata | Cada foto con su autor y licencia; textos, CC BY-SA 4.0 | Nombre de la foto o del artículo | Ficha sin foto, con los datos del paquete |
| Tiempo | [Open-Meteo](https://open-meteo.com/en/terms) | **Gratis solo sin fines comerciales** | Zona del destino | No se enseña |
| Satélite y relieve | PNOA (IGN), Sentinel-2 sin nubes 2016 (EOX), Terrarium | CC BY 4.0 y otras abiertas | Zona del mapa | Mapa normal |

**Optativos, con la clave del propio usuario**: tráfico en directo de TomTom y un servidor de avisos propio. Atajo funciona sin
ellos y no lleva ninguna clave dentro.

## 3. Estudiados y no activados

| Proveedor | Por qué no |
| --- | --- |
| Google Places | De pago por consulta, no deja guardar los resultados y pide enseñarlos en su mapa. Es la única vía a valoraciones. Precios en [`costes.md`](costes.md) |
| TomTom Search, HERE, Geoapify, Foursquare de pago | Necesitan contrato o clave en un servidor. Los datos abiertos de Foursquare ya llegan por Overture |
| Pelias | Es un programa para montar un buscador propio, no un servicio gratuito |
| OpenTripMap | Sus datos salen de OpenStreetMap y Wikidata, que Atajo ya usa directamente, y su servicio exige clave |
| Wikivoyage | Textos por ciudad, no por sitio: no encaja en una ficha sin copiar párrafos largos |
| Registro oficial de puntos de recarga y zonas de bajas emisiones de la DGT | Los servidores que los publican no contestan a GitHub (403 y 502). Se respeta y se usa lo de OpenStreetMap ([`integraciones.md`](integraciones.md)) |
| Registro de turismo de Portugal y datos abiertos de Alcobendas | Sus servidores contestan 403 a la descarga automática: no se usan |
| Registros de Galicia, Murcia, Tenerife, Extremadura y Asturias, y el Catastro | Sus servidores no contestan a GitHub. Los de Navarra sí, por su infraestructura de datos espaciales |
| Buscadores web (Google, Bing) | Sus condiciones no permiten leer los resultados con un programa, y sus servicios de pago quedan fuera del presupuesto. Para descubrir sitios se usan registros y Wikipedia |

## 4. Reglas que se cumplen

- Cada petición se identifica como Atajo con una dirección de contacto, como piden Nominatim, FOSSGIS y Wikimedia.
- Nada se descarga en masa de servidores de mapas: los mapas sin conexión son propios.
- Un servidor que falla tres veces seguidas descansa un minuto. Si pide que se espere, se espera.
- Ninguna web se lee sin permiso: solo la del propio negocio, cuando alguien lo pide desde su ficha, y solo el bloque que publica
  para los buscadores.

## 5. Atribución

En el mapa, siempre visible. En cada foto, autor y licencia. En **Acerca de Atajo › Atribuciones y licencias de los datos**, todas
las fuentes con su enlace. En los precios de combustible, la fecha.

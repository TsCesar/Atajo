# Costes de operación e infraestructura

Cuánto costaría mantener Atajo con 100, 1.000, 10.000, 100.000 y 1.000.000 de usuarios activos al mes, qué límites de cada servicio se alcanzan antes y qué alternativas hay. Precios y condiciones consultados el 22 de diciembre de 2026 en las páginas enlazadas; **ningún importe de este documento es una tarifa inventada**: cuando un proveedor no publica el precio, se dice. No se ha contratado nada.

## Novedades de la RC2 (23/12/2026)

Precios consultados el 23/12/2026 en las páginas enlazadas. No se ha contratado nada ni se ha puesto
ninguna clave en el APK.

### Piezas nuevas y su coste

| Pieza | Dónde está hoy | Tamaño medido | Coste hoy | Qué pasa al crecer |
| --- | --- | --- | --- | --- |
| Índice abierto de lugares (Overture, 2,67 M lugares de España) | Rama `datos-lugares` del repositorio, servida por raw.githubusercontent.com | 3.329 celdas, 416 MB sin comprimir (el servidor las manda comprimidas); celda mayor 426 kB | 0 € | GitHub no es una CDN para apps: con miles de usuarios conviene moverlo a almacenamiento de objetos (abajo) |
| Regiones de España (mapa PMTiles por comunidad, rutas y búsqueda por provincia, red principal) | Release preliminar «regiones» del repositorio, generada por Actions | 2,54 GB en 179 ficheros: 19 mapas (1,51 GB), 52 provincias (1,0 GB) y red principal (39,5 MB); una comunidad, de 41 a 408 MB (docs/mapas-sin-conexion.md) | 0 € | Igual: almacenamiento con salida gratuita |
| Generación de datos (Planetiler, DuckDB, pyosmium) | GitHub Actions (repositorio público) | 6 min el índice; España: unos 31 min el mapa y de 1 a 10 min cada comunidad para rutas (medido el 23/12/2026) | 0 € (minutos gratuitos de repositorios públicos) | Igual mientras el repositorio sea público |
| Banco de búsquedas reales | GitHub Actions | 55 búsquedas | 0 € | — |

**Almacenamiento propio si hace falta** ([Cloudflare R2](https://developers.cloudflare.com/r2/pricing/)): 10 GB-mes, 1 M de operaciones de escritura y 10 M de lecturas gratis al mes; después 0,015 $/GB-mes, 4,50 $ por millón de escrituras y 0,36 $ por millón de lecturas, **sin coste de salida de datos**. El índice (0,4 GB) y las regiones de España (2,54 GB medidos) caben en el tramo gratuito de almacenamiento; lo que cuenta son las lecturas.

### Proveedores comerciales de lugares (opcionales, no activados)

Solo servirían para lo que no está en OpenStreetMap ni en Overture. Atajo funciona sin ellos.

| Proveedor | Precio publicado | Gratis | Condición a revisar antes de contratar |
| --- | --- | --- | --- |
| [Google Places API (New)](https://developers.google.com/maps/billing-and-pricing/pricing), Text Search Pro | 32 $ por 1.000 hasta 100.000 al mes, con descuentos por volumen | 5.000 al mes (Pro); Essentials 10.000 | Términos de uso con mapas que no son de Google y almacenamiento de resultados; fotos solo por su API |
| [TomTom Search API](https://developer.tomtom.com/pricing), Fuzzy/POI Search | 2,50 $ por 1.000 | La tienda indica 2.500 peticiones no-tesela al día; la página nueva de precios indica 2.500 al mes para Search API: hay que confirmarlo | Atribución; créditos prepago |

Ejemplo verificable: con 1.000 usuarios y un 10 % de búsquedas que no encuentran nada en las fuentes abiertas (24.000 al mes con los supuestos de abajo), Google Text Search Pro costaría (24.000 − 5.000) × 32 $/1.000 ≈ 608 $/mes; TomTom Search, ≈ 60 $/mes si el tramo gratuito fuera solo el mensual. Por eso no se activa: la fuente abierta cubre la mayoría de los casos (docs/busqueda.md).

### 1.000.000 de usuarios activos al mes (estimación de infraestructura, no precio verificado)

Con los mismos supuestos por usuario: 2.400 M de teselas, 26 M de rutas, 240 M de peticiones de
autocompletado y 40 M de consultas de lugares al mes. Los servicios públicos quedan descartados; haría
falta infraestructura propia o contratos:

| Bloque | Qué haría falta | Coste |
| --- | --- | --- |
| Mapa | Teselas de las regiones (PMTiles) en almacenamiento con CDN; con regiones descargadas la mayoría no se piden | R2: 2.400 M lecturas → ≈ 860 $/mes si todo saliera del almacenamiento (0,36 $/M); con descargas por región, mucho menos. Estimación |
| Rutas | Valhalla propio en varios servidores (10 peticiones/s de media, picos de 50) | Varios servidores del tipo AX42 (97,30 €/mes cada uno, precio de Hetzner de la tabla de abajo); el número exacto hay que medirlo |
| Búsqueda | Photon/índice propio de España en 2-3 servidores; índice abierto en almacenamiento | Servidores como los de rutas + R2 (≈ 2 lecturas de celda por búsqueda nueva: unos 100 $/mes) |
| Lugares | Overpass propio o el índice abierto ampliado | 1-2 servidores |
| Tiempo | Open-Meteo comercial o propio | Precio comercial no publicado |

Orden de magnitud: unos pocos miles de euros al mes, dominados por servidores y operación (guardias,
copias, actualizaciones semanales de datos). Es una estimación de dimensionado, no un presupuesto: los
precios unitarios verificados son los de Hetzner y R2 citados; el número de máquinas no se ha medido.

## Novedades de la RC1

- **Rutas y búsqueda sin conexión** no consultan ningún servidor mientras se usa la región: cada recálculo sin red ahorra una petición a Valhalla. Descargar la región es una sola vez por usuario y actualización.
- **Open-Meteo**: en la comprobación real del 22/12/2026 respondió «límite diario superado» a una IP compartida. Su límite gratuito es por IP y aplicación (menos de 10.000 llamadas al día, 5.000 por hora, 600 por minuto) y la API gratuita **no admite uso comercial** (apps con suscripciones o anuncios). Con datos móviles muchos usuarios comparten IP, así que el límite puede alcanzarse antes de lo que dice la tabla de escenarios. Si Atajo llegara a tener ingresos, haría falta uno de sus planes comerciales (Standard, Professional o Enterprise; precios en su página, no consultados aquí) o alojar Open-Meteo, que es de código abierto.
- La tabla de escenarios de abajo no cambia por la RC1 salvo en rutas (menos peticiones con regiones descargadas, sin cuantificar todavía).

## Hoy: coste cero, pero con límites de uso justo

La 1.0 y la 2.0 no tienen servidor obligatorio ni claves de pago. Todo lo que usan es gratuito, pero buena parte son **servicios comunitarios de uso justo**: valen para una app en evaluación y para cientos de usuarios, no para decenas de miles. Gratuito para nosotros no significa gratuito para quien lo mantiene: escalar sin cambiar nada sería abusar de esos servicios y acabaría en bloqueos.

## Tabla por función

| Función | Proveedor actual | Licencia | Coste conocido | Límite publicado | Alternativa gratuita o abierta | Alternativa propia (self-host) | Riesgo | Coste al escalar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mapa vectorial | OpenFreeMap | ODbL | 0 € | Sin límite de vistas ni peticiones; sin SLA | — | Extracto de España en PMTiles servido desde almacenamiento propio | Bajo: sin SLA | 0 € con OpenFreeMap; si se quiere SLA, OpenFreeMap Custom bajo petición (precio no publicado) |
| Rutas | Valhalla y OSRM de FOSSGIS | ODbL | 0 € | 1 petición/s, sin uso intensivo | — | Valhalla con el grafo de España | **Alto a partir de ~10.000 usuarios** | Servidor propio (ver abajo) o Stadia Maps |
| Búsqueda | Photon (komoot) | ODbL | 0 € | Uso razonable; servidor de demostración | CartoCiudad (portales en España) | Photon con el índice de España | **Alto a partir de ~1.000 usuarios** | Servidor propio |
| Búsqueda de respaldo, «qué hay aquí» | Nominatim (OSMF) | ODbL | 0 € | 1 petición/s **para toda la app** | Photon inverso, CartoCiudad inverso | Nominatim de España | Medio | Servidor propio |
| Lugares | Overpass (FOSSGIS y otra instancia) | ODbL | 0 € | ≈ 10.000 consultas/día orientativas; uso regular automatizado: dividir entre 100 | Puntos de interés de las teselas vectoriales (sin red extra) | Overpass con extracto de España | **Alto a partir de ~1.000 usuarios** | Servidor propio |
| Incidencias | DGT NAP, SCT | Datos públicos | 0 € | — | — | Un servidor que descargue el fichero una vez y lo reparta comprimido | Bajo; el fichero completo gasta datos del usuario | Opcional: 0 € extra en el mismo servidor |
| Combustible | Ministerio (MITECO) | Reutilización con cita | 0 € | — | — | Caché en el mismo servidor | Bajo | 0 € extra |
| Tiempo | Open-Meteo | CC BY 4.0 | 0 € (no comercial) | < 10.000 llamadas/día, **solo no comercial** | AEMET OpenData (con clave gratuita; condiciones por revisar) | Open-Meteo es de código abierto y se puede alojar | **Bloqueante si hay ingresos** | Plan comercial (precio no publicado en su página; hay que pedirlo) |
| Regiones sin conexión (RC1) | Release «regiones» del propio repositorio de GitHub (flujo manual) | ODbL (datos de OSM) | 0 € | Los límites de GitHub para adjuntos de Releases y tráfico deben comprobarse antes de publicar regiones grandes | — | Almacenamiento de objetos con CDN | Medio: depende de las condiciones de GitHub para descargas masivas | Pendiente de medir el tamaño real de una región de España; sin precios consultados de almacenamiento propio |
| Mapas por partes (RC1) | OpenFreeMap (descargas sin conexión permitidas: ≤ 3.000 teselas y 50 MB por descarga, 4 peticiones a la vez) | ODbL | 0 € | Los de la fila anterior | — | PMTiles por región | Bajo | 0 € |
| Ajustes remotos de funciones (RC1) | `flags.json` en el repositorio (una petición al día por teléfono) | — | 0 € | — | — | — | Bajo | 0 € |
| Satélite | PNOA (IGN), EOX 2016 | CC BY 4.0 | 0 € | — | — | — | Bajo | 0 € |
| Relieve | Terrarium (AWS Open Data) | Fuentes abiertas | 0 € | — | — | — | Bajo | 0 € |
| Enciclopedia | Wikipedia | CC BY-SA 4.0 | 0 € | Límites globales desde 2026 | — | — | Bajo (pocas consultas) | 0 € |
| Tráfico en directo | TomTom con clave del usuario | Propietaria | 0 € para Atajo | 50.000 teselas y 2.500 no-teselas al día por clave | — | — | Ninguno para Atajo | Si Atajo pusiera una clave común: 0,08 $ cada 1.000 teselas de tráfico por encima de lo gratuito |
| Avisos compartidos | Servidor propio opcional | — | Lo paga quien lo instala | — | — | `server/` | Bajo | Cabe en el mismo servidor |
| IA | Ninguna | — | 0 € | — | Estadísticas locales | — | — | — |
| Sincronización en la nube | Ninguna (exportar a fichero) | — | 0 € | — | Exportar e importar con el selector de archivos | — | — | — |
| Cobros (futuro) | No activados | — | — | — | — | — | — | Google Play: 10 % de comisión de servicio en suscripciones + 5 % si se usa su sistema de cobro (EEE, Reino Unido y EE. UU.) |

## Supuestos de uso por usuario activo al mes

Son supuestos para poder calcular, no mediciones: la 2.0 incluye un contador local de peticiones por servicio para sustituirlos por datos reales en las pruebas con usuarios.

| Supuesto | Valor |
| --- | --- |
| Días de uso al mes | 20 |
| Aperturas del mapa por día de uso | 2 |
| Teselas vectoriales nuevas por apertura (la caché evita repetir) | 60 |
| Cálculos de ruta por día de uso (alternativas incluidas en la misma petición, más recálculos) | 1,3 |
| Búsquedas por día de uso × peticiones de autocompletado por búsqueda | 3 × 4 |
| Consultas de lugares por día de uso | 2 |
| Consultas del tiempo (una por ruta planificada) | 1 por día de uso |

## Volumen mensual por escenario

| Servicio | Por usuario | 100 usuarios | 1.000 | 10.000 | 100.000 |
| --- | --- | --- | --- | --- | --- |
| Teselas del mapa | 2.400 | 240.000 | 2,4 M | 24 M | 240 M |
| Rutas | 26 | 2.600 | 26.000 | 260.000 | 2,6 M |
| Búsqueda (autocompletado) | 240 | 24.000 | 240.000 | 2,4 M | 24 M |
| Lugares (Overpass) | 40 | 4.000 | 40.000 | 400.000 | 4 M |
| Tiempo | 20 | 2.000 | 20.000 | 200.000 | 2 M |

Como referencia, 1 petición por segundo sostenida son unos 2,6 M al mes. Con 100.000 usuarios las rutas ya rozan esa media, y en horas punta la superan varias veces.

## Qué se rompe primero y qué haría falta

| Escenario | Situación | Qué hacer | Coste mensual estimado |
| --- | --- | --- | --- |
| **100** | Todo dentro del uso razonable de los servicios públicos | Nada; respetar cachés y límites | 0 € |
| **1.000** | Búsqueda en Photon y lugares en Overpass empiezan a ser un uso regular apreciable | Alojar Photon y Overpass de España, o pasar la búsqueda a un proveedor de pago | 0 € a ≈ 97 € (un servidor) |
| **10.000** | Rutas en FOSSGIS rozan el límite en horas punta; Overpass y Photon ya no son aceptables | Servidor propio con Valhalla, Photon, Nominatim y Overpass de España | ≈ 97 € (un servidor dedicado AX42 de Hetzner) + 49 € de alta |
| **100.000** | Rutas y búsqueda superan con creces los servicios públicos | Dos servidores (redundancia y picos), mapa en PMTiles con CDN o OpenFreeMap | ≈ 195 € (dos AX42) + almacenamiento de teselas |

El precio del servidor sale de la [lista de Hetzner tras el ajuste del 15 de junio de 2026](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/): AX42-1 en Falkenstein o Helsinki, 97,30 € al mes más 49 € de alta, sin IVA ni IPv4. Un extracto de España (Valhalla, Photon, Nominatim y Overpass) cabe de sobra en 64 GB de RAM; es una estimación de dimensionado que hay que comprobar al montarlo.

### Si no se quiere mantener servidores

| Proveedor | Qué cubre | Plan y precio publicado | Observación |
| --- | --- | --- | --- |
| [Stadia Maps](https://stadiamaps.com/pricing/) | Mapa, búsqueda y rutas (Valhalla) | Gratis 200.000 créditos/mes (no comercial); Starter 20 $ (1 M); Standard 80 $ (7,5 M); Professional 250 $ (25 M); exceso de 0,015 a 0,03 $ por 1.000 créditos | Tesela vectorial 1 crédito, ruta 20, autocompletado v2 1. Con 10.000 usuarios, rutas (5,2 M) más autocompletado (2,4 M) ya llenan el plan Standard sin contar el mapa |
| [Geoapify](https://geoapify.com/pricing) | Mapa, búsqueda, rutas y lugares | Gratis 3.000 créditos/día (uso comercial permitido con enlace de atribución); API 10: 59 $/mes (10.000/día); API 100: 299 $/mes (100.000/día); a medida desde 860 $ | Una petición sencilla suele costar 1 crédito |
| [MapTiler Cloud](https://www.maptiler.com/cloud/pricing/) | Mapa y búsqueda | Gratis para pruebas y uso no comercial; Flex 30 $/mes (25.000 sesiones de mapa y 3.000 de búsqueda); a medida bajo presupuesto | Sin rutas en producción |
| [TomTom](https://developer.tomtom.com/pricing) | Tráfico, rutas, búsqueda | 2.500 peticiones no-tesela/día gratis por clave; después, de pago por cada 1.000 | Hoy cada usuario pone su clave |

Con estos precios, un proveedor comercial sale más caro que un servidor propio a partir de unos pocos miles de usuarios, sobre todo por el autocompletado de la búsqueda.

## Lo que ya hace la app para gastar menos

- Caché de teselas en el teléfono (IndexedDB) y zonas descargadas: el mapa visto no se vuelve a pedir.
- Caché de búsquedas repetidas, de gasolineras (3 h por provincia) y de incidencias.
- Autocompletado con espera tras teclear y cancelación de la petición anterior.
- Nominatim solo como último recurso en la búsqueda.
- Tráfico en directo solo con la clave del propio usuario.
- Sin dependencia de ningún servidor propio: si no existe, la app funciona igual.

## Pendiente para escalar (no necesario para la evaluación)

- «Qué hay aquí» consulta primero Nominatim: en la 2.0 pasa a Photon o CartoCiudad primero y Nominatim queda de respaldo, con un mínimo de 1,1 s entre peticiones desde cada teléfono.
- Contador local de peticiones por servicio y día, visible en Ajustes, para medir el uso real en las pruebas.
- Servidor propio opcional (`server/`) preparado para alojar también la caché de incidencias y combustible.
- Cambiar de proveedor sin publicar una versión nueva: las direcciones de los servicios deben poder configurarse.
- **Antes de cualquier ingreso**: sustituir Open-Meteo gratuito (no comercial) por su plan comercial u otra fuente con licencia compatible.

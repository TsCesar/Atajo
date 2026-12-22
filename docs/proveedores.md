# Proveedores de datos y servicios

Qué servicio externo usa Atajo 2.0, para qué, con qué licencia o condiciones, qué datos recibe y cómo se atribuye. Condiciones consultadas el 22 de diciembre de 2026 en las páginas oficiales enlazadas; pueden cambiar, así que antes de cualquier distribución comercial hay que volver a revisarlas. Los costes y límites por volumen están en [`costes.md`](costes.md).

| Uso | Proveedor | Licencia de los datos | Condiciones de uso del servicio | Qué recibe de Atajo |
| --- | --- | --- | --- | --- |
| Mapa vectorial | [OpenFreeMap](https://openfreemap.org) (instancia pública) | ODbL (© colaboradores de OpenStreetMap) y esquema OpenMapTiles | Gratis, sin claves ni límite de vistas o peticiones; sin SLA ni soporte personal ([términos](https://openfreemap.org/tos/)) | Coordenadas de las teselas que se ven (zona del mapa) |
| Rutas | [Valhalla FOSSGIS](https://valhalla.openstreetmap.de) y [OSRM FOSSGIS](https://routing.openstreetmap.de/about.html) de respaldo | ODbL | Máximo una petición por segundo, agente de usuario válido, atribución y enlace para corregir el mapa, sin uso intensivo ni extracción masiva | Origen, paradas y destino |
| Búsqueda | [Photon](https://photon.komoot.io) (komoot) | ODbL | Uso razonable; el uso intensivo se limita o se bloquea; sus responsables la describen como servidor de demostración sin garantías | Texto buscado y zona aproximada (1 decimal) |
| Búsqueda de portales en España | [CartoCiudad](https://www.cartociudad.es) (IGN, CNIG) | [CC BY 4.0](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) | Servicio abierto, sin restricciones de acceso | Texto buscado y provincia |
| Búsqueda de respaldo y «qué hay aquí» | [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) (OSMF) | ODbL | Máximo 1 petición por segundo **sumando todos los usuarios de la app**, agente de usuario identificable, atribución y caché | Texto buscado o un punto |
| Lugares (gasolineras, farmacias, aparcamientos…) | [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) (`overpass-api.de`, FOSSGIS; `overpass.private.coffee`) | ODbL | Orientativo: menos de 10.000 consultas y 1 GB al día; para usos regulares automatizados, dividir entre 100 | Zona de la consulta y categoría |
| Incidencias | [DGT · Punto de Acceso Nacional](https://nap.dgt.es) (DATEX II) | Información de tráfico de acceso público (Reglamento Delegado UE 2015/962) | Uso conforme a las condiciones de la DGT | Nada propio: se descarga el fichero completo |
| Incidencias en Cataluña | Servei Català de Trànsit (DATEX II) | Datos públicos del SCT | Condiciones pendientes de confirmar con el SCT antes de un uso comercial | Nada propio |
| Precios de combustible | [Geoportal de Gasolineras](https://www.miteco.gob.es/es/energia/servicios/consultas-de-carburantes.html) (Ministerio para la Transición Ecológica) | Reutilización de información del sector público | Citar la fuente y la fecha de actualización, no desnaturalizar los datos, no sugerir patrocinio | Provincia o municipio |
| Tiempo en destino | [Open-Meteo](https://open-meteo.com/en/terms) | CC BY 4.0 | API gratuita solo para usos **no comerciales**, menos de 10.000 llamadas al día | Coordenadas del destino |
| Satélite en España | PNOA (IGN) | CC BY 4.0 (scne.es) | Atribución | Teselas de la zona |
| Satélite fuera de España | [Sentinel-2 cloudless 2016 de EOX](https://s2maps.eu) | CC BY 4.0 (solo la capa de 2016; las de años posteriores no permiten uso comercial) | Atribución | Teselas de la zona |
| Relieve | Teselas Terrarium (AWS Open Data, antes Mapzen) | Varias fuentes abiertas con atribución | Atribución | Teselas de la zona |
| Enciclopedia | [Wikipedia](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy) | CC BY-SA 4.0 | Agente de usuario con contacto; límites de peticiones globales desde 2026 | Nombre del lugar o coordenadas |
| Tráfico en directo (opcional) | [TomTom](https://developer.tomtom.com/pricing) con **clave del propio usuario** | Propietaria | 50.000 teselas y 2.500 peticiones no-tesela gratis al día por clave; uso comercial permitido | Zona del mapa y ruta |
| Avisos compartidos (opcional) | Servidor propio del usuario (`server/`) | — | Lo opera quien lo instala | Avisos con su posición |

## Atribución

La app muestra la atribución de OpenStreetMap en el propio mapa y reúne todas las fuentes en **Ajustes → De dónde salen los datos**. Las condiciones de reutilización del Ministerio piden indicar la fecha de actualización de los precios: la 1.0 no lo hacía y la 2.0 la muestra en la ficha de cada gasolinera.

## Agente de usuario

Las políticas de Nominatim, FOSSGIS y Wikimedia piden que cada petición identifique la aplicación y una forma de contacto. La 1.0 enviaba `Atajo/1.0 (Android; app.atajo)`, sin contacto. La 2.0 envía `Atajo/<versión> (+https://github.com/TsCesar/Atajo; app.atajo)` en todas las peticiones nativas.

## Datos que salen del teléfono

Atajo no tiene servidor propio obligatorio ni cuentas de usuario. Cada servicio solo recibe lo que necesita para responder (una zona, un texto, unas coordenadas). Ninguno recibe el historial, los favoritos ni las estadísticas de viaje, que se quedan en el teléfono.

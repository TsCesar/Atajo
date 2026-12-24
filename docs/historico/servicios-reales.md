# Comprobación de los servicios reales (RC1)

Fecha: **22 de diciembre de 2026**, entre las 13:30 y las 14:45 (hora peninsular). Método: peticiones reales desde un navegador en la nube y desde una herramienta de lectura web, **fuera del teléfono**. No es la app la que pregunta: el agente de usuario, la IP (de un centro de datos en EE. UU.) y la caché no son los de un móvil en España. Por eso un fallo aquí no prueba que el servicio falle para los usuarios, y un acierto no garantiza su disponibilidad mañana.

Lo que sí demuestra: que el **formato** que devuelve hoy cada servicio es el que esperan los lectores de la app. Donde fue posible, la respuesta real se guardó como prueba de contrato (`web/test/unit/fixtures/valhalla-osrm-real.json`, prueba «contrato con Valhalla real»).

| Servicio | Petición comprobada | Resultado | Formato frente al lector de la app | Notas |
| --- | --- | --- | --- | --- |
| Valhalla FOSSGIS (rutas) | `/route` con los mismos parámetros que la app (formato OSRM, límites de velocidad) | Responde | **Coincide**: `routes[].legs[].steps[]`, geometría polyline6, `annotation.maxspeed/duration/distance`, `intersections[].classes`, `geometry_index` | Aparece la clase `restricted` (calles de acceso restringido, p. ej. la calle del Barquillo en Madrid). La app no la usaba: **ahora la avisa** en la tarjeta de la ruta. Los tramos sin límite llegan como `{unknown: true}` y se quedan como desconocidos |
| OSRM FOSSGIS (rutas de respaldo) | `/routed-car/route/v1/driving/…` | Responde | Coincide (`code: Ok`, pasos, polyline6, `annotation.duration/distance`) | **No trae límites de velocidad**: con el respaldo, la app no los muestra (correcto: no se inventan) |
| CartoCiudad (portales en España) | `/geocoder/api/geocoder/candidates?q=calle de alcala 50 madrid` | Responde | Coincide (`lat`, `lng`, `type: portal`, `portalNumber`, `address`, `postalCode`, `poblacion`) | |
| DGT, incidencias DATEX II v3 | `datex2_v37.xml` | Responde (3,3 MB) | Coincide (`situation`/`situationRecord`, `from`/`to` con `latitude`/`longitude`, `roadName`) | Publicado el mismo día |
| SCT, incidencias DATEX II v1 | `sct/SituationPublication/all/content.xml` | Responde (0,9 MB) | Coincide con el lector v1 (`pointCoordinates`, `roadNumber`) | Publicado a las 06:25 del mismo día |
| DGT, radares | `PredefinedLocationsPublication/radares/content.xml` | Responde (2 MB) | Coincide | **El fichero se publicó el 18/12/2025**: tiene un año. La app ahora enseña la fecha de la lista en la ficha del radar y advierte si tiene más de seis meses |
| DGT, cámaras | `camaras_datex2_v37.xml` | Responde (3,2 MB) | Coincide (`device`, `deviceUrl` en `etraffic.dgt.es`, `kilometerPoint`) | Publicado la víspera |
| OpenFreeMap (mapa) | TileJSON `/planet` | Responde | Coincide (versión semanal `20261220_080001_pt`, zoom 0-14, 16 capas OpenMapTiles) | La app ya busca la versión nueva si la semanal desaparece (prueba e2e) |
| IGN PNOA (satélite) | `GetCapabilities` del WMTS | Responde | La capa `OI.OrthoimageCoverage` existe, con `GoogleMapsCompatible` y JPEG | «CC BY 4.0 scne.es», sin tasas |
| Teselas de relieve (AWS) | una tesela Terrarium | Responde (PNG 256×256) | Coincide | |
| Wikipedia | `generator=geosearch` con coordenadas, descripción, tamaño e imagen | Responde | Coincide (`query.pages[]`, `coordinates`, `description`, `length`, `pageimage`) | |
| Wikimedia Commons | `imageinfo` con `extmetadata` | Responde | Coincide (`Artist`, `LicenseShortName`) | |
| Open-Meteo (tiempo) | `/v1/forecast` | **Error**: «Daily API request limit exceeded» | — | El límite gratuito es **por IP**: la IP compartida del entorno de pruebas ya lo había gastado. Con datos móviles muchos usuarios comparten IP (CGNAT), así que puede pasar en la calle. La app lo tolera (no enseña el tiempo). Además, la API gratuita **no permite uso comercial** (ver costes) |
| Photon (búsqueda) | `/api/?q=…` | **No comprobado**: el proxy de salida del entorno no conecta | — | No dice nada del servicio. La lectura web también lo tiene bloqueado por robots.txt |
| Overpass (lugares) | `/api/interpreter` | **No comprobado**: el proxy de salida no conecta | — | Ídem |
| Ministerio (precios de combustible) | `ServiciosRESTCarburantes/…` | **No comprobado**: el proxy de salida no conecta y robots.txt no responde | — | Ídem. Los dos servidores del Ministerio fallaron igual desde aquí |
| Nominatim | `/reverse` | **Error 629** de la caché de OSM | — | Respuesta de bloqueo a este cliente (centro de datos, navegador automatizado). No se puede concluir nada para la app, que envía su propio agente de usuario |
| TomTom (tráfico, opcional) | — | **No comprobado** | — | Necesita la clave del propio usuario; no se ha contratado ni creado ninguna |
| EOX Sentinel-2 (satélite fuera de España) | — | No comprobado | — | |

## Qué se ha cambiado en la app por esta comprobación

1. **Acceso restringido** (Valhalla `restricted`): etiqueta «Acceso restringido» en la tarjeta de la ruta y una nota en el plan. Prueba de contrato con la respuesta real.
2. **Fecha de la lista de radares** de la DGT en la ficha de cada radar, con aviso si tiene más de seis meses.

## Pendiente

- Repetir la comprobación desde un teléfono en España (protocolo de dispositivos, apartado de servicios): Photon, Overpass, Ministerio y Nominatim no se han podido comprobar desde aquí.
- Open-Meteo: decidir antes de cualquier uso comercial (la API gratuita no lo permite; ver `costes.md`).

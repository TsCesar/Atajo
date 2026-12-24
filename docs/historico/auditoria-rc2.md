# Auditoría de partida de la RC2 (Fase 0)

Fecha: 23/12/2026. Rama de trabajo: `develop/v2.0-rc2`, creada desde `develop/v2.0` en 702d520 (Atajo
2.0.0-RC1). `main` sigue en 87e1e0e (1.0) y no se ha tocado.

## Estado del repositorio

| Rama | Commit | Contenido |
|---|---|---|
| `main` | 87e1e0e | Atajo 1.0 (publicada) |
| `develop/v2.0` | 702d520 | 2.0.0-RC1 (entregada el 22/12/2026) |
| `develop/v2.0-rc2` | esta rama | trabajo de la RC2 |
| `datos-lugares` | generada por Actions | índice abierto de lugares y resultados del banco de búsquedas |

No había cambios nuevos del propietario en el remoto. Pruebas al empezar: 113/113 unitarias, `npm audit`
sin vulnerabilidades en producción.

## Problemas comunicados y causa encontrada

| Problema | Causa real | Gravedad | Dónde se corrige |
|---|---|---|---|
| «Karting GP de León» no aparece | El sitio **no está en OpenStreetMap** (Overpass, 23/12/2026: nada con «kart» a 5 km de Valdesogo de Arriba ni circuitos de karting entre 42,45-42,70 N y 5,75-5,35 O). La RC1 solo consultaba fuentes basadas en OSM (Photon y, si no había nada, Nominatim). Además «de León» se trataba como parte del nombre y una coincidencia parcial se mostraba igual que una exacta. | Crítica | Universal Search (docs/busqueda.md) |
| Búsquedas por categoría con radio corto | `nearby()` empezaba con un radio pequeño (900 m para restaurantes) y solo lo multiplicaba por 5 si había menos de 4; las gasolineras se cortaban a 60. | Crítica | Ámbitos: cerca (radio creciente), municipio entero, zona visible, ruta, destino, otro municipio |
| Castilla y León se descarga «por partes» | El mapa venía de OpenFreeMap, cuyas condiciones limitan cada descarga a 3.000 teselas y 50 MB empezadas por la persona: una comunidad eran decenas de partes. | Crítica | Mapas propios en PMTiles por comunidad y descargas agrupadas (docs/mapas-sin-conexion.md) |
| Rutas sin conexión solo dentro de una región | Un grafo por región y uno cargado a la vez; los recuadros de provincias vecinas se solapan. | Crítica | Provincia por contorno real, varias regiones cargadas y red principal de España |
| Región de prueba de Andorra (2013) | Datos antiguos que no sirven para navegar. | Alta | Marcada como prueba en la app; no cuenta como cobertura |
| Tirones al mover/zoom en tablets | Mismo perfil gráfico que en un móvil: en una tablet de 10" se dibujan 2-4 veces más píxeles; la detección de tirones solo actuaba con menos de 20 imágenes por segundo. | Muy alta | Tope de píxeles por perfil y detección antes (docs/rendimiento.md) |
| Menú inferior izquierdo en tablets horizontales | En el panel lateral (400 px) la fila de botones se desplazaba de lado y quedaba cortada; el gesto lateral competía con el de mover el panel. | Muy alta | Filas que se reparten en varias líneas en el panel lateral |
| «Qué ver cerca» distinto en el menú pequeño y el completo | El menú pequeño abría Explore (Wikipedia + OSM); la lista completa tenía una categoría «Qué ver» que hacía una búsqueda de Overpass. | Muy alta | Mismo módulo desde todos los accesos; botón ancho destacado en la lista completa |

## Arquitectura (se mantiene)

La RC2 no cambia la arquitectura: app web (TypeScript, Preact, MapLibre) dentro de un WebView y parte
nativa Java sin Gradle. Las piezas nuevas son módulos puros que se pueden probar fuera del teléfono y
reutilizar (decisión D26): `web/src/search/` (Universal Search) recibe la red por inyección y la usa
también el banco de pruebas en Node; el lector de PMTiles y el de rutas entre regiones son módulos de
`web/src/offline/`. La parte nativa no cambia en la RC2 (la descarga por rangos y la verificación
SHA-256 de la RC1 sirven tal cual para los paquetes nuevos).

## Dependencias

Se añade `pmtiles` 4.5.0 (BSD-3-Clause) para leer el mapa descargado. Herramientas de generación
(solo en GitHub Actions, no van en el APK): DuckDB, Planetiler 0.11.2 (Apache-2.0), go-pmtiles,
osmium-tool, pyosmium y shapely. `npm audit --omit=dev`: 0 vulnerabilidades.

## Compatibilidad que se conserva

Favoritos, historial, ajustes, paquetes descargados de la RC1 y el identificador de paquete y la firma
(app.atajo, misma clave que la 1.0). Los ajustes de perfil gráfico conservan sus identificadores
(«rendimiento» se muestra ahora como «Máxima fluidez»).

## Métricas de partida

Las de la RC1 están en docs/rendimiento/rc1/ (22/12/2026). La comparación RC1 frente a RC2 se ha medido
de nuevo en la misma sesión y máquina (docs/rendimiento.md).

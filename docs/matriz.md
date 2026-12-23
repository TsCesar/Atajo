# Matriz de seguimiento — Atajo 2.0.0-RC2

Estados del encargo de la RC2: **Pendiente** · **En desarrollo** · **Implementado** (código y pruebas
automáticas que pasan) · **Validado** (comprobado con datos o servicios reales, no solo simulados) ·
**Pendiente de pruebas físicas** · **Bloqueado por dependencias externas**. Una pantalla o un componente
no cuentan como hechos sin pruebas. Pruebas: `u` unitarias, `e2e` navegador, `nat` Android simulado,
`banco` búsquedas reales en GitHub Actions, `datos` generación real en Actions.

| Fase y requisito | Qué se ha hecho | Pruebas | Estado |
| --- | --- | --- | --- |
| 0 · Auditoría, rama RC2, referencia | docs/auditoria-rc2.md; rama `develop/v2.0-rc2`; referencia de rendimiento RC1 medida de nuevo | u 113/113 al empezar | Validado |
| 1 · Karting GP de León: causa e identidad | No está en OSM (comprobado con Overpass); CartoCiudad (IGN) lo tiene como «Karting Gp León (villaturiel)» a 0,4 km de Valdesogo de Arriba (primer resultado) y Overture como «Indoor Kart Leon» (Villaturiel) | banco (caso obligatorio, seis pasadas), u con datos reales de Overture y CartoCiudad | Validado (datos); identidad sobre el terreno: Pendiente de pruebas físicas |
| 1 · Motor multiproveedor y sin dependencia de un geocodificador | `web/src/search/` con Photon, Nominatim, CartoCiudad, índice abierto, Overpass y offline; con Photon sin responder sigue encontrando (Nominatim, índice abierto) | u, banco (seis pasadas) | Validado |
| 1 · Normalización, erratas, abreviaturas, alias, siglas, plurales | `search/text.ts` | u, banco (erratas y abreviaturas) | Validado |
| 1 · Intención: categorías, marcas, cocina, abierto, cerca de mí, de camino, cerca de un sitio, CP, coordenadas, voz | `search/intent.ts`, `ui/search.tsx` | u | Implementado |
| 1 · Resultados progresivos, cancelables, sin duplicados, calidad visible | `search/engine.ts`; nombres iguales desempatados por importancia (Nominatim) y búsqueda en toda España para nombres sueltos | u, banco (0 falsos exactos en la 4.ª pasada) | Validado |
| 1 · Proveedores comerciales (Google, TomTom, Foursquare, Geoapify, Pelias) | Analizados con precios verificados (docs/costes.md); no activados | — | Bloqueado por dependencias externas (autorización y contrato) |
| 1 · Wikidata, datos municipales, portales de turismo | No integrados en la búsqueda | — | Pendiente |
| 1 · Todo el municipio, otro municipio, zona visible, en ruta, destino, cerca | `state/app.ts`, `search/area.ts`, `ui/place.tsx` | e2e categorías; banco (León: farmacias 52 → 57, restaurantes 80 → 166) | Validado (farmacias y restaurantes); gasolineras: Bloqueado por dependencias externas (Overpass y el Ministerio no respondieron desde el banco) |
| 1 · Sin límites arbitrarios; cobertura parcial avisada | Lista paginada, todos los del municipio, avisos | e2e | Implementado |
| 1 · Elegir un punto en el mapa / avisar a OSM | Ayuda cuando no hay resultados | e2e búsqueda | Implementado |
| 1 · Filtros (abierto, precio, distancia, desvío, conector, potencia…) | De la RC1, aplicados a los nuevos ámbitos | u, e2e | Implementado |
| 1 · Banco de búsquedas reales, RC1 frente a RC2 | `tools/search-bench`, flujo de Actions | banco | Validado |
| 2 · Castilla y León y España en una operación | Catálogo con grupos (Castilla y León 377 MB, España 2,54 GB); una barra, pausa, reanudación, cancelación, espacio; aviso si falta algo | e2e «comunidad entera…» y «comunidad con provincias sin publicar»; datos | Validado (datos y simulación); Pendiente de pruebas físicas |
| 2 · Mapas propios de España (PMTiles) | 19 mapas de comunidad publicados el 23/12/2026 (1,51 GB, Planetiler 0.11.2); lector PMTiles con prioridad | u (PMTiles), datos | Validado (datos); Pendiente de pruebas físicas |
| 2 · Rutas y búsqueda por provincia, datos actuales | Las 52 provincias publicadas (1,0 GB), datos OSM del 21-23/12/2026 | datos | Validado (datos); Pendiente de pruebas físicas |
| 2 · Rutas entre regiones (León–Madrid…) | Red principal y etapas unidas | u (unión de etapas) | Implementado; Pendiente de pruebas físicas |
| 2 · Madrid–Lisboa y otros países | Avisa de que falta la región | — | Pendiente |
| 2 · Actualizaciones incrementales | Se rehace el paquete | — | Pendiente |
| 2 · Región de prueba Andorra no cuenta como cobertura | Marcada en la app | e2e | Implementado |
| 2 · Hybrid automático y GPS (RC1) | Sin cambios | u, e2e, nat | Pendiente de pruebas físicas |
| 3 · Fluidez en tablets y móviles modestos | Tope de píxeles, Automático para pantallas grandes, detección de tirones a 40 ms | u calidad, perf (sin GPU: sin diferencia medible) | Pendiente de pruebas físicas |
| 3 · Perfiles con los nombres pedidos | Automático, Máxima fluidez, Equilibrado, Alta calidad, Ahorro de batería | u, e2e perfiles | Implementado |
| 3 · Menú inferior izquierdo en tablets horizontales | Filas en varias líneas en el panel lateral | capturas 1280×800 | Implementado; Pendiente de pruebas físicas |
| 3 · Sin WebGL 2 | Estudiado: MapLibre 6 lo necesita; aviso en diagnóstico | — | Pendiente |
| 3 · Rediseño visual completo de todas las pantallas | Ajustes puntuales (ámbitos, botón de Qué ver cerca, ayuda de búsqueda) | e2e | En desarrollo |
| 4 · «Qué ver cerca» unificado y botón ancho | Mismo módulo desde todos los accesos | e2e Explore | Implementado |
| 4 · Secciones (Imprescindibles, Gratis, En familia, Joyas) | `api/explore.ts`; sin chip duplicado de «En familia» | u, e2e | Implementado |
| 4 · Más fuentes turísticas (Wikidata, portales oficiales) | Wikipedia y OSM (RC1) | — | Pendiente |
| 4 · Trip Planner: ritmo, comida, horarios desconocidos avisados | `api/explore.ts`, `ui/sights.tsx` | u | Implementado |
| 4 · Trip Planner: viajeros, alojamiento, compartir | — | — | Pendiente |
| 5 · Tráfico con fuente y antigüedad | De la RC1 (DGT, SCT, hora de lectura, fecha de radares) | u, e2e | Implementado |
| 5 · Smart Stops: presupuesto, tiempo, comida | — | — | Pendiente |
| 5 · Smart ETA con estadísticas y borrado | De la RC1 | u, e2e | Implementado |
| 6 · Asistente de voz en ruta | `nav/voicecmd.ts`, `state/voicecmd.ts`; terminar la ruta pide un «sí» | u (órdenes del encargo y confirmación), e2e «pedir por voz» | Implementado; Pendiente de pruebas físicas |
| 6 · Navigation API con nombres, perfil y preferencias | `api/links.ts`, `main.tsx` | u | Implementado |
| 6 · Android Auto | Estudiado | — | Bloqueado por dependencias externas |
| 6 · Eléctrico, autocaravana, camión | No activados | — | Bloqueado por dependencias externas (datos de restricciones) |
| 7 · iOS y CarPlay | Estudio | — | Bloqueado por dependencias externas |
| 8 · Licencias de lo que va en el APK | pmtiles y fflate añadidos a licencias.txt; Overture y OSM en «De dónde salen los datos» | revisión | Implementado |
| 8 · Seguridad: claves heredadas de JavaScript | `util/own.ts` en buscador, enlaces, DGT y CartoCiudad | u | Implementado |
| 8 · APK RC2 oficial y de evaluación, documentación, dossier | Ver entrega | u, e2e, nat, upg | Implementado |
| 8 · Validación física | Protocolo S.1-S.16 | — | Pendiente de pruebas físicas |

---

# Matriz de seguimiento — Atajo 2.0.0-RC1 (histórico)

Estados: **Completado y probado** (implementado y cubierto por pruebas automáticas que pasan; nada que dependa de un teléfono real) · **Implementado, pendiente de pruebas físicas** (funciona en navegador y Android simulado; falta un teléfono, un coche o datos reales) · **Parcialmente implementado** · **Pendiente** · **Bloqueado por una dependencia documentada**.

Una función no cuenta como hecha por tener un botón, una pantalla o documentación: cada fila dice qué pruebas la respaldan. Pruebas: `u` unitarias (`web/test/unit`), `e2e` navegador (`web/test/e2e/flows.mjs`), `nat` Android simulado (`native.mjs`, niveles 24-36), `upg` actualización (`upgrade.mjs`).

| Requisito (apartado del encargo) | Antes (2.0.0) | Qué se ha hecho | Ficheros | Pruebas | Estado | Pendiente |
| --- | --- | --- | --- | --- | --- | --- |
| Descarga de regiones: ubicación, municipios, provincias, comunidades, manual, corredor (4) | Zonas de mapa a mano | Buscador de 8.213 municipios, 53 provincias y 20 comunidades; «donde estás», «corredor de tu ruta», «lo que se ve» | `ui/regions.tsx`, `offline/catalog.ts`, `public/regiones-es.json` | e2e «mapas sin conexión…» | Implementado, pendiente de pruebas físicas | Países: solo si se autoriza publicar paquetes grandes |
| Tamaño, espacio libre, progreso, velocidad, tiempo restante, pausa, cancelar, solo wifi, segundo plano (4) | No | Gestor nativo con servicio en primer plano, reanudación por Range, wifi o red no medida | `Downloads.java`, `DownloadService.java`, `state/downloads.ts` | nat «regiones: descarga reanudable…» (API 24 y 35), e2e | Implementado, pendiente de pruebas físicas | Ahorradores de batería de fabricantes |
| Actualizar, verificar integridad, borrar, gestionar almacenamiento (4) | Parcial (zonas) | SHA-256 antes de instalar, instalación atómica, aviso de versión nueva, borrar con confirmación | `Downloads.java`, `Regions.java`, `ui/regions.tsx` | nat (SHA-256 erróneo se rechaza), e2e borrar | Completado y probado | — |
| Sin descargas masivas de servidores que no lo autoricen (4) | — | Mapas por partes dentro de las condiciones de OpenFreeMap; regiones desde la Release propia | `offline/catalog.ts`, `offline/tiles.ts` | e2e «4 peticiones a la vez» | Completado y probado | — |
| PMTiles / MBTiles (4) | — | Estudiado: OpenFreeMap publica PMTiles semanales del planeta; previsto junto a cada región | `docs/regiones.md` | — | Pendiente | Lector PMTiles en la app |
| Rutas, recálculo, paradas y voz sin conexión (4) | No | Motor propio A* por tramos con giros prohibidos; salida en formato OSRM | `offline/router.ts`, `offline/graph.ts`, `tools/regiones/build_region.py` | u (200 rutas reales de Leipzig sin violar restricciones), e2e «sin conexión: busca, calcula la ruta y navega» | Implementado, pendiente de pruebas físicas | Región real de España publicada |
| Búsqueda de direcciones y lugares sin conexión (4) | No | Índice de municipios, calles, portales y lugares | `offline/geocoder.ts` | u, e2e | Implementado, pendiente de pruebas físicas | — |
| Valhalla / GraphHopper (4) | — | Evaluados; motor propio en TypeScript para no añadir código nativo ni servidor (decisiones D18 y D20) | `docs/DECISIONES.md` | — | Completado y probado | — |
| No usar grafos incompletos que incumplan restricciones (4) | — | Las restricciones no interpretables se cuentan en `region.json`; islas marcadas; región de prueba etiquetada como tal | `build_region.py` | u | Completado y probado | — |
| Distribución a escala de regiones (4) | — | Flujo manual de GitHub Actions a la Release «regiones» | `.github/workflows/regiones.yml`, `docs/regiones.md` | — | Bloqueado por una dependencia documentada | Ejecutarlo (requiere autorización del propietario; Geofabrik no es accesible desde este entorno) |
| Paso automático online/offline sin reiniciar, varias pérdidas seguidas (4) | Aviso de conexión | Sigue la ruta, recalcula con la región, marca «sin tráfico», se pone al día al volver | `state/nav.ts`, `api/routing.ts` | e2e «se va y vuelve la conexión tres veces…» | Implementado, pendiente de pruebas físicas | — |
| Túneles: estima, ajuste a la vía, incertidumbre (5) | Sí | Voz prudente con margen alto, sin llegada con posición estimada | `nav/engine.ts`, `nav/voice.ts` | u (9 de navegación) | Implementado, pendiente de pruebas físicas | Calibrar umbrales en coche |
| No confundir internet con GPS (5) | Sí | Diagnóstico separa conexión y señal | `ui/diagnostics.tsx` | e2e diagnóstico | Completado y probado | — |
| Pantalla de diagnóstico (5) | No | Proveedor, precisión, antigüedad, satélites, permisos, conexión, método, simulada | `ui/diagnostics.tsx` | e2e | Implementado, pendiente de pruebas físicas | — |
| Memoria en tablet 20,9→39,3 MB (6) | Sin explicar | Medida la memoria viva tras recolección: no sube; era basura sin recoger | `test/perf/memory.mjs`, `docs/rendimiento.md` | perf | Completado y probado | Medir en tablet real |
| Perfiles y modo automático sin vaivenes (6) | Sí (2.0) | Sin cambios de comportamiento; caché de teselas limitada en Ahorro (sin mejora medible) | `map/view.ts` | u calidad, e2e perfiles | Implementado, pendiente de pruebas físicas | — |
| WebView frente a nativo (6) | — | Estudiado: no se migra (D22) | `docs/DECISIONES.md` | — | Completado y probado | — |
| Rediseño visual completo de todas las pantallas (7) | Rediseño 2.0 | Pantallas nuevas con el mismo sistema; revisión en 360×640, 1024×600 y 1280×800; arreglada la tarjeta de parada en móviles pequeños | `styles/app.css`, `ui/*` | e2e barras del sistema (4 tamaños), capturas | Parcialmente implementado | Identidad nueva completa y revisión en 7"/8" y teclado visible |
| Filtros de búsqueda (8) | Orden por precio | Abierto, accesible, distancia, precio, desvío, hora de llegada, conector, potencia, servicios | `util/facts.ts`, `ui/filters.tsx` | u facts, e2e filtros | Completado y probado | — |
| Fichas ricas solo con datos autorizados (8) | Básicas | Conectores, potencia, operador, pago, plazas, accesibilidad; ocupación de cargadores «no se sabe» | `util/facts.ts` | u | Completado y probado | — |
| Farmacias de guardia (8) | No | Sin fuente oficial unificada y abierta (cada colegio publica la suya) | `docs/limitaciones.md` | — | Bloqueado por una dependencia documentada | Acuerdo con colegios o fuente oficial |
| Explore: varios días, presupuesto, familia, gastronomía, cultura, naturaleza, monumentos en ruta, horarios, selección libre, reordenar, guía sin conexión, motivo (9) | Itinerario básico | Todo lo indicado con datos de Wikipedia y OSM | `api/explore.ts`, `ui/sights.tsx`, `state/explore.ts` | u (10), e2e (2) | Implementado, pendiente de pruebas físicas | — |
| Smart Stops: categorías nuevas, precios, ahorro, «Ver detalles», voz (10) | Básico | Hecho; voz con el dictado de Android (un toque), no manos libres | `nav/smartstops.ts`, `state/smartstops.ts` | u, e2e (5) | Implementado, pendiente de pruebas físicas | Respuesta sin tocar la pantalla |
| Smart Stops: consulta tras desactivar, candidatos al cambiar ruta, mismo orden, concurrencia (10) | Fallos | Corregido y probado | `state/smartstops.ts`, `state/nav.ts` | e2e pausa, e2e orden | Completado y probado | — |
| Smart ETA: estadísticas, real frente a estimado, patrones, dinámico, paradas largas, historial, gráficos, exactitud con datos no vistos (11) | Aprendizaje básico | Hecho; sin anunciar mejoras | `nav/eta.ts`, `state/eta.ts`, `ui/etastats.tsx` | u (10), e2e | Implementado, pendiente de pruebas físicas | Viajes reales |
| Servicios reales: disponibilidad, formato, licencias, degradación (12) | Documentados | Comprobados 13; 4 no alcanzables desde el entorno | `docs/servicios-reales.md` | u contrato Valhalla | Parcialmente implementado | Photon, Overpass, Ministerio y Nominatim desde un teléfono |
| Rutas: reordenar, optimizar, GPX, peajes, alternativas, combustible (13) | Parcial | Reordenar, ordenar, GPX ida y vuelta, peaje en km, acceso restringido | `ui/plan.tsx`, `api/gpx.ts`, `util/order.ts` | u, e2e | Completado y probado | Importe de peajes (no hay datos abiertos) |
| Recuperar viaje interrumpido (13) | Sí | Sin cambios | `state/nav.ts` | e2e | Completado y probado | — |
| Navigation API robusta (13) | Sí | Peticiones seguidas: gana la última | `main.tsx` | e2e (2), nat enlaces | Completado y probado | — |
| App Links e integración empresarial (13) | — | Documentado; sin `autoVerify` hasta tener dominio | `docs/api-navegacion.md` | — | Pendiente | Dominio propio |
| Perfiles camión, autocaravana, eléctrico (13) | No | No se crean: faltan datos de enrutamiento adecuados | `docs/limitaciones.md` | — | Bloqueado por una dependencia documentada | — |
| Free/Premium real sin cobros (14) | Registro | Integrado en todos los módulos, derechos con gracia, ajustes remotos, facturación sin transacciones, «Tu plan» sin precios | `state/features.ts`, `billing/billing.ts`, `ui/myplan.tsx`, `flags.json` | u (8), e2e | Completado y probado | Aprobar precios y facturación real (no autorizado) |
| Auditoría de seguridad y costes (15) | 2.0 | Actualizada | `docs/seguridad.md`, `docs/costes.md` | — | Completado y probado | — |
| Pruebas obligatorias (16) | 2.0 | Unitarias, e2e, Android simulado, actualización desde 1.0 y 2.0, rendimiento | `docs/pruebas.md` | todas | Implementado, pendiente de pruebas físicas | Protocolo en dispositivos |
| APK RC1 oficial y de evaluación (17) | 2.0.0 | `versionCode` 20001, firma de la 1.0; evaluación aparte | `android/` | apkcheck, aapt2 | Completado y probado | — |

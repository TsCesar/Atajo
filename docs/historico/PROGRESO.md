# Progreso de Atajo 2.0 (RC2)

Registro para poder retomar el trabajo en cualquier momento. Las decisiones y su motivo están en [`DECISIONES.md`](../DECISIONES.md).

## 2.0.0-RC2 (23 de diciembre de 2026)

Rama `develop/v2.0-rc2` (sale de la RC1, `702d520`). Estado detallado por requisito en
[`matriz.md`](matriz-rc2.md); orden de fases del encargo:

| Fase | Estado | Commits principales |
| --- | --- | --- |
| 0 · Auditoría | Hecha: causa de cada problema comunicado ([`auditoria-rc2.md`](auditoria-rc2.md)) | — |
| 1 · Universal Search y municipio | Implementado y medido con búsquedas reales en seis pasadas: 92,7 % a la primera frente a 74,5 % de la RC1 ([`busqueda.md`](busqueda-rc2.md)); identidad del karting pendiente sobre el terreno | `7ca51b8`, `d1a08e4`, `a2dd049`, `02a3f82`, `76529fb`, `3c5434f`, `a7757a0`, `7614ecb` |
| 2 · Mapas, Hybrid y GPS | España generada y publicada (2,54 GB: 19 mapas, 52 provincias, red principal); una descarga por comunidad; rutas entre provincias. GPS sin cambios desde la RC1 | `58ead72`, `2fd17c4`, `e6aad4f`, `853e7b4`, `2f801a4`, `cf6a730` |
| 3 · Rendimiento y diseño | Tope de píxeles en tablets, perfiles renombrados, menú horizontal arreglado; sin mejora medible en el banco (no se activa sin una tablet real) | `6155c44`, `89061f5` |
| 4 · Explore y planificador | Módulo unificado, secciones, ritmo y comida | `89061f5`, `83a9c7c` |
| 5 · Tráfico, Smart Stops y ETA | Sin cambios de fondo respecto a la RC1 (ver matriz) | — |
| 6 · Voz, Navigation API, perfiles | Órdenes de voz (terminar la ruta pide un sí), `avoid` en la API; Android Auto y perfiles especiales no | `6155c44`, `83a9c7c` |
| 7 · iOS y CarPlay | Estudio ([`ios-carplay.md`](../integraciones.md)) | — |
| 8 · Validación y entrega | Pruebas automáticas, APK oficial y de evaluación, documentación y dossier; pruebas físicas pendientes | esta entrega |

## Fase final: 2.0.0-RC1 (22-23 de diciembre de 2026)

Estado detallado por requisito: [`matriz.md`](matriz-rc2.md). Resumen por prioridad del encargo:

| Prioridad | Estado | Commits principales |
| --- | --- | --- |
| 1 · Navegación sin conexión | Motor de rutas y búsqueda en el teléfono, paso automático online/offline; región de prueba (Andorra 2013) | `b52d4f7` |
| 2 · Mapas regionales | Gestor de descargas nativo, búsqueda de zonas de España, mapas por partes; flujo de publicación manual sin ejecutar | `b52d4f7`, esta entrega |
| 3 · GPS | Voz prudente sin señal, diagnóstico de ubicación | `9ca436e` |
| 4 · Rendimiento | Memoria de tablet explicada (memoria viva), sin regresiones medidas | `9ca436e`, [`rendimiento.md`](rendimiento-rc2.md) |
| 5 · Rediseño | Parcial: pantallas nuevas revisadas en tres tamaños y arreglos | `d7d04bc` |
| 6 · Smart Stops, Smart ETA, Explore | Hecho (ver matriz) | `cc96941`, `045397e`, `a755875` |
| 7 · Servicios reales | 13 comprobados, 4 no comprobables desde el entorno | `0a0148f` |
| 8 · Freemium | Integrado, sin cobros | `f12f557` |
| 9 · Pruebas y documentación | Hecho | `f05979c`, `5f699e1` y documentación |
| 10 · APK RC1 | Oficial (`app.atajo`, `versionCode` 20001, firma de la 1.0) y de evaluación | esta entrega |

## Estado por fase (2.0.0)

| Fase | Estado | Dónde |
| --- | --- | --- |
| 1 · Repositorio y auditoría | Hecho | `develop/v2.0`; [`auditoria-1.0.md`](auditoria-1.0.md) |
| 2 · Rediseño e interfaz | Parcial (ver RC1) | `web/src/ui` |
| 3 · Errores de Android | Hecho (barras del sistema, desplazamiento en tablet, ubicación) | commits `2f5b7e9`, `208141b` |
| 4 · Rendimiento | Hecho: bucle que se duerme, perfiles gráficos, banco de medida | [`rendimiento.md`](rendimiento-rc2.md) |
| 5 · Lugares | Hecho; filtros en la RC1 | `web/src/api/overpass.ts`, `util/facts.ts` |
| 6 · Explore | Hecho; ampliado en la RC1 | `web/src/api/explore.ts`, `ui/sights.tsx` |
| 7 · Smart Stops | Hecho; ampliado y corregido en la RC1 | `web/src/nav/smartstops.ts`, `state/smartstops.ts` |
| 8 · Hybrid | Hecho en la RC1 (rutas y búsqueda sin conexión) | `web/src/offline/` |
| 9 · Rutas avanzadas | Reordenar, GPX y acceso restringido en la RC1 | `ui/plan.tsx`, `api/gpx.ts` |
| 10 · Smart ETA | Hecho; ampliado en la RC1 | `web/src/nav/eta.ts`, `state/eta.ts`, `ui/etastats.tsx` |
| 11 · Tráfico y servidor | Servidor endurecido; fecha de la lista de radares en la RC1 | `server/`, `api/datex.ts` |
| 12 · Navigation API | Hecho; peticiones seguidas en la RC1 | [`api-navegacion.md`](../api-navegacion.md) |
| 13 · Complementarias | Exportar/importar, privacidad, uso por servicio | `web/src/ui/data.tsx` |
| 14 · Freemium | Integrado en la RC1, todo gratis | [`freemium.md`](../freemium.md) |
| 15 · Costes | Actualizado en la RC1 | [`costes.md`](costes-rc2.md) |
| 16 · Seguridad | Revisión ampliada en la RC1 | [`seguridad.md`](seguridad-rc2.md) |
| 17 · Pruebas | Ver [`pruebas.md`](pruebas-rc2.md) | `web/test`, `server/server.test.mjs` |
| 18 · Entrega | APK RC1 oficial y de evaluación, documentación, dossier | `docs/` |
| 19 · GitHub | Rama `develop/v2.0` publicada; sin fusionar en `main` ni Release | — |

## Cómo retomar

```bash
git clone https://github.com/TsCesar/Atajo.git && cd Atajo && git checkout develop/v2.0-rc2
cd web && npm ci && npm run typecheck && npm test
```

Para las pruebas de navegador y del Android simulado hacen falta los datos de prueba (`web/test/data/README.md`) y la variable `ATAJO_TESTDATA`. Para firmar, las claves locales (fuera de Git).

## Próximos pasos

1. Pruebas en teléfonos físicos con el protocolo de [`protocolo-dispositivos.md`](../protocolo-dispositivos.md) (S.1-S.16 de la RC2 y R.1-R.17 de la RC1).
2. Repetir el banco de búsquedas desde un móvil en España, con Photon respondiendo.
3. Lo marcado en [`hoja-de-ruta.md`](hoja-de-ruta-rc2.md) y [`pendiente.md`](pendiente-rc2.md).
4. Con la autorización del autor: fusionar en `main` y publicar la versión estable.

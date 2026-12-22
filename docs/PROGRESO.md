# Progreso de Atajo 2.0 (RC1)

Registro para poder retomar el trabajo en cualquier momento. Las decisiones y su motivo están en [`DECISIONES.md`](DECISIONES.md).

## Fase final: 2.0.0-RC1 (22-23 de diciembre de 2026)

Estado detallado por requisito: [`matriz.md`](matriz.md). Resumen por prioridad del encargo:

| Prioridad | Estado | Commits principales |
| --- | --- | --- |
| 1 · Navegación sin conexión | Motor de rutas y búsqueda en el teléfono, paso automático online/offline; región de prueba (Andorra 2013) | `b52d4f7` |
| 2 · Mapas regionales | Gestor de descargas nativo, búsqueda de zonas de España, mapas por partes; flujo de publicación manual sin ejecutar | `b52d4f7`, esta entrega |
| 3 · GPS | Voz prudente sin señal, diagnóstico de ubicación | `9ca436e` |
| 4 · Rendimiento | Memoria de tablet explicada (memoria viva), sin regresiones medidas | `9ca436e`, [`rendimiento.md`](rendimiento.md) |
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
| 4 · Rendimiento | Hecho: bucle que se duerme, perfiles gráficos, banco de medida | [`rendimiento.md`](rendimiento.md) |
| 5 · Lugares | Hecho; filtros en la RC1 | `web/src/api/overpass.ts`, `util/facts.ts` |
| 6 · Explore | Hecho; ampliado en la RC1 | `web/src/api/explore.ts`, `ui/sights.tsx` |
| 7 · Smart Stops | Hecho; ampliado y corregido en la RC1 | `web/src/nav/smartstops.ts`, `state/smartstops.ts` |
| 8 · Hybrid | Hecho en la RC1 (rutas y búsqueda sin conexión) | `web/src/offline/` |
| 9 · Rutas avanzadas | Reordenar, GPX y acceso restringido en la RC1 | `ui/plan.tsx`, `api/gpx.ts` |
| 10 · Smart ETA | Hecho; ampliado en la RC1 | `web/src/nav/eta.ts`, `state/eta.ts`, `ui/etastats.tsx` |
| 11 · Tráfico y servidor | Servidor endurecido; fecha de la lista de radares en la RC1 | `server/`, `api/datex.ts` |
| 12 · Navigation API | Hecho; peticiones seguidas en la RC1 | [`api-navegacion.md`](api-navegacion.md) |
| 13 · Complementarias | Exportar/importar, privacidad, uso por servicio | `web/src/ui/data.tsx` |
| 14 · Freemium | Integrado en la RC1, todo gratis | [`freemium.md`](freemium.md) |
| 15 · Costes | Actualizado en la RC1 | [`costes.md`](costes.md) |
| 16 · Seguridad | Revisión ampliada en la RC1 | [`seguridad.md`](seguridad.md) |
| 17 · Pruebas | Ver [`pruebas.md`](pruebas.md) | `web/test`, `server/server.test.mjs` |
| 18 · Entrega | APK RC1 oficial y de evaluación, documentación, dossier | `docs/` |
| 19 · GitHub | Rama `develop/v2.0` publicada; sin fusionar en `main` ni Release | — |

## Cómo retomar

```bash
git clone https://github.com/TsCesar/Atajo.git && cd Atajo && git checkout develop/v2.0
cd web && npm ci && npm run typecheck && npm test
```

Para las pruebas de navegador y del Android simulado hacen falta los datos de prueba (`web/test/data/README.md`) y la variable `ATAJO_TESTDATA`. Para firmar, las claves locales (fuera de Git).

## Próximos pasos

1. Pruebas en teléfonos físicos con el protocolo de [`protocolo-dispositivos.md`](protocolo-dispositivos.md), incluido el apartado de la RC1.
2. Ejecutar el flujo `regiones.yml` para una región real de España y probarla en carretera.
3. Lo marcado en [`pendiente.md`](pendiente.md).
4. Con la autorización del autor: fusionar en `main` y publicar la Release v2.0.0.

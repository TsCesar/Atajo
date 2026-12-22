# Progreso de Atajo 2.0

Registro para poder retomar el trabajo en cualquier momento. Las decisiones y su motivo están en [`DECISIONES.md`](DECISIONES.md).

## Estado por fase

| Fase | Estado | Dónde |
| --- | --- | --- |
| 1 · Repositorio y auditoría | Hecho | `develop/v2.0`; [`auditoria-1.0.md`](auditoria-1.0.md) |
| 2 · Rediseño e interfaz | Parcial: nuevas pantallas con el estilo de la 1.0, panel lateral en tablets y coches; el rediseño visual completo queda pendiente | `web/src/ui` |
| 3 · Errores de Android | Hecho (barras del sistema, desplazamiento en tablet, ubicación) | commits `2f5b7e9`, `208141b` |
| 4 · Rendimiento | Hecho: bucle que se duerme, perfiles gráficos, banco de medida | [`rendimiento.md`](rendimiento.md) |
| 5 · Lugares | Hecho: 25 categorías nuevas, fecha de precios; filtros avanzados pendientes | `web/src/api/overpass.ts` |
| 6 · Explore | Hecho: qué ver, fichas, itinerarios, guía por voz | `web/src/api/explore.ts`, `ui/sights.tsx` |
| 7 · Smart Stops | Hecho: frecuencia (nunca, si hace falta, 15/30/60 min, a medida), desvío máximo, motivo, voz; sin órdenes de voz ni «Ver detalles» | `web/src/nav/smartstops.ts`, `state/smartstops.ts` |
| 8 · Hybrid | Parcial: conexión, zonas mejoradas; sin rutas ni búsqueda sin conexión | [`pendiente.md`](pendiente.md) |
| 9 · Rutas avanzadas | Sin cambios respecto a la 1.0 (ya tenía peajes, autovías, ferris, caminos, alternativas, paradas) | — |
| 10 · Smart ETA | Hecho | `web/src/nav/eta.ts`, `state/eta.ts` |
| 11 · Tráfico y servidor | Servidor endurecido; fuentes de tráfico sin cambios | `server/` |
| 12 · Navigation API | Hecho | [`api-navegacion.md`](api-navegacion.md) |
| 13 · Complementarias | Exportar/importar, privacidad, uso por servicio | `web/src/ui/data.tsx` |
| 14 · Freemium | Arquitectura hecha, todo gratis | [`freemium.md`](freemium.md) |
| 15 · Costes | Hecho | [`costes.md`](costes.md), [`proveedores.md`](proveedores.md) |
| 16 · Seguridad | Revisión hecha, correcciones aplicadas | [`seguridad.md`](seguridad.md) |
| 17 · Pruebas | Ver [`pruebas.md`](pruebas.md) | `web/test`, `server/server.test.mjs` |
| 18 · Entrega | APK oficial y de evaluación, documentación, dossier | `docs/` |
| 19 · GitHub | Rama `develop/v2.0` publicada; sin fusionar ni Release | — |

## Cómo retomar

```bash
git clone https://github.com/TsCesar/Atajo.git && cd Atajo && git checkout develop/v2.0
cd web && npm ci && npm run typecheck && npm test
```

Para las pruebas de navegador y del Android simulado hacen falta los datos de prueba (`web/test/data/README.md`) y la variable `ATAJO_TESTDATA`. Para firmar, las claves locales (fuera de Git).

## Próximos pasos

1. Pruebas en teléfonos físicos con el protocolo de [`protocolo-dispositivos.md`](protocolo-dispositivos.md).
2. Lo marcado en [`pendiente.md`](pendiente.md), empezando por rutas sin conexión.
3. Con la autorización del autor: fusionar en `main` y publicar la Release v2.0.0.

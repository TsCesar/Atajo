# Entregables de Atajo 2.0.0-RC2

Dónde está cada entregable pedido en el encargo de la RC2. Todos salen de la rama `develop/v2.0-rc2`;
nada se ha fusionado en `main` ni se ha publicado como versión estable.

| # | Entregable | Fichero |
| ---: | --- | --- |
| 1 | APK oficial | `Atajo-2.0.0-RC2.apk` (`app.atajo`, `versionCode` 20002, firma de la 1.0) |
| 2 | APK de evaluación | `Atajo-2.0.0-RC2-eval.apk` (`app.atajo.eval`, otra clave; no es una actualización oficial) |
| 3 | Código | `Atajo-2.0.0-RC2-codigo.zip` (sin claves de firma ni secretos) |
| 4 | Documentación | `Atajo-2.0.0-RC2-documentacion.zip` (esta carpeta `docs/`, README y CHANGELOG) |
| 5 | Dossier | `Atajo-2.0.0-RC2-dossier.pdf` |
| 6 | Sumas de comprobación | `SHA256SUMS.txt` |
| 7 | README | [`README.md`](README-rc2.md) |
| 8 | Registro de cambios | [`CHANGELOG.md`](../../CHANGELOG.md), apartado 2.0.0-RC2 |
| 9 | Informe de auditoría | [`auditoria-rc2.md`](auditoria-rc2.md) |
| 10 | Informe de rendimiento comparativo | [`rendimiento.md`](rendimiento-rc2.md) (apartado RC2) y datos en [`rendimiento/rc2/`](../) |
| 11 | Cobertura y calidad del buscador | [`busqueda.md`](busqueda-rc2.md) |
| 12 | Costes operativos | [`costes.md`](costes-rc2.md) |
| 13 | Seguridad | [`seguridad.md`](seguridad-rc2.md) |
| 14 | Pruebas | [`pruebas.md`](pruebas-rc2.md) |
| 15 | Generación de mapas | [`mapas-sin-conexion.md`](mapas-sin-conexion.md) y formato de los paquetes en [`regiones.md`](regiones.md) |
| 16 | Navigation API | [`api-navegacion.md`](../api-navegacion.md) |
| 17 | Matriz de funcionalidades | [`matriz.md`](matriz-rc2.md) |
| 18 | Inventario de limitaciones | [`limitaciones.md`](limitaciones-rc2.md) |
| 19 | Protocolo de pruebas físicas | [`protocolo-dispositivos.md`](../protocolo-dispositivos.md) (casos S.1-S.16) |
| 20 | Hoja de ruta | [`hoja-de-ruta.md`](hoja-de-ruta-rc2.md) |

Otros documentos útiles: [`manual-usuario.md`](../manual-usuario.md), [`DECISIONES.md`](../DECISIONES.md)
(decisiones técnicas D1-D33), [`dependencias.md`](../dependencias.md), [`ios-carplay.md`](../integraciones.md)
y [`PROGRESO.md`](PROGRESO.md).

Datos generados para la RC2 (no van en el APK):

- Regiones de España: Release preliminar «regiones» del repositorio (`catalogo.json` y 179 ficheros).
- Índice abierto de lugares y resultados del banco de búsquedas: rama `datos-lugares`.

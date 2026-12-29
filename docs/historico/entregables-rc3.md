# Entregables de Atajo 2.0.0-RC3

Los 22 del encargo y dónde está cada uno. Los ficheros sueltos van con su huella en `SHA256SUMS.txt`.

| N.º | Entregable | Dónde |
| ---: | --- | --- |
| 1 | APK oficial | `Atajo-2.0.0-RC3.apk`: `app.atajo`, `versionCode` 20003, firmado con la clave de la 1.0. Actualiza la 1.0, la 2.0.0, la RC1 y la RC2 |
| 2 | APK de evaluación | `Atajo-2.0.0-RC3-eval.apk`: `app.atajo.eval`, «Atajo Eval», con otra clave. Se instala al lado y no comparte datos |
| 3 | Código | `Atajo-2.0.0-RC3-codigo.zip`: la rama `develop/v2.0-rc3` entera, sin claves de firma |
| 4 | Documentación | `Atajo-2.0.0-RC3-documentacion.zip`: README, cambios y la carpeta `docs/` |
| 5 | Dossier | `Atajo-2.0.0-RC3-dossier.pdf` |
| 6 | Huellas | `SHA256SUMS.txt` |
| 7 | README | [`README.md`](../../README.md) |
| 8 | Changelog | [`CHANGELOG.md`](../../CHANGELOG.md) |
| 9 | Calidad del buscador | [`busqueda.md`](busqueda-rc3.md) |
| 10 | Cobertura y actualización de Live Places | [`informe-live-places.md`](informe-live-places-rc3.md); cómo funciona, en [`live-places.md`](../live-places.md) |
| 11 | Cobertura turística | [`informe-turismo.md`](informe-turismo-rc3.md) |
| 12 | Catálogo real de mapas mundiales | [`catalogo-mapas.md`](../catalogo-mapas.md) |
| 13 | Cadena de generación de mapas | [`mapas-mundiales.md`](../mapas-mundiales.md) |
| 14 | Estudio normativo de camiones | [`camiones-normativa.md`](../camiones-normativa.md) |
| 15 | Informe técnico de Atajo Truck | [`camiones-tecnico.md`](../camiones-tecnico.md) |
| 16 | Costes | [`costes.md`](../costes.md) |
| 17 | Rendimiento | [`rendimiento.md`](rendimiento-rc3.md) |
| 18 | Seguridad | [`seguridad.md`](seguridad-rc3.md) |
| 19 | Pruebas | [`pruebas.md`](pruebas-rc3.md) y [`casos-obligatorios.md`](../casos-obligatorios.md) |
| 20 | Protocolo de pruebas físicas | [`protocolo-dispositivos.md`](../protocolo-dispositivos.md) |
| 21 | Matriz de funcionalidades y limitaciones | [`matriz.md`](matriz-rc3.md) y [`limitaciones.md`](../limitaciones.md) |
| 22 | Hoja de ruta | [`hoja-de-ruta.md`](../hoja-de-ruta.md) |

Además, por si hacen falta: [auditoría de partida](auditoria-rc3.md), [arquitectura](../arquitectura.md),
[decisiones](../DECISIONES.md), [manual de uso](../manual-usuario.md), [instalación](../instalacion.md), [compilación](../compilacion.md),
[Navigation API](../api-navegacion.md), [integraciones](../integraciones.md), [modalidades](../freemium.md), [proveedores y
licencias](../proveedores.md) y [dependencias](../dependencias.md). Lo de versiones anteriores está en [`historico/`](.).

## Lo que hay en GitHub

- **Rama `develop/v2.0-rc3`**: todo el código y la documentación. `main` sigue en la 1.0, como se pidió: por eso los cambios no se
  ven al entrar en el repositorio.
- **Releases de datos** (preliminares, no son versiones de la app): `lugares`, `mapas`, `mapas-<continente>` y `fuentes`. La app
  lee de ahí los lugares y los mapas sin conexión.

## Lo que necesita tu autorización

1. Añadir a `main` un solo fichero, [`datos-al-dia.yml`](../../tools/programadas/datos-al-dia.yml), que pone los sitios al día cada
   semana. GitHub no ejecuta tareas programadas desde otra rama. No cambia la app 1.0, y se puede quitar cuando se quiera.
2. Fusionar la RC3 en `main` y publicarla como versión estable, después de las pruebas físicas.
3. Cualquier servicio de pago, cuenta de tienda o cobro. Nada de eso está activado.

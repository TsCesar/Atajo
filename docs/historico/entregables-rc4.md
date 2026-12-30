# Entregables de Atajo 2.0.0-RC4

Los veinte del encargo y dónde está cada uno. Los ficheros sueltos van con su huella en `SHA256SUMS.txt`.

| N.º | Entregable | Dónde |
| ---: | --- | --- |
| 1 | APK oficial | `Atajo-2.0.0-RC4.apk`: `app.atajo`, `versionCode` 20004, con la firma de la 1.0. Se instala encima de la 1.0, la RC1, la RC2 y la RC3 |
| 2 | APK de evaluación | `Atajo-2.0.0-RC4-eval.apk`: `app.atajo.eval`, «Atajo Eval», con otra clave. Se instala al lado y no comparte datos |
| 3 | AAB de evaluación | `Atajo-2.0.0-RC4-eval.aab`: el mismo programa que el APK de evaluación, en el formato de Google Play. No se instala directamente ni se ha subido a ningún sitio |
| 4 | Código | `Atajo-2.0.0-RC4-codigo.zip`: la rama entera, sin claves de firma |
| 5 | Rama de GitHub | [`develop/v2.0-rc4`](https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc4) |
| 6 | Documentación técnica | `Atajo-2.0.0-RC4-documentacion.zip` y la carpeta [`docs/`](..): [arquitectura](../arquitectura.md), [decisiones](../DECISIONES.md), [compilación](../compilacion.md), [dependencias](../dependencias.md) |
| 7 | Dossier | `Atajo-2.0.0-RC4-dossier.pdf` |
| 8 | Informe de auditoría | [`auditoria-rc4.md`](auditoria-rc4.md) y [seguridad](../seguridad.md) |
| 9 | RC3 frente a RC4 | [`comparativa-rc3-rc4.md`](comparativa-rc3-rc4.md) y [rendimiento](rendimiento-rc4.md) |
| 10 | Resultados de las pruebas | [`pruebas.md`](pruebas-rc4.md), [`busqueda.md`](busqueda-rc4.md) y [`casos-obligatorios.md`](../casos-obligatorios.md) |
| 11 | Las 48 incidencias | [`incidencias-rc4.md`](incidencias-rc4.md) |
| 12 | Cobertura mundial | [`cobertura-mundial.md`](../cobertura-mundial.md), [`catalogo-mapas.md`](../catalogo-mapas.md), [lugares](../informe-live-places.md) y [turismo](../informe-turismo.md) |
| 13 | Proveedores, licencias y costes | [`proveedores.md`](../proveedores.md) y [`costes.md`](../costes.md) |
| 14 | Arquitectura híbrida | [`arquitectura-hibrida.md`](../arquitectura-hibrida.md) |
| 15 | Protocolo para teléfonos y tablets | [`protocolo-dispositivos.md`](../protocolo-dispositivos.md) |
| 16 | Protocolo de carretera | [`protocolo-carretera.md`](../protocolo-carretera.md) |
| 17 | Preparación para Google Play | [`google-play.md`](../google-play.md) |
| 18 | Lo que falta | [`limitaciones.md`](../limitaciones.md) y [`hoja-de-ruta.md`](../hoja-de-ruta.md) |
| 19 | Huellas | `SHA256SUMS.txt` |
| 20 | Cambios hechos en GitHub | [`cambios-github.md`](../cambios-github.md) |

También hay [manual de uso](../manual-usuario.md), [instalación](../instalacion.md), [camiones: normativa](../camiones-normativa.md) y
[técnica](../camiones-tecnico.md), [Live Places](../live-places.md), [Navigation API](../api-navegacion.md), [integraciones](../integraciones.md),
[otras plataformas](../plataformas.md), [modalidades](../freemium.md) y [privacidad](../privacidad.md). Lo de versiones anteriores está en [`historico/`](.).

## Qué APK instalar

- **Para usarla**, el oficial. Actualiza la que tengas y conserva los datos.
- **Para probarla sin tocar la que tienes**, el de evaluación.
- El AAB solo sirve para Google Play.

Comprobado en los tres: identificador, versión, permisos, firma y que el programa de dentro es el mismo con el que se han pasado las pruebas. Sus huellas, en `SHA256SUMS.txt` y en
[`pruebas.md`](pruebas-rc4.md#6-apk-y-app-bundle).

## Lo que necesita tu decisión

1. **Pruebas en aparatos y en carretera.** Sin ellas no es una versión estable.
2. **Fusionar en `main` y publicar.** No se ha hecho.
3. **Google Play:** registrarte como desarrollador, elegir quién guarda la clave de firma y abrir la cuenta (25 $, una vez).
4. **Servidores propios** de rutas, direcciones y datos antes de abrirla al público. Lo que cuestan, en [`costes.md`](../costes.md).
5. Borrar la rama de ensayo `prueba/datos-al-dia`.

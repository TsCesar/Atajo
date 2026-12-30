# Entregables de Atajo 2.0.0-RC5

Los dieciséis del encargo y dónde está cada uno. Los ficheros sueltos llevan su huella en `SHA256SUMS.txt`.

| N.º | Entregable | Dónde |
| ---: | --- | --- |
| 1 | APK oficial | `Atajo-2.0.0-RC5.apk`: `app.atajo`, `versionCode` 20005, con la firma de la 1.0. Se instala encima de la 1.0 y de cualquier candidata |
| 2 | APK de evaluación | `Atajo-2.0.0-RC5-eval.apk`: `app.atajo.eval`, «Atajo Eval», con otra clave. Se instala al lado y no comparte datos |
| 3 | AAB de evaluación | `Atajo-2.0.0-RC5-eval.aab`: el mismo programa, en el formato de Google Play. No se instala directamente ni se ha subido a ningún sitio |
| 4 | Código fuente | `Atajo-2.0.0-RC5-codigo.zip`, sin claves de firma, y la rama [`develop/v2.0-rc5`](https://github.com/TsCesar/Atajo/tree/develop/v2.0-rc5) |
| 5 | Documentación técnica | `Atajo-2.0.0-RC5-documentacion.zip` y la carpeta [`docs/`](.): [arquitectura](arquitectura.md), [decisiones](DECISIONES.md), [auditoría](auditoria-rc5.md), [compilación](compilacion.md), [seguridad](seguridad.md) |
| 6 | Dossier | `Atajo-2.0.0-RC5-dossier.pdf` |
| 7 | Las 33 incidencias y las 48 originales | [`incidencias-rc5.md`](incidencias-rc5.md) |
| 8 | RC3, RC4 y RC5 | [`comparativa-rc3-rc4-rc5.md`](comparativa-rc3-rc4-rc5.md) |
| 9 | Optimización | [`optimizacion-rc5.md`](optimizacion-rc5.md) |
| 10 | Pruebas y métricas | [`pruebas.md`](pruebas.md), [`casos-obligatorios.md`](casos-obligatorios.md) y los datos en bruto de [`rendimiento/rc5/`](rendimiento/rc5/) |
| 11 | Idiomas y cobertura mundial | [`idiomas.md`](idiomas.md) y [`cobertura-mundial.md`](cobertura-mundial.md) |
| 12 | Buscador multiproveedor | [`busqueda.md`](busqueda.md) y [`proveedores.md`](proveedores.md) |
| 13 | Protocolo de pruebas físicas | [`protocolo-rc5.md`](protocolo-rc5.md), con el [de aparatos](protocolo-dispositivos.md) y el [de carretera](protocolo-carretera.md) |
| 14 | Cambios en GitHub | [`cambios-github.md`](cambios-github.md) |
| 15 | Huellas | `SHA256SUMS.txt` |
| 16 | Limitaciones pendientes | [`limitaciones.md`](limitaciones.md) y la [hoja de ruta](hoja-de-ruta.md) |

También hay [manual de uso](manual-usuario.md), [instalación](instalacion.md), [datos que se actualizan solos](live-places.md), [turismo](informe-turismo.md), [camiones](camiones-tecnico.md),
[costes](costes.md), [Google Play](google-play.md), [otras plataformas](plataformas.md) y [privacidad](privacidad.md). Lo de versiones anteriores está en [`historico/`](historico).

## Qué APK instalar

- **Para usarla**, el oficial. Actualiza la que tengas y conserva los datos.
- **Para probarla sin tocar la que tienes**, el de evaluación.
- El AAB solo sirve para Google Play.

## Lo que necesita tu decisión

1. **Probarla en un aparato**, con el [protocolo](protocolo-rc5.md). Sin eso no es una versión estable. Lo que más falta hace es una hora de GPS sin internet.
2. **Que alguien revise las traducciones.** Hay ocho idiomas y una variante sin revisar.
3. **Fusionar en `main` y publicar.** No se ha hecho.
4. Borrar la rama de ensayo `prueba/datos-al-dia`.
5. Lo que sigue pendiente de la RC4: cuenta de Google Play, quién guarda la clave de firma y servidores propios antes de abrirla al público ([hoja de ruta](hoja-de-ruta.md)).

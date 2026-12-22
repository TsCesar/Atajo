# Seguridad y privacidad

Revisión de la 2.0 (22 de diciembre de 2026): qué se ha mirado, qué se ha corregido y qué queda. Es una revisión del código y de la configuración hecha durante el desarrollo, **no una auditoría externa ni una prueba de intrusión**.

## Resumen

| Área | Estado |
| --- | --- |
| Permisos de Android | Justificados uno a uno; sin ubicación en segundo plano ni almacenamiento |
| WebView y puente Java/JS | Solo origen propio, sin acceso a archivos, política de contenido estricta |
| Comunicaciones | Solo HTTPS; agente de usuario identificable |
| Enlaces que llegan de fuera | Validados (`atajo://`, `geo:`, texto compartido) |
| Datos guardados | Solo en el teléfono, sin copia en la nube, borrables y exportables |
| Servidor de avisos | Endurecido en la 2.0; sigue sin moderación ni HTTPS propio |
| Claves y secretos | Ninguno en Git ni en el APK |
| Dependencias | `npm audit --omit=dev`: 0 vulnerabilidades |

## Hallazgos y correcciones

| # | Hallazgo | Riesgo | Corrección en la 2.0 |
| --- | --- | --- | --- |
| S1 | Los avisos de un servidor de avisos se usaban sin validar (tipo, coordenadas, número) | Medio: un servidor malicioso podía meter datos raros en el mapa | `validRows`: identificador, tipo conocido, coordenadas y fecha válidas, máximo 500 (prueba unitaria) |
| S2 | El límite de velocidad de un aviso se escribía tal cual en el SVG de la señal | Bajo (el dato era numérico por tipo, pero sin comprobar) | Solo un entero de 1 a 999 llega al dibujo |
| S3 | Los enlaces `atajo://` llegaban sin interpretar | — (nuevo) | Análisis estricto con motivo de rechazo; confirmación antes de cambiar una ruta en curso (pruebas unitarias) |
| S4 | El servidor de avisos solo limitaba por la clave que genera el propio móvil, fácil de cambiar | Medio | Límite también por IP (resumida con huella, solo en memoria), tope de avisos vivos, límite de votos, coordenadas con 4 decimales (≈ 10 m), cabeceras de seguridad, archivo dañado sin caída (pruebas) |
| S5 | Agente de usuario sin forma de contacto | Bajo (incumplía políticas de Nominatim, FOSSGIS y Wikimedia) | `Atajo/<versión> (+https://github.com/TsCesar/Atajo; app.atajo)` |
| S6 | «Qué hay aquí» consultaba primero Nominatim, que limita a 1 petición/s para toda la app | Bajo (bloqueo del servicio a escala) | Photon primero; Nominatim de respaldo con 1,1 s mínimo entre peticiones por teléfono |
| S7 | Ninguna forma de borrar o exportar los datos propios desde la app | Privacidad | Pantalla **Privacidad y datos** |
| S8 | Precios de combustible sin la fecha de actualización que piden las condiciones del Ministerio | Cumplimiento | Fecha en la ficha |

## Android

- **Permisos**: Internet y estado de la red; ubicación aproximada y precisa (en primer plano); servicio en primer plano de tipo ubicación (navegación con la pantalla apagada); notificaciones; bloqueo de suspensión y vibración. No pide ubicación en segundo plano, contactos, almacenamiento ni micrófono permanente (el dictado usa el reconocedor del sistema).
- **Componentes exportados**: solo la actividad principal (lanzador y enlaces). El servicio de navegación no se exporta.
- **Copia de seguridad**: `allowBackup="false"`: el historial de ubicaciones no acaba en copias en la nube.
- **Tráfico en claro**: desactivado (`usesCleartextTraffic="false"`), y `Http.java` rechaza todo lo que no sea `https://`.
- **Archivos**: el selector del sistema (Storage Access Framework); sin permisos de almacenamiento.

## WebView y puente

- La página se sirve desde `https://appassets.androidplatform.net/` desde los recursos del APK; cualquier otra dirección se abre fuera de la app.
- Acceso a archivos y a proveedores de contenido desactivado.
- Política de contenido: `default-src 'none'; script-src 'self' blob:` (sin scripts en línea ni de terceros, sin marcos).
- `innerHTML` solo con SVG generado por la propia app a partir de datos tipados y saneados.
- **Riesgo residual**: el puente `AtajoNative` está disponible para todo el código de la página. Si alguna vez hubiera una inyección de código, podría hacer peticiones HTTPS o leer los datos locales del usuario. La política de contenido y la ausencia de HTML de terceros lo hacen improbable. Mejora posible: `WebViewCompat.addWebMessageListener` con lista de orígenes (requiere AndroidX).

## Datos del usuario

- Ajustes, sitios, historial, lo aprendido y el uso por servicio se guardan **solo en el teléfono**. Sin cuentas, sin analítica, sin servidor obligatorio.
- **Privacidad y datos** permite: activar o desactivar el aprendizaje de la hora de llegada (desactivado por defecto) y de las paradas; borrar lo aprendido; borrar el historial; borrar favoritos, casa y trabajo; borrar el coche aparcado; exportar todo a un archivo (sin la clave de TomTom); importar favoritos (validando cada sitio); restablecer la app.
- Cada servicio externo solo recibe lo necesario para responder ([`proveedores.md`](proveedores.md)).

## Claves y firma

- Las claves de firma (`*.keystore`, `*.p12`, `keystore.properties`, `eval.properties`) están en `.gitignore`; se ha comprobado que ninguna está en el repositorio.
- El APK no contiene claves de servicios: TomTom usa la clave que el usuario introduce.
- El APK de evaluación usa una clave de pruebas distinta de la oficial.

## Pendiente

- Auditoría externa y prueba de intrusión antes de publicar en una tienda.
- Servidor de avisos: moderación (retirar avisos falsos a mano), autenticación de administración, HTTPS propio o guía de despliegue con proxy probada, y política de privacidad del servidor.
- Limitar el puente HTTP a una lista de dominios conocidos (más el servidor de avisos configurado).
- Revisar con un profesional los textos legales (privacidad, condiciones) antes de cualquier distribución pública.

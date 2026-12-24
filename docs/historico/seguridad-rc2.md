# Seguridad y privacidad

Revisión de la 2.0 (22 de diciembre de 2026): qué se ha mirado, qué se ha corregido y qué queda. Es una revisión del código y de la configuración hecha durante el desarrollo, **no una auditoría externa ni una prueba de intrusión**.

## RC2 (23/12/2026)

Revisión de lo nuevo:

- **Sin claves ni secretos nuevos en el APK**. Los flujos de Actions solo usan el `GITHUB_TOKEN` del propio
  repositorio, con permiso de escritura de contenidos para la rama de datos y la Release preliminar; no
  hay otros secretos.
- **Datos que llegan de fuera**: el índice abierto (celdas JSON) y el catálogo de regiones se validan
  antes de usarse (forma de cada fila, identificadores con patrón cerrado, coordenadas numéricas,
  SHA-256 y tamaño de cada fichero de región antes de instalarlo, en la parte nativa). Un fichero dañado
  o malicioso no ejecuta código: solo puede dar resultados que se ignoran.
- **Enlaces de otras apps**: `avoid` solo admite valores conocidos; una coincidencia parcial no inicia la
  navegación sin que la persona elija. Corregido en la RC2: `avoid=constructor` (o `toString`,
  `__proto__`) se aceptaba porque los diccionarios se consultaban con `DICC[x]`, que devuelve propiedades
  heredadas de `Object`. Ahora todos los diccionarios que reciben texto de fuera (enlaces, lo que se
  escribe, datos de la DGT, CartoCiudad y el índice abierto) se consultan solo por claves propias
  (`web/src/util/own.ts`), con pruebas. El mismo fallo dejaba sin resultados celdas enteras del índice
  abierto cuando un lugar tenía «constructor» en el nombre.
- **Voz**: solo se escucha tras un toque; el texto dictado no se guarda ni se envía a ningún servidor de
  Atajo (lo procesa el reconocimiento del sistema). «Cancela la ruta» pregunta y solo termina con un «sí»
  dicho en los 20 s siguientes; cualquier otra respuesta, o el dictado de otra pantalla, no cuenta.
- **Privacidad de la búsqueda**: las consultas van a los mismos servicios públicos que en la RC1 más
  raw.githubusercontent.com (celdas del índice: se pide la zona, no lo escrito). Overpass recibe una
  palabra y una posición aproximada solo en la búsqueda a fondo.
- **Flujos de GitHub**: las entradas de los flujos manuales se validan con patrones (sin inyección en
  órdenes del sistema); las descargas de Planetiler se comprueban por SHA-256; nada se publica en `main`.
- **Licencias**: Overture (CDLA-Permissive-2.0 y Apache-2.0: se publican los textos junto a los datos),
  OpenStreetMap y derivados (ODbL), OpenMapTiles (CC BY 4.0), pmtiles (BSD-3-Clause).
- `npm audit --omit=dev`: 0 vulnerabilidades (23/12/2026).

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

## Novedades de la RC1 revisadas

| Superficie | Qué se ha comprobado | Riesgo residual |
| --- | --- | --- |
| Descargas de regiones (`Downloads.java`) | Solo `https://`; nombres de fichero con lista blanca (`[a-z0-9._-]`), sin rutas; tamaño declarado ≤ 8 GiB; SHA-256 obligatorio antes de instalar; instalación atómica (carpeta temporal y renombrado); trabajos guardados se validan al cargar | La lista de servidores no está cerrada: una inyección en la página podría descargar ficheros HTTPS grandes al almacenamiento privado de la app (no ejecutables). Mejora: limitar a los dominios del catálogo |
| Servir regiones a la página (`Regions.java`) | Ruta `/regiones/<id>/<fichero>` con identificador y nombre validados por expresión regular; nada fuera de `files/regiones`; cabecera Range validada (416 si no cuadra) | — |
| Servicio de descargas en primer plano | Tipo `dataSync` con su permiso; se detiene solo al acabar o con `onTimeout` (Android 15) | Android puede limitar el tiempo de `dataSync` en segundo plano |
| GPX (importar) | Límite de 8 MB (también en Java), 200 puntos y 100.000 de track; coordenadas imposibles descartadas; lectura con expresiones sin retroceso catastrófico; nombres recortados y tratados como texto | — |
| GPX (exportar) | Nombres escapados en XML; se guarda donde elige el usuario (selector del sistema) | — |
| Ajustes remotos (`flags.json`) | Formato versionado; solo `on` y `rollout` de funciones conocidas; nunca el plan; se aplican en el arranque siguiente; sin red, lo último válido | Quien controle la rama `develop/v2.0` del repositorio puede apagar funciones (no activar cobros ni leer datos) |
| Facturación | `NoBilling`: sin biblioteca de Google, sin permiso BILLING, sin precios | — |
| Respuesta de palabra a las paradas | Solo se atiende si se pidió para esa tarjeta; respuestas ambiguas no hacen nada | — |
| Historial de viajes (Smart ETA) | Solo fecha, km y minutos; ni lugares ni recorridos; se borra uno a uno o todo; exportable | — |
| Guía de Explore sin conexión | Textos públicos de Wikipedia y OSM, sin fotos, 80 sitios como mucho | — |

## Datos del usuario

- Ajustes, sitios, historial, lo aprendido y el uso por servicio se guardan **solo en el teléfono**. Sin cuentas, sin analítica, sin servidor obligatorio.
- **Privacidad y datos** permite: activar o desactivar el aprendizaje de la hora de llegada (desactivado por defecto) y de las paradas; borrar lo aprendido; borrar el historial; borrar favoritos, casa y trabajo; borrar el coche aparcado; exportar todo a un archivo (sin la clave de TomTom); importar favoritos (validando cada sitio); restablecer la app.
- Cada servicio externo solo recibe lo necesario para responder ([`proveedores.md`](../proveedores.md)).

## Claves y firma

- Las claves de firma (`*.keystore`, `*.p12`, `keystore.properties`, `eval.properties`) están en `.gitignore`; se ha comprobado que ninguna está en el repositorio.
- El APK no contiene claves de servicios: TomTom usa la clave que el usuario introduce.
- El APK de evaluación usa una clave de pruebas distinta de la oficial.

## Pendiente

- Auditoría externa y prueba de intrusión antes de publicar en una tienda.
- Servidor de avisos: moderación (retirar avisos falsos a mano), autenticación de administración, HTTPS propio o guía de despliegue con proxy probada, y política de privacidad del servidor.
- Limitar el puente HTTP y las descargas de regiones a una lista de dominios conocidos (más el servidor de avisos configurado).
- Revisar con un profesional los textos legales (privacidad, condiciones) antes de cualquier distribución pública.

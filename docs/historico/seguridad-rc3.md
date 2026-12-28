# Seguridad y privacidad

Revisión de la RC3 (24 de diciembre de 2026) sobre el código, el APK y los flujos de datos. Es una revisión hecha durante el
desarrollo: **no es una auditoría externa ni una prueba de intrusión**. La de versiones anteriores está en
[`historico/seguridad-rc2.md`](historico/seguridad-rc2.md).

## Resumen

| Área | Estado |
| --- | --- |
| Claves y secretos | Ninguno en el repositorio, su historia o el APK (buscados por nombre de fichero y por patrones) |
| Permisos de Android | Los mismos que en la RC2: red, ubicación con la app en uso, servicio en primer plano, notificaciones, vibración. Ni micrófono, ni almacenamiento, ni contactos, ni ubicación en segundo plano |
| Comunicaciones | Solo `https`; el tráfico en claro está desactivado en el sistema y en el código |
| Página y puente | Origen propio, sin acceso a ficheros, política de contenido sin scripts de terceros |
| Descargas | **Nuevo: solo de los servidores donde publica Atajo**, con SHA-256 y tamaño comprobados antes de instalar |
| Datos del usuario | Solo en el teléfono, exportables y borrables por partes |
| Dependencias | `npm audit`: 0 vulnerabilidades conocidas el 24/12/2026 |
| Cobros | No hay ni biblioteca, ni permiso, ni producto activo |

## Lo nuevo de la RC3, revisado

| Superficie | Qué se ha comprobado | Riesgo que queda |
| --- | --- | --- |
| Paquetes de lugares (`.atl`) | El puntero lleva tamaño y SHA-256; cada trozo es un gzip con su CRC. Los datos se tratan como texto: nunca se insertan como HTML. Un nombre o una etiqueta raros no ejecutan nada | Quien controle el repositorio controla los datos |
| Mapas por zonas (`.atz`) y redes | Partes de un fichero con posición, tamaño y huella propios; la parte nativa rechaza nombres con rutas y tamaños imposibles | — |
| Descargas (`Downloads.java`) | La dirección tiene que ser `https` de GitHub, sin usuario ni puerto. Era lo pendiente desde la RC1. Con pruebas de nombres parecidos (`github.com.otro.example`) | GitHub decide a dónde redirige |
| Comprobar un sitio en su web | Solo cuando la persona lo pide. Se lee el bloque de datos para buscadores (JSON), no se ejecuta la página; 3 MB y 9 segundos como máximo | La web del negocio ve la dirección IP del teléfono, como en cualquier visita |
| Avisos sobre sitios | Se quedan en el teléfono. Con servidor propio, van a una cola que solo decide quien modera; con límite por teléfono y por dirección | Hace falta alguien que modere |
| Moderación (`server/lugares.mjs`) | Clave de administración de 20 caracteres como mínimo, comparada en tiempo constante; sin clave configurada, nadie modera. Se guarda una huella de la instalación, no quién es | Falta HTTPS propio y copias de seguridad en una instalación real |
| Correcciones que entran en los datos | Solo las aprobadas, si el sitio se identifica sin dudas y ninguna fuente posterior lo contradice | — |
| Vehículo y paradas desde otra app | Medidas con límites; una combinación imposible se rechaza; una ruta con tramos no aptos no arranca sola | — |
| Botón de voz del manos libres | Cualquier app puede pedir que se abra el dictado: se ve en pantalla y no hace nada hasta que se habla | — |
| Contestar sin tocar | Apagado de inicio. Solo escucha la respuesta a una parada propuesta, con la app delante. El sonido lo procesa el dictado del teléfono; Atajo recibe el texto y no lo guarda | Depende del proveedor de dictado del teléfono |
| Copia de seguridad importada | Cada dato se valida; un enlace que no es web o unas coordenadas imposibles no entran | — |
| Viajes compartidos | Se comparten como texto y solo cuando se pulsa. Sin enlaces a servidores | — |
| Flujos de GitHub | Solo usan la clave temporal del propio repositorio. Los países y fechas se validan con patrones cerrados. Nada escribe en `main` | Las acciones de terceros se fijan por versión, no por huella: mejora pendiente |

## Qué sale del teléfono

| Al… | Se envía | A quién |
| --- | --- | --- |
| Mover el mapa o buscar por tipo | Qué zona se mira (trozo de mapa o de lugares), no lo que se busca | Alojamiento de mapas y de datos |
| Buscar una dirección o un nombre | El texto y la zona aproximada | Buscadores públicos de direcciones |
| Calcular una ruta en línea | Salida, paradas, destino y, con vehículo grande, sus medidas | Servidor público de rutas |
| Abrir una ficha | El identificador público del sitio | OpenStreetMap |
| Ver una foto o el tiempo | El nombre de la foto; la zona | Wikimedia Commons; Open-Meteo |
| Navegar sin conexión | Nada | — |

No hay cuentas, analítica, anuncios ni identificador de usuario. El detalle por servicio está en
[`proveedores.md`](proveedores.md).

## Datos en el teléfono

«Privacidad» enseña cuánto hay de cada cosa y permite borrarlo por separado: favoritos, casa y trabajo, historial, lo aprendido
de llegadas y de paradas, vehículos y jornada, viajes, visitados y colecciones, guías, correcciones y lo leído de los mapas. La
copia de seguridad se guarda donde elige la persona y no incluye la clave de tráfico. El aprendizaje de la hora de llegada está
apagado hasta que se activa. Android no copia estos datos a la nube (`allowBackup="false"`).

## Firma

La versión oficial va firmada con la clave de la 1.0 y la de evaluación, con otra y con otro identificador, para que no se
puedan confundir ni sustituir. Las claves están fuera de Git; perder la oficial impediría publicar actualizaciones: conviene una
copia en otro sitio.

## Pendiente antes de una versión pública

1. Auditoría externa y prueba de intrusión.
2. Textos legales (privacidad, condiciones) revisados por un profesional.
3. Fijar las acciones de GitHub por huella.
4. Para el servidor opcional: despliegue con HTTPS, copias, y persona responsable de moderar.
5. Limitar también las peticiones normales de la página a una lista de servidores. Hoy admite cualquiera con `https` porque
   puede consultar la web de un negocio y un servidor de avisos propio.

# Seguridad y privacidad

Revisión de la RC4 (28 de diciembre de 2026) sobre el código, el APK y los flujos de datos. Es una revisión hecha durante el
desarrollo: **no es una auditoría externa ni una prueba de intrusión**. Las de versiones anteriores están en
[`historico/seguridad-rc3.md`](historico/seguridad-rc3.md) y [`historico/seguridad-rc2.md`](historico/seguridad-rc2.md). El borrador de la
política de privacidad, en [`privacidad.md`](privacidad.md).

## Resumen

| Área | Estado |
| --- | --- |
| Claves y secretos | Ninguno en el repositorio, su historia o el APK (buscados por nombre de fichero y por patrones) |
| Permisos de Android | Los mismos que en la RC3: red, ubicación con la app en uso, servicio en primer plano, notificaciones, vibración. Ni micrófono, ni almacenamiento, ni contactos, ni ubicación en segundo plano |
| Comunicaciones | Solo `https`; el tráfico en claro está desactivado en el sistema y en el código |
| Página y puente | Origen propio, sin acceso a ficheros, política de contenido sin scripts de terceros |
| Descargas | Solo de los servidores donde publica Atajo, fijados al compilar, con SHA-256 y tamaño comprobados antes de instalar. **Nada de lo que se descarga se ejecuta** |
| Datos del usuario | Solo en el teléfono, exportables y borrables por partes |
| Dependencias | `npm audit`: 0 vulnerabilidades conocidas el 28/12/2026. Ninguna dependencia nueva |
| Cobros | No hay ni biblioteca, ni permiso, ni producto activo |

## Lo nuevo de la RC4, revisado

| Superficie | Qué se ha comprobado | Riesgo que queda |
| --- | --- | --- |
| Fichero en `main` (`datos-al-dia.yml`) | Solo llama a los flujos de la rama `datos/estable`. Permisos mínimos: escribe en las Releases de datos y en nada más. No toca el código, no publica versiones y no usa claves | Quien pueda escribir en `datos/estable` decide qué datos se publican |
| Servidores de datos (`ATAJO_DATOS`) | Se fijan al compilar. La parte nativa rechaza otra dirección, un usuario o un puerto en ella y nombres parecidos. Con prueba | El servidor elegido ve la dirección IP y qué zona se pide |
| Actualizar por trozos (`Deltas.java`) | El índice solo sirve para ahorrar: el fichero montado se comprueba entero con su SHA-256. Un índice que miente se descubre, y se baja completo. Con prueba | — |
| Índice mundial de palabras y buscador en otro hilo | Datos con su huella; se leen como texto. El hilo sale de un fichero del paquete firmado | — |
| Sitios recuperados de otras fuentes | Tres fuentes fijas por `https`. Lo que contestan se valida y se guarda como texto, con su origen y licencia | La fuente ve lo que se busca, solo cuando no hay nada en los datos propios |
| Zonas de bajas emisiones | Contornos y normas con formato cerrado; una norma que no se entiende sale como «consulta la norma» | — |
| Vuelta atrás de Android 16 y servicios | Un servicio que se para antes de arrancar ya no cierra la aplicación. Con prueba | — |
| Emuladores | La clave se crea en la máquina y se pierde con ella. El APK depurable no se publica ni se entrega | — |
| Flujos de GitHub | Los países y fechas se validan con patrones cerrados. Los registros con fallos se enseñan sin claves | Las acciones de terceros se fijan por versión, no por huella: mejora pendiente |

## Qué sale del teléfono

| Al… | Se envía | A quién |
| --- | --- | --- |
| Mover el mapa o buscar por tipo | Qué zona se mira (trozo de mapa o de lugares), no lo que se busca | Alojamiento de mapas y de datos |
| Buscar una dirección o un nombre | El texto y la zona aproximada | Buscadores públicos de direcciones y, si no aparece en ningún sitio, Wikipedia o el registro oficial de Francia o del Reino Unido |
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

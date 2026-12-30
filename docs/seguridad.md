# Seguridad y privacidad

Revisión de la RC5 (30 de diciembre de 2026) sobre el código, el APK y los flujos de datos. Es una revisión hecha durante el
desarrollo: **no es una auditoría externa ni una prueba de intrusión**. Las de versiones anteriores están en
[`historico/seguridad-rc4.md`](historico/seguridad-rc4.md), [`historico/seguridad-rc3.md`](historico/seguridad-rc3.md) y [`historico/seguridad-rc2.md`](historico/seguridad-rc2.md). El borrador de la
política de privacidad, en [`privacidad.md`](privacidad.md).

## Resumen

| Área | Estado |
| --- | --- |
| Claves y secretos | Ninguno en el repositorio, su historia o el APK (buscados por nombre de fichero y por patrones) |
| Permisos de Android | Los mismos que en la RC3 y la RC4: red, ubicación con la app en uso, servicio en primer plano, notificaciones, vibración. Ni micrófono, ni almacenamiento, ni contactos, ni ubicación en segundo plano |
| Comunicaciones | Solo `https`; el tráfico en claro está desactivado en el sistema y en el código |
| Página y puente | Origen propio, sin acceso a ficheros, política de contenido sin scripts de terceros |
| Descargas | Solo de los servidores donde publica Atajo, fijados al compilar, con SHA-256 y tamaño comprobados antes de instalar. **Nada de lo que se descarga se ejecuta** |
| Datos del usuario | Solo en el teléfono, exportables y borrables por partes |
| Dependencias | `npm audit`: 0 vulnerabilidades conocidas el 30/12/2026. Una dependencia nueva, solo para compilar: `rtlcss`, que da la vuelta a la hoja de estilos. No va dentro del APK |
| Cobros | No hay ni biblioteca, ni permiso, ni producto activo |

## Lo nuevo de la RC5, revisado

| Superficie | Qué se ha comprobado | Riesgo que queda |
| --- | --- | --- |
| Trozos de lo descargado por la dirección (`?trozo=`) | Solo números, con tope de tamaño. El identificador y el nombre del fichero se validan antes, como hasta ahora: no se puede salir de la carpeta de regiones | — |
| Textos en un fichero por idioma | Van dentro del paquete firmado. Los mensajes se insertan como texto y no como HTML | — |
| Hilo de las cuentas sin conexión | Sale de un fichero del paquete. La política de contenido no ha cambiado | — |
| Registro de la señal (`senal`) | Horas, esperas, precisión y satélites; ninguna coordenada. No sale del teléfono si no se copia, caduca a las dos semanas y se borra con un botón. Con prueba | Dice a qué horas se ha usado la aplicación |
| Ruta y pantalla a medias (`viaje`, `ruta-en-curso`) | Solo en el teléfono. Se borran al terminar la ruta | — |
| Registros nuevos de España | Se guarda el rótulo del local. Se descartan los que se llaman como su titular y las consultas de una sola persona | Un nombre comercial puede ser un nombre propio |
| `datos/estable` rehace también mapas y redes | Permisos: `contents: write` en los trabajos que suben ficheros y ninguno en los demás. El borrado de ficheros viejos solo lo hace la tarea oficial, con diez días de margen y nunca de algo que esté anunciado | Quien pueda escribir en esa rama decide qué datos se publican |
| Ventana libre y de derecha a izquierda | Cambios de aspecto en el manifiesto. Ningún componente nuevo abierto a otras aplicaciones | — |
| Capturas y sondas en GitHub | Emuladores sin cuenta y con una clave que se crea y se pierde allí | — |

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

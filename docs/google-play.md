# Preparación para Google Play

Estado a 30/12/2026, con la RC5. **No se ha publicado nada, no se ha creado ninguna cuenta y no se han tocado las claves de firma.** Este documento
dice qué está listo en la aplicación, qué falta y quién tiene que hacerlo. Los requisitos se han consultado ese día en las páginas de
Google que se enlazan; cambian a menudo y hay que volver a mirarlos antes de enviar nada.

## 1. Resumen

| Requisito | Estado | Quién |
| --- | --- | --- |
| [Nivel de API 36](https://developer.android.com/google/play/requirements/target-sdk), obligatorio para apps nuevas y actualizaciones desde el 31/08/2026 | **Hecho**: `targetSdk 36`, con la vuelta atrás de Android 16 y los márgenes de sistema | — |
| Android App Bundle | **Hecho**: `AAB=1 bash android/build.sh`; pasa la validación de `bundletool` | — |
| Código y datos separados | **Hecho** (apartado 2) | — |
| Permisos justificados | **Hecho** (apartado 3). La RC5 no pide ninguno nuevo | — |
| Varios idiomas | **Hecho** en la aplicación: nueve, y se eligen también en los ajustes de Android 13. Sin revisar por personas que los hablen ([inventario](idiomas.md)). Falta la ficha de la tienda en cada uno | Alguien que hable cada idioma |
| Declaración de servicios en primer plano, con un vídeo de cada uno | Textos preparados (apartado 4). Faltan los vídeos | Una persona con un teléfono |
| [Declaración de ubicación precisa](https://support.google.com/googleplay/android-developer/answer/17033915?hl=en), exigible desde el 27/01/2027 | Texto preparado (apartado 5) | Quien tenga la cuenta |
| Formulario de seguridad de los datos | Respuestas propuestas (apartado 6) | Quien tenga la cuenta, tras revisión legal |
| Política de privacidad en una dirección pública | [Borrador](privacidad.md) | Revisión legal y una página donde ponerla |
| Cuenta de desarrollador verificada | No hay | El propietario: pide identidad y un pago único |
| [Prueba cerrada con 12 personas durante 14 días seguidos](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), si la cuenta es personal y posterior al 13/11/2023 | Pendiente | El propietario |
| Clave de firma en Play | Decisión pendiente (apartado 7) | El propietario: **no tiene vuelta atrás** |
| Servidores con capacidad para el público | **No están** (apartado 8). Es lo que más condiciona la fecha | Decisión de presupuesto |

## 2. Código y datos

- Todo lo que se ejecuta va dentro del paquete firmado: la página, el buscador (`buscador.js`) y las cuentas sin conexión (`sin-red.js`) en segundo plano, los textos de cada idioma y el Java. La política de
  la página (`Content-Security-Policy`) solo deja ejecutar lo propio.
- Lo que se descarga son datos: mapas (`.pmtiles`), grafos de carreteras (`routing.bin`), índices de búsqueda, lugares (`.atl`) y
  calendarios (`.json`). Se leen con programas que ya están en el paquete y se comprueban con su huella SHA-256. **Ningún código llega por
  el sistema de descargas.**
- Cada fichero lleva en su catálogo versión, tamaño y huella. Los catálogos llevan número de formato: si uno es más nuevo que la app, se
  avisa de que hay que actualizarla en vez de leerlo mal.
- **Capa de distribución** (`web/src/api/origin.ts`): es la única pieza que sabe en qué servicio están los datos. Compilando con
  `ATAJO_DATOS="https://datos.ejemplo.es/, https://…"` se usan otros servidores, por orden, sin volver a generar nada; la parte nativa
  recibe la misma lista y rechaza cualquier otra dirección.

## 3. Permisos

| Permiso | Para qué | Cuándo se pide |
| --- | --- | --- |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | Situarte y guiarte giro a giro | Al pulsar «Permitir ubicación» |
| `ACCESS_LOCATION_EXTRA_COMMANDS` | Pedir al receptor hora y órbitas de satélites cuando tarda | No se pide: es normal |
| `FOREGROUND_SERVICE_LOCATION` | Seguir guiando con la pantalla apagada u otra app delante | No se pide; hay aviso permanente |
| `FOREGROUND_SERVICE_DATA_SYNC` | Acabar una descarga de mapas que ha empezado la persona | No se pide; hay aviso con el progreso |
| `POST_NOTIFICATIONS`, `POST_PROMOTED_NOTIFICATIONS` | Próxima maniobra, progreso de la descarga y aviso si Android corta la ruta | Al empezar la primera ruta |
| `WAKE_LOCK` | Que el procesador no se duerma en ruta | No se pide |
| `VIBRATE`, `INTERNET`, `ACCESS_NETWORK_STATE` | Avisos, mapas y saber si hay wifi | No se piden |

**No usa** ubicación en segundo plano, micrófono (el dictado lo hace el teléfono), almacenamiento, contactos, teléfono (abre el marcador),
cámara, paquetes instalados ni alarmas exactas. Las aplicaciones con las que habla están en `<queries>`, por tipo y sin nombres.

## 4. Servicios en primer plano: textos para la declaración

Google pide [un vídeo por cada función](https://support.google.com/googleplay/android-developer/answer/13392821?hl=en) en el que se vea a
la persona ponerla en marcha.

**`location` · Navegación.** «La persona elige un destino y pulsa Iniciar. Atajo le va diciendo las maniobras por voz aunque apague la
pantalla o abra otra aplicación. El servicio empieza con la aplicación a la vista, enseña un aviso permanente con la próxima maniobra y un
botón Terminar, y se para al llegar, al pulsar Terminar o al cerrar la aplicación desde recientes. Sin él, el teléfono dejaría de recibir
la posición y la guía se cortaría en marcha.»

*Vídeo: buscar un sitio, Cómo llegar, Iniciar, apagar la pantalla, oír la maniobra, encenderla, pulsar Terminar en el aviso.*

**`dataSync` · Descarga de mapas.** «La persona elige un país o una zona y pulsa Descargar. Los mapas ocupan de decenas de megas a varios
gigas y tardan minutos. El servicio enseña un aviso con el progreso y se para al acabar, al pausar o al cancelar. Nunca empieza solo.»

Lo que la aplicación pone al día por su cuenta (los lugares ya descargados, con wifi) no usa este servicio: se baja mientras está abierta y, si se
sale, sigue la próxima vez.

*Vídeo: Ajustes, Mapas sin conexión, elegir una zona, Descargar, salir de la app, ver el aviso avanzar, volver y pausar.*

Android 15 limita este tipo de servicio a seis horas al día en segundo plano: si se agota, la descarga se para y sigue después por donde iba.

## 5. Ubicación precisa

Desde el 27/01/2027 [toda aplicación que la pida tiene que declarar para qué](https://support.google.com/googleplay/android-developer/answer/17033915?hl=en).
La navegación giro a giro está entre los usos admitidos.

> Atajo es un navegador GPS. Usa la ubicación precisa mientras la aplicación está en uso o hay una ruta en marcha, para situar a la
> persona en la calle correcta, decirle cada maniobra a tiempo y volver a calcular si se desvía. Con la ubicación aproximada funciona la
> búsqueda y el mapa, pero no la guía: la aplicación lo explica y deja seguir así. No pide ubicación en segundo plano, no la usa para
> publicidad ni analítica y no la vende.

Al pasar a `targetSdk 37` (Android 17) habrá que revisar si algún uso puntual tiene que hacerse con el nuevo botón de ubicación del sistema.

## 6. Seguridad de los datos: respuestas propuestas

El formulario cuenta como «recogido» todo lo que sale del teléfono, aunque nadie lo guarde. Propuesta para revisar con asesoría legal:

| Dato | ¿Sale del teléfono? | Para qué | ¿Se comparte? | ¿Obligatorio? |
| --- | --- | --- | --- | --- |
| Ubicación precisa | Sí: al calcular una ruta en línea se envía la salida | Funcionamiento | Sí, con el servidor de rutas, por acción de la persona | No: hay rutas sin conexión |
| Ubicación aproximada | Sí: la zona del mapa que se mira y la que acompaña a una búsqueda | Funcionamiento | Con los servidores de mapas y búsqueda | No |
| Búsquedas dentro de la app | Sí: el texto, si no se encuentra en los datos publicados | Funcionamiento | Con los buscadores de direcciones | No |
| Identificadores, contactos, fotos, mensajes, salud, pagos, diagnóstico | **No** | — | — | — |

- Cifrado en tránsito: **sí**, todo por `https` (el tráfico en claro está prohibido en el sistema y en el código).
- Borrado: no hay cuentas ni datos en servidores del proyecto; lo del teléfono se borra en **Ajustes › Privacidad**.
- Publicidad y analítica: **no hay**.
- Los servidores públicos que se consultan ven la dirección IP, como cualquier página web. Lo que hagan con ella depende de sus
  condiciones ([`proveedores.md`](proveedores.md)); es la razón principal para pasar a servidores propios antes de publicar.

Clasificación por edades: sin contenido sensible. Categoría: Mapas y navegación. Público: general, no dirigida a niños.

## 7. Firma y continuidad con la versión 1.0

La clave actual sirve para Play: RSA de 2048 bits y válida hasta 2059. Hay dos caminos y **la elección no se puede deshacer**:

| Opción | Qué pasa con quien instaló el APK de GitHub | Riesgo |
| --- | --- | --- |
| **A. Subir la clave actual a Play App Signing** (recomendada) | Sigue recibiendo actualizaciones, vengan de Play o de GitHub: es la misma firma | Google custodia una copia. Conviene además una clave de subida distinta |
| B. Que Google cree una clave nueva | Tiene que desinstalar y volver a instalar, perdiendo favoritos si no hace antes la copia de seguridad | Dos aplicaciones distintas con el mismo nombre |

El identificador `app.atajo` y el orden de `versionCode` (hoy, 20004) se mantienen en los dos casos. La versión de evaluación
(`app.atajo.eval`) no debe subirse.

**Verificación de desarrolladores.** Android exige que cada aplicación esté registrada por alguien con la identidad comprobada para poder
instalarse en teléfonos certificados: desde el 30/09/2026 en Brasil, Indonesia, Singapur y Tailandia, y
[en el resto del mundo a partir de 2027](https://developer.android.com/developer-verification/guides). **Afecta también al APK que se baja
de GitHub.** Mientras no se registre, hará falta el procedimiento avanzado de instalación. Conviene registrar pronto el nombre `app.atajo`
con su clave: es una gestión del propietario.

**Lo que cuesta.** La cuenta de Play Console son [25 $, una sola vez](https://support.google.com/googleplay/android-developer/answer/6112435), y sirve
también para registrar la aplicación que se reparte fuera de la tienda. Para eso solo, sin publicar en Google Play, hay un registro aparte:
[gratis hasta 50 aparatos y 25 $ sin límite](https://support.google.com/android-developer-console/answer/16604405). **No se ha abierto ninguna
cuenta ni se ha pagado nada.**

## 8. Lo que falta para abrirla al público

1. **Servidores.** Hoy las rutas, los nombres y el mapa en línea salen de servidores públicos pensados para uso moderado, y los datos, de
   las Releases de GitHub, que no son una red de distribución. Con unos cientos de personas a la vez se saturarían o nos cortarían. Los
   mapas y los lugares descargados no dependen de ellos. Presupuestos en [`costes.md`](costes.md).
2. **Tiempo atmosférico.** Open-Meteo es gratis solo sin fines comerciales: con cobros o publicidad hay que contratarlo o quitarlo.
3. **Pruebas físicas**: [`protocolo-dispositivos.md`](protocolo-dispositivos.md). Ninguna se ha hecho todavía.
4. **Textos legales** revisados por un profesional: privacidad, condiciones de uso y aviso de que las indicaciones no sustituyen a las
   señales.
5. **Moderación**, si se activa el servidor de avisos entre usuarios: Play exige denunciar, bloquear y retirar contenido.
6. Fichas de la tienda en los idiomas de los países donde se ofrezca. La aplicación está solo en español.

## 9. Ficha de la tienda (borrador)

**Título** (30): `Atajo: GPS y mapas`

**Descripción corta** (80): `Navegador GPS con mapas y rutas sin conexión, también camiones. Sin cuentas.`

**Descripción:**

> Atajo te lleva giro a giro con voz en español, y lo hace también sin cobertura: descarga un país, una región o un municipio y tendrás el
> mapa, las rutas y la búsqueda en el teléfono.
>
> • Busca por nombre, dirección o tipo: «farmacias abiertas ahora», «restaurantes italianos en León».
> • Coche, moto, bici, a pie y vehículos grandes, con sus medidas y restricciones.
> • Paradas propuestas en ruta: repostar, comer, descansar o cargar el coche eléctrico.
> • Qué ver cerca e itinerarios de varios días, con las fuentes de cada sitio.
> • Sin cuenta, sin publicidad y sin seguimiento.
>
> Los mapas son de OpenStreetMap y sus colaboradores. Los datos pueden estar incompletos o anticuados: manda siempre la señalización.
> En vehículos grandes, comprueba las restricciones antes de salir.

Capturas: cuatro de teléfono y cuatro de tablet se generan con `web/test/e2e/shots.mjs`. Falta la imagen de cabecera (1024 × 500).

## 10. Pasos, cuando se autorice

1. Verificar la cuenta y registrar `app.atajo`.
2. Compilar con `AAB=1`, comprobar las huellas y subir a **prueba interna**.
3. Rellenar los formularios de los apartados 4, 5 y 6 y publicar la política de privacidad.
4. Prueba cerrada, con las [pruebas físicas](protocolo-dispositivos.md) hechas por esas personas.
5. Decidir los servidores y poner su dirección en `ATAJO_DATOS`.
6. Publicación por fases: 5 %, 20 % y 100 %.

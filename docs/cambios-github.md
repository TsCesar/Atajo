# Cambios hechos en GitHub durante la RC5

Todo lo que se ha tocado en [TsCesar/Atajo](https://github.com/TsCesar/Atajo) el 29 y el 30 de diciembre de 2026, para poder revisarlo o deshacerlo. No se ha borrado ninguna rama, versión
ni etiqueta, no se ha reescrito historial y no se ha publicado ninguna versión de la aplicación. Lo de la RC4 está en
[`historico/cambios-github-rc4.md`](historico/cambios-github-rc4.md).

## 1. Ramas

| Rama | Qué ha pasado |
| --- | --- |
| `main` | **Sin tocar.** Sigue con la aplicación 1.0 y el fichero autorizado en la RC4, [`datos-al-dia.yml`](https://github.com/TsCesar/Atajo/blob/main/.github/workflows/datos-al-dia.yml) |
| `develop/v2.0-rc5` | Nueva, desde el último cambio de la RC4 (`a8345ed`). Aquí está todo el trabajo: {{COMMITS}} cambios |
| `datos/estable` | **Avanzada** de `1951035` a `{{ESTABLE}}`, sin reescribir nada. Es la rama con las herramientas que usa la tarea diaria. Desde ahora esa tarea rehace también los mapas, las carreteras, las redes entre países, las restricciones de camión y las palabras del buscador ([apartado 2](#2-la-tarea-programada)) |
| `datos-lugares` | La rama de resultados que ya existía: respuestas del banco, capturas de los emuladores y sondas. No lleva código de la aplicación |
| `prueba/datos-al-dia` | De ensayo, de la RC4. **Ya no sirve para nada.** Desde aquí no se puede borrar (el acceso no lo permite); se borra en la pestaña *Branches* |
| Las demás | Sin tocar |

## 2. La tarea programada

El fichero de `main` no ha cambiado. Lo que ha cambiado es lo que encuentra en `datos/estable`.

| | |
| --- | --- |
| Qué hacía | Rehacer los lugares: España, Portugal y Andorra cada semana y los demás países una vez al mes |
| Qué hace además | Mirar cada día qué mapa, red o calendario es el más viejo y rehacer lo que quepa: hasta seis países o 5 GB. El orden y las fechas, en [`live-places.md`](live-places.md#lo-demás-que-se-actualiza-solo) |
| Qué comprueba | Que cada fichero está subido entero, que el país no ha encogido, que no va hacia atrás y que la aplicación lo entiende. Si algo no cuadra, se queda lo anterior |
| Qué borra | Los ficheros que ya no anuncia nadie, a los diez días. Se guardan tres generaciones de cada mapa |
| Qué no hace | No compila ni publica la aplicación, no cambia ramas, no usa servicios de pago y no guarda claves |
| Coste | 0 €: el repositorio es público |
| Cómo pararla | Pestaña *Actions* › *Datos al día* › *Disable workflow*. Para volver a lo de antes sin pararla, llevar `datos/estable` a `1951035` |
| Dónde se ve lo que ha hecho | Release [`lugares-estado`](https://github.com/TsCesar/Atajo/releases/tag/lugares-estado): `informe-del-dia.md`, `historial.json` e `informe-mapas.md` |

{{TAREA}}

## 3. Releases de datos

Almacenes de ficheros marcados como preliminares, no versiones de la aplicación.

| Release | Qué ha cambiado |
| --- | --- |
| [`lugares`](https://github.com/TsCesar/Atajo/releases/tag/lugares) | España, con diez registros más y cada sitio en su pueblo. Los cinco territorios nuevos. Índice de palabras |
| [`mapas`](https://github.com/TsCesar/Atajo/releases/tag/mapas) y las de cada continente | Caribe neerlandés, Territorio Británico del Océano Índico, Georgia del Sur y Territorios Australes Franceses. Andorra y San Marino, rehechos como ensayo de la tarea automática |
| [`lugares-estado`](https://github.com/TsCesar/Atajo/releases/tag/lugares-estado) | Informe de los mapas e historial de sus generaciones |
| [`fuentes`](https://github.com/TsCesar/Atajo/releases/tag/fuentes) | Registros nuevos ya leídos |
| [`v1.0.0`](https://github.com/TsCesar/Atajo/releases/tag/v1.0.0) | **Sin tocar**: el APK de la 1.0 |

La RC4 sigue leyendo todo lo publicado.

## 4. Flujos de trabajo (GitHub Actions)

| Flujo | Qué cambia |
| --- | --- |
| `otros-datos.yml` | Nuevo: decide qué toca rehacer además de los lugares y llama a los demás |
| `atlas.yml` | Lo llama al acabar con los lugares |
| `mundo.yml`, `redes.yml`, `palabras.yml` | Se pueden llamar desde otro. Los mapas pasan por las comprobaciones nuevas antes de anunciarse |
| `emuladores.yml` | Diez aparatos en vez de nueve. Instala la RC5 encima de la RC4, mueve el mapa con uno y dos dedos y prueba la aplicación en alemán |
| `sondas-emulador.yml` | Nuevo: ventanas, ratos largos sin internet, mapa descargado y entrada, con la RC4 y la RC5 |
| `banco-busqueda.yml` | Compara la RC5 con la RC4 |

{{HORAS}}

## 5. Lo que no se ha hecho

- Fusionar nada en `main`.
- Publicar una versión de la aplicación, en GitHub o en Google Play.
- Cambiar la clave de firma, el identificador del paquete o los ajustes del repositorio.
- Contratar servicios o guardar credenciales. No hay claves en el código, en las Releases ni en los registros de las tareas.

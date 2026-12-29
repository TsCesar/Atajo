# Cambios hechos en GitHub durante la RC4

Todo lo que se ha tocado en [TsCesar/Atajo](https://github.com/TsCesar/Atajo) entre el 28 y el ⟦fecha-fin⟧ de diciembre de 2026, para poder revisarlo o
deshacerlo. No se ha borrado ninguna rama, versión ni etiqueta, no se ha reescrito historial y no se ha publicado ninguna versión de la aplicación.

## 1. Ramas

| Rama | Qué ha pasado |
| --- | --- |
| `main` | **Un solo cambio**, el autorizado en el encargo: el fichero [`.github/workflows/datos-al-dia.yml`](https://github.com/TsCesar/Atajo/blob/main/.github/workflows/datos-al-dia.yml), de 33 líneas (`2971bd6`, 28/12/2026). La aplicación 1.0 y su documentación están como estaban |
| `develop/v2.0-rc4` | Nueva, desde la RC3 (`93cb17a`). Aquí está todo el trabajo: ⟦commits⟧ cambios |
| `datos/estable` | Nueva. Las herramientas que usa la tarea programada, ya comprobadas. Se actualiza solo con versiones probadas; hoy, `⟦estable⟧` |
| `prueba/datos-al-dia` | De ensayo, para probar la tarea antes de llevarla a `main`. **Ya no sirve para nada.** Desde aquí no se puede borrar (el acceso no lo permite); se borra en la pestaña *Branches* |
| `datos-lugares` | La rama de resultados que ya existía. Las tareas han añadido las respuestas del banco de búsquedas, las de los emuladores con sus capturas y las de las comprobaciones contra servicios reales. No lleva código de la aplicación |
| `develop/v2.0`, `develop/v2.0-rc2`, `develop/v2.0-rc3` | Sin tocar |

## 2. La tarea programada

| | |
| --- | --- |
| Qué hace | Rehace los países a los que les toca, los comprueba y publica los datos. Los lunes, España, Portugal y Andorra; los demás, una vez al mes repartidos por días. El día 2 de cada mes, Wikidata |
| Qué no hace | No compila ni publica la aplicación, no cambia ramas, no usa servicios de pago y no guarda claves |
| Permisos | Ninguno por defecto. Los trabajos que suben ficheros tienen solo `contents: write` |
| Coste | 0 €: el repositorio es público y las máquinas estándar son gratuitas para él |
| Si un servidor no contesta o los datos no pasan las comprobaciones | Se queda la versión anterior y el informe lo dice |
| Cómo pararla | Pestaña *Actions* › *Datos al día* › *Disable workflow*. O borrar el fichero de `main` |
| Dónde se ve lo que ha hecho | Release [`lugares-estado`](https://github.com/TsCesar/Atajo/releases/tag/lugares-estado): `informe-del-dia.md` y `historial.json` |

**Ya salta sola.** La primera vez fue el 29/12/2026 a las 10:56 UTC, siete horas y cuarenta minutos después de lo previsto (03:17), y terminó bien en 23 segundos
([ejecución](https://github.com/TsCesar/Atajo/actions/runs/52505711912)): ese día no le tocaba a ningún país. GitHub avisa de que estas tareas pueden retrasarse o perderse;
si se pierde la de un lunes, España, Portugal y Andorra se hacen el primer día que salte, y los demás países conservan su sitio en la cola.

**Falta verla rehacer países por su cuenta.** Con el mismo fichero, lanzado desde la rama de ensayo el 25 y el 28/12, los rehízo y los publicó bien. Las
herramientas definitivas se han ensayado el 29/12 con Andorra y Portugal: salieron 67 kB y 3,6 MB de cambios en vez de los dos países enteros. Por calendario, el 2 de enero le
toca a Wikidata y el 4, a España, Portugal y Andorra. Se mira en *Actions* › *Datos al día*: tiene que salir en verde, y en la Release `lugares-estado`, el informe de ese día. Para
no esperar, *Run workflow* la arranca a mano; desde esta sesión no se puede, porque el acceso no lo permite.

## 3. Releases de datos

Son almacenes de ficheros marcados como preliminares, no versiones de la aplicación. Existían desde la RC3.

| Release | Qué ha cambiado |
| --- | --- |
| [`lugares`](https://github.com/TsCesar/Atajo/releases/tag/lugares) | De 87 a 235 países y territorios, con las reglas nuevas. Índice de palabras. Paquetes de solo lo que cambia |
| [`lugares-estado`](https://github.com/TsCesar/Atajo/releases/tag/lugares-estado) | Informe de cada país, cola de avisos por revisar, informe del día e historial |
| [`mapas`](https://github.com/TsCesar/Atajo/releases/tag/mapas) | Catálogo con 235 países. Redes de carreteras entre países, de 18 a 30. Zonas de bajas emisiones |
| `mapas-europa`, `mapas-asia`, `mapas-africa`, `mapas-norteamerica`, `mapas-centroamerica`, `mapas-sudamerica`, `mapas-oceania` | Los mapas y rutas de 148 países y territorios nuevos. De los 87 que había se han vuelto a hacer los que tenían islas o ciudades fuera de todas las zonas, como España (Ceuta y Melilla) |
| [`fuentes`](https://github.com/TsCesar/Atajo/releases/tag/fuentes) | Datos intermedios que ahorran repetir descargas y resultados de pruebas |
| [`v1.0.0`](https://github.com/TsCesar/Atajo/releases/tag/v1.0.0) | **Sin tocar**: el APK de la 1.0 |

Los paquetes de lugares del formato antiguo siguen publicados mientras haya una RC3 instalada que los use.

## 4. Flujos de trabajo (GitHub Actions)

Están en la rama de la RC4 y se lanzan al cambiar su fichero de lote, no solos:

| Flujo | Para qué |
| --- | --- |
| `atlas.yml`, `rehacer.yml`, `palabras.yml`, `wikidata.yml` | Lugares, índice de palabras y Wikidata |
| `mundo.yml`, `redes.yml` | Mapas, rutas y redes entre países |
| `banco-busqueda.yml` | Banco de búsquedas |
| `emuladores.yml` | La aplicación en emuladores de Android |
| `camiones.yml`, `sondas.yml` | Señales para camiones; comprobaciones sueltas contra servicios reales |
| `lugares.yml`, `regiones.yml`, `regiones-espana.yml` | Los de versiones anteriores, sin usar |

Han gastado unas ⟦horas⟧ horas de máquina gratuita. La cuenta, en [`costes.md`](costes.md).

## 5. Lo que no se ha hecho

- Fusionar la RC3 o la RC4 en `main`.
- Publicar una versión de la aplicación, en GitHub o en Google Play.
- Cambiar la clave de firma, el identificador del paquete o los ajustes del repositorio.
- Contratar servicios o guardar credenciales. No hay claves en el código, en las Releases ni en los registros de las tareas.

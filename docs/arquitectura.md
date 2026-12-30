# Arquitectura de Atajo 2.0 (RC5)

Atajo es una app Android con una parte nativa pequeña (Java, solo el sistema) que aloja una página propia con la interfaz y la
lógica (TypeScript, Preact, MapLibre). Lo que decide no depende del teléfono: se prueba en un ordenador y serviría en otra
plataforma ([`plataformas.md`](plataformas.md)). Los motivos de cada elección están en [`DECISIONES.md`](DECISIONES.md).

## 1. Vista general

```mermaid
flowchart LR
    subgraph Datos["Cadena de datos · GitHub Actions"]
        F[OpenStreetMap · Overture<br/>registros oficiales · Wikidata] --> A[tools/atlas<br/>lugares por país .atl]
        F --> M[tools/mundo<br/>mapas y rutas por zonas .atz<br/>redes internacionales]
        A --> W[Índice de palabras<br/>en qué países mirar]
    end
    A --> R[(Datos publicados<br/>lugares · mapas · redes)]
    W --> R
    M --> R
    subgraph Android["Android · Java, sin bibliotecas"]
        LO[Ubicación] --- BR[Puente AtajoNative]
        VO[Voz] --- BR
        DW[Descargas con<br/>pantalla apagada] --- BR
        HT[Red solo https] --- BR
        NS[Servicio de navegación] --- BR
    end
    subgraph Web["WebView · TypeScript"]
        UI[Pantallas] --- ST[Estado]
        TX[Textos del idioma elegido] --> UI
        ST <-->|otro hilo| SE[Buscador]
        ST --- LP[Live Places]
        ST --- NA[Navegación]
        ST --- TR[Atajo Truck]
        ST --- EX[Explore y Trip Planner]
        ST <-->|otro hilo| OF[Sin conexión]
    end
    R --> OR{Capa de datos<br/>origin.ts}
    OR -->|por trozos o descargado| LP
    OR -->|descargado| OF
    BR <--> ST
    HT --> S[(Servicios públicos:<br/>rutas, direcciones, tráfico)]
```

**Live Places es la base común**: el buscador, las categorías, Explore, el planificador de viajes, Smart Stops y Atajo Truck leen
los mismos paquetes de lugares. Un arreglo ahí mejora los seis.

**Los datos no van dentro del programa.** El APK pesa 6 MB; lo que ocupa son los mapas, que se piden a una capa que sabe dónde
están ([`origin.ts`](../web/src/api/origin.ts)). Cambiar de servidor es compilar con otra dirección. Por ahí llegan solo datos: nada
de lo descargado se ejecuta.

## 2. Módulos

| Módulo | Dónde | Qué hace | Documento |
| --- | --- | --- | --- |
| Live Places, lectura | `web/src/atlas/` | Lee paquetes por trozos o descargados, los guarda, une varios países, pone encima lo que ha cambiado (`layered.ts`) y comprueba una ficha en el momento | [`live-places.md`](live-places.md) |
| Live Places, generación | `tools/atlas/` | Junta fuentes, calcula fiabilidad, detecta cambios, comprueba y publica. **Usa el mismo código de la app** para leer y comparar nombres | [`live-places.md`](live-places.md) |
| Universal Search | `web/src/search/` | Entiende lo escrito, pregunta a varias fuentes a la vez y ordena sin confundir ciudades. Corre en su propio hilo (`search.worker.ts`), y `remote.ts` hace de puente | [`busqueda.md`](busqueda.md) |
| Lo que se quiere decir | `search/sense.ts`, `words.ts`, `intent.ts`, `tongues.ts`, `frames.ts`, `hamlet.ts` | Tipo, lugar y condiciones, dobles sentidos y erratas, en 66 idiomas | [`busqueda.md`](busqueda.md) |
| Tipos de sitio | `search/categories.ts`, `state/nearby.ts`, `ui/results.tsx` | «Farmacias abiertas en León»: del buscador y del menú, el mismo motor, con el mapa y la lista a la vez | [`busqueda.md`](busqueda.md) |
| Sitios que no constan | `search/discover.ts`, `state/found.ts` | Los busca en tres fuentes, exige pruebas y los guarda con su origen | [`busqueda.md`](busqueda.md) |
| Capa de datos | `api/origin.ts`, `state/warm.ts`, `state/updates.ts` | De dónde se bajan los datos, qué se prepara antes de la primera búsqueda y qué se pone al día solo | [`google-play.md`](google-play.md) |
| Explore | `web/src/explore/`, `ui/sights.tsx` | Guía turística de cualquier país, fichas, fotos, colecciones y guías descargables | [`informe-turismo.md`](informe-turismo.md) |
| Trip Planner | `explore/planner.ts`, `state/trip.ts`, `ui/trip.tsx` | Itinerarios con tiempos reales, horarios y presupuesto | [`manual-usuario.md`](manual-usuario.md) |
| Mapas del mundo | `tools/mundo/`, `web/src/offline/` | Genera zonas y redes y las rehace solas por su edad (`turno.py`); en el teléfono, rutas, búsqueda y mapa sin red, en su propio hilo (`offline.worker.ts`) | [`mapas-mundiales.md`](mapas-mundiales.md) |
| Atajo Truck | `web/src/truck/`, `state/truck.ts`, `ui/truck.tsx` | Vehículos, restricciones, comprobación, jornadas y costes. Separable | [`camiones-tecnico.md`](camiones-tecnico.md) |
| Navegación | `web/src/nav/`, `state/nav.ts` | Posición sobre la ruta, maniobras, avisos, túneles, recálculo | [`arquitectura-hibrida.md`](arquitectura-hibrida.md) |
| Smart Stops y Smart ETA | `nav/smartstops.ts`, `nav/eta.ts` | Paradas cuando hacen falta; llegada según tus viajes | [`manual-usuario.md`](manual-usuario.md) |
| Zonas de bajas emisiones | `nav/lez.ts`, `state/zones.ts`, `ui/zones.tsx` | Si se puede entrar con tu vehículo, con su norma. Avisa, no desvía | [`limitaciones.md`](limitaciones.md) |
| Coche eléctrico | `nav/ev.ts`, `state/ev.ts`, `ui/ev.tsx` | Batería al llegar, dónde cargar y la carga puesta en la ruta | [`limitaciones.md`](limitaciones.md) |
| Idiomas | `web/i18n/`, `web/src/i18n/`, `state/language.ts` | Textos, plurales, unidades, fechas y dirección de lectura | [`idiomas.md`](idiomas.md) |
| Señal | `nav/where.ts`, `nav/fixes.ts`, `state/location.ts`, `nav/skylog.ts` | Qué falla cuando no se sabe dónde se está, y cómo ha ido los últimos días | [`arquitectura-hibrida.md`](arquitectura-hibrida.md) |
| Pantallas que no se pierden | `ui/layers.tsx`, `state/reopen.ts` | Al volver de una pantalla, o si Android cierra la aplicación, se sigue donde se estaba | [`DECISIONES.md`](DECISIONES.md) |
| Movimiento | `ui/motion.ts`, `Intro.java` | Animaciones que no hacen esperar | [`DECISIONES.md`](DECISIONES.md#d92--las-animaciones-no-hacen-esperar) |
| Voz | `nav/voicecmd.ts`, `nav/orders.ts`, `state/voicecmd.ts` | Órdenes habladas sin tocar la pantalla, en el idioma de la aplicación | [`manual-usuario.md`](manual-usuario.md) |
| Perfiles gráficos | `map/quality.ts`, `state/graphics.ts` | Resolución y adornos según el aparato, la batería y la fluidez medida, siempre con el mapa quieto | [`optimizacion-rc5.md`](optimizacion-rc5.md) |
| Navigation API | `api/links.ts` | Enlaces de otras aplicaciones | [`api-navegacion.md`](api-navegacion.md) |
| Modalidades | `state/features.ts` | Free, Premium, Truck y Business; hoy, todo incluido | [`freemium.md`](freemium.md) |
| Servidor opcional | `server/` | Avisos y correcciones con moderación. Atajo funciona sin él | [`live-places.md`](live-places.md) |

Regla de dependencias: lo que decide (`search`, `atlas`, `truck`, `explore`, `nav`, `offline`) no toca pantallas ni el
teléfono; recibe la red y la hora desde fuera. `state` une esas piezas y `ui` solo pinta.

## 3. Buscar un sitio

```mermaid
sequenceDiagram
    participant U as Usuario
    participant E as Buscador (otro hilo)
    participant P as Paquetes por países
    participant S as Servicios públicos
    U->>E: «mezquita de córdoba»
    E->>E: ¿tipo de sitio, dirección o nombre? ¿en qué población? (sin red)
    E->>P: aquí: nombres que encajan y municipio
    P-->>U: primeros resultados
    opt el nombre no está aquí
        E->>P: índice de palabras: en qué dos o tres países mirar
        P-->>U: los de fuera, agrupados por país
    end
    par sin hacer esperar
        E->>S: direcciones y otros nombres
        S-->>E: lo que llegue antes del plazo
    end
    E->>E: une repetidos, comprueba la población y ordena
    E-->>U: lista final; fuera de Córdoba nada es exacto
    U->>E: abre la ficha
    E-->>U: lo publicado, al momento
    E->>S: versión actual del sitio
    S-->>U: si ha cambiado, se actualiza y se dice qué
```

Si todos los servicios públicos caen, queda lo publicado. Si tampoco se puede leer, se dice que no se ha podido buscar, que no
es lo mismo que no haber encontrado nada, y se puede reintentar. Sin conexión, el mismo motor lee los paquetes descargados.

Un resultado solo se da por exacto cuando no hay duda: el nombre encaja, la población es la escrita y no hay otro igual. Si no, sale
igual, pero sin abrirse solo y diciendo qué falta.

## 4. Navegar

```mermaid
stateDiagram-v2
    [*] --> Guiando
    Guiando --> Estimando: sin GPS (túnel, garaje)
    Estimando --> Guiando: vuelve la señal y encaja en la ruta
    Guiando --> Recalculando: fuera de la ruta de verdad
    Recalculando --> Guiando: ruta nueva (en línea o en el teléfono)
    Guiando --> SinRed: se va internet
    SinRed --> Guiando: vuelve internet, se pone al día
```

Perder el GPS y perder internet son dos cosas distintas y se dicen de forma distinta. Sin GPS, la posición es una estimación con
su margen a la vista. Sin internet, la ruta y el recálculo salen del mapa descargado, si lo hay. El detalle, en
[`arquitectura-hibrida.md`](arquitectura-hibrida.md).

## 5. Una ruta de camión

1. Ruta con las medidas del vehículo: en línea (Valhalla, perfil de camión) o en el teléfono (motor propio).
2. Comprobación propia: cada restricción registrada a lo largo de la ruta, con su sentido, día y hora.
3. Si algo no se cumple, otra ruta evitando ese punto, hasta tres veces.
4. Si no hay ruta válida, se dice y no se ofrece la de coche.

## 6. Entre Java y la página

La página llama a `AtajoNative.<método>` y Android contesta con sucesos `window.__atajo(nombre, datos)`.

| Dirección | Nombres |
| --- | --- |
| Página → Android | Ubicación (`requestLocation`, `location`, `compass`), voz (`speak`, `hush`, `voices`, `setVoice`, `dictate`), viaje (`navStart`, `navUpdate`, `navStop`, `screenOn`), red (`http`, `httpCancel`), descargas (`download`, `downloadPause`, `downloadCancel`, `downloads`, `regions`, `regionCheck`, `regionDelete`, `storage`), sistema (`info`, `ready`, `share`, `dial`, `open`, `saveFile`, `openFile`, `settings`, `vibrate`, `bars`, `background`, `backable`, `clearCache`) |
| Android → página | `loc`, `locstatus`, `firstfix`, `gnss`, `heading`, `turn`, `motion`, `net`, `power`, `http`, `download`, `regions`, `regioncheck`, `voiceidle`, `dictated`, `voiceButton`, `link`, `opened`, `saved`, `insets`, `back`, `pip`, `tick`, `endtrip` |

Los mapas descargados se sirven por `https://appassets.androidplatform.net/regiones/…` con lectura por trozos: la página nunca
abre ficheros del teléfono.

## 7. Qué se guarda y dónde

Todo en el teléfono. Una actualización con la misma firma lo conserva; hay pruebas automáticas desde la 1.0 y desde las cuatro candidatas anteriores.

| Dónde | Qué |
| --- | --- |
| Ajustes y sitios (`ajustes`, `sitios`) | Preferencias, casa, trabajo, favoritos, recientes, coche aparcado |
| Vehículos y viajes (`camiones`, `viajes`) | Vehículos grandes con su jornada; itinerarios guardados |
| Guía (`explore-marcas`, `explore-seleccion`, `explore-guia`, base `atajo-guias`) | Visitados, pendientes, colecciones, guías con sus fotos |
| Ruta en marcha (`viaje`, `ruta-en-curso`) y pantallas abiertas | Para seguir donde se estaba si Android cierra la aplicación. Se borran al terminar |
| Señal (`senal`) | Horas, esperas y satélites de las dos últimas semanas, sin posiciones |
| Idioma (`idioma`) | Si se ha elegido uno distinto del del teléfono |
| Aprendizaje (`eta-modelo`, `eta-viajes`, `paradas-memoria`) | Solo si se activa; se borra desde Privacidad |
| Correcciones propias (`correcciones`) | Avisos hechos desde este teléfono |
| Sitios recuperados (`descubiertos`) | Los que no constaban y se han encontrado al buscarlos, con su origen, licencia, fecha y confianza; los dudosos, en cola |
| Trozos leídos (base de lugares, base `atajo`) | Lugares y mapa ya vistos, con límite de tamaño |
| Ficheros de la app (`regiones/`) | Mapas, rutas, búsqueda y lugares descargados |

## 8. Compilar y publicar datos

- **App**: `web/` se empaqueta con esbuild y `android/build.sh` compila, firma y alinea sin Gradle ([`compilacion.md`](compilacion.md)).
- **Datos**: varios flujos de GitHub Actions (lugares, índice de palabras, mapas y redes) publican en Releases de datos, separadas
  de las versiones de la app. Lo leído de cada fuente se guarda, para poder rehacer un país sin volver a pedirlo. Cada generación
  se comprueba con el lector de la propia app antes de publicarse y se puede volver atrás. Una tarea diaria pone al día los lugares, los
  mapas, las redes, las restricciones de camión y las palabras del buscador ([`live-places.md`](live-places.md#lo-demás-que-se-actualiza-solo)).

# Arquitectura de Atajo 2.0 (RC3)

Atajo es una app Android con una parte nativa pequeña (Java, solo el sistema) que aloja una página propia con la interfaz y la
lógica (TypeScript, Preact, MapLibre). La RC3 conserva esa base y añade módulos que no dependen del teléfono, de modo que se
prueban en un ordenador y servirían en otra plataforma. Los motivos están en [`DECISIONES.md`](DECISIONES.md).

## 1. Vista general

```mermaid
flowchart LR
    subgraph Datos["Cadena de datos · GitHub Actions"]
        F[OpenStreetMap · Overture<br/>registros oficiales · Wikidata] --> A[tools/atlas<br/>lugares por país .atl]
        F --> M[tools/mundo<br/>mapas y rutas por zonas .atz<br/>redes internacionales]
    end
    A --> R[(Releases de datos<br/>lugares · mapas · redes)]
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
        ST --- SE[Buscador]
        ST --- LP[Live Places]
        ST --- NA[Navegación]
        ST --- TR[Atajo Truck]
        ST --- EX[Explore y Trip Planner]
        ST --- OF[Sin conexión]
    end
    R -->|por trozos o descargado| LP
    R -->|descargado| OF
    BR <--> ST
    HT --> S[(Servicios públicos:<br/>rutas, direcciones, tráfico)]
```

**Live Places es la base común**: el buscador, las categorías, Explore, el planificador de viajes, Smart Stops y Atajo Truck leen
los mismos paquetes de lugares. Un arreglo ahí mejora los seis.

## 2. Módulos

| Módulo | Dónde | Qué hace | Documento |
| --- | --- | --- | --- |
| Live Places, lectura | `web/src/atlas/` | Lee paquetes por trozos o descargados, los guarda, une varios países y comprueba una ficha en el momento | [`live-places.md`](live-places.md) |
| Live Places, generación | `tools/atlas/` | Junta fuentes, calcula fiabilidad, detecta cambios, comprueba y publica. **Usa el mismo código de la app** para leer y comparar nombres | [`live-places.md`](live-places.md) |
| Universal Search | `web/src/search/` | Entiende lo escrito, pregunta a varias fuentes a la vez y ordena sin confundir ciudades | [`busqueda.md`](busqueda.md) |
| Explore | `web/src/explore/`, `ui/sights.tsx` | Guía turística, fichas, fotos, colecciones y guías descargables | [`informe-turismo.md`](informe-turismo.md) |
| Trip Planner | `explore/planner.ts`, `state/trip.ts`, `ui/trip.tsx` | Itinerarios con tiempos reales, horarios y presupuesto | [`manual-usuario.md`](manual-usuario.md) |
| Mapas del mundo | `tools/mundo/`, `web/src/offline/` | Genera zonas y redes; en el teléfono, rutas, búsqueda y mapa sin red | [`mapas-mundiales.md`](mapas-mundiales.md) |
| Atajo Truck | `web/src/truck/`, `state/truck.ts`, `ui/truck.tsx` | Vehículos, restricciones, comprobación, jornadas y costes. Separable | [`camiones-tecnico.md`](camiones-tecnico.md) |
| Navegación | `web/src/nav/`, `state/nav.ts` | Posición sobre la ruta, maniobras, avisos, túneles, recálculo | — |
| Smart Stops y Smart ETA | `nav/smartstops.ts`, `nav/eta.ts` | Paradas cuando hacen falta; llegada según tus viajes | — |
| Perfiles gráficos | `map/quality.ts`, `state/graphics.ts` | Resolución y adornos según el aparato, la batería y la fluidez medida | [`rendimiento.md`](rendimiento.md) |
| Navigation API | `api/links.ts` | Enlaces de otras aplicaciones | [`api-navegacion.md`](api-navegacion.md) |
| Modalidades | `state/features.ts` | Free, Premium, Truck y Business; hoy, todo incluido | [`freemium.md`](freemium.md) |
| Servidor opcional | `server/` | Avisos y correcciones con moderación. Atajo funciona sin él | [`live-places.md`](live-places.md) |

Regla de dependencias: lo que decide (`search`, `atlas`, `truck`, `explore`, `nav`, `offline`) no toca pantallas ni el
teléfono; recibe la red y la hora desde fuera. `state` une esas piezas y `ui` solo pinta.

## 3. Buscar un sitio

```mermaid
sequenceDiagram
    participant U as Usuario
    participant E as Buscador
    participant P as Paquete del país
    participant S as Servicios públicos
    U->>E: «mezquita de córdoba»
    E->>E: qué es, qué nombre, qué población (sin red)
    E->>P: nombres que encajan y municipio
    P-->>U: primeros resultados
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
es lo mismo que no haber encontrado nada, y se puede reintentar.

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
su margen a la vista. Sin internet, la ruta y el recálculo salen del mapa descargado, si lo hay.

## 5. Una ruta de camión

1. Ruta con las medidas del vehículo: en línea (Valhalla, perfil de camión) o en el teléfono (motor propio).
2. Comprobación propia: cada restricción registrada a lo largo de la ruta, con su sentido, día y hora.
3. Si algo no se cumple, otra ruta evitando ese punto, hasta tres veces.
4. Si no hay ruta válida, se dice y no se ofrece la de coche.

## 6. Entre Java y la página

La página llama a `AtajoNative.<método>` y Android contesta con sucesos `window.__atajo(nombre, datos)`.

| Dirección | Nombres |
| --- | --- |
| Página → Android | Ubicación (`requestLocation`, `location`, `compass`), voz (`speak`, `hush`, `voices`, `setVoice`, `dictate`), viaje (`navStart`, `navUpdate`, `navStop`, `screenOn`), red (`http`, `httpCancel`), descargas (`download`, `downloadPause`, `downloadCancel`, `downloads`, `regions`, `regionDelete`, `storage`), sistema (`share`, `dial`, `open`, `saveFile`, `openFile`, `settings`, `vibrate`, `bars`, `background`) |
| Android → página | `loc`, `locstatus`, `gnss`, `heading`, `motion`, `net`, `power`, `http`, `download`, `regions`, `voiceidle`, `dictated`, `voiceButton`, `link`, `opened`, `saved`, `insets`, `back`, `pip`, `tick`, `endtrip` |

Los mapas descargados se sirven por `https://appassets.androidplatform.net/regiones/…` con lectura por trozos: la página nunca
abre ficheros del teléfono.

## 7. Qué se guarda y dónde

Todo en el teléfono. Una actualización con la misma firma lo conserva; hay pruebas automáticas desde la 1.0, la RC1 y la RC2.

| Dónde | Qué |
| --- | --- |
| Ajustes y sitios (`ajustes`, `sitios`) | Preferencias, casa, trabajo, favoritos, recientes, coche aparcado |
| Vehículos y viajes (`camiones`, `viajes`) | Vehículos grandes con su jornada; itinerarios guardados |
| Guía (`explore-marcas`, `explore-seleccion`, `explore-guia`, base `atajo-guias`) | Visitados, pendientes, colecciones, guías con sus fotos |
| Aprendizaje (`eta-modelo`, `eta-viajes`, `paradas-memoria`) | Solo si se activa; se borra desde Privacidad |
| Correcciones propias (`correcciones`) | Avisos hechos desde este teléfono |
| Trozos leídos (base de lugares, base `atajo`) | Lugares y mapa ya vistos, con límite de tamaño |
| Ficheros de la app (`regiones/`) | Mapas, rutas, búsqueda y lugares descargados |

## 8. Compilar y publicar datos

- **App**: `web/` se empaqueta con esbuild y `android/build.sh` compila, firma y alinea sin Gradle ([`compilacion.md`](compilacion.md)).
- **Datos**: tres flujos de GitHub Actions (lugares, mapas y redes) publican en Releases de datos, separadas de las versiones de
  la app. Lo leído de cada fuente se guarda, para poder rehacer un país sin volver a pedirlo. Cada generación se comprueba con el
  lector de la propia app antes de publicarse y se puede volver atrás.

# Arquitectura de Atajo 2.0 (RC1)

Atajo es una app Android cuya parte nativa (Java, solo el framework de Android) aloja una WebView con la interfaz y la lógica en TypeScript. La 2.0 conserva esta arquitectura (motivo en [`DECISIONES.md`](DECISIONES.md), D2) y añade módulos en ambos lados.

## Vista general

```mermaid
flowchart LR
    subgraph Android["Android · Java, sin dependencias"]
        MA[MainActivity] --- BR[Bridge · AtajoNative]
        BR --- LO[Locator<br/>GPS · red · fused · GNSS<br/>brújula · acelerómetro]
        BR --- VO[Voice · TTS en cola]
        BR --- HT[Http · solo https<br/>agente con contacto]
        MA --- NW[NetWatch · red]
        MA --- PW[PowerWatch · batería y temperatura]
        MA --- NS[NavService · primer plano]
        MA --- SAF[Selector de archivos]
    end
    subgraph Web["WebView · https://appassets.androidplatform.net"]
        UI[Interfaz Preact] --- ST[Estado · Signals]
        ST --- NAV[Motor de navegación]
        ST --- MAP[Mapa MapLibre GL JS]
        ST --- API[Integraciones externas]
        ST --- SMART[Smart Stops · Smart ETA · Explore]
        MAP --- IDB[(IndexedDB · teselas)]
        ST --- LS[(localStorage · ajustes, sitios, aprendizaje)]
    end
    BR <-->|"llamadas y eventos __atajo"| ST
    API -->|"peticiones"| HT
    HT --> EXT[(Servicios abiertos<br/>ver proveedores.md)]
```

## Módulos nuevos de la 2.0

| Módulo | Dónde | Qué hace |
| --- | --- | --- |
| Calidad de la posición | `web/src/nav/fixes.ts`, `state/location.ts`, `Locator.java` | Medida, aproximada, vieja o estimada; filtro de saltos; satélites; posición rápida y última conocida |
| Perfiles gráficos | `web/src/map/quality.ts`, `state/graphics.ts`, `PowerWatch.java` | Automático, Alta, Equilibrado, Rendimiento, Ahorro; fluidez medida; batería y temperatura |
| Bucle de animación | `web/src/map/view.ts` | Solo anima mientras algo se mueve |
| Conexión (Hybrid) | `web/src/api/health.ts`, `state/net.ts`, `NetWatch.java` | Estado real de la red, servicios en reposo tras fallar, aviso sin conexión y puesta al día al volver |
| Uso por servicio | `web/src/api/health.ts` (`Usage`), `api/http.ts` | Peticiones por servicio y día, solo en el teléfono |
| Navigation API | `web/src/api/links.ts`, `main.tsx` | Enlaces `atajo://` validados ([`api-navegacion.md`](api-navegacion.md)) |
| Smart Stops | `web/src/nav/smartstops.ts` (decisión), `state/smartstops.ts` (datos y tarjeta) | Paradas propuestas solo cuando hacen falta |
| Smart ETA | `web/src/nav/eta.ts` (modelo), `state/eta.ts` (en marcha) | Hora de llegada corregida con tus viajes, con tope legal |
| Explore | `web/src/api/explore.ts`, `ui/sights.tsx`, `state/guide.ts` | Qué ver cerca, fichas, itinerarios y guía por voz |
| Funciones y planes | `web/src/state/features.ts` | Registro único de funciones; hoy todo gratis |
| Privacidad | `web/src/ui/data.tsx` | Borrar, exportar e importar; uso por servicio |
| Rutas y búsqueda sin conexión (RC1) | `web/src/offline/graph.ts`, `router.ts`, `geocoder.ts`, `regions.ts`; generador `tools/regiones/build_region.py` | Grafo binario por región, A* por tramos con giros prohibidos, buscador local; responde en formato OSRM ([`regiones.md`](regiones.md)) |
| Descargas de regiones (RC1) | `Downloads.java`, `DownloadService.java`, `Regions.java`, `state/downloads.ts`, `ui/regions.tsx` | Descarga reanudable en segundo plano, solo wifi, SHA-256, instalación atómica; la página lee la región por `/regiones/<id>/<fichero>` |
| Diagnóstico de ubicación (RC1) | `ui/diagnostics.tsx` | Proveedor, precisión, satélites, permisos, conexión |
| Filtros y fichas (RC1) | `util/facts.ts`, `ui/filters.tsx` | Datos comprobables de OSM y filtros que no dan por cumplido lo desconocido |
| Llegada según tus viajes (RC1) | `nav/eta.ts` (`dynamicRemaining`, `accuracy`), `ui/etastats.tsx` | Ajuste durante el viaje, historial y gráficos |
| Explore ampliado (RC1) | `api/explore.ts`, `state/explore.ts`, `util/order.ts` | Motivos, intereses, presupuesto, horarios, varios días, selección y guía sin conexión |
| GPX (RC1) | `api/gpx.ts`, `ui/plan.tsx` | Exportar e importar rutas |
| Planes (RC1) | `state/features.ts`, `billing/billing.ts`, `ui/myplan.tsx`, `flags.json` | Derechos con gracia, ajustes remotos, facturación sin transacciones |

## Un viaje, paso a paso

```mermaid
sequenceDiagram
    participant U as Usuario
    participant P as Planificador
    participant R as Servidor de rutas
    participant N as Motor de navegación
    participant H as Enganches (ETA, paradas)
    participant G as GPS (Locator)
    U->>P: destino
    P->>R: ruta con alternativas
    R-->>P: rutas
    U->>N: Iniciar
    N->>H: start
    loop cada posición (≈1 s)
        G-->>N: posición (calidad, origen)
        N->>N: progreso, maniobra, avisos
        N->>H: adjust (hora de llegada aprendida)
        N->>H: state (aprender, buscar paradas)
    end
    Note over N: sin GPS: estimación con margen visible
    Note over N: fuera de ruta: recálculo (o aviso sin conexión)
    H-->>U: tarjeta «Añadir parada / Descartar»
    U->>N: Añadir parada
    N->>R: ruta con la parada en su sitio
    R-->>N: ruta nueva (la anterior guía hasta entonces)
    N->>H: end (llegada)
```

## Estados de la conexión

```mermaid
stateDiagram-v2
    [*] --> Conectado
    Conectado --> Débil: 30 % de fallos o mediana > 4 s
    Débil --> Conectado: respuestas normales
    Conectado --> SinConexion: Android sin red o 60 % de fallos
    Débil --> SinConexion: Android sin red o 60 % de fallos
    SinConexion --> Conectado: vuelve la red
    note right of SinConexion
      Se sigue con la ruta en memoria,
      las teselas guardadas y lo último bueno.
      Al volver: tráfico, avisos y recálculo pendiente.
    end note
```

## Decisión de los gráficos automáticos

```mermaid
flowchart TD
    A{¿Ahorro de batería de Android?} -- sí --> AH[Ahorro]
    A -- no --> B{¿Temperatura grave?}
    B -- sí --> AH
    B -- no --> C{¿Batería ≤ 15 % sin cargar?}
    C -- sí --> AH
    C -- no --> D{¿Temperatura moderada?}
    D -- sí --> RE[Rendimiento]
    D -- no --> E{¿Tirones medidos?}
    E -- sí --> RE
    E -- no --> F{¿≤ 2 GB o ≤ 4 núcleos?}
    F -- sí --> RE
    F -- no --> EQ[Equilibrado]
```

## Contrato entre Java y la web

La web llama a `AtajoNative.<método>` (ver `Bridge.java`) y Android responde con eventos `window.__atajo(nombre, datos)`. Nuevos en la 2.0:

| Dirección | Nombre | Datos |
| --- | --- | --- |
| Web → Android | `settings(which)` | `battery`, `location`, `tts`, `app` |
| Web → Android | `saveFile(name, mime, text)`, `openFile()` | Selector de archivos del sistema, sin permisos |
| Android → Web | `loc` | Ahora con `src` (gps, fused, network), `old` y `mock` |
| Android → Web | `gnss` | Satélites usados y visibles |
| Android → Web | `motion` | `moving` o `still` (solo navegando) |
| Android → Web | `net` | `online`, `validated`, `metered`, `type` |
| Android → Web | `power` | `save`, `level`, `charging`, `thermal` |
| Android → Web | `voiceidle` | La cola de voz ha terminado (guía por voz) |
| Android → Web | `saved`, `opened` | Resultado del selector de archivos |
| Web → Android | `regions()`, `regionDelete(id)`, `storage()` | Regiones instaladas, borrar, espacio (RC1) |
| Web → Android | `download(json)`, `downloadPause(id)`, `downloadCancel(id)`, `downloads()` | Gestor de descargas de regiones (RC1) |
| Android → Web | `download`, `regions` | Progreso de una descarga; lista de regiones cambiada (RC1) |

## Datos guardados

Todo en el teléfono, en el almacenamiento del origen `https://appassets.androidplatform.net` (por eso una actualización firmada con la misma clave conserva los datos):

| Clave | Contenido |
| --- | --- |
| `ajustes` | Ajustes (las opciones nuevas tienen valor por defecto y se mezclan con lo guardado) |
| `sitios` | Casa, trabajo, favoritos, recientes, coche aparcado |
| `eta-modelo` | Lo aprendido por Smart ETA (solo si se activa) |
| `paradas-memoria` | Lo propuesto, aceptado y descartado por Smart Stops |
| `uso` | Peticiones por servicio y día (31 días) |
| `eta-viajes` | Historial de viajes de Smart ETA: fecha, km y minutos (RC1) |
| `explore-seleccion`, `explore-guia` | Sitios elegidos y guía de Explore guardada sin conexión (RC1) |
| `funciones`, `funciones-t`, `cubo`, `derechos` | Ajustes remotos de funciones, cubo de despliegue (0-99) y derechos (hoy vacío) (RC1) |
| `files/regiones/` (almacenamiento de la app, Java) | Regiones descargadas y el estado de las descargas (RC1) |
| IndexedDB `atajo` | Teselas del mapa y zonas descargadas |

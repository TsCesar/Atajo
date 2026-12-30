# Arquitectura híbrida: GPS, conexión y mapas

Cómo sigue funcionando Atajo cuando falla una de sus tres patas: la señal de los satélites, internet o los servicios que consulta. Son
tres cosas distintas, pasan por separado y se dicen por separado.

## 1. Qué hay en cada situación

| | Con internet | Sin internet, con el mapa descargado | Sin internet y sin mapa |
| --- | --- | --- | --- |
| **Mapa** | En línea; se guarda lo visto | El descargado | Lo ya visto; donde no hay, fondo vacío |
| **Buscar** | Paquetes publicados y buscadores de direcciones | El mismo buscador sobre los paquetes del teléfono | Lo leído antes, favoritos y recientes. Se dice que falta el mapa |
| **Ruta nueva** | Servidor de rutas; si no contesta, el motor del teléfono | Motor del teléfono, también entre regiones y países | No se puede: lo dice, no lo intenta en bucle |
| **Ruta en marcha** | Se recalcula con tráfico | Se recalcula en el teléfono | Sigue por la que se llevaba |
| **Tráfico, precios, tiempo** | Al día, con su hora | Lo último, marcado como antiguo; a la hora desaparece | Igual |
| **Fichas y fotos** | Publicado y comprobado en el momento | Lo publicado; las fotos, si se guardó la guía | Lo ya abierto |

Nadie elige un modo: se cambia solo. Un aviso corto dice en cuál se está, y al volver la red se pone al día lo que quedó pendiente.

## 2. Saber si hay conexión

`state/net.ts` y `api/health.ts` juntan dos cosas: lo que dice Android (hay red, está comprobada, wifi o datos) y **lo que se mide con las
peticiones de verdad**. Una wifi que no lleva a ninguna parte cuenta como sin conexión.

- Tres estados: con conexión, débil y sin conexión. Hacen falta varios fallos seguidos para cambiar: no parpadea.
- **Que falle un servicio no es quedarse sin conexión.** Cada uno se vigila aparte: tras tres fallos descansa un minuto y se usa el
  siguiente. La pantalla no enseña qué servidor ha fallado; el diagnóstico, sí.
- Con conexión débil se acortan las esperas y se tira antes de lo descargado.

## 3. De dónde sale cada dato

```mermaid
flowchart LR
    P[Pregunta] --> D{¿Está descargado?}
    D -->|sí| T[Teléfono]
    D -->|no| L[Publicado, por trozos]
    L -->|leído| C[(Guardado en el teléfono)]
    L -->|no contesta| C
    P --> S[Servicios públicos<br/>sin hacer esperar]
    T --> U[Unir, comprobar y ordenar]
    C --> U
    S --> U
    U --> R[Respuesta]
```

- Los paquetes se leen por trozos de unos cientos de kB: buscar en España no baja España. Lo leído queda guardado con límite de tamaño.
- `api/origin.ts` es la única pieza que sabe en qué servidor están. Si hay varios y el primero no contesta, se usa el siguiente.
- Un catálogo de un formato más nuevo que la aplicación no se lee: se avisa de que hay que actualizarla.

## 4. Rutas

`api/routing.ts` pide la ruta al servidor de Valhalla; `offline/router.ts` la calcula en el teléfono sobre los grafos descargados.

- **Entre regiones y países.** Cada zona lleva su grafo y comparte un margen de unos 3 km con las vecinas. Para viajes largos se unen por
  una red de carreteras principales: la del país o una de las 30 internacionales. Se elige la más pequeña que tenga los países del viaje.
- **Camión y autocaravana.** Las restricciones están en el grafo. Si no hay camino con esas medidas, se dice; nunca se da el de coche.
- **Zonas a evitar.** Un corte o una zona de bajas emisiones se excluyen igual en línea que en el teléfono.
- **La ruta en marcha se guarda entera**, y siempre se sigue por el mismo camino, sin volver a pedirlo:

| Qué ha pasado | Qué hace |
| --- | --- |
| Android cierra solo la página, por falta de memoria | Sigue sola. El servicio y el GPS no se han parado |
| Android cierra la aplicación entera, con ella a la vista (se actualiza el WebView o los servicios de Google) | La vuelve a abrir (`stateNotNeeded`) y sigue sola |
| Lo mismo, con la pantalla apagada u otra aplicación delante | Android no deja abrirla: avisa con sonido, y al tocar el aviso sigue |
| Se cierra otra vez antes de tres minutos, hace más de dos minutos o la cerró la persona | Pregunta: «Ibas hacia…» |

  Lo decide [`Trip.java`](../android/app/src/main/java/app/atajo/Trip.java) con una señal en el disco que el servicio renueva cada diez segundos.

## 5. Posición

### Quién la da

`Locator.java` escucha a la vez al receptor de satélites y al proveedor combinado de Android, y elige por precisión y edad. Una posición
buena de satélites manda sobre una de antenas. Si el receptor tarda, se le pide que actualice la hora y las órbitas. Si lleva veinte segundos
callado con satélites de sobra, se le vuelve a pedir, cada vez más espaciado; a la primera posición se le da minuto y medio, porque sin internet
está bajando las órbitas y cortarle es hacerle empezar. Si fecha las posiciones con un reloj atrasado, se corrige solo cuando dos seguidas llegan
en directo. `nav/fixes.ts` tira las imposibles y los saltos.

### Qué se enseña

| Situación | Lo que se ve |
| --- | --- |
| Medida y reciente | El punto, con su precisión |
| De antenas o con permiso aproximado | «Ubicación aproximada ±…», con el círculo |
| De hace más de 45 segundos (12 en marcha) | «Última posición conocida, hace…» |
| Calculada sin señal | «Sin señal GPS. Posición calculada, ±…», con su margen a la vista |
| Sin nada con lo que calcular | El punto se queda donde estaba y se dice |

**Una posición estimada nunca se presenta como si fuera del GPS.**

### Sin señal, en ruta

`nav/engine.ts`:

1. **Cuándo.** Ningún satélite, posiciones muy imprecisas o silencio de más de dos segundos. Una posición de antenas con cero satélites no
   se cree: en un túnel cae en la calle de al lado y parecería un desvío.
2. **Avance.** Se sigue por la ruta a la velocidad que se llevaba y, pasados ocho segundos, sin pasar del límite de la vía. Si el
   acelerómetro dice que el coche está parado, no avanza.
3. **Curvas.** El giroscopio dice cuánto ha torcido el coche. Si la carretera ya ha girado treinta grados y el coche quince, va más atrás
   de lo calculado, y se corrige. En recta no dice nada y no se toca.
4. **Margen.** Crece con lo recorrido a ciegas (12 %), con el tiempo y con lo que no se sabe. Fuera de un túnel no se avanza más de 500 m:
   la posición se queda y crece la duda.
5. **Vuelta de la señal.** Se busca en la ruta alrededor de lo estimado, con el margen que se llevaba. Solo si tres posiciones seguidas,
   durante más de dos segundos y con el coche en movimiento, están fuera de la ruta, se recalcula.
6. Si la ruta cambia mientras se va sin señal, la posición estimada pasa a la nueva con la misma duda.

### Límites

- En un túnel con una salida dentro no se sabe por dónde se ha ido hasta que vuelve la señal.
- Hay teléfonos sin giroscopio: entonces solo cuentan la velocidad y el acelerómetro.
- Los márgenes se han ajustado con viajes simulados. **Hace falta calibrarlos en carretera** ([protocolo](protocolo-carretera.md)).

## 6. Mapas en el teléfono

| Pieza | Qué garantiza |
| --- | --- |
| Descarga única | Un país, varios, una región, una provincia, un municipio, un recuadro o el corredor de una ruta son una sola tarjeta con su barra |
| `Downloads.java` | Sigue con la aplicación en segundo plano; espera a la wifi; se reanuda a mitad de fichero |
| Comprobación | Tamaño y SHA-256 de cada fichero antes de instalar; se puede repetir desde Ajustes, y reparar solo lo dañado |
| Cambio de una vez | Lo nuevo se prepara aparte y sustituye a lo anterior al final: nunca hay medio mapa |
| Actualizar | Mapas y carreteras: se comparan por trozos con lo instalado y se baja solo lo que cambia. Si el índice estuviera mal, la huella final lo descubre y se baja entero. Lugares: se baja solo el paquete de los cambios, que se lee encima del que ya hay ([medido](live-places.md#actualizar-bajando-solo-lo-que-cambia): 0,9 MB en vez de 71,7 en Portugal) |
| Republicado a medias | Si el mapa cambia mientras se bajaba, sigue con el nuevo y conserva los ficheros iguales |
| Espacio | Se calcula antes, con margen; si no cabe, se dice |

Los mapas se generan y actualizan aparte de la aplicación ([`mapas-mundiales.md`](mapas-mundiales.md), [`live-places.md`](live-places.md)).

## 7. Qué lo prueba

| Prueba | Qué cubre |
| --- | --- |
| Unitarias (`web/test/unit`) | Túneles con y sin giro, parada a ciegas, vuelta de la señal, posiciones de antenas, rutas entre zonas y países, orígenes |
| Navegador (`web/test/e2e/flows.mjs`) | Perder y recuperar la red en ruta, recalcular sin red, buscar con lo descargado |
| Android simulado (`native.mjs`) | El código Java: proveedores, ahorro de batería, descargas, pausas, ficheros dañados, republicación |
| Emuladores (`tools/emulador`) | Android 13 a 16 con su GPS, su modo avión y sus barras |
| Carretera | **Sin hacer** |

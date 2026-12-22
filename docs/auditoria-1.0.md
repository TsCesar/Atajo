# Auditoría técnica de Atajo 1.0

Punto de partida de la 2.0: estado del repositorio, arquitectura, servicios, fallos encontrados con su causa, rendimiento medido y riesgos. Hecha sobre la etiqueta `v1.0.0` (commit `610e966`) más los tres commits de documentación posteriores de `main`.

## Repositorio

| Elemento | Estado |
| --- | --- |
| Rama por defecto | `main`, 4 commits: el inicial (`610e966`, etiquetado `v1.0.0`) y tres de documentación del README |
| Publicaciones | Pre-release `v1.0.0` con `Atajo-1.0.apk` (firmado; huella del certificado `A5:8A:82:45:…:0F:3B`) |
| Issues y pull requests | Ninguno |
| Licencia | Ninguna: el README aclara que no concede licencia de código abierto |
| Copia local frente a GitHub | Idénticas salvo `web/public/licencias.txt` y su copia empaquetada, corregidos en GitHub (encabezado de Phosphor). Se tomó GitHub como referencia |
| APK publicado | Recompilado desde las fuentes coincide con el publicado salvo `assets/www/licencias.txt` (la corrección anterior) |

Antes de tocar nada se guardó una copia completa de la versión local (código, datos de prueba y simulador) y se creó `develop/v2.0`.

## Arquitectura

```mermaid
flowchart LR
    subgraph Android["Android · Java sin dependencias"]
        MA[MainActivity] --- BR[Bridge]
        BR --- LO[Locator · GPS, red, brújula]
        BR --- VO[Voice · TTS]
        BR --- HT[Http · solo https]
        NS[NavService · primer plano]
    end
    subgraph Web["WebView · https://appassets.androidplatform.net"]
        UI[Preact + Signals] --- ST[Estado]
        ST --- NE[Motor de navegación]
        ST --- MV[MapLibre GL JS]
        ST --- API[Integraciones]
        MV --- IDB[(IndexedDB · teselas)]
    end
    BR <-->|AtajoNative / __atajo| UI
    API -->|net://| HT
```

| Parte | Líneas (sin generados) |
| --- | --- |
| `web/src/api` integraciones | 1.325 |
| `web/src/ui` interfaz | 1.458 |
| `web/src/state` estado | 1.290 |
| `web/src/map` mapa | 900 |
| `web/src/nav` motor de navegación | 812 |
| `web/src/util`, `offline`, `native` | 698 |
| Android (Java) | 1.612 |
| Servidor de avisos (Node.js) | 130 |

Dependencias de producción de la web: `preact` 11.3, `@preact/signals` 2.12 y `maplibre-gl` 6.22. Android usa solo el framework (sin AndroidX ni Google Play Services). `npm audit --omit=dev`: 0 vulnerabilidades. MapLibre GL JS 6 exige WebGL2.

## Servicios externos

| Uso | Servicio | Observación |
| --- | --- | --- |
| Mapa vectorial | OpenFreeMap (`tiles.openfreemap.org`) | URL semanal que rota; la 1.0 ya la busca de nuevo si caduca |
| Rutas | Valhalla FOSSGIS, OSRM FOSSGIS de respaldo | Servidores comunitarios con política de uso justo |
| Búsqueda | Photon, CartoCiudad, Nominatim | Nominatim limita a 1 petición/s y prohíbe uso intensivo |
| Lugares | Overpass (`overpass-api.de`, `overpass.private.coffee`) | Uso justo; consultas por zona |
| Tráfico | DGT NAP (DATEX II), SCT; TomTom opcional con clave del usuario | |
| Gasolineras | Geoportal del Ministerio (MINETUR) | Datos abiertos |
| Tiempo | Open-Meteo | Gratis solo para uso no comercial |
| Satélite y relieve | PNOA (IGN), EOX s2cloudless 2016, teselas de relieve de AWS | s2cloudless de años posteriores a 2016 no es de uso comercial |
| Enciclopedia | Wikipedia | |

El análisis de condiciones y costes por volumen está en `costes.md` (fase de costes).

## Fallos encontrados y su causa

| Fallo | Causa real | Estado en 2.0 |
| --- | --- | --- |
| En tablet horizontal el menú de abajo a la izquierda no se desplaza con el dedo (sí en vertical y en la búsqueda completa) | En panel lateral, el contenido tenía `touch-action: none` salvo con la hoja en su tercera posición, que el panel lateral nunca alcanza. La rueda del ratón sí desplazaba; la búsqueda completa es otra vista | Corregido; pruebas con toques reales en 8" y 10" |
| Botones bajo la barra de navegación de 3 botones | La parte plegada de la hoja no incluía el margen inferior del sistema; la tarjeta de ubicación en horizontal no lo respetaba; el panel lateral llegaba al borde; el mapa encuadraba rutas bajo las barras | Corregido; 4 pruebas (móvil, móvil horizontal, tablet, coche 1024×600) |
| Tablets de 10" en horizontal con hoja inferior centrada | La regla del panel lateral solo miraba alturas < 620 dp | Panel lateral también con ≥ 960 dp de ancho |
| Batería con el mapa quieto | El bucle de animación pedía 60 imágenes por segundo para siempre | Se duerme cuando nada se mueve |
| Sin aviso claro si falta WebGL2 | La comprobación no creaba un contexto real | Comprobación real y mensaje |
| Posición aproximada o vieja presentada como buena | No se distinguía permiso aproximado, error grande ni antigüedad | Cuatro estados visibles y filtro de saltos |
| Túneles sin margen de error | La estimación avanzaba sin indicar su incertidumbre | Margen visible que crece; parado si el acelerómetro lo dice |

## Rendimiento de referencia

Medido con `web/test/perf/measure.mjs` (Chrome con dibujo por software y CPU frenada 4 veces; sirve para comparar, no son cifras de un teléfono). Resultados completos en `rendimiento/v1.0.json` y comparación con la 2.0 en `rendimiento.md`.

- Perfilado de la 1.0: ≈ 90 % del tiempo del hilo principal es espera del dibujo; el JavaScript propio ≈ 4 %. Los factores principales son la densidad de píxeles (hasta 2,4), los edificios en 3D (activos por defecto desde zoom 15), el relieve y el número de etiquetas.
- Con el mapa quieto y la posición puesta, el bucle de animación mantenía ocupado Chrome de forma continua.

## Seguridad y privacidad (primer repaso)

- Android: sin copia de seguridad automática, sin tráfico en claro, acceso a ficheros y contenido de la WebView desactivado, solo se carga el origen propio (los enlaces externos se abren fuera), un único componente exportado (la actividad, por los enlaces `geo:`).
- La página tiene política de seguridad de contenido (`default-src 'none'`, scripts solo propios).
- `innerHTML` solo con SVG generado por la app; revisar que ningún dato externo (por ejemplo, un límite de velocidad de un aviso compartido) llegue sin validar a ese SVG.
- El puente `AtajoNative.http` hace peticiones HTTPS a cualquier dominio: aceptable mientras solo cargue código propio, pero conviene limitarlo a los dominios conocidos.
- Servidor de avisos: límite de peticiones por clave que genera el propio cliente (fácil de esquivar), sin HTTPS propio (va detrás de un proxy), coordenadas exactas guardadas.
- La clave de TomTom la pone el usuario y se guarda en el almacenamiento local de la app.

El informe completo está en `seguridad.md` (fase de seguridad).

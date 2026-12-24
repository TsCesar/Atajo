# Pendiente

Lo que **no está hecho** en la 2.0.0-RC1, ordenado por prioridad. Lo hecho y su estado real está en [`matriz.md`](matriz-rc2.md).

## Antes de publicar la 2.0 como estable

1. **Pruebas en teléfonos físicos y en carretera** con el protocolo de [`protocolo-dispositivos.md`](../protocolo-dispositivos.md): GPS, túneles, pantalla apagada, botones del sistema, tablets de 7", 8" y 10", coche, perfiles gráficos, batería, descargas de regiones con la pantalla apagada, rutas sin conexión.
2. Comprobar desde un teléfono en España los servicios que no se pudieron comprobar desde el entorno de desarrollo: Photon, Overpass, Ministerio y Nominatim ([`servicios-reales.md`](servicios-reales.md)).
3. Generar y publicar al menos una región real de España con el flujo `regiones.yml` (requiere ejecutarlo; ver [`regiones.md`](regiones.md)) y probarla en carretera.
4. Calibrar los umbrales del acelerómetro, del filtro de saltos y de la voz prudente sin GPS con datos de un coche.
5. Revisar los textos legales (privacidad, condiciones de uso) y las condiciones de los proveedores para el tipo de distribución elegido; decidir el tiempo meteorológico si hubiera uso comercial (Open-Meteo gratuito no lo permite).
6. Autorización del autor para fusionar en `main` y publicar la Release v2.0.0.

> La memoria de tablet (20,9 → 39,3 MB) **ya no está pendiente**: era basura sin recoger en el momento de medir; la memoria viva de la 2.0 es igual o menor que la de la 1.0 ([`rendimiento.md`](rendimiento-rc2.md)). Conviene confirmarlo en una tablet real.

## Sin conexión

- Leer mapas PMTiles por región (hoy: mapa por partes de hasta 50 MB por descarga).
- Restricciones por hora, peso o altura y zonas de bajas emisiones en el motor sin conexión.
- Medir tamaño y tiempo de generación de regiones grandes (comunidades, España).

## Diseño

- Identidad visual completa nueva y revisión de todas las pantallas en tablets de 7" y 8" y con el teclado abierto (la RC1 revisó las pantallas nuevas en móvil pequeño, coche y tablet de 10").

## Lugares y Explore

- Fotos y valoraciones solo con fuentes autorizadas (no se usarán sin licencia).
- Farmacias de guardia: sin fuente oficial unificada y abierta.

## Smart Stops y Smart ETA

- Responder a las propuestas sin tocar la pantalla (hoy: un toque abre el dictado de Android; D24).
- Validar la llegada personal con viajes reales (las pruebas usan viajes sintéticos).

## Rutas

- Perfiles de camión, autocaravana y coche eléctrico (autonomía, cargadores en ruta): faltan datos de enrutamiento adecuados.
- Importe de los peajes (no hay datos abiertos de tarifas).
- Abrir archivos GPX desde otras apps («Abrir con…»); hoy se abren desde Atajo.

## Integraciones

- App Links (`https://`) con dominio propio (ver [`api-navegacion.md`](../api-navegacion.md)).
- Respuesta a la app que llama a la Navigation API.
- Android Auto (exige plantillas nativas), CarPlay e iOS.
- Unidades configurables (millas) y otros idiomas.

## Servidor de avisos

- Moderación y panel de administración, despliegue HTTPS documentado y probado, índice espacial para muchos usuarios.

## Monetización (solo si el autor lo autoriza)

- Precios, cuenta de comerciante, productos en Play Console, implementación nativa de facturación con verificación en servidor y textos legales ([`freemium.md`](../freemium.md)).

# Pendiente

Funciones pedidas para la 2.0 o detectadas durante el desarrollo que **no están implementadas**. Ordenadas por prioridad.

## Antes de publicar la 2.0 como estable

1. **Pruebas en teléfonos físicos y en carretera** con el protocolo de [`protocolo-dispositivos.md`](protocolo-dispositivos.md): GPS, túneles, pantalla apagada, botones del sistema, tablets, perfiles gráficos, consumo de batería real.
2. Calibrar los umbrales del acelerómetro y del filtro de saltos con los datos de esas pruebas.
3. Revisar en una tablet real la memoria con el panel lateral: en el banco de pruebas sube de 20,9 MB (1.0) a 39,3 MB (2.0) tras los gestos ([`rendimiento.md`](rendimiento.md)).
4. Revisar los textos legales (privacidad, condiciones de uso) y las condiciones de los proveedores para el tipo de distribución elegido.
5. Autorización del autor para fusionar en `main` y publicar la Release v2.0.0.

## Atajo Hybrid

- **Rutas sin conexión**: un motor en el teléfono con el grafo de las zonas descargadas. Opciones estudiadas: construirlo desde las capas de carreteras de las teselas vectoriales (sin restricciones de giro completas: rutas aproximadas, solo para volver a la ruta), o un motor nativo (Valhalla o GraphHopper en Android) con un tamaño de varios cientos de MB para España y la necesidad de Gradle.
- **Búsqueda sin conexión**: índice de nombres y direcciones de las zonas descargadas (las teselas traen nombres de calles y portales en zoom alto).
- Descarga por provincia, comunidad o país (PMTiles o MBTiles, que OpenFreeMap publica para todo el planeta) y corredor de una ruta planificada antes de salir; descarga solo con wifi y en segundo plano.

## Lugares y Explore

- Filtros por precio, accesibilidad y tiempo de desvío en la lista de resultados.
- Fotos y valoraciones solo con fuentes autorizadas (no se usarán sin licencia).
- Itinerarios de varios días, presupuesto y perfil familiar.

## Smart Stops y Smart ETA

- Órdenes de voz para aceptar o descartar (las propuestas sí se dicen en voz alta).
- Botón «Ver detalles» en la tarjeta de parada ([`DECISIONES.md`](DECISIONES.md), D16).
- Comparar precios de combustible a lo largo de la ruta.
- Estadísticas personales del aprendizaje (más allá del número de viajes y el error medio).

## Rutas

- Perfiles de camión, autocaravana y coche eléctrico (autonomía, cargadores en ruta).
- Reordenar las paradas automáticamente para la ruta más corta.

## Integraciones

- App Links (`https://`) con dominio propio.
- Respuesta a la app que llama a la Navigation API.
- Android Auto (exige plantillas nativas), CarPlay e iOS.
- Unidades configurables (millas) y otros idiomas.

## Servidor de avisos

- Moderación y panel de administración, despliegue HTTPS documentado y probado, índice espacial para muchos usuarios.

## Monetización (solo si el autor lo autoriza)

- Sistema de cobro (Google Play Billing con verificación en servidor), textos legales, periodo de gracia sin conexión.

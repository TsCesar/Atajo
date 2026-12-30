# Medidas de la RC5, en bruto

Lo que hay detrás de las tablas del [informe de optimización](../../optimizacion-rc5.md) y de la [comparativa](../../comparativa-rc3-rc4-rc5.md). RC3, RC4 y RC5 pasan por lo mismo y por turnos, el 30 de diciembre
de 2026, en un ordenador con dos núcleos y sin tarjeta gráfica, sin nada más en marcha. **Nada de esto es un teléfono.**

| Fichero | Qué mide | Con qué |
| --- | --- | --- |
| `arranque.txt` | Hasta poder tocar la aplicación, once veces cada una, con el procesador frenado seis veces | [`boot.mjs`](../../../web/test/perf/boot.mjs) |
| `dedo-*.json` | Si el mapa sigue al dedo: arrastrar y ampliar, en cinco aparatos y dos perfiles | [`dedo.mjs`](../../../web/test/perf/dedo.mjs) |
| `coste-de-cada-imagen.txt` | Milisegundos de procesador por imagen, sin contar el dibujo | [`hilo.mjs`](../../../web/test/perf/hilo.mjs) |
| `raton/` | Fluidez, procesador y memoria moviendo el mapa con el ratón, como se medía antes | [`compare.mjs`](../../../web/test/perf/compare.mjs) |
| `sin-conexion.txt` | Ruta sin conexión y veinte segundos conduciendo | [`sin-red.mjs`](../../../web/test/perf/sin-red.mjs) |
| `primera-busqueda*.txt` | La primera búsqueda después de abrir, normal y con medio procesador para todo el navegador | [`primera.mjs`](../../../web/test/perf/primera.mjs) |
| `pantalla-al-buscar.json` | Cuánto se para la pantalla mientras se escribe | [`busqueda.mjs`](../../../web/test/perf/busqueda.mjs) |
| `guia.txt`, `memoria.txt` | La guía turística y la memoria tras mover el mapa | [`guia.mjs`](../../../web/test/perf/guia.mjs), [`memory.mjs`](../../../web/test/perf/memory.mjs) |
| `emuladores.json` | Lo que contestó cada uno de los diez emuladores | [`probar.mjs`](../../../tools/emulador/probar.mjs) |
| `ventanas-emulador.json`, `entrada-emulador.json`, `sin-internet-emulador.json` | Cambiar de ventana, abrir la aplicación y ratos largos en modo avión, en emuladores | [`tools/emulador/`](../../../tools/emulador) |

Los paquetes de lugares y los mapas son los publicados. Los demás servicios los imita el banco de pruebas, salvo en los emuladores, que usan los de verdad.

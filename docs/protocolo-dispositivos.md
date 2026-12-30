# Protocolo de pruebas en teléfonos y tablets

Lo que hay que mirar con el aparato en la mano y sin salir a la carretera. Lo que se prueba conduciendo está en
[`protocolo-carretera.md`](protocolo-carretera.md). **Primero, el [protocolo de la RC5](protocolo-rc5.md)**, que comprueba lo que falló con
la RC4. Estas otras no se han hecho todavía. Atajo 2.0 no debe publicarse como estable hasta pasar las del bloque A en tres teléfonos y una tablet.

Los emuladores ya han comprobado parte de esto en diez aparatos virtuales ([`pruebas.md`](pruebas.md)); aquí interesa lo que ellos no
pueden decir: fluidez de verdad, batería, calor, cada marca con sus manías y si se entiende.

**Cómo apuntar.** ✓, ✗ o «no aplica», con el modelo y la versión de Android. En cada ✗: qué se hizo, qué pasó, hora y captura. El
diagnóstico (Ajustes › Información de la aplicación) se copia entero con un botón y ayuda mucho.

## Qué hace falta

| Aparato | Para qué |
| --- | --- |
| Móvil corriente, Android 13 o posterior | Caso principal |
| Móvil modesto: 2 o 3 GB de memoria, Android 8 a 11 | Fluidez, memoria y mapas sin conexión |
| Un Xiaomi, Huawei, Oppo o Samsung | Ahorro de batería agresivo con la pantalla apagada |
| Tablet de 7 u 8 pulgadas y otra de 10 o más | Menús, tamaños y horizontal |
| Una con tres botones abajo y otra con gestos | Que nada quede tapado |

Instala `Atajo-2.0.0-RC5-eval.apk` (va aparte y no toca la tuya) o `Atajo-2.0.0-RC5.apk` encima de la que tengas.

## A. Imprescindibles

### Instalar y actualizar

| # | Prueba | Esperado |
| --- | --- | --- |
| A1 | Actualizar desde la 1.0 o desde la RC4 | Se conservan casa, favoritos, ajustes, vehículos, viajes y mapas |
| A2 | Primer arranque sin conexión | Se puede usar; explica qué falta |
| A3 | Negar la ubicación y activarla después | Lo explica y funciona al darla |

### Buscar

| # | Prueba | Esperado |
| --- | --- | --- |
| A4 | Escribir «farmacias» y pulsar Buscar, sin elegir nada | Lista por cercanía y marcadores en el mapa a la vez; al tocar uno se marca el otro |
| A5 | «Restaurantes italianos en León», «farmacias abiertas ahora», «parkings en Madrid», «gasolineras baratas» | Lo pedido, en su sitio; si no sabe un horario, lo dice |
| A6 | Mover el mapa y pulsar «Buscar aquí» | Resultados de lo que se ve |
| A7 | «Mezquita de Córdoba» desde otra ciudad | La de Córdoba; nada de otra ciudad sale como exacto |
| A8 | Diez negocios pequeños de tu barrio, por su nombre | Anotar cuántos salen, cuántos están en su sitio y cuántos han cerrado |
| A9 | Tres que hayan abierto este año y tres que hayan cerrado | Anotar si salen y qué dice la ficha |
| A10 | Diez sitios de otros países | En su sitio |
| A11 | Todo lo anterior con cobertura mala y en modo avión | Nunca «no responde»; con el país descargado, sigue encontrando |

### Mapas sin conexión

| # | Prueba | Esperado |
| --- | --- | --- |
| A12 | Descargar **Castilla y León** con wifi y apagar la pantalla | Una sola descarga con su progreso; sigue con la pantalla apagada |
| A13 | Cortar la wifi a mitad y volver | Sigue donde iba |
| A14 | En modo avión: una calle, un restaurante y la ruta León–Salamanca con parada en Zamora | Todo funciona; avisa de que no hay tráfico |
| A15 | Un país pequeño (Andorra) y otro grande por zonas | Tamaño parecido al anunciado; se borra |
| A16 | En el móvil modesto, Madrid o Barcelona sin conexión | No se cierra. Anotar segundos hasta tener la ruta |
| A17 | Llenar el teléfono y descargar | Avisa antes de empezar |

### Pantalla

| # | Prueba | Esperado |
| --- | --- | --- |
| A18 | De pie y tumbado: inicio, buscador, resultados, ficha, ruta, los doce apartados de ajustes | Nada bajo las barras ni fuera de la pantalla |
| A19 | Menú de abajo a la izquierda, tumbado: arrastrar de lado y hacia arriba | Se desplaza sin engancharse |
| A20 | Zoom y arrastre un minuto en el móvil modesto y en la tablet | Anotar el perfil gráfico y si va a tirones, comparando con la RC3 o la RC4 |
| A21 | Letra del sistema al máximo | Se lee y se puede pulsar todo |
| A22 | Teclado abierto en el buscador, de pie y tumbado | Se ven el campo y los resultados |
| A23 | Pantalla partida con otra aplicación y ventana flotante | Se recoloca |

### Si Android la cierra

| # | Prueba | Esperado |
| --- | --- | --- |
| A24 | Con una ruta simulada en marcha y Atajo a la vista, actualizar «Android System WebView» en Play Store desde otra pantalla partida, o quitarle las actualizaciones en Ajustes › Aplicaciones | Atajo desaparece unos segundos, vuelve solo y sigue la ruta |
| A25 | Lo mismo con la pantalla apagada | Suena un aviso: «Atajo ha dejado de guiarte». Al tocarlo sigue por la misma ruta. En algunos teléfonos vuelve sola sin aviso |
| A26 | Modo avión en ruta, diez veces, quitándolo a los pocos segundos | Dice «Sin internet» todas las veces, y se quita al volver |

## B. Turismo

| # | Prueba | Esperado |
| --- | --- | --- |
| B1 | «Qué ver cerca» en León, con el folleto de la oficina de turismo | Anotar qué falta y qué sobra |
| B2 | Lo mismo en una ciudad de otro país | Igual |
| B3 | Diez fichas: foto, horario y precio | La foto es de ese sitio; el horario coincide con el cartel; ningún precio inventado |
| B4 | Viaje de dos días con presupuesto; seguir medio día de verdad | Tiempos realistas; se come a su hora |
| B5 | Guardar una guía y abrirla en modo avión | Están los textos y las fotos |
| B6 | Compartir un viaje | Se entiende sin tener Atajo |
| B7 | Desde España, una farmacia de Portugal o de Canarias una hora antes de que cierre | Dice que está abierta, con la «hora de allí» |

## C. Resto

| # | Prueba | Esperado |
| --- | --- | --- |
| C1 | 30 minutos con el mapa abierto en Equilibrado y en Ahorro, mismo brillo | Anotar batería y temperatura |
| C2 | Enlaces `geo:`, de Google Maps y `atajo://` desde otra aplicación | Abren el sitio; en ruta, preguntan |
| C3 | «Ha cerrado» en un sitio de prueba | Se ve al momento y se puede deshacer |
| C4 | Lector de pantalla (TalkBack): buscar y empezar una ruta | Se puede hacer sin ver |
| C5 | Copia de seguridad, borrar todo y restaurar | Vuelve todo |

## Qué se calibra con los resultados

Desde qué fluidez baja la nitidez del mapa, cuánta memoria necesita cada país sin conexión y qué marcas necesitan un aviso propio sobre el
ahorro de batería.

# Protocolo de pruebas en teléfonos, coches y camiones

Lo que no se puede comprobar en un ordenador. **Ninguna de estas pruebas se ha hecho todavía.** La 2.0 no debe publicarse como
estable hasta pasar, al menos, las del bloque A.

Apunta el resultado (✓, ✗ o «no aplica») con el modelo y la versión de Android. En cada ✗: qué se hizo, qué pasó, hora y captura.
El diagnóstico avanzado (Ajustes › Acerca de Atajo) se puede copiar entero y ayuda mucho.

**Siempre conduce otra persona.** Quien prueba va de copiloto y nunca se sigue una indicación que contradiga una señal.

## Qué hace falta

| | Para qué |
| --- | --- |
| Móvil corriente (Android 13 o posterior) | Caso principal |
| Móvil modesto (2–3 GB, Android 8–11) | Fluidez, memoria, mapas sin conexión |
| Tablet de 10" o más | Horizontal, menús, resolución |
| Un Xiaomi, Huawei o Samsung | Ahorro de batería agresivo con la pantalla apagada |
| Coche con Bluetooth | Voz y botón del manos libres |
| Camión y conductor profesional | Bloque C |

Instala `Atajo-2.0.0-RC3-eval.apk` (va aparte, no toca la tuya) o `Atajo-2.0.0-RC3.apk` encima de la que tengas.

## A. Imprescindibles

### Buscar

| # | Prueba | Esperado |
| --- | --- | --- |
| A1 | «Karting GP de León», abrir la ficha y conducir hasta la puerta | Lleva a la entrada real. Si no, usar «Sugerir un cambio › El punto está mal» y anotar dónde está |
| A2 | «Mezquita de Córdoba» desde otra ciudad | Sale la de Córdoba; nada de otra ciudad se presenta como exacto |
| A3 | Diez negocios pequeños de tu barrio, por su nombre | Anotar cuántos salen, cuántos están en su sitio y cuántos han cerrado |
| A4 | Tres negocios que hayan abierto este año y tres que hayan cerrado | Anotar si salen y qué dice la ficha |
| A5 | Gasolineras, farmacias, hospitales y restaurantes: «Cerca de mí» y «Todo el municipio» | Lista ordenada por distancia, sin sitios que no lo sean |
| A6 | Buscar con cobertura mala y en modo avión | No aparece «no responde»; con el mapa descargado, sigue encontrando |
| A7 | Cinco sitios de otro país | En su sitio |

### GPS y navegación

| # | Prueba | Esperado |
| --- | --- | --- |
| A8 | Viaje urbano de 20 minutos con varios giros | Indicaciones a tiempo; el punto no salta de calle |
| A9 | Túnel de más de 1 km | Dice que estima la posición y con qué margen; al salir se corrige sola y **no recalcula sin motivo** |
| A10 | Parar 10 minutos en un garaje sin señal y salir | No recalcula hasta que el coche se mueve fuera de la ruta |
| A11 | 30 minutos con la pantalla apagada, en un fabricante con ahorro agresivo | La voz sigue. Si se corta, el aviso de batería lleva al ajuste correcto |
| A12 | Modo avión en ruta, con el mapa descargado; salirse de la ruta | Recalcula en el teléfono; al volver la conexión, se pone al día |
| A13 | Quitar el permiso de ubicación o desactivar la ubicación en ruta | Lo explica; al devolverlo, sigue |

### Mapas sin conexión

| # | Prueba | Esperado |
| --- | --- | --- |
| A14 | Descargar **Castilla y León** con wifi, apagando la pantalla | Una sola descarga con su progreso; sigue con la pantalla apagada |
| A15 | Cortar la wifi a mitad y volver | Sigue donde iba |
| A16 | En modo avión: buscar una calle y un restaurante, y ruta León–Salamanca con parada en Zamora | Todo funciona; se marca «sin conexión, sin tráfico» |
| A17 | Descargar un país pequeño (Andorra, Luxemburgo) y otro grande por zonas | Tamaño parecido al anunciado; se puede borrar |
| A18 | Ruta internacional sin conexión con los dos países descargados | Calcula y guía en la frontera |
| A19 | En el móvil modesto: Barcelona o Madrid sin conexión | No se cierra la app. Anotar segundos hasta tener ruta |

### Pantalla

| # | Prueba | Esperado |
| --- | --- | --- |
| A20 | Tablet en horizontal: abrir gasolineras, desplazar la lista, abrir ajustes | Nada bajo la barra del sistema; todo se desplaza |
| A21 | Zoom y arrastre seguidos durante un minuto en el móvil modesto y en la tablet | Anotar perfil gráfico y si va a tirones |
| A22 | Teclado abierto en el buscador, en vertical y horizontal | Se ven el campo y los resultados |
| A23 | Actualizar desde la 1.0 o la RC2 instaladas | Se conservan casa, favoritos, ajustes, viajes, vehículos y mapas |

## B. Turismo y viajes

| # | Prueba | Esperado |
| --- | --- | --- |
| B1 | «Qué ver cerca» en León, con la guía de la oficina de turismo en la mano | Anotar qué falta y qué sobra |
| B2 | Lo mismo en una ciudad de otro país | Igual |
| B3 | Diez fichas: foto, horario, precio | La foto es de ese sitio; el horario coincide con el del cartel; sin precio inventado |
| B4 | Viaje de dos días con presupuesto; seguir medio día de verdad | Los tiempos entre visitas son realistas; se come a su hora; el gasto se parece |
| B5 | Guardar una guía y abrirla en modo avión | Están los textos y las fotos |
| B6 | Compartir un viaje por mensajería | Se entiende sin tener Atajo |

## C. Atajo Truck (con un conductor profesional)

Antes de salir, el conductor revisa la ruta entera en el mapa. **Manda la señalización, no la app.**

| # | Prueba | Esperado |
| --- | --- | --- |
| C1 | Cinco rutas que el conductor conoce bien | Anotar dónde coincide y dónde no, y por qué |
| C2 | Un punto con gálibo bajo que se conozca, con un vehículo que no cabe | La ruta lo evita o dice que no hay ruta |
| C3 | Un vehículo de 40 t con un puente limitado en el camino | Igual |
| C4 | Mercancía peligrosa con túnel de código E | Otra ruta y aviso de la red obligatoria |
| C5 | Entrada a un polígono o a un muelle | Anotar si el último tramo es bueno |
| C6 | Aparcamientos para camiones propuestos | Existen, caben y están como dice la ficha |
| C7 | Reparto con cinco entregas, ordenadas por la app | El orden tiene sentido para quien lo hace |
| C8 | Jornada: comparar pausas y descansos con el tacógrafo | La app no cuenta menos descanso del debido |

## D. Resto

| # | Prueba | Esperado |
| --- | --- | --- |
| D1 | Botón de voz del manos libres o de los auriculares: «busca una gasolinera» | La primera vez Android pregunta la app; después escucha y busca |
| D2 | «Contestar sin tocar la pantalla» activado, en un viaje de más de dos horas | Propone una parada, escucha y hace lo que se dice |
| D3 | Llamada durante una indicación; música sonando | No habla encima; baja la música y la recupera |
| D4 | Smart ETA activado, tres viajes repetidos | La llegada se acerca más a la real |
| D5 | 30 minutos navegando en Equilibrado y en Ahorro, mismo trayecto y brillo | Anotar el % de batería de cada uno |
| D6 | Enlace `atajo://` desde otra app, con y sin ruta en marcha | Hace lo pedido; en ruta, pregunta |
| D7 | Radar, obra y corte conocidos en un trayecto | Avisa a tiempo; anotar lo que falta |
| D8 | «Ha cerrado» en un sitio de prueba | Se ve en ese teléfono al momento y se puede deshacer |

## Qué falta por calibrar con estos datos

El acelerómetro (saber si el coche está parado sin GPS), el margen de la posición estimada, cuándo avisar antes de un giro a
distintas velocidades y a partir de qué fluidez cambia el perfil gráfico.

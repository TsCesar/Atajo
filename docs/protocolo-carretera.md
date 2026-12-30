# Protocolo de pruebas en carretera

Coche, coche eléctrico, autocaravana y camión. **Ninguna de estas pruebas se ha hecho todavía.** Antes hay que pasar el
[protocolo de la RC5](protocolo-rc5.md); lo demás que se mira con el teléfono en la mano está en [`protocolo-dispositivos.md`](protocolo-dispositivos.md).

## Reglas

- **Siempre conduce otra persona.** Quien prueba va de copiloto.
- Manda la señalización. Nunca se sigue una indicación que la contradiga.
- En camión, el conductor repasa la ruta entera antes de salir. **Atajo no es un navegador profesional certificado.**
- Se apunta: aparato, versión, hora, tramo y qué pasó. Al terminar, el informe de la ruta (GPX) y el diagnóstico.

## A. Coche: imprescindibles

| # | Prueba | Esperado |
| --- | --- | --- |
| R1 | Veinte minutos por ciudad, con giros seguidos | Avisa a tiempo; el punto no salta de calle |
| R2 | Autovía con enlaces y salidas dobles, 40 minutos | Carril y salida correctos |
| R3 | Saltarse un giro a propósito, tres veces | Recalcula en pocos segundos, una sola vez |
| R4 | Túnel de más de 1 km | Dice que estima la posición y con qué margen; al salir se corrige y **no recalcula sin motivo** |
| R5 | Túnel con salida dentro (M-30 o parecido) | Anotar qué hace: sin GPS es donde más se puede equivocar |
| R6 | Parar diez minutos en un garaje sin señal y salir | No recalcula hasta que el coche se mueve fuera de la ruta |
| R7 | Media hora con la pantalla apagada, en un teléfono con ahorro agresivo | La voz sigue. Si se corta, el aviso lleva al ajuste correcto |
| R8 | Modo avión en ruta con la zona descargada, y salirse | Recalcula en el teléfono; al volver la red se pone al día sin saltos |
| R9 | Zona sin cobertura **sin** mapa descargado | Sigue por la ruta que llevaba y dice qué no puede hacer |
| R10 | Cerrar la aplicación en ruta y volver a abrirla | Ofrece seguir por el mismo camino |
| R11 | Añadir una parada en marcha y quitarla | Recalcula tiempos y distancia |
| R12 | Cruzar una frontera sin conexión, con los dos países descargados | Calcula y guía; el mapa se ve entero a los dos lados. Hacia Portugal, la llegada sale en las dos horas |
| R13 | **Una hora en modo avión**, con la zona descargada y la ubicación encendida | No dice «Sin señal GPS» con cielo a la vista. Al acabar, Ajustes › Navegación › Diagnóstico de ubicación › **Copiar el informe**: es lo que cierra la incidencia 033 |
| R14 | Un viaje guardado con tres visitas | Al llegar a cada una la ruta espera, enseña el sitio y sigue cuando se pide |
| R15 | Arrastrar y ampliar el mapa en marcha (el copiloto) y volver a centrar | El mapa obedece a la primera y la guía no se corta |

## B. Coche: resto

| # | Prueba | Esperado |
| --- | --- | --- |
| R13 | Llamada durante una indicación; música sonando | No habla encima; baja la música y la recupera |
| R14 | Botón de voz del volante: «busca una gasolinera», «¿cuánto falta?», «hay un accidente» | Lo hace |
| R15 | «Contestar sin tocar la pantalla», en un viaje de más de dos horas | Propone una parada, escucha y obedece |
| R16 | Radar, obra y corte conocidos | Avisa a tiempo; anotar lo que falta y lo que sobra |
| R17 | El mismo trayecto cinco días, con el aprendizaje activado | La llegada prevista se acerca a la real |
| R18 | Entrar en una zona de bajas emisiones con el distintivo puesto en Ajustes | Avisa antes, y acierta con el horario del cartel |
| R19 | Media hora navegando en Equilibrado y en Ahorro | Anotar batería y temperatura |

## C. Coche eléctrico y autocaravana

| # | Prueba | Esperado |
| --- | --- | --- |
| E1 | Viaje de más de 300 km con una carga, poniendo batería, consumo y conector | Llega al cargador con un margen parecido al previsto |
| E2 | Los cargadores propuestos | Existen, funcionan y son del conector dicho. Anotar los que no dicen potencia |
| E3 | Autocaravana: altura, longitud y masa puestas; un gálibo conocido | Lo evita o lo avisa |
| E4 | Tres áreas con vaciado y agua | Existen y tienen lo que dice la ficha |

## D. Camión, con un conductor profesional

| # | Prueba | Esperado |
| --- | --- | --- |
| T1 | Cinco rutas que conoce bien | Anotar dónde coincide y dónde no, y por qué |
| T2 | Un gálibo bajo que conozca, con un vehículo que no cabe | La ruta lo evita o dice que no hay ruta. **Nunca da la de coche** |
| T3 | 40 t con un puente limitado en el camino | Igual |
| T4 | Mercancía peligrosa con túnel de código E | Otra ruta y aviso de la red obligatoria |
| T5 | Un día con restricciones de la DGT | Avisa del tramo y la hora |
| T6 | Límite de velocidad enseñado en autopista, convencional y población | El del camión, no el del coche |
| T7 | Entrada a un polígono y a un muelle | Anotar si el último tramo es bueno |
| T8 | Aparcamientos propuestos | Existen, caben y están como dice la ficha |
| T9 | Reparto con cinco entregas ordenadas por la aplicación | El orden tiene sentido |
| T10 | Jornada: comparar pausas y descansos con el tacógrafo | No cuenta menos descanso del debido. **No sustituye al tacógrafo** |

## Criterios para dar la 2.0 por estable

- R1 a R12 superadas en tres teléfonos de marcas distintas.
- Ninguna indicación peligrosa ni recálculo equivocado repetido en 200 km.
- Para hablar de camiones en público: T1 a T7 con dos conductores y 1.000 km, y corregido lo que salga.

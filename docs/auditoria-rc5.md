# Auditoría de la RC5

Hecha entre el 29 y el 30 de diciembre de 2026, en la rama `develop/v2.0-rc5`, creada desde el último cambio de la RC4 (`a8345ed`). La de la RC4 está en
[`historico/auditoria-rc4.md`](historico/auditoria-rc4.md).

El punto de partida es distinto al de las anteriores: **César había probado la RC4 en una tablet de verdad**, y fallaba lo más básico. Las pruebas automáticas
decían que estaba bien. Por eso la primera pregunta no fue «qué arreglo», sino «por qué no lo vimos».

## 1. Punto de partida

| Qué | Estado el 29/12/2026 por la tarde |
| --- | --- |
| `main` | Atajo 1.0 más un único fichero autorizado, [`datos-al-dia.yml`](https://github.com/TsCesar/Atajo/blob/main/.github/workflows/datos-al-dia.yml). Sin avisos ni peticiones de cambio pendientes |
| Tarea programada | Se había ejecutado sola por primera vez el 29 de diciembre a las 10:56 UTC, con éxito. Estaba puesta para las 3:17: GitHub la lanzó con casi ocho horas de retraso |
| Datos publicados | 235 países y territorios con mapa, 139 GB. 118 millones de lugares |
| Idiomas | Solo español, con los textos dentro del código |
| Pruebas en aparatos | Una tablet 3RTablet con Android 13. 33 incidencias, seis de ellas críticas |

## 2. Lo que la RC4 daba por bueno y no lo estaba

| Se dijo | Lo que pasaba | Por qué no se vio |
| --- | --- | --- |
| «Mover el mapa cuesta menos: 36 imágenes por segundo frente a 31» | **El mapa no se movía con el dedo.** De lo que recorría el dedo, el mapa seguía el 0 % | La prueba movía el mapa con el ratón y la rueda. El fallo solo ocurre cuando hay un dedo en la pantalla |
| «Lo descargado se ve sin conexión» | En un Android de verdad **el mapa descargado salía en blanco** y la búsqueda sin conexión leía datos cortados | Estaba en las capturas de los emuladores y nadie se fijó. El Android simulado entregaba los trozos bien, y el de verdad no |
| «Distingue quedarse sin internet de quedarse sin satélites» | Decía «Sin señal GPS» a los 2,2 segundos de no recibir una posición, algo normal en muchos receptores | La señal simulada daba una posición exacta cada segundo |
| «Volver no pierde el sitio» en los ajustes | Volvía a la pantalla, pero arriba del todo | La prueba miraba qué pantalla era, no por dónde iba |
| «Se adapta a todos los tamaños de pantalla» | En ventana flotante no se ajustaba hasta tocarla | Nunca se probó cambiar de tamaño sin tocar después |
| «Entiende lo que se busca» | Entendía tipos de sitio en español, no lo que alguien describe | El banco tenía nombres de sitios, casi todos bien escritos |

De aquí sale la regla de esta fase: **cada arreglo lleva una prueba que falla con la RC4**, y las pruebas imitan el aparato y no lo fácil. Hay un programa que
mueve el mapa con uno y dos dedos al ritmo de una mano ([`dedo.mjs`](../web/test/perf/dedo.mjs)), el Android simulado corta los ficheros como el de verdad, y las
sondas en emuladores cambian de ventana sin tocar la pantalla.

## 3. Causas

### El mapa quieto (RC4-002, 003, 010, 016)

La RC4 bajaba la resolución mientras el mapa se movía, para ir más fluida. Cambiar la resolución cambia el tamaño del lienzo, y la biblioteca del mapa, al cambiar de
tamaño, **cancela el gesto que haya en marcha**. El dedo tocaba, la resolución bajaba, el gesto moría. Y como el mapa no llegaba a pararse, la resolución tampoco volvía
a subir: de ahí los iconos borrosos.

| De lo que recorre el dedo, cuánto lo sigue el mapa | RC3 | RC4 | RC4 sin esa llamada |
| --- | ---: | ---: | ---: |
| Teléfono potente | 111 % | 0 % | 122 % |
| Teléfono medio | 112 % | 0 % | — |
| Teléfono básico | 110 % | 11 % | — |
| Tablet de 8 pulgadas | 63 % | 0 % | — |
| Tablet de 10 pulgadas | 147 % | 0 % | 98 % |

Pasa del 100 % porque el mapa sigue deslizándose al soltar. No era cosa del teléfono: fallaba en todos los tamaños, perfiles y en los dos motores de mapa.

### El mapa descargado, en blanco

Cuando la página pide un trozo de un fichero, la WebView de Android espera el fichero entero y lo corta ella. Atajo le daba el trozo ya cortado, y ella lo volvía a
cortar. Medido en un emulador: al pedir 1.000 bytes llegaban 600, y equivocados. Afectaba a los mapas y a los lugares descargados desde la RC2.

### El GPS sin internet (RC4-026, 033)

Tres causas demostradas: el aviso saltaba demasiado pronto; si la hora del teléfono se ajustaba a media ruta, las posiciones buenas se descartaban por «viejas»; y al
empezar una ruta se reiniciaba el receptor, que sin internet tarda más en volver a situarse. Se probó y se descartó que la página ocupada perdiera posiciones.

Y dos más que dependen del receptor de cada aparato, reproducidas en el Android simulado y no en un aparato:

- **Un receptor colgado mientras se mira el mapa.** Con satélites de sobra y sin dar posición, solo se le volvía a pedir en ruta. Fuera de ella, «Buscando satélites» se quedaba ahí hasta cerrar la aplicación.
  Se miró porque en una pasada una tablet virtual estuvo así más de ochenta segundos. Repetido 136 veces, con la RC4 y la RC5, no ha vuelto a pasar.
- **Un receptor que fecha mal sus posiciones**, porque su reloj se para mientras el equipo duerme, o que dice cero metros de error. Esas posiciones se tiraban todas, y sin internet no hay otras.

**No se ha podido reproducir una pérdida larga.** En una hora sin internet en un emulador, la RC4 tampoco falla; pero el receptor de un emulador es perfecto. Lo que el diagnóstico no apuntaba, una primera
posición que no llega, ahora consta.

### La lentitud (RC4-004, 021, 025, 031)

No había una causa sino varias, y están una por una en el [informe de optimización](optimizacion-rc5.md). Las tres que más pesaban: trabajo de más en cada imagen del mapa,
cuentas sin conexión en el mismo hilo que la pantalla y pantallas que se rehacían enteras al volver.

### El buscador (RC4-007 a 009, 012 a 015)

«Karting GP León» **consta en un solo dato abierto**: el mapa topográfico del IGN, a medio kilómetro de Valdesogo de Arriba. El callejero oficial contesta «Karting GP León (Villaturiel)», con el
municipio pegado al nombre, y por eso Atajo no lo daba por exacto. Pedido por lo que es, «karting de Valdesogo», no salía nunca: la RC4 comparaba letras y enseñaba el «Restaurante Valdesogo», en León.
En los paquetes solo está otro karting del mismo municipio, «Indoor Kart León», a cuatro kilómetros. Hacían falta dos cosas: entender que se busca **un sitio de un tipo en un lugar**, y preguntarle al callejero
también así.

### Las ventanas (RC4-030 a 032)

La página se enteraba de su nuevo tamaño al tocarla. En los emuladores **la RC4 se ajusta bien en los once cambios** que se prueban, así que el fallo depende del aparato y no se
ha visto en directo. Se han puesto tres vías independientes para enterarse: el propio hueco del mapa, el aviso de Android y una revisión al volver.

## 4. Revisión de cada módulo

| Módulo | Qué se vio | Qué se ha hecho |
| --- | --- | --- |
| Mapa | La cámara, la resolución y el estilo podían cambiar con un gesto en marcha | Regla única: con un dedo en el mapa, nada de eso cambia |
| Buscador | Tres sitios decidían lo que se había pedido, cada uno a su manera | Una sola lectura de lo escrito, en el hilo del buscador, para todos |
| Navegación | El estado de la señal dependía del reloj del teléfono | Un reloj que no salta |
| Sin conexión | Rutas, direcciones y búsquedas paraban la pantalla | Un hilo propio |
| Pantallas | Se destruían al salir | Se quedan debajo, quietas |
| Textos | 3.000 frases dentro del código | Fuera, un fichero por idioma |
| Parte nativa | La vista del mapa podía quedarse con medidas viejas | Avisa a la página en cada cambio |
| Datos | Solo los lugares se rehacían solos | También mapas, carreteras, redes entre países, restricciones de camión y palabras del buscador |

## 5. Decisiones

- **Una gama de aparatos y no uno.** César lo pidió: su tablet es un caso más. Todo se mide en cinco tamaños, de un teléfono básico a una tablet de 10 pulgadas, y no hay código para un modelo.
- **Lo que se mueve no puede costar.** Las animaciones usan solo posición y transparencia, no retrasan nada y se quitan solas en el perfil Ahorro y si el teléfono pide menos movimiento.
- **Los ejemplos del encargo no están en el código.** Ni «Karting GP León» ni «El Gato Negro» aparecen en ninguna lista. Salen o no salen por las mismas reglas que lo demás.
- **Se dice lo que no hay.** Un nombre que no consta se avisa, y no se cambia por otro en silencio.
- **Las traducciones, a la vista como lo que son**: sin revisar.

## 6. Errores de la propia RC5, corregidos antes de entregar

| Error | Efecto | Corrección |
| --- | --- | --- |
| Entender 66 idiomas costaba 26 ms por letra | Escribir volvía a parar la pantalla | Índices por letra y en el hilo del buscador: 3 ms |
| La animación de entrada retrasaba el arranque | Entre 0,8 y 2,5 s más en un emulador | La hace el sistema en su propio proceso y nada se mueve mientras se carga |
| Android no conoce el gallego ni el euskera | Fechas como «M01 Thu» | Atajo lleva los meses, los días y las listas |
| Los nombres de continentes y zonas seguían en español en otros idiomas | «España» en una pantalla en alemán | Nombres propios por idioma |
| La primera hoja se medía dos veces | 80 ms más en el arranque | Se mide una |
| Buscar en países lejanos se colaba delante de lo de aquí | Cuatro búsquedas peor que en la RC4 | Lo de fuera que nadie conoce no va delante |
| «Hotel Central» o «Estación Aranguren» se leían en otra lengua como un tipo de sitio en otro lugar | El 4 % de los nombres, y las estaciones y aeropuertos peor que en la RC4 | Un nombre se busca antes como nombre, y se mide con 19.000 reales |
| La primera búsqueda esperaba a preparar 66 idiomas, también para pedir «farmacias» | Hasta diez segundos sin pedir nada en el emulador más lento | Un tipo de sitio se reconoce sin cargar nada, y lo demás se prepara a ratos libres |
| Al abrir una lista, el mapa se movía dos veces | La lista tardaba más que en la RC4 | Un solo movimiento |
| Con «shushi» decía «Más lejos» encima de restaurantes de al lado | Un rótulo falso: hay una ciudad de Azerbaiyán que se llama así | Manda lo de aquí, y se dice que se ha entendido «sushi» |

## 7. Qué queda por comprobar

La RC5 no se ha usado en ningún aparato. El [protocolo](protocolo-rc5.md) empieza por lo que falló. El estado de cada punto está en el
[registro](incidencias-rc5.md), y lo que no se ha podido hacer, en [`limitaciones.md`](limitaciones.md).

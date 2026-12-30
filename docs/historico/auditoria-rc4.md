# Auditoría de la RC4

Fecha: 28/12/2026. Rama `develop/v2.0-rc4`, creada desde `develop/v2.0-rc3` (`93cb17a`). Lo primero fue medir y revisar la RC3 sin
cambiar nada; lo que apareció después, al trabajar, está en el apartado 4. La auditoría de la RC3 está en
[`historico/auditoria-rc3.md`](auditoria-rc3.md).

## 1. Punto de partida

| Qué | Estado el 28/12/2026 por la mañana |
| --- | --- |
| `main` | Atajo 1.0 (`87e1e0e`). Sin avisos, sin peticiones de cambio y sin trabajo ajeno pendiente |
| Pruebas de la RC3 | 279 unitarias, 11 del servidor y 8 de la generación de datos: todas bien |
| Dependencias | `npm audit`: 0 vulnerabilidades |
| Lugares publicados | 102 millones en 87 países |
| Mapas publicados | 87 países. Otros 111 estaban preparados y sin generar, y 37 territorios, sobre todo islas, no estaban ni en la lista |
| Buscador | En la validación de la RC3, 82 % a la primera y 8 % de falsos exactos: el fallo que más importaba |
| Actualización automática | Preparada y sin activar: hacía falta un fichero en `main` |
| Pruebas en aparatos | Ninguna, ni física ni en un emulador de Android de verdad |

## 2. Lo que no funcionaba en la RC3 aunque se dijera que sí

Son errores de la entrega anterior, encontrados al comprobar sus afirmaciones con otros medios:

| Afirmación de la RC3 | Lo que pasaba | Arreglo y prueba |
| --- | --- | --- |
| El calendario oficial de camiones avisa en la ruta | **No llegaba nunca a la pantalla.** Se guardaba aparte de la ruta y se perdía al copiarla. Las pruebas miraban la función, no la pantalla | Va dentro de la ruta. Recorrido de navegador que lo ve en la tarjeta y en marcha |
| El límite de velocidad que se enseña en camión es el suyo | Era el de los coches. En León–Madrid, la señal marca más de lo que puede ir un camión en 210 de 333 km | Límites por país, masa y tipo de vía (31 países), y las señales propias para camiones |
| Se puede buscar por tipo desde el buscador | Escribir «farmacias» y pulsar Buscar abría sugerencias, no la lista ni el mapa. Y una de cada tres veces, con prisa, la lista salía sin los sitios de los paquetes | Motor único para el buscador y el menú. Prueba que falla con el código viejo |
| La interfaz no se bloquea al escribir | Con paquetes de verdad se paraba 716 ms de mediana por búsqueda (medido con la CPU frenada cuatro veces) | El buscador trabaja en otro hilo: 0 ms de mediana, 88 como mucho |
| Las descargas se pueden parar y seguir | Si el mapa se volvía a publicar entre medias, no se podía seguir nunca | Sigue sola con lo nuevo y conserva lo que no cambia. Prueba con el código nativo |
| El servicio de navegación aguanta | Terminar la ruta justo al empezarla **cerraba la aplicación** en Android; y una descarga cancelada al momento dejaba el aviso puesto | Se para él mismo al arrancar. Prueba que falla con el código viejo |
| Nada queda bajo los botones del sistema | En móviles tumbados, con letra grande y en varios tamaños de tablet había campos y botones fuera de sitio. El aviso de «Sin conexión» se cortaba en casi todos los móviles | Repaso automático de 42 pantallas en siete aparatos, y emuladores de Android |
| Las incidencias de tráfico caducan | Sin conexión se quedaban para siempre | Se avisan como antiguas a los 15 minutos y se quitan a los 60 |
| Las fotos de la guía y los trozos de mapa, solo con wifi | Al abrir la aplicación no se sabía si había wifi o datos móviles hasta que cambiaba la red, y con datos **se bajaban igual** | Lo lee al empezar. Prueba nativa que falla con el código viejo |
| Los países publicados están completos | Ceuta y Melilla no tenían mapa, ni tampoco islas y ciudades de otros países: sus regiones no tienen contorno en los datos con los que se reparte el país | Se buscan en los mapas publicados las 39.464 poblaciones de más de 10.000 habitantes; lo que faltaba se ha vuelto a hacer |
| La ruta se ve entera al calcularla | Con el motor de mapa de los aparatos sin WebGL 2 salía en un cuadrito de 65 × 33 puntos, y en las tablets el panel tapaba una parte | Se mide el hueco que queda en móvil y en tablet, con los dos motores |
| De un país a otro sin conexión | En las redes hechas solo con autopistas y autovías no se llegaba a Sarajevo, Podgorica, Varna, Cancún o Karachi | Entran las carreteras de primer orden donde hacen falta, y se mide a cuántas ciudades llega cada red |

## 3. Decisiones de esta fase

- **Una vara independiente, y cuando deja de serlo, otra.** Los 500 casos de la RC3 ya no son ciegos: se han usado para afinar. Se hizo un juego
  precintado de 624, de fuentes que Atajo no usaba, y se pasó una sola vez. Como el resultado no llegaba a los objetivos se abrió para saber por
  qué, se corrigió lo que era del buscador y se hizo un segundo juego con la misma receta para medirlo. **Se cuentan los dos resultados.**
- **Datos aparte del código.** El tamaño no viene de la aplicación (3,7 MB), sino de los mapas. Se pueden servir desde otro sitio cambiando
  una dirección al compilar ([`google-play.md`](../google-play.md)).
- **Probar en Android de verdad** sin aparatos: nueve emuladores en GitHub Actions, de Android 7 a 16.
- **Nada de pago ni cuentas nuevas.** Lo que no se puede hacer gratis y cumpliendo las condiciones de cada servicio está en
  [`limitaciones.md`](../limitaciones.md).

## 4. Errores de la propia RC4, corregidos antes de entregar

| Error | Efecto | Corrección |
| --- | --- | --- |
| Prohibiciones de entrar en Barcelona al rodearla | Las rondas pasan por dentro del recuadro de la zona de bajas emisiones, que no las incluye | Por vías rápidas no se afirma que esté prohibido |
| La carga del coche eléctrico no cuadraba tras añadir la parada | La ruta cambia al pasar por el cargador | La batería se vuelve a calcular en cada parada ya añadida |
| Horarios franceses «00:00-00:00» en las zonas | Una zona permanente salía como cerrada | Se leen como «siempre» |
| La vuelta atrás de Android 16 rompía Android 7 | La clase no existe allí | Va en un fichero aparte que solo se carga desde Android 13 |
| Los departamentos franceses de ultramar iban como Francia | Guadalupe o Reunión buscaban en el paquete de la metrópoli | Código propio para cada uno |
| El desnivel de una ruta a pie cortada en la frontera | Sumaba un salto que no existe | Ese tramo no cuenta |

## 5. Qué queda por comprobar

Nada de esto se ha hecho en un teléfono, una tablet, un coche ni un camión. El [protocolo](../protocolo-dispositivos.md) dice qué mirar. El
estado de cada incidencia está en [`incidencias-rc4.md`](incidencias-rc4.md) y lo que no se ha podido hacer, en
[`limitaciones.md`](../limitaciones.md).

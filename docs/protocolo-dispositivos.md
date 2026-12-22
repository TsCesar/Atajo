# Protocolo de pruebas en dispositivos físicos

Lo que no se puede probar sin un teléfono y una carretera. Cada prueba indica cómo hacerla y qué se espera; apunta el resultado (✓, ✗ o «no aplica») junto al modelo de teléfono y la versión de Android. **Ninguna de estas pruebas se ha hecho todavía.**

## Equipos recomendados

| Tipo | Ejemplo de perfil | Por qué |
| --- | --- | --- |
| Móvil de gama media reciente | Android 14-16, 6-8 GB | Caso principal |
| Móvil modesto | Android 9-11, 2-3 GB, 4-8 núcleos lentos | Perfil Rendimiento automático, WebGL2 justo |
| Móvil antiguo | Android 7.0-8.1 | Versión mínima |
| Tablet de 8" y de 10" | Horizontal y vertical | Panel lateral y desplazamiento |
| Radio de coche Android o tablet en el salpicadero | 1024×600 o similar | Pantallas de coche, barras del sistema |
| Fabricantes con ahorro agresivo | Xiaomi, Huawei, Samsung | Navegación con pantalla apagada |

Prepara: `Atajo-2.0.0-eval.apk` (se instala aparte) o `Atajo-2.0.0.apk` sobre la 1.0, un soporte para el coche, cargador y otra persona que conduzca mientras tú anotas.

## 1. Instalación y datos

| # | Prueba | Esperado |
| --- | --- | --- |
| 1.1 | Instalar `Atajo-2.0.0.apk` sobre la 1.0 con favoritos y una zona descargada | Instala sin desinstalar; favoritos, casa, trabajo, ajustes y zona siguen ahí |
| 1.2 | Instalar `Atajo-2.0.0-eval.apk` | Aparece «Atajo Eval» aparte; no ve los datos de la normal |
| 1.3 | Primer arranque sin permiso de ubicación | Pide permiso; si se deniega, la app funciona y lo explica |

## 2. Pantalla y barras del sistema

| # | Prueba | Esperado |
| --- | --- | --- |
| 2.1 | Navegación con 3 botones, vertical: abrir ficha, planificador, navegación, ajustes al final | Ningún botón queda bajo la barra |
| 2.2 | Lo mismo en horizontal (botones a la derecha) | Igual |
| 2.3 | Navegación por gestos | Igual; la barra de gestos no tapa nada |
| 2.4 | Tablet en horizontal: abrir gasolineras y desplazar la lista con el dedo | La lista se desplaza; el panel no llega bajo la barra |
| 2.5 | Girar el teléfono con la ficha abierta y navegando | Se recoloca sin perder el estado |
| 2.6 | Teclado abierto en la búsqueda | El campo y los resultados quedan visibles |
| 2.7 | Ventana flotante (PiP) navegando, Android 8+ | Se ve la maniobra; al volver, todo sigue |
| 2.8 | Pantalla con muesca o cámara perforada | Nada importante tapado |

## 3. Ubicación

| # | Prueba | Esperado |
| --- | --- | --- |
| 3.1 | Arrancar al aire libre | Posición en pocos segundos; punto azul normal |
| 3.2 | Arrancar en interior | «Buscando satélites» o posición aproximada marcada como tal, nunca como exacta |
| 3.3 | Conceder solo ubicación aproximada (Android 12+) | Aviso «Ubicación aproximada» con botón para la precisa |
| 3.4 | Desactivar la ubicación del sistema durante la navegación | Aviso claro; al reactivarla, sigue |
| 3.5 | Dejar la app 2 minutos en segundo plano sin navegar y volver | Posición vieja marcada como antigua hasta que llega una nueva |
| 3.6 | Túnel largo (> 1 km) con tráfico fluido | «Posición estimada ±N m»; la posición avanza; al salir se corrige sola |
| 3.7 | Atasco dentro de un túnel | La estimación se detiene cuando el coche para (calibración del acelerómetro) |
| 3.8 | Salida dentro de un túnel (por ejemplo, M-30) | La indicación llega a tiempo o lo más cerca posible |
| 3.9 | Ciudad con edificios altos | Sin saltos de calle a calle; si hay un salto, se corrige con las siguientes posiciones |
| 3.10 | Navegar 30 minutos con la pantalla apagada (fabricante con ahorro agresivo) | La voz sigue; si no, el aviso de ahorro de batería lleva al ajuste correcto |

## 4. Rendimiento y batería

| # | Prueba | Esperado |
| --- | --- | --- |
| 4.1 | Gráficos en Automático en cada teléfono | Ajustes indica el perfil elegido y el motivo |
| 4.2 | Activar el ahorro de batería de Android | En menos de un minuto pasa a Ahorro |
| 4.3 | Mover y acercar el mapa en cada perfil | Fluidez aceptable; Rendimiento y Ahorro más ágiles |
| 4.4 | 30 minutos navegando en Equilibrado y en Ahorro, mismo trayecto, brillo fijo | Apuntar el % de batería gastado en cada uno |
| 4.5 | Mapa quieto 10 minutos sin navegar, pantalla encendida | Gasto de batería y temperatura apreciablemente menores que en la 1.0 |
| 4.6 | Arranque en frío | Tiempo hasta ver el mapa (cronómetro) |

## 5. Conexión (Hybrid)

| # | Prueba | Esperado |
| --- | --- | --- |
| 5.1 | Modo avión navegando | «Sin conexión: sigo con la ruta…»; voz e indicaciones siguen; mapa guardado de la ruta visible |
| 5.2 | Salirse de la ruta sin conexión | Lo indica y guía hacia la ruta; no se bloquea |
| 5.3 | Volver a tener conexión | Se quita el aviso; tráfico al día; recalcula si hacía falta |
| 5.4 | Zona con una raya de cobertura | «Conexión débil» sin bloquear nada |
| 5.5 | Descargar una zona con datos móviles | Pregunta antes |
| 5.6 | Comprobar y actualizar una zona en modo avión | Dice cuántas partes faltan sin borrar nada |

## 6. Funciones nuevas

| # | Prueba | Esperado |
| --- | --- | --- |
| 6.1 | Viaje de más de 2 h por autovía con «Proponer paradas: Solo si hace falta» | Propone un área de descanso tras unas 2 h, nunca en una maniobra; «Añadir parada» la inserta y sigue guiando |
| 6.2 | Descartar una propuesta | No vuelve a proponer ese tipo en 45 minutos |
| 6.3 | Activar Smart ETA y hacer 3 viajes conocidos | A partir del tercero, la hora de llegada lleva el destello y se acerca más a la real |
| 6.4 | Qué ver cerca en una ciudad con monumentos | Lista con fotos; la ficha muestra autor y licencia; la guía por voz se pausa con una indicación de conducir |
| 6.5 | Enlace `atajo://navigate?...` desde otra app con la app cerrada y abierta | Empieza a guiar; con una ruta en curso, pregunta |
| 6.6 | Exportar mis datos e importar favoritos en otro teléfono | El archivo se guarda donde se elige; los favoritos aparecen |

## 7. Voz

| # | Prueba | Esperado |
| --- | --- | --- |
| 7.1 | Llamada telefónica durante una indicación | No habla encima de la llamada |
| 7.2 | Música sonando | Baja la música para hablar y la recupera |
| 7.3 | Bluetooth del coche | La voz sale por el coche |

## Cómo informar

Por cada ✗: teléfono, Android, perfil gráfico, qué se hizo, qué pasó, captura o vídeo y hora (para cruzarla con el registro). Para fallos de posición, una captura de pantalla del aviso de ubicación ayuda mucho.

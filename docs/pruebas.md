# Pruebas de Atajo 2.0.0-RC5

Qué se ha ejecutado, con qué resultado y qué no demuestra. Las de la RC4 están en [`historico/pruebas-rc4.md`](historico/pruebas-rc4.md); los casos obligatorios, uno a uno, en
[`casos-obligatorios.md`](casos-obligatorios.md), y el estado de cada incidencia, en el [registro](incidencias-rc5.md).

**Ninguna de estas pruebas es física.** La RC4 sí se probó en una tablet, y falló en cosas que estas pruebas daban por buenas. Por eso se han cambiado: ahora los gestos son toques de verdad, el Android
simulado corta los ficheros como el real y cada arreglo lleva una prueba que falla con la RC4. Aun así, la RC5 es una candidata hasta que pase el [protocolo](protocolo-rc5.md).

## 1. Resumen

Compilación final: `versionCode` 20005, 30/12/2026, rama `develop/v2.0-rc5`, Node.js 22 y Chromium.

| Conjunto | Qué ejecuta | RC4 | RC5 | Con qué datos |
| --- | --- | ---: | ---: | --- |
| Tipos | `npx tsc --noEmit` | Sin errores | Sin errores | — |
| Unitarias | `npm test` | 456 de 456 | {{UNIT}} | De prueba, con muestras reales de cada fuente |
| Servidor de avisos | `node --test` en `server/` | 11 de 11 | {{SERV}} | De prueba |
| Generación de datos | `python3 -m unittest` en `tools/atlas/` y `tools/mundo/` | 44 de 44 | {{PY}} | De prueba |
| Navegador | [`flows.mjs`](../web/test/e2e/flows.mjs): la aplicación compilada, con toques reales | 91 de 91 recorridos | {{GL2}} | Simulados |
| Navegador, sin WebGL 2 | Los mismos recorridos con el motor de mapa anterior | 91 de 91 | {{GL1}} | Simulados |
| Navegador, con España publicada en dos partes | Los mismos, leyendo el país de hace un mes y, encima, lo que ha cambiado | 91 de 91 | {{MAS}} | Simulados |
| Todas las pantallas | [`pantallas.mjs`](../web/test/e2e/pantallas.mjs): nada cortado, tapado, encima de otra cosa ni que se mueva de lado, en siete aparatos | 301, sin problemas | {{PANT}} | Simulados |
| Las pantallas en otros idiomas | Lo mismo con `IDIOMA=` | — | {{IDIO}} | Simulados |
| Android simulado | [`native.mjs`](../web/test/e2e/native.mjs): las clases Java del APK en diez versiones, de Android 7 a 16 | 97 de 97 | {{NAT}} | Simulados |
| Actualizar sin perder nada | Desde la 1.0, la RC1, la RC2, la RC3 y la RC4 | 20 de 20 | {{UPG}} | Guardados por cada versión de verdad |
| **Emuladores de Android** | [`probar.mjs`](../tools/emulador/probar.mjs): el APK instalado en diez aparatos virtuales | 136 de 136 | **{{EMU}}** | **Servicios reales**, GPS del emulador |
| **Sondas en emulador** | Ventanas, ratos largos sin internet, mapa descargado y entrada, con la RC4 y la RC5 | — | [Apartado 4](#4-las-sondas) | **Reales** |
| **Banco del buscador** | 500 búsquedas conocidas y {{NPRE}} que nadie había visto, RC4 y RC5 a la vez | [RC4](historico/busqueda-rc4.md) | [`busqueda.md`](busqueda.md) | **Reales** |
| **Casos obligatorios** | [`casos.ts`](../tools/informes/casos.ts) con los ficheros publicados | 313 de 313 | {{CASOS}} | **Reales** |
| Rendimiento | RC3, RC4 y RC5 por turnos en la misma máquina | [RC4](historico/rendimiento-rc4.md) | [`optimizacion-rc5.md`](optimizacion-rc5.md) | Simulados |
| APK y App Bundle | Paquete, versión, permisos, firma y código | Correcto | {{APK}} | — |
| Teléfonos, tablets, coche y camión | [RC5](protocolo-rc5.md), [aparatos](protocolo-dispositivos.md), [carretera](protocolo-carretera.md) | Una tablet: 33 incidencias | **Sin ejecutar** | Físicas |

## 2. Lo que tenía que conservarse

El encargo pide una prueba específica de cada cosa que se valoró bien en la tablet. Todas pasan, con los dos motores de mapa:

| Lo que gustó | Prueba |
| --- | --- |
| De pie y tumbada | «la ruta entera se ve en el hueco que deja el panel, de pie, tumbado y en tablet»; todas las pantallas en siete aparatos; girar en plena ruta en los emuladores |
| Nuevo menú «Más» | «todas las categorías por grupos, con las nuevas»; «vertical: se sube la hoja con el dedo…» |
| Ajustes por funciones | «ajustes: doce categorías, cada una abre lo suyo, y volver no se pierde» |
| Búsqueda directa por categorías | «“veterinarios” e Intro, sin elegir nada: mapa y lista a la vez…»; «categorías del buscador: el botón Buscar, el menú y la voz dan lo mismo» |
| Resultados por países | «resultados por países: los de aquí primero y los de fuera, en su país» |
| Búsquedas internacionales | «lo más conocido del mundo sale en su país…»; «un sitio de otro país sale desde Madrid al pulsar Buscar…» |
| «Farmacias abiertas ahora» | «categorías con matices: abiertas ahora, cocina y ciudad, baratas y otro país» |
| Atajo Explore desde los dos menús | «qué ver cerca: el mismo botón en el inicio y en el menú…» |
| Fotos y descripciones | La misma, con el autor de cada foto; `sights.test.ts` |
| Itinerarios automáticos | «qué ver: elegir sitios, itinerario por días con horas y presupuesto…» |
| Editar itinerarios | «viaje accesible: … añadir cualquier sitio, ordenar y cambiar de día»; «cambiar un itinerario: la papelera pregunta y se puede deshacer; arrastrar por el asa…» |
| Una región, una descarga | «mapas del mundo: una comunidad por su nombre es una sola descarga…» |
| Pausa y reanudación | «mapas del mundo: un país entero es una sola descarga, con pausa, reanudación y borrado»; nativa «regiones: descarga reanudable…» |
| Buscar sin conexión | «sin conexión: busca, calcula la ruta y navega con la región descargada»; en emuladores, Andorra en modo avión |
| Volver a tener internet | «se va y vuelve la conexión tres veces en plena ruta…»; «al volver la conexión aparece el mapa que faltaba…» |

## 3. Los emuladores, uno a uno

{{EMUTABLA}}

Los dos primeros llevan de fábrica un WebView de 2016 y de 2020, más viejo que el que necesita Atajo: lo que se comprueba es que lo explica. En un teléfono lo pone al día la tienda.

En los demás, en cada uno: **se instala encima de la RC4 y conserva lo guardado**; permiso y posición; **arrastrar el mapa con un dedo y ampliarlo con dos**; «farmacias» e Intro; otra búsqueda con la aplicación
recién abierta; un sitio por su nombre; qué ver cerca; un enlace de otra aplicación, la ruta y empezar a navegar; navegar con el GPS del emulador; girar en plena ruta; apagar la pantalla; quitar la red y
devolverla; cerrar la aplicación y retomar la ruta; matar el proceso con la pantalla encendida y apagada; el botón atrás; los ajustes de pie y tumbados; descargar Andorra y usarla sin red; **la aplicación en
alemán desde los ajustes de Android**; memoria y fallos en el registro. En la tablet de 7 pulgadas, además, descargar sin sitio.

**Lo que no dicen.** Dibujan con el procesador: ni fluidez, ni batería, ni calor. Su GPS no falla nunca. Y no tienen las capas de cada fabricante, que es donde falló la RC4 al cambiar de ventana: aquí la RC4 no
falla.

## 4. Las sondas

{{SONDAS}}

## 5. Lo que han encontrado

| Error | Quién lo encontró | Qué pasaba | Arreglo |
| --- | --- | --- | --- |
| **El mapa no seguía al dedo** | César, en su tablet. Después, un programa que mueve el mapa con toques | La RC4 cambiaba la resolución al tocarlo, y eso cancela el gesto | Con un dedo en el mapa no cambia nada; seis recorridos que fallan con la RC4 |
| **El mapa descargado salía en blanco en Android** | Mirar las capturas de los emuladores sin internet | La WebView cortaba otra vez unos trozos que ya iban cortados. Desde la RC2 | El trozo va en la dirección. El Android simulado imita ahora a la WebView |
| **«Sin señal GPS» con señal** | César. Después, un receptor simulado que da una posición cada tres segundos | El aviso saltaba a los 2,2 s | Seis segundos, y siete causas distintas |
| Un cambio de hora a media ruta dejaba sin posición | Repasar qué usa el reloj del teléfono | Las posiciones nuevas parecían viejas | Un reloj que no salta |
| **«Buscando satélites» para siempre con el mapa a la vista** | Una tablet virtual que estuvo así ochenta segundos, una vez en veintitrés pasadas | Un receptor colgado solo se volvía a pedir en ruta. Y el diagnóstico no lo apuntaba | Se vuelve a pedir siempre, y consta |
| Receptores que atrasan su reloj o dicen cero metros de error | Repasar cada motivo por el que se tira una posición | No servía ninguna | Se corrige el atraso si llegan en directo, y cero es «no se sabe» |
| Cerrar el aviso del permiso sin contestar mandaba a los ajustes | Una sonda en la que Android no llegó a enseñarlo | Contaba como un «no» | Se vuelve a pedir |
| **«Karting GP León» sí está en un dato abierto** | Mirar con calma las capturas de los emuladores: salía el segundo | El municipio pegado al nombre, y no se preguntaba por tipo | El primero, por su nombre y por lo que es |
| Con los perfiles ligeros se trabajaba más que con los otros | Medir cada perfil por separado | Recolocaban todos los rótulos en cada imagen | Cada 0,4 segundos |
| **2.000 bares y casas rurales, en el centro de su ayuntamiento** y no en su pueblo | Buscar «bar de Barrillos de Curueño» con los datos ya publicados | El registro guardado de la RC4 no decía el pueblo, y se aprovechaba | Lo guardado con reglas anteriores se vuelve a leer, y «Barrillos» se reconoce como Barrillos de Curueño |
| Escribir volvía a parar la pantalla | Medir después de añadir 66 idiomas | Entender lo escrito pasó de 0,3 a 26 ms por letra | Índices y otro hilo: 3 ms |
| **La primera búsqueda esperaba a preparar 66 idiomas** | Leer, segundo a segundo, qué hacía el emulador más lento. Después, limitar aquí el procesador de todo el navegador | Hasta diez segundos sin pedir nada, también para «farmacias» | Un tipo de sitio se reconoce sin cargar nada, y lo demás se prepara cediendo el turno |
| **Nombres que se leían como tipos de sitio en otra lengua** | Un juego de búsquedas nuevas, y luego 19.000 nombres reales de 47 países | «Hotel Central» eran los hoteles de Centro; estaciones y aeropuertos, peor que en la RC4 | Un nombre se busca antes como nombre |
| Con «shushi», «Más lejos» encima de restaurantes de al lado | Mirar las capturas con datos de verdad | Hay una ciudad de Azerbaiyán que se llama así | Se propone sushi, con lo de aquí |
| En la tablet grande el mapa tardaba más de seis segundos en ajustarse a la ventana | Las sondas de ventanas | Se esperaba en proporción a lo que cuesta dibujarlo | Medio segundo como mucho |
| La animación de entrada retrasaba el arranque | Una sonda que abre las dos versiones por turnos | De 0,8 a 2,5 s más en un emulador | La hace el sistema en su proceso |
| Fechas como «M01 Thu» en gallego y euskera | El repaso de pantallas en cada idioma | Android no trae esos idiomas | Atajo lleva los suyos |
| Un mapa publicado se podía cambiar por otro más pequeño o más viejo | Preparar la tarea automática | Nada comparaba el nuevo con el anterior | Se compara el tamaño, las zonas y la fecha, y se guardan tres generaciones |

## 6. Recorridos

**Navegador** (los mismos con los dos motores de mapa):

{{LISTA}}

**Android simulado:**

{{LISTANAT}}

## 7. APK y App Bundle

{{PAQUETES}}

Los tres llevan el mismo código, el de los recorridos de arriba. Dentro no hay claves de firma, contraseñas ni credenciales de ningún servicio.

## 8. Actualización desde versiones anteriores

Cada versión anterior, compilada de verdad, guarda con su propia interfaz casa, favoritos, ajustes, mapas o viajes. Después se abre la RC5 sobre ese mismo almacenamiento, como al actualizar en el teléfono, y se
comprueba que todo sigue ahí. En los emuladores se hace además con la instalación de verdad: el APK de la RC5 encima del de la RC4.

## 9. Repetirlas

```bash
cd web && npm ci && npx tsc --noEmit -p . && npm test    # TZ=America/New_York npm test: con el teléfono en otro huso
npm run build && node test/e2e/flows.mjs                 # MOTOR=gl1 para el motor anterior; LUGARES_MAS=1 para España en dos partes
node test/e2e/pantallas.mjs                              # todas las pantallas; IDIOMA=de en otro idioma
bash ../android/build.sh && bash ../android/simulator/build.sh && node test/e2e/native.mjs 24,26,28,29,30,31,33,34,35,36
cd ../server && node --test server.test.mjs
cd .. && python3 -m unittest tools/atlas/test_*.py && python3 -m unittest tools/mundo/test_*.py
```

Los emuladores se lanzan cambiando [`tools/emulador/lote.txt`](../tools/emulador/lote.txt) en la rama de desarrollo; las sondas, con [`sondas.txt`](../tools/emulador/sondas.txt), y el banco del buscador, con
[`tools/search-bench/pasada.txt`](../tools/search-bench/pasada.txt).

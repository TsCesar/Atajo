# Registro de incidencias de la RC5

Dos listas: las **33 de la RC5**, que salieron de probar la RC4 en una tablet, y las **48 originales**, con su estado puesto al día.

César probó la RC4 en una 3RTablet con Android 13. Es la primera vez que Atajo se usa en un aparato de verdad, y esa prueba manda sobre las automáticas: varias
cosas que la RC4 daba por buenas no lo estaban, y aquí se corrige su estado.

**La RC5 todavía no la ha usado nadie en un aparato.** Se ha comprobado con pruebas automáticas, con un Android simulado y con emuladores de Android
([`pruebas.md`](pruebas.md)). Lo que solo se puede saber en un aparato o en la carretera se dice, y está en el [protocolo](protocolo-rc5.md).

## Las 33 de la RC5

| Estado | Significa | Cuántas |
| --- | --- | ---: |
| **Corregida** | Se ha encontrado la causa, se ha arreglado y hay una prueba que falla con la RC4 y pasa con la RC5, o se ve con datos reales | 18 |
| **Corregida, a confirmar** | Lo mismo, pero el síntoma era del aparato (fluidez, tacto, señal, ventanas): se cierra cuando lo confirme la prueba física | 13 |
| **Parcial** | Una parte está y se dice cuál no | 2 |

### Lo que comparten

Muchas venían del mismo sitio. Arreglar la causa las arregla juntas, y por eso no hay 33 parches.

| Causa | Incidencias |
| --- | --- |
| Al tocar el mapa, la aplicación cambiaba su resolución, y cambiar el tamaño del lienzo cancela el gesto en marcha | 002, 003, 010, 016 y parte de 004 |
| Los mapas y lugares descargados llegaban mal cortados a la página: la WebView aplica dos veces la cabecera `Range` | 025 y parte de 026 (mapa en blanco sin conexión) |
| Las cuentas sin conexión (ruta, dirección, búsqueda) se hacían en el mismo hilo que la pantalla | 004, 025, 021 |
| Un hueco de dos segundos sin posición se anunciaba como «Sin señal GPS» | 026, 033 |
| El buscador comparaba letras y no entendía lo que se pedía | 007, 008, 009, 012, 013, 014, 015, 020 |
| Cada pantalla se desmontaba al salir y se volvía a hacer al volver | 001, 005, 006, 027 |
| Nadie le decía a la página que su hueco había cambiado hasta que se tocaba | 030, 031, 032 |

### Una por una

| ID | Incidencia | Prioridad | Causa | Qué se ha hecho | Cómo se ha comprobado | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| RC4-001 | Combinar el diseño de ajustes de la RC3 y la RC4 | Alta | La RC4 ordenó los ajustes y perdió por el camino las tarjetas y el aire de la RC3 | Tarjetas, iconos y espacios de la RC3 con las doce categorías de la RC4, rehechos y no copiados ([`settings.tsx`](../web/src/ui/settings.tsx)) | Recorrido «ajustes: doce categorías…»; repaso de pantallas | Corregida |
| RC4-002 | El mapa no se mueve | Crítica | Con el dedo puesto, la RC4 llamaba a `setPixelRatio`, que cambia el tamaño del lienzo y reinicia los gestos. **Demostrado**: el mapa seguía el 0 % del recorrido del dedo en los nueve cruces de aparato y perfil; quitando solo esa llamada volvía al 122 % | Con un dedo en el mapa no cambia ni la resolución, ni el estilo, ni la cámara: espera a que se levante ([`view.ts`](../web/src/map/view.ts)) | [`dedo.mjs`](../web/test/perf/dedo.mjs): RC4 0 %, RC5 64–111 % según el aparato, como la RC3. Seis recorridos, con los dos motores de mapa: la RC4 falla cinco y seis | Corregida, a confirmar |
| RC4-003 | Iconos borrosos durante los gestos | Alta | La misma | La nitidez se decide con el mapa quieto y no va y viene | El mismo programa: 100 % de la nitidez durante el gesto | Corregida, a confirmar |
| RC4-004 | Regresión general de rendimiento | Crítica | Suma de varias: trabajo de más por imagen, cuentas en el hilo de la pantalla, y la línea de la ruta troceada en unas cincuenta teselas que se rehacían tres veces por segundo | Ver el [informe de optimización](optimizacion-rc5.md) | Trabajo por imagen al mover el mapa: de 14,4 a 9,0 ms. Conduciendo, la página parada, de 12 a 6 s de cada 20, con el procesador frenado seis veces | Corregida, a confirmar |
| RC4-005 | Los menús vuelven al principio | Alta | La pantalla de antes se destruía | Queda debajo, quieta, y al volver es la misma: posición, apartados abiertos y todo ([`layers.tsx`](../web/src/ui/layers.tsx)) | Recorridos «al volver de una opción se está donde se estaba…» y «la lista de resultados y el buscador, al volver…» | Corregida |
| RC4-006 | Desalineación en «Cómo aciertan tus viajes» | Media | Dos columnas sin rejilla común | Una tabla de verdad; revisados los demás ajustes. Los rótulos largos ya no se meten debajo de su control | Recorrido «llegada según tus viajes…»; el repaso de pantallas mide solapes | Corregida |
| RC4-007 | Karting GP León | Crítica | Solo consta en el mapa topográfico del IGN, y su callejero lo contesta con el municipio pegado al nombre: no se daba por exacto. Pedido por el tipo y el pueblo no salía | El municipio no es parte del nombre, y al callejero oficial se le pregunta también por tipo y municipio cuando en los paquetes hay poco ([`official.ts`](../web/src/search/official.ts)). Si no contesta, salen los kartings de allí y se dice que no es ese nombre | Con los servicios de verdad, en ocho emuladores: «Karting GP León» sale el primero y se abre; «karting de Valdesogo» enseña los de allí. `search.test.ts` con las respuestas reales; recorrido «el callejero oficial sabe de sitios que no están en ningún paquete…» | Corregida, a confirmar sobre el terreno que el punto del IGN es el del circuito |
| RC4-008 | Búsqueda descriptiva | Alta | Solo se buscaban nombres | «Bar de Barrillos del Curueño», «restaurante cerca de la catedral», «gasolinera de la A-6»: tipo, relación y lugar ([`intent.ts`](../web/src/search/intent.ts)) | `sentido.test.ts`; recorridos «gasolineras de una carretera…» y «erratas, cosas de la calle, una aldea…» | Parcial: **«El Gato Negro» de Barrillos no está en ninguna fuente abierta**. El que consta allí, en un registro de la Junta, es Acari, y sale el primero |
| RC4-009 | Sinónimos, abreviaturas y erratas | Alta | Una lista corta de palabras | 230 tipos de sitio con unas 5.000 formas de pedirlos ([`sense.ts`](../web/src/search/sense.ts), [`words.ts`](../web/src/search/words.ts)) | `sentido.test.ts`, `search.test.ts` | Corregida |
| RC4-010 | Los botones no responden durante el gesto | Crítica | La misma que 002 | El mismo arreglo | Recorrido «el mapa sigue al dedo con sitios en el mapa y la lista abierta, y el botón de buscar aquí contesta a la primera» | Corregida, a confirmar |
| RC4-011 | Internacionalización | Alta | Todos los textos estaban dentro del código, en español | Textos fuera del código, con plurales, unidades, fechas y dirección de lectura de cada idioma. Nueve idiomas y una variante ([inventario](idiomas.md)) | `idiomas.test.ts`; un idioma inventado que marca lo que se escape; pantallas en varios idiomas | Parcial: **las traducciones son nuestras y nadie nativo las ha revisado**. Faltan la mayoría de los idiomas del mundo |
| RC4-012 | Lenguaje coloquial en otros idiomas | Alta | Solo se entendía el español y algo de inglés | 32.600 palabras en 66 idiomas y las formas de pedir en 39 ([`tongues.ts`](../web/src/search/tongues.ts), [`frames.ts`](../web/src/search/frames.ts)) | 192 búsquedas en 40 idiomas: la RC4 acierta 23 y la RC5, 187. Y al revés: de 19.202 nombres de establecimientos de 47 países, 25 se toman por otra cosa en otro lugar ([buscador](busqueda.md)) | Corregida |
| RC4-013 | Interpretar por el contexto | Alta | «Chinos» era solo un nombre | Si puede ser varias cosas, se enseñan los sentidos con lo que hay cerca de cada uno. «En el centro» es el de la población que se dice, o el de donde se está | Recorrido «chinos: los dos sentidos…»; `sentido.test.ts` | Corregida |
| RC4-014 | Filtros inteligentes | Alta | Pocos y siempre los mismos | Los de cada búsqueda: abierto ahora, de guardia, barato, accesible, en la ruta… y «¿O buscabas…?» | Recorridos de categorías con matices y de filtros | Corregida |
| RC4-015 | Erratas con contexto geográfico | Alta | Una errata se buscaba en todo el mundo | Primero, lo que se parece y está al lado | Un negocio de cerca escrito con una errata: el primero en el 71 % de los casos con la RC4 y en el 85 % con la RC5 (1.280 erratas que no se habían mirado). Delante uno de otro país: del 6,7 al 2,3 % | Corregida |
| RC4-016 | Zoom con dos dedos | Crítica | La misma que 002 | El mismo arreglo | `dedo.mjs`: RC4 0 %; RC5, del 89 al 95 % de lo que se abren los dedos | Corregida, a confirmar |
| RC4-017 | Animación al preparar un itinerario | Media | No había | Se ve lo que de verdad se está haciendo (sitios, horarios, calles), se puede cancelar y no retrasa nada ([`prepare.tsx`](../web/src/ui/prepare.tsx)) | Recorrido «preparar un viaje…» | Corregida |
| RC4-018 | Editar y arrastrar paradas | Alta | Flechas pequeñas para subir y bajar | Asa para arrastrar, papelera que se puede deshacer, y lo mismo con teclado o lector de pantalla ([`drag.ts`](../web/src/ui/drag.ts)) | Recorrido «cambiar un itinerario…» | Corregida |
| RC4-019 | Modo de llegada turística | Alta | Al llegar solo decía «Has llegado» | La ruta espera, se enseña el sitio con lo que hay que saber y se sigue cuando se pide ([`visit.tsx`](../web/src/ui/visit.tsx)) | Recorrido «el día de un viaje, visita a visita…» | Corregida, a confirmar |
| RC4-020 | Turismo de cualquier país | Alta | La guía solo miraba alrededor | Monumentos, ciudades, regiones y tipos de cualquier país, desde cualquier sitio ([`find.ts`](../web/src/explore/find.ts)) | 60 búsquedas desde León con datos reales: 57 bien | Corregida |
| RC4-021 | Explore lento | Alta | Se rehacía entero cada vez y pedía demasiado antes de pintar | Lo ya visto sale al momento; primero, lo que se ve | Reabrir la guía: de 241 a 68 ms y de 916 ms de página parada a 60, con el procesador frenado cuatro veces | Corregida, a confirmar |
| RC4-022 | Mapas sin conexión en el menú completo | Alta | Solo estaba en un sitio | El mismo gestor, desde los dos menús y desde Ajustes | Recorrido «mapas sin conexión: el mismo gestor desde el menú completo…» | Corregida |
| RC4-023 | Descargas con animación | Media | Una barra de texto | Progreso de verdad, por partes, con pausa y lo que falta. Si se corta, lo dice ([`download.tsx`](../web/src/ui/download.tsx)) | El mismo recorrido | Corregida |
| RC4-024 | Todos los territorios y ciudades del mundo | Alta | 235 territorios, buscados solo por su nombre en español | 239 publicados, por cualquiera de sus nombres en 50 idiomas; un pueblo que no está en la lista lleva a su zona | Recorrido «territorios dentro de los de otro país…» | Corregida. Bouvet, una isla sin habitantes ni mapa, consta como «sin generar» |
| RC4-025 | Lento sin conexión | Crítica | Lo descargado no se leía bien (**confirmado en un emulador**) y las cuentas paraban la pantalla | Lectura por trozos exacta; cuentas en su propio hilo; búsqueda de rutas entre tres y seis veces más rápida ([`offline.worker.ts`](../web/src/offline/offline.worker.ts)) | León–Astorga con el procesador frenado seis veces: la ruta, de 1.523 a 505 ms; página parada, de 4.091 a 971 | Corregida, a confirmar |
| RC4-026 | Aviso de GPS perdido sin internet | Crítica | Avisaba a los 2,2 s sin posición; si el reloj del teléfono cambiaba, tiraba posiciones buenas; empezar una ruta reiniciaba el receptor, y se tiraban las de los receptores que atrasan su reloj o dicen cero metros de error | Se espera lo que tarda un receptor normal, reloj que no salta, el receptor no se apaga y su atraso se corrige si las posiciones llegan en directo ([`fixes.ts`](../web/src/nav/fixes.ts), [`Locator.java`](../android/app/src/main/java/app/atajo/Locator.java)) | Cinco recorridos y cuatro pruebas nativas; una hora sin internet en un emulador, sin un solo aviso; la primera posición, 136 veces seguidas en tres emuladores | Corregida, a confirmar |
| RC4-027 | Animaciones de menús | Media | Los cambios eran secos | Las hojas pasan de una a otra y lo que se cierra se ve irse, solo con posición y transparencia ([`motion.ts`](../web/src/ui/motion.ts)) | Recorrido «cuánto se mueve la aplicación…» | Corregida |
| RC4-028 | Animación al empezar a navegar | Media | No había | El trazo de Atajo recorre la pantalla mientras la cámara baja a la ruta. No espera a nada | Recorrido «navegar con GPS…» | Corregida |
| RC4-029 | Entrada a Explore | Media | No había | «Descubriendo»: sale lo que se va encontrando, y no tapa nada si ya hay sitios | Recorrido «Explore: al entrar se ve cómo descubre…» | Corregida |
| RC4-030 | No se reajusta al minimizar | Alta | La página no se enteraba de su nuevo tamaño hasta que se tocaba | Android le avisa, y el mapa se mide otra vez al volver ([`view.ts`](../web/src/map/view.ts), [`MainActivity.java`](../android/app/src/main/java/app/atajo/MainActivity.java)) | Recorrido «la ventana cambia de tamaño…»; once cambios de ventana en emuladores | Corregida, a confirmar. En los emuladores tampoco fallaba la RC4: el fallo es del aparato |
| RC4-031 | Tarda en volver | Alta | Se volvía a cargar todo | Se vuelve a la misma pantalla, con la misma ruta y el mismo mapa | En los emuladores no se pierden ni la página ni el mapa, y si Android ha cerrado la aplicación vuelve a la misma pantalla. **El tiempo no mejora con claridad**: de 2 a 5 segundos en las dos versiones, según la pasada | Corregida, a confirmar. El tiempo solo se puede juzgar en un aparato |
| RC4-032 | Ventana flotante | Alta | La misma que 030 | La misma; en la flotante se ve la ruta y no un ajuste que se quedó abierto | Recorrido «minimizar en ruta con los ajustes abiertos…»; en los emuladores se ajusta sola en 1 o 2 segundos, como la RC4 | Corregida, a confirmar |
| RC4-033 | Posible pérdida larga de GPS sin internet | Crítica, sin confirmar | **No se ha podido reproducir**: en una hora sin internet en un emulador no falla ninguna de las dos versiones. Un receptor de verdad sin internet pierde la ayuda de la red y tarda más en fijar la posición | Vigilante que vuelve a pedir la posición si el receptor se cuelga con satélites a la vista, en ruta y mirando el mapa; con internet se guardan las órbitas para otro rato; un registro propio de cómo ha ido la señal, también de una primera posición que no llega, con horas, esperas y satélites y sin posiciones, para copiar y enviar ([`skylog.ts`](../web/src/nav/skylog.ts)) | Pruebas nativas «si el receptor se cuelga…» y «empezar una ruta no apaga el receptor…»; `senal.test.ts` | Corregida, a confirmar **solo en un aparato, sin internet y durante un rato largo** |

## Las 48 originales

| Estado | Significa | Cuántas |
| --- | --- | ---: |
| **Validada en un aparato** | César la ha usado en su tablet con la RC4 y funciona. La RC5 la conserva, con una prueba específica | 6 |
| **Validada** | Comprobada con datos, servicios o Android reales, además de las pruebas automáticas | 12 |
| **Falta la prueba física** | Con pruebas automáticas que pasan, a la espera de un aparato o de la carretera | 17 |
| **Parcial** | Una parte funciona y se dice cuál no | 9 |
| **Pendiente** o **bloqueada** | Sin hacer, o depende de un tercero, un pago o una autorización | 4 |

«Prueba física» es la de César con la RC4. Donde pone que falló, la columna siguiente dice qué incidencia de la RC5 lo arregla.

| Nº | Incidencia | En la RC4 | Prueba física de la RC4 | Ahora | Qué ha cambiado |
| ---: | --- | --- | --- | --- | --- |
| 1 | Ubicaciones desconocidas | Parcial | Falló con tres sitios | Parcial | Diez registros más de España, 24.000 establecimientos de turismo situados por su dirección, y si el nombre no consta se busca lo que se parece (007, 008). Lo que no está en ninguna fuente abierta sigue sin salir |
| 2 | Resultados exactos incorrectos | Parcial | — | Parcial | 1,2 % de falsos exactos en 500 búsquedas (la RC4, 1,4 %). El objetivo, menos del 1 %, no se cumple |
| 3 | Errores del buscador | Validada | — | Validada | Entiende lo escrito en el hilo de búsqueda, no en el de la pantalla |
| 4 | Cobertura municipal | Validada | — | Validada | También las aldeas y barrios sin ayuntamiento |
| 5 | Orden por cercanía | Validada | — | Validada | — |
| 6 | Establecimientos sin actualizar | Parcial | — | Parcial | 20.824 establecimientos de España confirmados por registros oficiales |
| 7 | Mensajes técnicos de búsqueda | Validada | — | Validada | — |
| 8 | Cobertura turística | Parcial | Bien valorada | Parcial | Se busca en cualquier país (020) |
| 9 | Diferencias entre menús turísticos | Validada | Bien: «acceso desde ambos menús» | Validada en un aparato | — |
| 10 | Fotografías ausentes | Parcial | Bien en lo probado | Parcial | — |
| 11 | Descripciones ausentes | Parcial | Bien en lo probado | Parcial | El artículo, en el idioma de cada uno si existe |
| 12 | Itinerarios incoherentes | Validada | Bien: «creación automática» y «edición» | Validada en un aparato | Se arrastran las visitas, se deshace y se ve cómo se prepara (017, 018) |
| 13 | Interacción turística | Validada | Lenta | Falta la prueba física | Rehecha para que lo visto salga al momento (021) |
| 14 | Botón «Qué ver cerca» | Validada | Bien | Validada en un aparato | — |
| 15 | Mensajes sin resultados | Validada | — | Validada | — |
| 16 | Descargas fragmentadas | Validada | Bien: «una sola operación», «pausa y reanudación» | Validada en un aparato | Ahora se ve por dónde va (023) |
| 17 | Descarga de cualquier país | Validada | — | Validada | De 235 a 239 territorios (024) |
| 18 | Navegar sin conexión entre regiones | Falta la prueba física | — | Falta la prueba física | — |
| 19 | Pasar de con a sin conexión | Falta la prueba física | Bien al volver internet; lento sin él | Falta la prueba física | Lo descargado se lee bien y las cuentas no paran la pantalla (025) |
| 20 | Actualización automática de mapas | Parcial | — | Validada | **Los mapas publicados ya se rehacen solos**, unos seis países al día, con sus comprobaciones ([datos](live-places.md#lo-demás-que-se-actualiza-solo)) |
| 21 | Detectar la ubicación | Falta la prueba física | — | Falta la prueba física | — |
| 22 | Imprecisión | Falta la prueba física | — | Falta la prueba física | — |
| 23 | Túneles | Falta la prueba física | — | Falta la prueba física | — |
| 24 | Recuperar la señal | Falta la prueba física | Avisaba de que no había señal sin internet | Falta la prueba física | 026 y 033 |
| 25 | Hora de llegada que aprende | Falta la prueba física | Tabla mal alineada | Falta la prueba física | 006 |
| 26 | Recomendaciones de paradas | Falta la prueba física | — | Falta la prueba física | La respuesta hablada se entiende en cada idioma |
| 27 | Recalcular al añadir paradas | Validada | — | Validada | — |
| 28 | Tráfico en tiempo real | Parcial | — | Parcial | — |
| 29 | Tirones al hacer zoom | Falta la prueba física | **Falló**: no hacía zoom | Falta la prueba física | 016 |
| 30 | Rendimiento en aparatos modestos | Falta la prueba física | **Falló**: más lenta que la RC3 | Falta la prueba física | 004 |
| 31 | El menú se movía de lado | Validada | Bien | Validada en un aparato | Repasado otra vez, y en otros idiomas |
| 32 | Botones tapados por los de Android | Falta la prueba física | — | Falta la prueba física | — |
| 33 | Tamaños de pantalla | Falta la prueba física | Bien de pie y tumbada; mal en ventanas | Falta la prueba física | 030 y 032 |
| 34 | Rediseño visual | Validada | Le gustaba más el de la RC3 en los ajustes | Validada | 001 |
| 35 | Organización de ajustes | Validada | Bien | Validada en un aparato | 001 y 005 |
| 36 | Detalles técnicos a la vista | Validada | — | Validada | — |
| 37 | Camiones: medidas | Falta la prueba física | — | Falta la prueba física | — |
| 38 | Camiones: circulación | Parcial | — | Parcial | El calendario oficial se mira solo; el de 2027 aún no se ha publicado |
| 39 | Camiones: rutas alternativas | Falta la prueba física | — | Falta la prueba física | — |
| 40 | Camiones: nunca la ruta de coche | Validada | — | Validada | — |
| 41 | Validación con transportistas | Pendiente | — | Pendiente | Hacen falta conductores |
| 42 | Android Auto | Bloqueada | — | Bloqueada | Google solo admite en el coche navegadores publicados en Google Play ([`plataformas.md`](plataformas.md)) |
| 43 | Asistente de voz | Falta la prueba física | — | Falta la prueba física | En los nueve idiomas |
| 44 | Vehículos eléctricos | Parcial | — | Parcial | — |
| 45 | Autocaravanas | Falta la prueba física | — | Falta la prueba física | — |
| 46 | Fotografías y valoraciones | Parcial | — | Bloqueada | Ninguna fuente gratuita deja reutilizar valoraciones ni fotos de negocios |
| 47 | Actualización automática de sitios | Parcial | — | Validada | La primera ejecución programada fue el 29 de diciembre. GitHub la lanzó con casi ocho horas de retraso, y acabó bien |
| 48 | iPhone y CarPlay | Bloqueada | — | Bloqueada | Hacen falta un Mac, la cuota de Apple y su permiso para CarPlay |

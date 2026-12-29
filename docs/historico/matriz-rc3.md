# Matriz de funcionalidades y limitaciones — Atajo 2.0.0-RC3

Qué hay de cada punto del encargo, cómo se ha comprobado y qué le falta. Una pantalla o un botón no cuentan como hechos: cada
fila dice qué prueba la respalda.

| Estado | Significa |
| --- | --- |
| **Validado** | Comprobado con datos o servicios reales, además de las pruebas automáticas |
| **Implementado** | Hecho, con pruebas automáticas que pasan; con datos simulados |
| **Parcial** | Una parte funciona y se dice cuál no |
| **Estudiado** | Informe con fuentes; no hay código |
| **Bloqueado** | Depende de una autorización, un contrato o un tercero |

Pruebas: `u` unitarias, `e2e` navegador, `nat` código Java en Android simulado, `red` la app compilada contra los servicios de
verdad, `banco` 500 búsquedas reales, `datos` ejecutado con los ficheros publicados. **Ninguna fila está probada en un teléfono, un coche o un camión de verdad**: eso es el
[protocolo físico](../protocolo-dispositivos.md), y hasta pasarlo la versión no se llama estable.

## Fase 1 · Universal Search

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| «El buscador de sitios no responde» | Validado | Los lugares se leen de paquetes propios; ningún servidor de terceros es imprescindible | e2e «lugares publicados», red, banco | Donde un país no tiene paquete se usa Overpass, que sí puede fallar |
| Búsqueda en cualquier país | Validado | Paquetes por país, paquete mundial de lo más conocido, 47.000 poblaciones sin red, Photon, Nominatim, CartoCiudad y direcciones oficiales de seis países | banco (nacional e internacional) | La calidad depende del país: [`busqueda.md`](busqueda-rc3.md) |
| Elegir proveedor y seguir si uno falla | Implementado | Por país y tipo de consulta; las fuentes van a la vez y lo que falla no se ve | u «Photon caído» | — |
| Google Places, TomTom, Foursquare (API), Geoapify, Pelias | Bloqueado | Estudiados, con precios y condiciones | — | Contrato y autorización ([`costes.md`](../costes.md)) |
| Nombres, direcciones, portales, códigos postales, coordenadas, erratas, abreviaturas, alias, lenguaje natural | Implementado | `search/text.ts`, `intent.ts`, `engine.ts` | u (18), banco | Portales oficiales solo en seis países |
| Voz | Implementado | Dictado del teléfono y botón del manos libres | e2e «pedir por voz», nat | Depende del reconocimiento instalado |
| Instalaciones rurales y polígonos | Validado | OpenStreetMap, Overture y registros | banco | Lo que no está en ningún dato abierto no se encuentra |
| Accesos a los sitios | Parcial | Se usa la entrada si OpenStreetMap la tiene, y se puede corregir | u, e2e corrección | Pocos sitios la tienen anotada |
| «Mezquita de Córdoba» nunca exacta en Madrid | Validado | La población escrita manda sobre el parecido del nombre | u (3), e2e, banco | — |
| Karting GP de León, Sagrada Famila, Burger King Astorga, nombres repetidos | Validado | Ver casos en [`pruebas.md`](pruebas-rc3.md) | u, banco | El punto exacto del karting debe verse sobre el terreno |
| Ámbitos: cerca, municipio, provincia, zona visible, ruta, destino, otro municipio, otro país | Validado | Límite real del municipio, no un radio | u, e2e, datos | — |
| «Buscar aquí», páginas y ampliación | Implementado | — | e2e | — |
| Nombres en otros alfabetos y con letras que no están en el teclado | Validado | Griego y cirílico pasan a nuestras letras; el resto se compara tal cual. Se enseña un nombre que se puede leer y el del cartel | u (6), datos, red | Sin erratas en japonés, chino, árabe… |
| Tipos de sitio en otros idiomas y en catalán, gallego y euskera | Implementado | «Apotheke», «gas station», «farmàcies a prop» | u | Con un tipo de sitio y un lugar; no son frases enteras |
| 500 búsquedas con validación aparte | Validado | 189 para mejorar y 311 que no se miran al ajustar | banco | — |

## Fase 2 · Live Places

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Base dinámica por países | Validado | Paquetes que se leen por trozos; puntero que se consulta cada seis horas | u (30), e2e, red, datos | Países sin publicar: [`catalogo-mapas.md`](../catalogo-mapas.md) |
| Varias fuentes | Validado | OpenStreetMap, Overture, registros de seis administraciones españolas, Wikidata, OurAirports | datos | Registros oficiales, solo de España |
| Detectar aperturas, sucursales, cierres, traslados, cambios y repetidos | Validado | Comparación entre generaciones reales | u (3), datos | Un cierre sin huella en los datos tarda en verse |
| No borrar por desaparecer | Implementado | Se conserva dos generaciones, marcado | u | — |
| Fiabilidad interna | Validado | Pesos medidos con el censo de Madrid | u, datos | Medida en una sola ciudad |
| No dar por abierto lo que no se sabe | Implementado | «Horario sin confirmar» | u «lo que no se sabe…» | — |
| Actualización automática | Parcial | Tandas, diferencias, validación y vuelta atrás; una tarea programada, ensayada desde una copia de `main` | u, datos | **Falta autorizar que ese fichero entre en `main`** |
| Actualizar al buscar y al abrir la ficha | Implementado | Primero lo publicado; por detrás, la versión del momento | u | — |
| Ocho tipos de aviso y moderación | Implementado | En el teléfono al momento; en el de los demás, tras revisión | u, e2e, servidor (11) | El servidor no está desplegado |
| Propietarios que reclaman su negocio | Estudiado | [`live-places.md`](../live-places.md) § 9 | — | Necesita cuentas y servidor |
| Lugares sin conexión, actualizables aparte | Implementado | Fichero propio, con su fecha | e2e, nat | — |
| Cobertura medida | Validado | Contra 15 registros de España, Francia, Reino Unido y Estados Unidos, y el Patrimonio Mundial de 83 países | [`informe-live-places.md`](informe-live-places-rc3.md) | No es una medida mundial |

## Fase 3 · Explore

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Qué ver en cualquier sitio, sin tope de cuatro o cinco | Validado | Paquetes de lugares, Wikipedia, Wikidata, Commons, Wikivoyage | u, e2e, red, datos | — |
| León contrastado con fuentes oficiales | Validado | Lista de la oficina de turismo | [`informe-turismo.md`](informe-turismo-rc3.md) | Faltan tres sitios, con su nombre en el informe |
| Municipio, alrededores, provincia, otra ciudad, país, ruta y destino | Implementado | — | e2e | — |
| Fichas con foto, galería, historia, horario, precio, duración, accesibilidad, aparcamiento y transporte | Validado | Solo lo que dice una fuente; las estimaciones se marcan | e2e, red, datos | Muchos sitios menores no tienen foto ni texto |
| Valoraciones | Bloqueado | Ninguna fuente gratuita permite reutilizarlas | — | Google, de pago |
| Eventos | Parcial | Agendas abiertas de Castilla y León, Euskadi, Cataluña, Madrid y Francia | u (2), sondas reales | En el resto no se enseña agenda |
| Secciones, carruseles, mapa, pendientes, visitados, colecciones, guías descargables | Implementado | — | u, e2e | — |

## Fase 4 · Hybrid Global

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Catálogo por continentes, remoto y con buscador | Validado | `mapas.json` | e2e (3), datos | — |
| País, varios países, región, provincia, municipio, recuadro y corredor como una descarga | Implementado | — | e2e (3), nat (2) | — |
| Cadena de generación mundial | Validado | [`mapas-mundiales.md`](../mapas-mundiales.md) | datos | Se lanza a mano |
| Cobertura real | Validado | [`catalogo-mapas.md`](../catalogo-mapas.md) | datos | No están todos los países; lo pendiente se dice y no tiene botón |
| Pausa, reanudación, segundo plano, wifi, integridad, espacio, solo lo que cambia | Implementado | Parte nativa | nat (2) | Ahorradores de batería de algunas marcas |
| Rutas entre regiones y países con paradas y recálculo | Validado | Redes internacionales | u, datos | No cruza el mar entre zonas |

## Fase 5 · Atajo Truck

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Perfiles guardados | Implementado | Ocho tipos con todas sus medidas y ADR | u (10), e2e | — |
| Normativa con fecha, vigencia y ámbito | Validado (documento) | [`camiones-normativa.md`](../camiones-normativa.md) | — | España y la UE; no es asesoría legal |
| Ruta propia de camión | Validado | Valhalla `truck` y motor propio con restricciones | u, e2e (2), red, datos | Sin contrastar con transportistas |
| Nunca la de coche si no hay válida | Implementado | Se dice y no se ofrece | e2e «si no hay ruta válida» | — |
| Decir qué se ha comprobado | Implementado | Número de restricciones, fecha, países sin datos | u, e2e | — |
| Paradas para camiones | Implementado | Nueve tipos | u | Pocos aparcamientos dicen si tienen vigilancia o ducha |
| Jornadas, descansos y costes | Implementado | Reglamento 561/2006 | u | No es un tacógrafo; los peajes se escriben a mano |
| Varias entregas | Implementado | Orden exacto hasta nueve | u | Sin ventanas horarias de entrega |
| Sin conexión | Validado | Restricciones en el mapa descargado | u, datos | Con pocos datos se avisa |
| Flotas y empresas | Estudiado | [`freemium.md`](../freemium.md) | — | Necesita servidor y cuentas |

## Fase 6 · GPS

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Recuperar la señal sin recalcular mal | Implementado | De 6 de 20 simulaciones fallidas a 0 de 20 | u (13), banco de GPS | Falta un coche |
| Túneles, ajuste a la vía, incertidumbre | Implementado | La posición estimada se dibuja y se dice | u, nat | Umbrales por calibrar en carretera |
| Internet y GPS, por separado | Implementado | Avisos distintos | e2e | — |
| Pantalla apagada y segundo plano | Implementado | Servicio en primer plano | nat | Cada fabricante, distinto |

## Fase 7 · Diseño y ajustes

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| «Qué ver cerca» ancho en «¿Adónde vamos?», un solo módulo | Implementado | — | e2e | — |
| Trece apartados de ajustes | Implementado | — | e2e «trece apartados» | — |
| Mensajes sin proveedores; sin resultados y fallo, distintos | Implementado | — | e2e, revisión de textos | — |
| Fuentes solo en diagnóstico y licencias | Implementado | — | revisión | — |

## Fase 8 · Trip Planner

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Tiempos reales entre visitas | Validado | Tablas de tiempos de un servidor público o del motor sin conexión | u (13), e2e, red, datos | Si no contesta ninguno, se dice que es aproximado |
| Presupuesto que se acumula con todos los gastos | Implementado | Entradas, comidas, transporte, aparcamiento y noches | u | Lo que no tiene precio se avisa y no se suma |
| Horarios, festivos, comidas, descansos | Implementado | En fiesta nacional nada se da por abierto si el horario no lo dice | u, red | Festivos nacionales, no locales |
| Varios días, ciudades y países; cambiar, mover, compartir, sin conexión | Implementado | — | u, e2e | — |

## Fase 9 · Rendimiento

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| RC1, RC2 y RC3 comparadas | Validado | Mismo banco, alternando versiones | [`rendimiento.md`](rendimiento-rc3.md) | Sin GPU: sirve para comparar, no dice los FPS de un teléfono |
| Tablets y móviles modestos | Implementado | Tope de píxeles y perfiles automáticos | u, e2e, banco | Falta medir en aparatos |
| Sin WebGL 2 | Implementado | Segundo motor de mapa (WebGL 1) | e2e (2), y todos los recorridos con ese motor | Sin ningún WebGL no hay mapa, y se explica |
| Horizontal, menús, teclado y barras del sistema | Implementado | — | e2e (6 tamaños) | — |

## Fase 10 · Tráfico, Smart Stops y Smart ETA

| Requisito | Estado | Cómo | Pruebas | Límite |
| --- | --- | --- | --- | --- |
| Tráfico nacional e internacional | Validado | DGT, SCT, País Vasco, Madrid, Francia, Alemania, Países Bajos, Finlandia y Londres | u (13), sondas reales | Atascos en directo, solo con clave propia de TomTom |
| Smart Stops con presupuesto, comida, tiempo, desvío y vehículo | Implementado | — | u (14), e2e (6) | — |
| Aceptar añade la parada y recalcula | Implementado | También sin tocar la pantalla, si se activa | e2e | — |
| Smart ETA con historial, vía, vehículo y tráfico | Implementado | Todo en el teléfono | u (10), e2e | Sin viajes reales todavía |

## Fase 11 · Integraciones

Detalle en [`integraciones.md`](../integraciones.md).

| Requisito | Estado | Límite |
| --- | --- | --- |
| Navigation API, *intents* y enlaces | Implementado (u, e2e, nat) | Dominio propio para enlaces `https` verificados |
| Voz con las manos en el volante | Implementado (u, e2e, nat) | Probar en un coche |
| Furgoneta y autocaravana | Implementado | Validar en carretera |
| Coche eléctrico | Parcial: conector y potencia | Sin plan de carga: solo el 14 % de los cargadores dice su potencia |
| Android Auto | Estudiado y bloqueado | Módulo con Gradle y aprobación de Google |
| iPhone y CarPlay | Estudiado y bloqueado | Mac, cuenta y permiso de Apple |
| Empresas | Parcial: enlaces con paradas y vehículo | Cuentas, servidor y contratos |

## Costes y modalidades

| Requisito | Estado | Límite |
| --- | --- | --- |
| Costes con precios oficiales | Validado (documento) | [`costes.md`](../costes.md); los precios cambian |
| Funciona sin servicios de pago | Validado | — |
| Free, Premium, Truck y Business preparadas | Implementado (u, e2e) | Todo incluido y sin cobros, como se pidió |

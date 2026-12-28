# Informe técnico de Atajo Truck

Cómo calcula y comprueba Atajo una ruta para un vehículo grande, con qué datos, por qué se ha hecho así y qué falta para
convertirlo en un producto profesional. La norma está en [`camiones-normativa.md`](camiones-normativa.md).

## 1. Qué hace

| Pieza | Qué hace | Dónde |
| --- | --- | --- |
| Perfiles | Ocho tipos (rígido, tractora, articulado, tren de carretera, rígido con remolque, cisterna, furgoneta y autocaravana) con altura, anchura, longitud, masa real, masa máxima, eje, ejes, remolque, ADR con código de túnel y contaminantes del agua, norma de emisiones y consumo | `truck/profiles.ts`, `ui/truck.tsx` |
| Reglas | Cruza cada restricción con el vehículo, el sentido y la hora | `truck/rules.ts` |
| Ruta en línea | Valhalla con el perfil `truck` y las medidas reales | `api/routing.ts` |
| Comprobación propia | Lee las restricciones publicadas a lo largo de la ruta y las cruza una a una; si el servidor ha dado por buena una que no lo es, se vuelve a pedir evitando ese punto, hasta tres veces | `truck/check.ts`, `state/truck.ts` |
| Ruta sin conexión | Motor propio en el teléfono con las restricciones dentro del mapa descargado; combina zonas y redes internacionales | `offline/router.ts`, `offline/regions.ts` |
| Calendario | Restricciones por tramo, día y hora de la DGT, Navarra y País Vasco; prohibiciones generales de Francia, Alemania, Italia y Suiza | `truck/calendar.ts`, `truck/abroad.ts` |
| Mercancías peligrosas | Túneles por categoría y parte de la ruta fuera de la red obligatoria (RIMP) | `truck/rules.ts`, `truck/calendar.ts` |
| Jornada y costes | Reparto con el Reglamento 561/2006, aparcamientos para camiones antes de agotar el tiempo, combustible con el precio oficial del día, conductor, peajes y otros | `truck/hours.ts`, `ui/truck.tsx` |
| Velocidad | El límite que se enseña y se canta es el menor entre la vía, el que lleve para camiones y el general del vehículo en ese país | `truck/speeds.ts`, `truck/check.ts` |
| Zonas de bajas emisiones | Cuáles cruza la ruta y si el vehículo puede entrar; ofrece otra ruta o aparcar antes | `nav/lez.ts`, `state/zones.ts` |
| Varias entregas | Orden de paradas con la matriz de tiempos del camión (exacto hasta nueve paradas) | `util/order.ts`, `api/matrix.ts` |
| Paradas | Aparcar, aparcamiento vigilado, gasóleo para camiones, AdBlue, duchas, restaurantes con sitio, talleres, básculas y polígonos | `atlas/kinds.ts` |

### Las tres reglas que no se saltan

1. **Nunca se usa una ruta de coche.** Si no hay ruta válida se dice, con lo que la impide. Sin conexión y sin
   restricciones en el mapa descargado, el motor se niega a calcular.
2. **«Cumple las restricciones registradas» no es «apta».** La tarjeta dice cuántas restricciones se han comprobado y de qué
   fecha son; con pocas para la distancia o un país sin datos, dice «Comprobación incompleta».
3. **Si no se puede llegar a la puerta, se dice.** La ruta acaba en el último punto accesible y se enseña lo que falta.

## 2. Datos

| Dato | Fuente | Alcance | Actualización |
| --- | --- | --- | --- |
| Gálibos, masas, prohibiciones, túneles | OpenStreetMap (ODbL) | Los países con mapa publicado ([`catalogo-mapas.md`](catalogo-mapas.md)) | Con cada generación del país |
| Restricciones por fecha | Resoluciones del BOE | España menos Cataluña | Anual; el lector (`tools/camion/calendario.py`) mira cada mes si ha salido la nueva |
| Red de mercancías peligrosas | Anexo de la misma resolución | España | Anual |
| Prohibiciones generales | Normas nacionales | FR, DE, IT, CH | A mano, al cambiar la norma |
| Límites generales de velocidad | Tablas cruzadas (ver la norma, apartado 2) | 31 países | A mano, al cambiar la norma |
| Zonas de bajas emisiones | Base nacional francesa y OpenStreetMap (ODbL) | 19 países, 199 zonas | Mensual, sola |
| Precio del gasóleo | Ministerio (Geoportal) | España | Diaria |

Las señales se guardan como reglas cortas dentro del grafo de carreteras. Cada tramo apunta a una regla compartida: una
provincia entera ocupa unas decenas de kilobytes más.

## 3. Comprobaciones hechas con datos reales

Con el motor de la propia app y los mapas publicados (no es una prueba en carretera):

| Ruta | Vehículo | Resultado |
| --- | --- | --- |
| León – Oviedo | Articulado de 4 m | Ruta válida, restricciones cruzadas |
| León – Oviedo | 4,5 m de alto | Otra ruta: evita los gálibos bajos |
| León – Oviedo | ADR | Ruta y parte fuera de la RIMP |
| Madrid – París | Coche, 1.285 km | 12 h 25 min, 2,8 s de cálculo |
| Barcelona – Niza – Milán – Zúrich | Tres tramos, 1.327 km | 5,9 s |
| Lisboa – Varsovia | Red europea, 3.312 km | 1,2 s |

### La comprobación, contra diez rutas reales del servidor

El 24/12/2026 se pidieron diez rutas de camión de 105 a 515 km a Valhalla (España, Portugal, Francia, Alemania e Italia) y se
cruzaron con las restricciones publicadas (`tools/sondas/camion_linea.ts`). Resultado: 1.881 restricciones en la vía por la que
se va, a 0,07–0,21 m de mediana del trazado (el 95 % a menos de 0,35 m), y 190 de vías pegadas, siempre a más de 2,2 m. **Ninguna
impide el paso**, que es lo que tiene que salir: el servidor ya las evita.

La medida descubrió un fallo grave antes de entregar. La comprobación aceptaba como propia cualquier restricción a menos de 9 m,
y con eso **ocho de las diez rutas** habrían salido como «No apta»: los carriles de peaje para turismos de la AP-6, señales en la
cuneta de otra calle, rampas de aparcamiento que pasan por debajo. Ahora solo bloquea lo que está en la propia vía y la recorre
entera; lo de al lado se enseña como aviso («Junto a la ruta: altura máxima 2,1 m. Fíjate en la señal»), salvo que conste el
límite del carril por el que se va.

### Lo que la RC4 ha encontrado y arreglado

- **El calendario no llegaba a la pantalla.** Las restricciones por día y hora (España, Francia, Alemania, Italia y Suiza) y la red de
  mercancías peligrosas se calculaban bien, pero se guardaban aparte de la ruta y se perdían al copiarla para ponerle la
  etiqueta «La más rápida». En la RC2 y la RC3 no se veían en el planificador ni sonaban en marcha. Ahora van dentro de la
  ruta, y una prueba de navegador comprueba que se ven (`flows.mjs`, «camión: el calendario oficial y su velocidad…»).
- **El límite de velocidad era el de los turismos.** Con rutas reales del servidor y un articulado de 40 t, la señal pasa del
  límite del camión en 210 de los 333 km de León a Madrid, en 338 de los 481 de París a Lyon y en 567 de los 831 de Múnich a Hamburgo
  (`tools/sondas/electrico.ts`, 28/12/2026). En todos esos kilómetros la RC3 enseñaba 100, 120 o 130.

Pruebas automáticas: reglas por sentido y horario, códigos de túnel, perfiles, calendario, jornadas, costes, prohibiciones
de otros países, orden de entregas, límites por país y zonas de bajas emisiones (`web/test/unit/truck.test.ts`, `zonas.test.ts`,
`offline.test.ts`, `gpx.test.ts`), y siete recorridos de navegador.

**Sin hacer:** ninguna ruta se ha recorrido con un camión real. Antes de ofrecerlo como navegación profesional hay que
contrastar rutas conocidas con transportistas (ver [`protocolo-dispositivos.md`](protocolo-dispositivos.md)).

## 4. Motores estudiados

| | Valhalla | GraphHopper | openrouteservice | HERE Routing v8 | TomTom Routing |
| --- | --- | --- | --- | --- | --- |
| Datos | OpenStreetMap | OpenStreetMap | OpenStreetMap | Propios, con atributos para camión | Propios, con atributos para camión |
| Licencia del motor | MIT | Apache-2.0 | GPL-3.0 | Comercial | Comercial |
| Perfil de camión | Altura, anchura, longitud, masa, eje, ejes, ADR | Con modelos a medida | `driving-hgv` con medidas y ADR | Medidas, masa, ADR, túneles, peajes | Medidas, masa, ADR |
| Servicio | Servidor público de FOSSGIS, para uso moderado | API desde 0 €: 500 créditos al día, no comercial; 69, 199 y 479 €/mes | Gratis: 2.000 rutas al día y 40 por minuto; plan colaborativo de 10.000 | 1.000 peticiones al día gratis; pago por uso | Pago por uso |
| Sin conexión | Posible con su biblioteca nativa | No en el teléfono | No | Con su SDK, de pago | Con su SDK, de pago |
| Atascos | No | No | No | Sí | Sí |

Consultado el 23 y 24/12/2026 en [graphhopper.com/pricing](https://www.graphhopper.com/pricing/),
[openrouteservice.org/plans](https://openrouteservice.org/plans/) y [developer.here.com/pricing](https://developer.here.com/pricing).
HERE tiene una partida propia, «Routing Truck», cuyo precio no se ha podido leer: hay que pedirlo.

**Decisión.** Valhalla en línea (ya se usaba para coche) y motor propio sin conexión, con una comprobación encima que no
depende de quién calcule. Motivos: funciona sin contratar nada, la comprobación explica por qué una ruta no vale, y el mismo
cruce de reglas sirve en línea y sin conexión. Un motor comercial aporta restricciones más completas y tráfico, y encajaría
detrás de la misma interfaz (`truckRoutes`) sin tocar pantallas.

## 5. Dónde no es fiable

- **Países sin datos o con pocas señales anotadas**: la densidad de restricciones cambia mucho de un país a otro. La app no
  da por buena la comprobación si hay menos de una cada 40 km.
- **Última milla**: accesos a naves, muelles y polígonos privados.
- **Zonas de bajas emisiones**: en muchas se conoce el límite pero no la norma, y nunca las excepciones para reparto.
- **Límites fuera de España**: tablas recopiladas, no la norma de cada país.
- **Transporte especial**: se avisa de que hace falta autorización, pero no se calcula la ruta del permiso.
- **Obras y cortes**: solo los que publican las fuentes de tráfico de cada país.
- **Peajes**: no se conoce el precio para camiones; se escribe a mano.
- **Conducción en equipo, ferris y trenes con descanso partido**: no se contemplan.

## 6. Para un futuro Atajo Truck

El módulo está separado (`web/src/truck/`, `state/truck.ts`, `ui/truck.tsx`) y no comparte lógica con el coche. Lo que
necesita un producto de pago, por orden:

1. Validación en carretera con transportistas y registro de incidencias por ruta.
2. Datos comerciales de restricciones y peajes en los países de trabajo (HERE, TomTom o PTV), con presupuesto y contrato.
3. Servidor propio de rutas: el de FOSSGIS es para uso moderado, no para una flota.
4. Calendarios anuales por tramo de Cataluña, Francia, Italia y Alemania.
5. Varios conductores, varias entregas con ventanas horarias y enlace con la gestión de flotas (Atajo Business).

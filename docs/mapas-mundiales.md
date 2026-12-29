# Mapas sin conexión de todo el mundo: cómo se hacen y cómo se usan

**Están los 235 países y territorios de la lista de trabajo** (`tools/mundo/paises.json`): los 111 que faltaban en la RC3 y 37 territorios,
casi todos islas, que no estaban ni en la lista. Qué hay en cada uno, con sus límites, en [`cobertura-mundial.md`](cobertura-mundial.md); los
tamaños por región, en [`catalogo-mapas.md`](catalogo-mapas.md). Que un país esté no quiere decir que sus datos sean buenos: dependen de lo
que haya en OpenStreetMap. Este documento explica la cadena que los produce y qué hace el teléfono con ellos.

## 1. Qué descarga una persona

Una sola descarga por **país**, **varios países**, **región o provincia**, **municipio**, **recuadro del mapa** o **corredor de
una ruta**. Por dentro son varios ficheros; por fuera, una barra con tamaño, velocidad, tiempo restante, pausa, continuar y
cancelar.

| Se incluye | Para qué | Tamaño típico |
| --- | --- | --- |
| Mapa (vectorial, hasta calle) | Verlo sin conexión | La mayor parte |
| Rutas (grafo de calles) | Coche, moto, bici, a pie y vehículos grandes; giros prohibidos, restricciones, límites | 10–40 MB por zona |
| Búsqueda | Calles, portales y sitios de la zona | 1–6 MB por zona |
| Red internacional | Unir zonas alejadas y cruzar fronteras | 3–130 MB, una vez |
| Lugares del país (opcional) | Negocios y guía turística, actualizables aparte | 1 MB (Andorra) a 820 MB (Alemania) |

Los lugares van **aparte** porque cambian más que los mapas: se actualizan sin volver a bajar el mapa.

## 2. La cadena

```
tools/mundo/lote.txt ─► mundo.yml (un trabajo por país)
   1. extracto.sh     extracto de OpenStreetMap del país (Geofabrik; si no atiende, OpenStreetMap Francia)
   2. atlas/pais.sh   lugares del país con el mismo extracto
   3. grafo --densidad  cuántos cruces hay en cada cuadro de 0,05°
   4. zonas.py        reparte el país por sus regiones en zonas que un móvil pueda cargar
   5. grafo           grafo de rutas y buscador de cada zona (C++, libosmium)
   6. planetiler      mapa vectorial PMTiles, recortado por zona
   7. empaquetar.py   un fichero .atz por zona, con la huella de cada parte
   8. publicar.py     a la Release de su continente; al final, el catálogo mapas.json
redes.json ──────────► redes.yml: redes internacionales por grupos de países vecinos
```

**Zonas.** Un teléfono con poca memoria no puede cargar el grafo de Alemania. El límite es de 560.000 cruces por zona (unos 1,5
millones de tramos y 100–130 MB en memoria). Un país pequeño es una zona; uno grande se divide por sus regiones oficiales, las
muy grandes se parten y las pequeñas se juntan con su vecina. En España, provincias. Cada zona lleva unos 3 km de margen para
que las carreteras de la frontera estén enteras en las dos.

**Redes internacionales.** Una red une países vecinos con autopistas, autovías y, junto a cada frontera, también carreteras
de primer orden, porque muchos pasos no son autovía. Los tramos sin cruces se funden en uno: la de once países de Europa
central ocupa 57 MB. Hay 30. El teléfono elige **la más pequeña que tenga todos los países del viaje**.

**Que una zona esté no basta: tiene que llegar a todo el país.** Al buscar las 39.464 poblaciones de más de 10.000 habitantes en los mapas publicados
aparecieron islas y ciudades fuera de todas las zonas: en los datos de límites que se usan para repartir el país, algunas regiones no tienen
contorno (Ceuta, Melilla, Åland, varias islas de las Maldivas, Kiribati o Santo Tomé). `zonas.py` recoge ahora lo que se queda fuera y le hace
su zona, y [`huecos_zonas.ts`](../tools/informes/huecos_zonas.ts) lo vuelve a comprobar con los ficheros publicados. El resultado, en
[`cobertura-mundial.md`](cobertura-mundial.md).

**Nada se publica a medias.** El catálogo se escribe al final y solo con lo que está subido y pesa lo que dice. Un país que no
está publicado aparece en la app como «todavía no disponible», sin botón de descarga.

## 3. En el teléfono

- **Elegir por su nombre**: «Castilla y León», «Toscana» o «provincia de León» son una descarga aunque sean varias zonas.
- **Descarga** en la parte nativa (`Downloads.java`): sigue con la pantalla apagada, se reanuda donde iba, comprueba el
  espacio antes de empezar y la huella SHA-256 al terminar. Hay un interruptor para usar solo wifi. Si el mapa se vuelve a publicar
  mientras se baja, sigue con el nuevo y conserva lo que no ha cambiado.
- **Comprobar y reparar**: en Ajustes se repasan las huellas de lo instalado y se baja otra vez solo lo dañado.
- **Rutas largas**: zona de salida + red + zona de llegada, con varias paradas en regiones distintas. Si entre medias falta un
  país, se avisa de dónde no habrá mapa ni recálculo.
- **A una isla, en ferri**: si están descargadas las dos orillas, la ruta usa la línea de barco que haya entre ellas. De León a Palma va por
  carretera hasta el puerto de Barcelona o de València, y si falta esa zona dice cuál es. No sabe los horarios, lo que se espera en el
  puerto ni si hay sitio, y lo avisa.
- **Recálculo** sin conexión en la zona en la que se está; al volver la red, se pone al día.
- **En las fronteras**, el mapa de cada país solo trae lo suyo. Si están descargados los dos, se juntan. Si solo hay uno, se enseña y, con conexión, se
  completa el otro lado por detrás. Lo mismo de lejos, donde caben varios países.
- **Lo que se ve en el mapa** se descarga entero: todas las zonas que entran en la vista, también las de otro país.
- **Paso automático** entre en línea y sin conexión sin tocar nada.
- **Teléfonos con 2 GB de memoria o menos**: no se carga una red de más de 70 MB; se propone una más pequeña.

Comprobado con el motor de la app y los ficheros publicados: Madrid–París (1.285 km) en 2,8 s;
León–Barcelona–Valencia–Sevilla (1.814 km) en 2,3 s; Barcelona–Niza–Milán–Zúrich en 5,9 s; Lisboa–Varsovia por la red europea en
1,2 s; Barcelona–Palma en ferri, en 2,5 s. Son tiempos en el ordenador de pruebas, no en un teléfono.

## 4. Qué no se puede hacer sin conexión

- **Cruzar el mar sin las zonas de los dos puertos.** Los ferris están en el grafo de cada zona, no en las redes internacionales.
- **Tráfico, incidencias y precios**: necesitan conexión. No se enseñan los últimos como si fueran de ahora.
- **Viajes por tres o más países que no están juntos en ninguna red**: se avisa y no se calculan.

## 5. Actualizar

Cada fichero lleva la fecha en el nombre y el anterior sigue disponible mientras se sube el nuevo. La app compara el catálogo
con lo instalado y baja solo lo que ha cambiado: lugares, rutas y mapa por separado. Lo instalado funciona hasta que lo nuevo
está entero y comprobado.

**Los mapas y las rutas, por trozos.** Los ficheros grandes se publican con un índice de sus trozos. Si solo han cambiado unas calles, se bajan
esos trozos y los demás se copian de lo que ya hay en el teléfono. Los paquetes son estables: los mismos datos dan el mismo fichero, byte a
byte, aunque se generen otro día. Cuánto se ahorra con un mapa de verdad **no está medido**: haría falta el mismo país generado dos veces con
semanas de diferencia, y solo se ha generado una.

**Los lugares, por cambios.** Con ellos los trozos no servían: casi todo el fichero se movía. Se baja un paquete pequeño con lo nuevo y lo
cambiado, que se lee encima del que ya hay. Portugal, una semana después: 0,9 MB en vez de 71,7
([medidas](live-places.md#actualizar-bajando-solo-lo-que-cambia)).

**Se hace solo.** Con wifi, Atajo pone al día los lugares descargados sin preguntar y avisa cuando hay un mapa más nuevo. En **Ajustes › Mapas y
descargas › Poner al día lo descargado** se puede pedir que haga también los mapas, o nada.

**Los mapas se rehacen a mano**, país a país, cambiando `tools/mundo/lote.txt`: son 139 GB, muchas horas y muchas descargas de servidores
gratuitos, y las carreteras cambian despacio. Los lugares, que cambian más, se actualizan solos
([`live-places.md`](live-places.md#6-actualizar-sin-romper)).

## 6. Límites de lo que se usa y cómo ampliarlo

| Recurso | Límite conocido | Qué pasa al crecer |
| --- | --- | --- |
| GitHub Releases | 2 GB por fichero y 1.000 ficheros por Release | Una Release por continente; caben los países de Europa con sus zonas |
| GitHub Actions | 6 horas por trabajo, 16 GB de memoria, 14 GB libres de disco (más con limpieza) | Los países muy grandes hay que partirlos por regiones |
| Geofabrik | Servicio gratuito; corta a quien baja demasiado a la vez | Pocos países a la vez y sin insistir. Para rehacer el mundo entero con frecuencia, bajar el planeta una vez y recortarlo en un servidor propio |
| OpenFreeMap (mapa en línea) | Sin garantía de servicio | Las teselas de la app nunca se bajan en masa; los mapas sin conexión son propios |

**Lo que ocupa el mundo entero**: 139 GB de mapas y rutas en 2.224 zonas, y 10,6 GB de lugares (26 con la versión anterior de cada país, que se guarda por si hay que volver). En GitHub no se paga ni el espacio ni la
descarga de un proyecto público, pero no es una red de distribución: vale para generar, comprobar y publicar, no para servir a mucha gente.
Con `ATAJO_DATOS` se cambia de sitio sin volver a generar nada ([`google-play.md`](google-play.md)); los presupuestos están en
[`costes.md`](costes.md).

**Los países enormes** (Rusia, China, India, Estados Unidos, Brasil, Canadá) van partidos por regiones: ninguna descarga obliga a bajar el
país entero.

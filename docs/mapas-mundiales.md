# Mapas sin conexión de todo el mundo: cómo se hacen y cómo se usan

La lista real de países, regiones y tamaños se genera desde lo publicado: [`catalogo-mapas.md`](catalogo-mapas.md). Este
documento explica la cadena que los produce, qué hace el teléfono con ellos y cómo se amplía.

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
de primer orden, porque muchos pasos no son autovía. Los tramos sin cruces se funden en uno: la de los diez países de Europa
central ocupa 57 MB. El teléfono elige **la más pequeña que tenga los dos países**.

**Nada se publica a medias.** El catálogo se escribe al final y solo con lo que está subido y pesa lo que dice. Un país que no
está publicado aparece en la app como «todavía no disponible», sin botón de descarga.

## 3. En el teléfono

- **Descarga** en la parte nativa (`Downloads.java`): sigue con la pantalla apagada, se reanuda donde iba, comprueba el
  espacio antes de empezar y la huella SHA-256 al terminar. Hay un interruptor para usar solo wifi.
- **Rutas largas**: zona de salida + red + zona de llegada, con varias paradas en regiones distintas. Si entre medias falta un
  país, se avisa de dónde no habrá mapa ni recálculo.
- **Recálculo** sin conexión en la zona en la que se está; al volver la red, se pone al día.
- **Paso automático** entre en línea y sin conexión sin tocar nada.
- **Teléfonos con 2 GB de memoria o menos**: no se carga una red de más de 70 MB; se propone una más pequeña.

Comprobado con el motor de la app y los ficheros publicados: Madrid–París (1.285 km) en 2,8 s;
León–Barcelona–Valencia–Sevilla (1.814 km) en 2,3 s; Barcelona–Niza–Milán–Zúrich en 5,9 s; Lisboa–Varsovia por la red europea en
1,2 s. Son tiempos en el ordenador de pruebas, no en un teléfono.

## 4. Qué no se puede hacer sin conexión

- **Cruzar el mar entre zonas**: Barcelona–Palma, Nápoles–Palermo, Dublín–Londres o el Eurotúnel. Los ferris están dentro de
  cada zona, pero no en las redes internacionales.
- **Tráfico, incidencias y precios**: necesitan conexión. No se enseñan los últimos como si fueran de ahora.
- **Países sin publicar**: la app lo dice.

## 5. Actualizar

Cada fichero lleva la fecha en el nombre y el anterior sigue disponible mientras se sube el nuevo. La app compara el catálogo
con lo instalado y baja solo lo que ha cambiado: lugares, rutas y mapa por separado. Lo instalado funciona hasta que lo nuevo
está entero y comprobado.

Los mapas se rehacen a mano, país a país, cambiando `tools/mundo/lote.txt`: 87 países son muchas horas y muchas descargas de servidores
gratuitos, y las carreteras cambian despacio. Los lugares, que cambian más, sí tienen su tarea programada
([`live-places.md`](live-places.md)), a la espera de autorización.

## 6. Límites de lo que se usa y cómo ampliarlo

| Recurso | Límite conocido | Qué pasa al crecer |
| --- | --- | --- |
| GitHub Releases | 2 GB por fichero y 1.000 ficheros por Release | Una Release por continente; caben los países de Europa con sus zonas |
| GitHub Actions | 6 horas por trabajo, 16 GB de memoria, 14 GB libres de disco (más con limpieza) | Los países muy grandes hay que partirlos por regiones |
| Geofabrik | Servicio gratuito; corta a quien baja demasiado a la vez | Pocos países a la vez y sin insistir. Para el mundo entero, bajar el planeta una vez y recortarlo |
| OpenFreeMap (mapa en línea) | Sin garantía de servicio | Las teselas de la app nunca se bajan en masa; los mapas sin conexión son propios |

**Coste de tener el mundo entero.** Con lo publicado se puede estimar el tamaño (ver el catálogo). En GitHub no se paga ni el
espacio ni la descarga de un proyecto público, pero no es una red de distribución con garantías. Para una versión comercial, lo
razonable es un almacenamiento con salida gratuita y un servidor que genere: números en [`costes.md`](costes.md).

**Orden propuesto**: terminar América y Asia por demanda, después África y Oceanía, y dejar para el final los países enormes con
extractos partidos por regiones (Rusia, China, India, Estados Unidos y Brasil enteros).

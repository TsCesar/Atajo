# Estudio normativo de Atajo Truck

Qué dice la norma, desde cuándo, dónde vale y qué hace Atajo con ella. Consultado el **23 y 24 de diciembre de 2026**.

Este estudio separa dos cosas que se confunden a menudo:

- **Reglas generales**: valen en todo un país o en toda la Unión (masas y medidas máximas, límites de velocidad, tiempos
  de conducción). Están en leyes y reglamentos y Atajo las lleva en el código, con su fecha.
- **Restricciones de una vía concreta**: un puente de 3,8 m, una travesía prohibida a camiones, un túnel de categoría D, un
  tramo cerrado los domingos por la tarde. No están en ninguna ley: están en la señal de esa vía o en una resolución anual.
  Atajo las lee de los datos (OpenStreetMap y el calendario oficial) y dice cuántas ha podido comprobar.

Atajo es una ayuda para planificar. No sustituye a la señalización, a las autorizaciones, a la carta de porte ni al
tacógrafo, y no es asesoramiento jurídico.

## 1. Masas y dimensiones

| Regla | España | Tráfico internacional en la UE |
| --- | --- | --- |
| Norma | Reglamento General de Vehículos, anexo IX (RD 2822/1998, [BOE-A-1999-1826](https://www.boe.es/buscar/act.php?id=BOE-A-1999-1826)), redacción de [BOE-A-2025-15231](https://www.boe.es/buscar/doc.php?id=BOE-A-2025-15231) | Directiva 96/53/CE y sus modificaciones |
| Vigencia | Redacción vigente desde el 24/07/2025 | En vigor; su revisión se estaba tramitando |
| Ámbito | Vías públicas de España | Circulación entre Estados miembros |
| Altura | 4,00 m; 4,50 m en los transportes que la norma detalla | 4,00 m |
| Anchura | 2,55 m; 2,60 m en frigoríficos de paredes gruesas | Igual |
| Longitud | Rígido 12 m · articulado 16,50 m · tren de carretera 18,75 m · conjunto euromodular 32 m con condiciones | 12 / 16,50 / 18,75 m; el euromodular, solo donde el Estado lo admite |
| Masa máxima | 2 ejes 18 t · 3 ejes 25–26 t · 4 ejes 31–32 t · articulado de 4 ejes 36–38 t · 5 o más ejes hasta 44 t · euromodular 72 t | 40 t con 5 ejes o más; 44 t en transporte combinado |
| Eje motor | 12 t (11,5 t en internacional) | 11,5 t |

**En la app:** al crear un camión se comprueba que lo escrito tiene sentido (una masa real mayor que la autorizada no se
guarda) y se avisa de lo que exige autorización: más de 4 m de alto, de 2,55 o 2,60 m de ancho, del largo de su tipo o de
la masa de su configuración, y de lo que vale en España y no fuera (44 t, eje de 12 t). Código: `web/src/truck/profiles.ts`.

## 2. Velocidad

| Vehículo | Autopista y autovía | Carretera convencional |
| --- | --- | --- |
| Camión de más de 3,5 t, tractora, articulado, furgón | 90 km/h | 80 km/h |
| Mercancías peligrosas | 80 km/h | 70 km/h |
| Autocaravana hasta 3,5 t | 120 km/h | 90 km/h |

Norma: Reglamento General de Circulación, artículo 48, con el RD 518/2026
([BOE-A-2026-13889](https://www.boe.es/buscar/doc.php?id=BOE-A-2026-13889)), **vigente desde el 01/10/2026**. Son topes
generales: manda siempre la señal de la vía. Además, los camiones de más de 3,5 t llevan limitador a 90 km/h (Directiva
92/6/CEE). Atajo usa estos límites para calcular la duración y para el aviso de velocidad cuando la vía no trae uno propio
para camiones.

## 3. Cuándo no se puede circular

### España: resolución anual

La Dirección General de Tráfico publica cada año las restricciones por tramo, día y hora. Tienen competencias propias
Cataluña, el País Vasco y Navarra.

| Autoridad | Norma de 2026 | En Atajo |
| --- | --- | --- |
| DGT | [BOE-A-2026-1255](https://www.boe.es/buscar/doc.php?id=BOE-A-2026-1255), corregida por BOE-A-2026-4377 y 7127 y modificada por BOE-A-2026-13892 | Sí |
| Navarra | [BOE-A-2026-2147](https://www.boe.es/buscar/doc.php?id=BOE-A-2026-2147) | Sí |
| País Vasco | [BOE-A-2026-2625](https://www.boe.es/buscar/doc.php?id=BOE-A-2026-2625) | Sí |
| Cataluña | Resolución del Servei Català de Trànsit, en el DOGC | **No**: no se ha podido leer de forma automática |

De las 729 filas publicadas, 719 hablan de un tramo entre dos puntos kilométricos y **527 se han situado en el mapa** con
los hitos kilométricos de OpenStreetMap; las demás se enseñan solo si la ruta pasa por esa carretera ese día. La resolución
de **2027 todavía no estaba publicada**: Atajo lo dice en cada ruta de enero en vez de dar por buena la de 2026.

Regla general para vehículos de mercancías peligrosas y especiales: domingos y festivos nacionales de 8 a 24 h y vísperas de
16 a 24 h, además de sus tramos.

### Otros países: prohibición general

Se han comprobado cuatro. De los demás la app dice que no lo tiene y pide confirmarlo antes de salir.

| País | A quién | Cuándo | Fuente |
| --- | --- | --- | --- |
| Francia | Mercancías, más de 7,5 t | Del sábado a las 22 h al domingo a las 22 h; festivos, desde las 22 h de la víspera. Sábados de verano de 2026 (11, 18 y 25 de julio, 1 y 8 de agosto) de 7 a 19 h | Arrêté du 16 avril 2021 y arrêté du 26 décembre 2025 (NOR TRAT2529272A), en [Bison Futé](https://www.bison-fute.gouv.fr/regime-general,10852.html) |
| Alemania | Más de 7,5 t | Domingos y festivos de 0 a 22 h en toda la red; en julio y agosto, sábados de 7 a 20 h en algunas autopistas | [Bison Futé, países limítrofes](https://www.bison-fute.gouv.fr/restrictions-pays-limitrophes.html) |
| Italia | Más de 7,5 t | Domingos y festivos de 9 a 22 h, y desde las 7 h de junio a septiembre; más días por decreto anual | Decreto MIT n. 325 de 12/12/2025 ([calendario de 2026](https://mit.gov.it/node/21641)) y Bison Futé |
| Suiza | Más de 3,5 t | Todas las noches de 22 a 5 h; domingos y festivos, todo el día | Bison Futé, países limítrofes |
| Bélgica | — | Sin prohibición general de fin de semana | Bison Futé, países limítrofes |

Atajo cruza la hora a la que se estará dentro de cada país con esa regla (`web/src/truck/abroad.ts`). Los calendarios
anuales extranjeros (sábados de verano de cada año, puentes, la región de Auvernia-Ródano-Alpes en febrero) no están tramo a
tramo: se avisa de que existen. No incluye regímenes locales como el de Londres (más de 18 t, noches y fines de semana).

## 4. Tiempos de conducción y descanso

Reglamento (CE) 561/2006, con los cambios del Reglamento (UE) 2020/1054; tacógrafo, Reglamento (UE) 165/2014 y, en España,
RD 640/2007 ([BOE-A-2007-10557](https://www.boe.es/buscar/act.php?id=BOE-A-2007-10557)); jornadas especiales, RD 1561/1995
([BOE-A-1995-21346](https://www.boe.es/buscar/act.php?id=BOE-A-1995-21346)).

| Regla | Límite |
| --- | --- |
| Conducción sin pausa | 4 h 30 min; después, 45 min (o 15 + 30) |
| Conducción al día | 9 h; 10 h dos veces por semana |
| Conducción a la semana / en dos semanas | 56 h / 90 h |
| Descanso diario | 11 h; 9 h hasta tres veces entre dos descansos semanales |
| Descanso semanal | 45 h; 24 h reducido, con compensación |

**Desde el 1 de julio de 2026** también se aplica a vehículos de **más de 2,5 t y hasta 3,5 t** en transporte internacional o
de cabotaje por cuenta ajena, con tacógrafo inteligente de segunda versión. El transporte nacional con esas furgonetas no
cambia. Fuentes: [Autoridad Laboral Europea](https://www.ela.europa.eu/assets/lcv2026/index.html) y
[Gobierno de Luxemburgo](https://transports.public.lu/en/plus/faq/tachygraphe-transport-international-marchandises-01072026.html).

La app reparte el viaje con estas reglas, busca aparcamiento para camiones antes de agotar el tiempo y calcula el coste. No
registra nada, no contempla la conducción en equipo ni las excepciones nacionales y **no es un tacógrafo**.

## 5. Mercancías peligrosas (ADR)

- Norma: ADR y RD 97/2014 ([BOE-A-2014-2110](https://www.boe.es/buscar/act.php?id=BOE-A-2014-2110)).
- **Túneles** (ADR 8.6.4): la carga lleva un código (B, C, D o E) y el túnel, una categoría (A a E). Una carga con código C no
  puede pasar por túneles C, D ni E. Atajo descarta la ruta si el túnel está etiquetado y, si falta el código de la carga, lo
  pide.
- **Red de itinerarios (RIMP)**: en España es obligatoria salvo para llegar a origen o destino por la entrada más próxima.
  Atajo compara la ruta con la red publicada y dice qué parte va por ella y qué tramos largos quedan fuera.
- **Señales**: prohibido a mercancías peligrosas (R-108, en los datos `hazmat=no`) y a las que contaminan el agua (R-110,
  `hazmat:water=no`).

## 6. Zonas de bajas emisiones y accesos urbanos

RD 1052/2022 ([BOE-A-2022-22689](https://www.boe.es/buscar/act.php?id=BOE-A-2022-22689)) y ordenanza de cada municipio. No hay
una base de datos única con límites, horarios y excepciones para mercancías, así que **Atajo no las calcula**: avisa de los
accesos solo para reparto que están en el mapa y dice que hay que consultar la ordenanza del destino.

## 7. Profesión y empresa

Fuera de lo que hace un navegador, pero condiciona el producto: LOTT ([BOE-A-1987-17803](https://www.boe.es/buscar/act.php?id=BOE-A-1987-17803)),
RDL 3/2022 sobre carga, descarga y esperas ([BOE-A-2022-3290](https://www.boe.es/buscar/act.php?id=BOE-A-2022-3290)), Ley de
Tráfico (RDL 6/2015, [BOE-A-2015-11722](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11722)), Ley 9/2025 de movilidad
sostenible ([BOE-A-2025-24545](https://www.boe.es/buscar/doc.php?id=BOE-A-2025-24545)) y CAP (RD 284/2021,
[BOE-A-2021-6624](https://www.boe.es/buscar/act.php?id=BOE-A-2021-6624)).

## 8. Señales y cómo llegan a los datos

Catálogo del Reglamento General de Circulación, actualizado por el RD 465/2025.

| Señal | Significado | Etiqueta en OpenStreetMap | Regla interna |
| --- | --- | --- | --- |
| R-205 | Altura limitada | `maxheight` | `h` |
| R-204 | Anchura limitada | `maxwidth` | `w` |
| R-203 | Longitud limitada | `maxlength` | `l` |
| R-201 | Masa limitada (en carga) | `maxweight` | `t` |
| R-202 | Masa por eje | `maxaxleload`, `maxbogieweight` | `a`, `b` |
| R-106 | Prohibido a vehículos de mercancías | `hgv`, `goods` | `g` |
| R-107 | Mercancías por encima de una masa autorizada | `maxweightrating` | `r` |
| R-108 | Prohibido a mercancías peligrosas | `hazmat` | `z` |
| R-110 | Prohibido a cargas que contaminan el agua | `hazmat:water` | `za` |
| Categoría de túnel | Restricción ADR | `hazmat:A…E`, `tunnel:category` | `tc` |
| Panel con horario | Solo en ciertas horas o días | `…:conditional` | `c` |

La masa **en carga** (lo que pesa hoy) y la masa **máxima autorizada** (la de la ficha técnica) son señales distintas y se
comprueban por separado.

## 9. Qué no se puede verificar

1. OpenStreetMap no tiene todas las señales. Donde hay pocas para la distancia recorrida, la app dice «comprobación
   incompleta» y no «ruta apta».
2. Un gálibo sin etiquetar en un puente no aparece: nadie lo sabe hasta que alguien lo anota.
3. Obras, desvíos y cortes de última hora dependen de los datos de tráfico, que no cubren todas las carreteras.
4. Las autorizaciones especiales (VERTE, transportes excepcionales) marcan un itinerario que Atajo no conoce.
5. El calendario catalán y los calendarios anuales de otros países están fuera, y se dice.

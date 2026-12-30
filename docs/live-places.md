# Atajo Live Places

Lugares que se actualizan solos: de dónde salen, cómo se juntan, cómo se sabe si han cambiado y cómo llegan al teléfono sin
publicar un APK. Los resultados de cobertura están en [`informe-live-places.md`](informe-live-places.md).

## 1. La idea en una página

```
OpenStreetMap ─┐
Overture ──────┤   juntar      fiabilidad     comparar con     comprobar     publicar
Registros ─────┼─► duplicados ─► y estado ───► la generación ──► y validar ──► paquete + puntero ─► app
Wikidata ──────┤   y sucursales  (1–99)        anterior
Comunidad ─────┘
```

Cada país es **un fichero** (`lugares-xx-AAAA-MM-DD-huella.atl`) en la Release `lugares`. La app no lo descarga entero: lee por
trozos lo que necesita (la celda del mapa, el trozo del índice de nombres) y lo guarda. Quien descarga un país para usarlo sin
conexión se lleva el mismo fichero, aparte de los mapas.

El **puntero** (`lugares.json`) dice qué versión vale en cada país. La app lo consulta cada seis horas sin hacer esperar: con
una versión nueva, lo siguiente que se lea ya sale de ella.

## 2. Fuentes y licencias

| Fuente | Qué aporta | Licencia | Cada cuánto cambia |
| --- | --- | --- | --- |
| OpenStreetMap (extractos de Geofabrik y OpenStreetMap Francia) | Nombres, categorías, horarios, accesibilidad, entradas; lo cerrado o en desuso | ODbL 1.0 | A diario |
| Overture Maps, tema «places» (Meta, Microsoft, Foursquare, AllThePlaces y otros) | Negocios que no están en OpenStreetMap, marcas, teléfonos, webs, si operan o han cerrado | CDLA-Permissive-2.0; Foursquare, Apache-2.0 | Cada mes |
| Registro de Turismo, monumentos y museos de Castilla y León | Alojamientos, restaurantes, BIC y 172 museos con su horario oficial | CC BY 4.0 | Semanal |
| Equipamientos, censo de actividades y centros sanitarios de Cataluña | Servicios públicos, turismo y 44.000 locales con rótulo | CC BY 4.0 | A diario |
| Comercio, servicios, sanidad, farmacias y centros de enseñanza de Castilla y León | Registros con unos 42.000 establecimientos; el de farmacias, sin posición | CC BY 4.0 | Periódica |
| Navarra, Zaragoza, Comunitat Valenciana, Castellón y Canarias | Comercios, restaurantes, alojamientos y turismo activo, según el sitio | CC BY 4.0; Canarias, reutilizable citando la fuente | Periódica |
| Hostelería de Aragón | Confirma los que ya se conocen (sin posición) | CC BY 4.0 | Periódica |
| Farmacias de Lisboa | Farmacias | CC0 | Periódica |
| Food Standards Agency (Reino Unido) | Restaurantes, pubs y tiendas inspeccionados | Open Government Licence 3.0 | A diario |
| Base Sirene, INSEE (Francia) | Establecimientos en activo con rótulo propio | Licence Ouverte 2.0 | Mensual |
| Fáilte Ireland | Qué ver, dónde comer y actividades | CC BY 4.0 | A diario |
| DENUE, INEGI (México) | 5,5 millones de establecimientos | Términos de libre uso, citando la fuente | Dos veces al año |
| USDA, Nueva York (Estados Unidos) | Tiendas de alimentación de todo el país; restaurantes y tiendas de Nueva York | Dominio público y sin condiciones | Periódica |
| Montréal, Vancouver y Calgary (Canadá) | Comercios con licencia | CC BY 4.0 y Open Government Licence de cada ciudad | Periódica |
| Puntos de recarga de Francia (IRVE, data.gouv.fr) | Los de acceso libre, con conectores, potencia y horario | Licence Ouverte 2.0 | A diario |
| Puntos de recarga de Alemania (Bundesnetzagentur) | Los públicos, con conectores y potencia | CC BY 4.0 | Mensual |
| Gasolineras de Italia (Ministero delle Imprese) | Las que están en activo, con su marca | IODL 2.0 | A diario |
| París, Milán y València | Locales con terraza; bares, restaurantes y tiendas históricas; monumentos | ODbL, CC BY 4.0 y CC BY 4.0 | De diaria a mensual |
| Los Ángeles (Estados Unidos) | Negocios con licencia en activo. Entrará cuando le toque a Estados Unidos | CC0 | Mensual |
| San Francisco, Austin y Boston (Estados Unidos) | Comercios y hostelería registrados o inspeccionados | PDDL, dominio público y PDDL | A diario |
| Melbourne, Buenos Aires y Singapur | Locales del censo de la ciudad; oferta gastronómica; centros de comida | CC BY 4.0, CC BY 2.5 AR y Singapore Open Data Licence | Anual, sin fecha y periódica |
| Permisos de alimentación de Japón (BODIK) | Restaurantes, cafés y tiendas de los municipios que los publican con su posición | CC BY | Según el municipio |
| Centros públicos de salud del África subsahariana (KEMRI-Wellcome) | Hospitales y centros de salud de 49 países | CC BY 4.0 | De 2019 |
| Censo de locales de Madrid | Locales abiertos **y cerrados**, con actividad | CC BY 4.0 | A diario |
| Censo comercial de Barcelona (2024) | Locales en activo | CC BY 4.0 | Por ediciones |
| Restaurantes y alojamientos de Euskadi | Turismo | CC BY 4.0 | Periódica |
| Registro de Turismo de Andalucía | Turismo, sin las viviendas turísticas | CC BY 4.0 | Periódica |
| Wikidata | Importancia, foto, descripción, protección | CC0 | Continua |
| OurAirports | Aeropuertos con código IATA y ciudad | Dominio público | A diario |

Lo leído de cada fuente se guarda comprimido en la Release `fuentes` con su fecha. Una generación usa lo guardado si es
reciente (cinco días para OpenStreetMap) o si la fuente no atiende: así no se vuelve a pedir lo mismo ni se insiste a un
servidor que ha dicho que no.

El resultado es una base de datos derivada bajo **ODbL**. Las atribuciones están en Acerca de Atajo y en la ficha de cada
paquete. No se lee ninguna web que no lo permita ni se usa Google Places.

## 3. Juntar sin confundir

Dos fichas son el mismo sitio si se parecen el nombre, el tipo y el punto, o comparten teléfono o web y están al lado
(`tools/atlas/fusion.ts`). Lo delicado es no pasarse: un negocio pequeño absorbido por otro desaparece del buscador. Reglas que
salieron de errores reales de esta versión:

- Un pueblo, una playa o una estación no es el negocio que lleva su nombre.
- «Tienda Librería de la Alhambra» no es la Alhambra, ni el bar que se llama igual.
- «Fonda de San Sebastián» no es «Iglesia de San Sebastián»: si las dos llevan palabra de tipo, tiene que ser la misma.
- Dos sucursales a más de 150 m son dos sitios. **Salvo que tengan el mismo nombre y el mismo portal**, o el mismo teléfono y la
  misma calle: entonces es un solo negocio que cada proveedor ha colocado con su callejero. En España había 38.900 así.
- Un museo del registro y el del mapa son el mismo si comparten uno de sus nombres en el mismo municipio, aunque el registro lo
  ponga en el centro del pueblo.
- La entrada libre del Paseo del Prado no es la del museo de al lado: precio, horario y teléfono solo pasan entre fichas del
  mismo sitio.

### Lo que dice el propio nombre

«Burton - CLOSED», «Boulangerie (fermée)» o «Tejidos J. M. Cerrado por jubilación» son cierres que alguien ha escrito donde ha
podido. `tools/atlas/limpieza.ts` los entiende en más de veinte idiomas, también pegados al nombre como en japonés («幡随院長兵衛
閉店»), quita la coletilla y marca el estado. Usa frases cerradas, no palabras sueltas: una *ferme* es una granja y la Cerrada de los
Valles, un paraje. Un «cerrado temporalmente» de hace más de un año pasa a información antigua.

La primera versión de esta regla quitó 560 pabellones de Grecia: «κλειστό» es «cerrado», pero un «Κλειστό Γυμναστήριο» es un
pabellón cubierto. Se vio al comparar cuántos cierres salían en cada país, y volvieron desde la versión anterior del paquete.

También arregla tildes rotas («CÃ³rdoba»), códigos de página web y letras de fantasía («𝐁𝐀𝐑»), que hacían imposible encontrar el
sitio escribiendo su nombre, y retira fichas que se llaman «Rótulo no informado», «-» o «test».

### Lo que dice un censo

El censo de locales de Madrid dice también cuáles han cerrado: 9.530 con rótulo. Esa información corrige a las demás fuentes, con tres
condiciones que salieron de mirar los casos uno a uno:

- Si el propio censo tiene abierto otro local con ese nombre a menos de 60 m, no se toca: se ha mudado de portal o son dos.
- Lo que le sobre a un nombre tiene que ser el oficio o la forma jurídica. Que cerrara «La Aduana de Lavapiés» no cierra la farmacia
  Lavapiés. Puerta con puerta basta con lo que es propio del nombre.
- Si lo da por cerrado el censo y lo siguen dando dos fuentes más, o alguien lo ha editado en OpenStreetMap hace menos de dos años,
  no se da por cerrado: la ficha avisa de que puede haberlo hecho.

### Lo que no está en la Tierra

En Wikidata también tienen posición los montes de Marte y los cráteres de la Luna. Se leía sin mirar de qué astro era, y con sus
coordenadas caían en la Tierra: el «Mons Piton», en un pueblo de Teruel; el «Mont Blanc» lunar, cerca de Angulema; el
monte Hadley, donde bajó el Apolo 15, en Argelia. Eran 88 en la lista mundial y habían pasado a quince países, con su foto y dados por confirmados. Se vio el 29 de
diciembre al repasar capturas; hasta entonces solo se había quitado uno, a mano. Ahora:

- la consulta descarta lo que no es de la Tierra ([`wikidata.py`](../tools/atlas/wikidata.py)) y, si el servicio dejara de decir de qué astro
  es cada punto, no guarda nada;
- la lista de los 1.635 sitios de otros astros quita los ya publicados y sus copias de otras fuentes, que llevan el mismo nombre y casi el mismo
  punto (`offEarth`, en [`fusion.ts`](../tools/atlas/fusion.ts)). La maqueta de un sistema solar que enlaza con Marte se queda, sin su foto ni
  su fama.

De la lista de aeropuertos ha salido también el de Papá Noel, en el Polo Norte, que alguien puso con un código de pruebas.

### Direcciones y nombres de los registros

Cada administración los escribe a su manera: «CT DE GOMBRÈN, 20, 20», «CALLE PARQUE ALBAN Nº S/N Compl.Dom. LOCAL MCD», «PISTA
POLIESPORTIVA LA PAU». Salen como las escribiría una persona: «Carretera de Gombrèn, 20», «Calle Parque Alban, s/n», «Pista
Poliesportiva la Pau».

### En qué municipio está cada sitio

«Todo el municipio» y la localidad de la ficha dependen de esto, y no hay un nivel administrativo que valga en todas partes.
`tools/atlas/municipios.ts` lo decide así:

1. **La ciudad por su nombre**: de los contornos de Overture que contienen una población conocida, el que se llama como ella.
   Así Viena, Praga o Berlín son la ciudad entera aunque su contorno sea de provincia, y Mitte o Žižkov son parte de ella.
2. **El contorno municipal más pequeño** que contiene el punto. En España lo corrige el mapa municipal del IGN: Overture mezcla
   con los municipios 556 comarcas y pedanías, y le faltan 22 municipios que se llaman como su comarca (Santiago, Vigo, Ourense,
   Lugo, Tarragona, Ibiza…).
3. **Grandes ciudades sin contorno propio** (Londres, Ankara, Durban): sus distritos, juntos. Una conurbación (Rin-Ruhr) no lo es,
   porque dentro tiene ciudades más conocidas.
4. **Ciudades que solo tienen encima un condado enorme** (Norwich, Exeter): lo que las rodea, según su población.
5. **La ciudad y el concejo que se llaman igual son uno.** Guarda o Coímbra tenían dos fichas, y su lista de farmacias salía a medias.

El nombre es el de siempre, no el de registro: «Sintra», no «Municipio de Sintra»; y si está en otro alfabeto, el de la población
principal: «Rodas», no «Δήμος Ρόδου», que queda como otro nombre para poder buscarlo. Eran ilegibles las direcciones de 1.082.000
sitios en 17 países. No se traduce ni se translitera nada (D63).

Comprobado con los contornos reales de los 87 países publicados: el 96 % de las 9.147 poblaciones de 40.000 habitantes o más cae
en un municipio con su nombre, y casi todas las demás, en uno que se llama de otra manera (Pattaya es Bang Lamung). Antes se
elegía el último contorno usado, para ir más deprisa: Alicante, Murcia o Málaga salían en su comarca y Berlín era un barrio. En
España cambió de municipio el 19 % de los sitios.

## 4. Fiabilidad y estado

Cada sitio lleva un número de 1 a 99: la probabilidad de que exista tal como se describe, juntando pruebas independientes. Lo
que pesa cada fuente **no es una opinión**: se ha medido contra el censo de locales de Madrid (`tools/atlas/calibrar.ts`), que
dice qué está abierto y qué ha cerrado. De los sitios que se encuentran por su nombre, el 96,9 % sigue abierto; la diferencia
está en cuántos de los que da cada fuente aparecen en el censo:

| Bares y restaurantes de Madrid | Aparecen en el censo |
| --- | --- |
| OpenStreetMap y Meta a la vez | 65 % |
| OpenStreetMap, editado hace poco | 32 % |
| Meta sola | 20 % |
| Registro mercantil | 17,5 % |
| Foursquare sola | 15,8 % |
| Microsoft sola | 14,3 % |

No aparecer no significa no existir: el censo usa muchas veces el nombre de la empresa y no el del rótulo. Comparando con lo que
aparece de lo seguro se estima cuántos existen: de lo que se enseñaba antes, el 71,7 %; apartando lo que solo dice una fuente
floja, el **81,9 %**. Lo apartado no se borra: la lista lo ofrece al final («Ver 12 sin confirmar») y se encuentra por su nombre.
Donde apenas hay nada, como en un pueblo pequeño, se enseña todo.

| Estado | Cuándo | Qué enseña la app |
| --- | --- | --- |
| Confirmado | Registro oficial, o dos fuentes con datos de menos de tres años | «Información contrastada» |
| Una sola fuente | Una fuente, sin contradicciones | «Información sin contrastar» |
| Sin confirmar | Una sola fuente de las que más fallan | «Sin confirmar», aparte de la lista |
| Contradictorio | Una dice abierto y otra cerrado | «Puede haber cerrado» |
| Cerrado | Cierre confirmado y sin nadie más reciente que lo desmienta | «Cerrado definitivamente», y detrás de lo abierto |
| Cerrado temporalmente | Lo dice la fuente | «Cerrado temporalmente» |
| Antiguo | Hace más de cinco años que nadie lo toca, o ha desaparecido de las fuentes | «Información antigua» |

El número se queda en el diagnóstico avanzado. La ficha solo dice lo que ayuda a decidir.

## 5. Detectar cambios

Cada generación se compara con la anterior, sitio a sitio, por los identificadores de las fuentes (`tools/atlas/estado.ts`).
Detecta aperturas, sucursales nuevas de una marca, cierres definitivos y temporales, reaperturas, cambios de nombre, traslados
(también cuando el sitio nuevo aparece con otra ficha pero el mismo teléfono o web), direcciones, horarios, teléfonos,
servicios (terraza, para llevar, accesible…) y desapariciones. Si solo se ha corregido el punto en el mapa y la dirección es la
misma, se apunta como corrección y no como traslado. Lo que aparece por primera vez se marca «Nuevo» durante tres meses.

**Desaparecer no es cerrar.** Un sitio que falta en las fuentes se conserva dos generaciones, con menos fiabilidad y marcado
como antiguo. Solo después se retira, o antes si en el mismo punto hay otro negocio del mismo tipo.

## 6. Actualizar sin romper

| Requisito | Cómo |
| --- | --- |
| Periódica | Un solo fichero en `main`, [`datos-al-dia.yml`](../tools/programadas/datos-al-dia.yml), que se activó el 28/12/2026 con autorización. Cada noche, los países a los que les toca: España, Portugal y Andorra una vez a la semana y los demás una vez al mes, repartidos por días ([`turnos.py`](../tools/atlas/turnos.py)). El día 2, Wikidata, las zonas de bajas emisiones y el calendario de camiones. Ensayado con Andorra desde una copia de `main`. **Ya salta sola** desde el 29/12; el 4 de enero le toca por primera vez rehacer países ([detalle](cambios-github.md#2-la-tarea-programada)) |
| Incremental | Solo los países de la tanda. Al buscar, el teléfono lee trozos, no el paquete entero. Quien lo tiene descargado baja solo las partes que han cambiado (apartado 10) |
| Diferencias | `estado-xx.ndjson.gz` y `cambios-xx.ndjson` de cada generación |
| Índices | Se rehacen con cada paquete: celdas por capa e índice de nombres por sonido. En escrituras con miles de letras, las poco usadas comparten trozo: Japón pasó de 125.000 a 26.000 |
| Invalidar la caché | La clave lleva el nombre del fichero, que incluye una huella del contenido |
| Reintentos | Esperas crecientes. Si un servicio público no atiende, el país se queda como estaba hasta la próxima vez |
| Integridad | SHA-256 en el puntero y suma de comprobación por trozo |
| Volver atrás | El puntero guarda la versión anterior: `publicar.py revertir ES`. Si una regla ha quitado de más, `GR:antes` en `rehacer.txt` rehace el país desde ella |
| Reglas nuevas sin datos nuevos | `rehacer.yml` rehace los paquetes publicados (municipio, clase, fiabilidad) sin volver a pedir nada a OpenStreetMap ni a los registros |
| Validación | 20 comprobaciones con el mismo lector de la app; con una caída rara o una búsqueda de referencia perdida, no se publica |
| Frecuencias distintas | Overture, mensual; OpenStreetMap y registros, cada generación; Wikidata, mensual y en una sola consulta para todos |

Dos generaciones pueden acabar a la vez: el puntero se rehace siempre con los informes de todos los países publicados, no
solo con los de la tanda. Se añadió después de que dos tandas simultáneas dejaran fuera 51 países durante unas horas.

## 7. En el teléfono

- **Al buscar**: primero lo publicado; no se espera a servidores de terceros.
- **Al abrir una ficha**: se enseña lo que hay y, por detrás, se mira la versión de ese momento en OpenStreetMap. Si ha
  cambiado, se actualiza la ficha y se dice qué. A petición, se lee lo que el propio negocio publica en su web para los
  buscadores.
- **Sin conexión**: se usa el paquete descargado y se dice su fecha. Lo guardado no se presenta como información en directo.

## 8. Avisos de la comunidad

Ocho tipos: ha cerrado, se ha trasladado, horario, dirección, punto equivocado, entrada en otro sitio, repetido y «falta este
sitio». Se aplican al momento **solo en el teléfono de quien avisa**. Con un servidor propio (`server/lugares.mjs`, sin
contratar) pasan a moderación: nadie más los ve hasta que una persona los aprueba, y entonces entran en la siguiente
generación (`tools/atlas/comunidad.ts`) si el sitio se identifica sin dudas y ninguna fuente posterior lo contradice.

El servidor guarda una huella de la clave de la instalación, no quién es. Hay límites por teléfono y por dirección.

## 9. Reclamar un negocio: estudio

Para que un propietario gestione su ficha hace falta comprobar que lo es. Opciones, de menos a más coste:

| Método | A favor | En contra |
| --- | --- | --- |
| Llamada o SMS al teléfono publicado | Rápido | Coste por SMS; no vale si el teléfono está mal |
| Correo al dominio de la web, o un fichero o registro DNS | Gratis y fuerte | Solo para quien tiene web propia |
| Documento de la actividad (licencia, alta censal) | Vale para todos | Revisión a mano y datos personales que proteger |
| Carta con código a la dirección | Fuerte | Lento, con coste de envío |

Propuesta: dominio web primero, teléfono después y documento como último recurso. Lo que cambie el propietario entraría como una
fuente más, con fecha, y nunca borraría los avisos de otras personas. Necesita cuentas, un servidor y tratamiento de datos
personales: **no se ha hecho nada de esto en la app**, y forma parte del estudio de Atajo Business.

## 10. Lo nuevo de la RC4

### Buscar en todo el mundo sin bajar el mundo

Un fichero de 65 MB dice en qué países hay sitios con cada palabra (`palabras-….atw`, lo hace `tools/atlas/palabras.py` con los paquetes
publicados). La aplicación lee solo los trozos que necesita, unos kB, y abre los paquetes de esos países. Así «Hierápolis» o «Lion Crep»
salen sin preguntar a ningún buscador ajeno y sin saber de antemano en qué país están.

### Sitios que no constan en ningún paquete

Si nada encaja, se pregunta a tres fuentes que lo permiten sin cuenta y dejan guardar el resultado: Wikipedia, el registro de
establecimientos de Francia y el de higiene alimentaria del Reino Unido ([`discover.ts`](../web/src/search/discover.ts)).

- **Coincidir en el nombre no basta.** Tiene que haber un punto, en el país que toca y dentro de la población escrita. Si no lo dice un
  registro oficial, lo tiene que confirmar otra fuente.
- Lo comprobado se guarda en el teléfono con su origen, licencia, fecha y confianza: la próxima vez sale al momento y sin conexión.
- Lo dudoso va a una cola, no se enseña como bueno y se vuelve a mirar a los 20 días. A los 120 se olvida.
- Se ve, con su origen y su licencia, y se borra en **Ajustes › General › Encontrados al buscar**.

### Actualizar bajando solo lo que cambia

De una semana a otra cambia uno de cada trescientos sitios, pero casi todos los trozos del fichero: al entrar uno nuevo se corren las
posiciones de los demás. Partir el fichero en trozos y bajar los distintos, que sirve para los mapas, aquí no ahorraba casi nada. Medido el 29
de diciembre de 2026 con datos reales y las mismas reglas en las dos fechas ([`ahorro.sh`](../tools/sondas/ahorro.sh)):

| País | Entre qué fechas | Sitios nuevos, cambiados y retirados | País entero | Bajando los trozos distintos | Solo lo que ha cambiado |
| --- | --- | --- | ---: | ---: | ---: |
| Luxemburgo | una semana | 503 + 31 + 4 de 54.543 | 5,7 MB | 5,14 MB | **0,24 MB** |
| Portugal | una semana | 1.683 + 523 + 149 de 709.288 | 71,7 MB | 65,30 MB | **0,90 MB** |
| Portugal | cuatro semanas | 3.608 + 8.369 + 814 de 709.556 | 71,7 MB | 71,11 MB | **2,29 MB** |
| Francia | con los cargadores de su registro y otra versión de los contornos | 17.878 + 81.952 + 10.057 de 7.282.863 | 615,1 MB | — | **15,17 MB** |

Por eso los lugares se publican de otra manera. El país entero sale la primera vez o cuando lo que ha cambiado pasa de la quinta parte. Las demás veces sale un paquete pequeño («mas»), con los sitios nuevos y los cambiados y con la lista de los que
dejan de valer en el grande:

- Lo hace [`mas.ts`](../tools/atlas/mas.ts), que compara los dos paquetes sitio a sitio y no lo da por bueno hasta comprobar que, leídos
  juntos, dan exactamente los mismos sitios que el país nuevo y que se encuentran por su nombre.
- La aplicación los lee como si fueran uno ([`layered.ts`](../web/src/atlas/layered.ts)), en línea y descargados. Al actualizar un país
  descargado baja solo el pequeño; el grande se queda.
- Los municipios conservan el número que tenían en el grande, y los nuevos van detrás. Al principio se numeraban de nuevo cada vez: con uno más se
  corrían todos, y en Francia constaban como cambiados siete millones de sitios.
- Para saber qué hay al lado se leen las celdas más cercanas. Las del pequeño tienen pocos sitios y abarcan regiones enteras, así que van además
  y no cuentan: al principio ocupaban el sitio de las otras y alguna tienda de la calle de al lado no salía.
- Si el pequeño no se puede leer, se sigue con el grande, que es algo más antiguo, y al minuto se vuelve a intentar.
- El puntero guarda también la versión anterior, con su pequeño, para poder volver atrás.

Los mapas y las redes de carreteras se siguen comparando por trozos: cada fichero se publica con un índice de sus trozos, cortados donde lo
dice el contenido ([`trozos.cpp`](../tools/mundo/trozos.cpp)); el teléfono parte igual lo que tiene (`Deltas.java`) y baja lo que falta.
Al final comprueba la huella del fichero entero; si no sale, lo baja completo. **Lo que se ahorra en los mapas no está medido** con dos
generaciones reales: hasta ahora solo se ha publicado una de cada zona.

### La primera búsqueda

En los emuladores de Android la primera búsqueda tardaba entre 10 y 14 segundos. No era la red: eran siete lecturas seguidas (qué hay
publicado, la dirección firmada, el principio del paquete, el resto del directorio, los municipios, los sitios) con trabajo de cálculo
entre una y otra. Ahora:

- el puntero dice lo que ocupa el directorio de cada país (`h`), y se pide de una vez; esa misma petición trae la dirección firmada;
- con la aplicación recién abierta y ya quieta se mira qué hay publicado; al tocar el buscador, mientras se escribe, se leen el directorio y los
  municipios del país donde se está ([`warm.ts`](../web/src/state/warm.ts)). Por adelantado, con datos móviles, no se baja nada más;
- dos lecturas iguales a la vez, la del buscador y la de la lista, se piden una sola vez.

### Qué pasa si falla

Cada noche se escribe un informe en la Release `lugares-estado`: países hechos, sitios nuevos, cierres, traslados y lo que ha fallado. Un
país que no pasa las comprobaciones se queda como estaba. Un «no» de un servidor no se discute: se espera a la siguiente vez.

## 11. Lo nuevo de la RC5

### Registros que solo dan la dirección

Hasta la RC4, un registro sin coordenadas solo servía para confirmar lo que ya se conocía: 24.000 establecimientos de turismo de Castilla y León se quedaban fuera. Ahora se sitúan
con el callejero abierto ([`direcciones.py`](../tools/atlas/direcciones.py)) y **se publica cómo de fino es el punto**. En España, con los datos publicados el 30 de diciembre de 2026:

| Qué ha pasado con cada establecimiento | Cuántos |
| --- | ---: |
| Ya se conocía, y ahora lo confirma un registro oficial | 20.824 |
| Nuevo, situado en su portal | 3.402 |
| Nuevo, situado en su calle | 1.664 |
| Nuevo, situado en su pueblo | 2.857 |
| Ya estaba con otro nombre | 5.437 |
| La dirección no se ha podido situar: no se publica | 6.966 |

Los que no están en su portal lo dicen en la ficha, y no se da por exacta la ruta hasta la puerta. Nunca se guarda el nombre del titular ni un local que se llame como él.

### Lo demás que se actualiza solo

En la RC4 se rehacían solos los lugares. Los mapas, las carreteras, las redes entre países, las restricciones de camión y las palabras del buscador se hacían a mano. **Ahora los
renueva la misma tarea diaria**, sin nada nuevo en `main` y sin coste:

```text
main: datos-al-dia.yml ─ una vez al día
  └ atlas.yml ............ lugares: España, Portugal y Andorra cada semana; los demás, cada mes
      └ otros-datos.yml .. decide qué toca por la edad de lo publicado
          ├ mundo.yml .... mapas, calles, rutas y búsqueda sin conexión de cada país
          ├ redes.yml .... carreteras entre países
          ├ camiones.yml . calendario oficial de restricciones y zonas de bajas emisiones
          └ palabras.yml . índice mundial de palabras
```

| Dato | Se rehace | La primera vez |
| --- | --- | --- |
| Mapas y rutas de España, Portugal y Andorra | A los 21 días | Hacia el 17 de enero de 2027 |
| Mapas y rutas de los demás | A los 45 días, hasta seis países o 5 GB al día | Desde el 19 de enero |
| Redes entre países | A las cuatro semanas | Hacia el 26 de enero |
| Restricciones de camión | Cada cuatro semanas; en enero y febrero, cada seis días, que es cuando sale el calendario del año | El 4 de enero |
| Palabras del buscador | A las cuatro semanas | Hacia el 26 de enero |

Lo decide [`turno.py`](../tools/mundo/turno.py) por la edad de lo publicado y no por el día del mes, así que si GitHub se salta una ejecución no se pierde nada: lo que tocaba sale en la
siguiente.

**Antes de anunciar un mapa se comprueba** ([`publicar.py`](../tools/mundo/publicar.py)), y si algo no cuadra se queda el que había:

- que cada fichero está subido entero, con su tamaño y su SHA-256;
- que el país no ha encogido: ni ocupa menos del 70 % que antes ni ha perdido más del 40 % de sus zonas;
- que no va hacia atrás en el tiempo;
- que lo entiende la versión de la aplicación que lo va a leer.

Se guardan las tres últimas generaciones de cada país. `publicar.py volver <país>` recupera la anterior. Los ficheros que ya no usa nadie se borran a los diez días, y ese borrado solo lo puede hacer la
tarea oficial, no una prueba. El informe está en la Release [`lugares-estado`](https://github.com/TsCesar/Atajo/releases/tag/lugares-estado) (`informe-mapas.md`).

Se ha ensayado entera con Andorra y San Marino: ocho minutos, los dos países publicados y comprobados
([ejecución](https://github.com/TsCesar/Atajo/actions/runs/52658786371)). Rehacer el mundo son unas cincuenta horas de cálculo, repartidas en mes y medio.

### Que un sitio de otro nombre no se junte

Dos locales pegados podían acabar en una sola ficha si compartían parte del nombre. Ahora hace falta que coincida lo que los distingue ([`fusion.ts`](../tools/atlas/fusion.ts)).

## 12. Límites

1. **No están todos los negocios.** Los porcentajes medidos, por tipo y por país, están en el informe. Los locales pequeños sin web son lo
   más débil.
2. Un cierre reciente puede tardar una generación en verse, y en los negocios sin huella en la red, más.
3. Hay registros oficiales de 14 países (España, Portugal, Francia, Italia, Alemania, Reino Unido, Irlanda, México, Estados Unidos, Canadá, Argentina, Japón, Singapur y Australia), y en casi todos solo de alguna ciudad o actividad. De otros 49, en África, están los centros públicos de salud, con datos de 2019. En los demás se depende de OpenStreetMap y Overture.
4. La medida de fiabilidad sale de una sola ciudad (Madrid): en otras puede ser distinta.
5. No hay valoraciones: ninguna fuente que permita reutilizarlas gratis las ofrece. Google las permite solo de pago y sin guardarlas.
6. Turismo de Portugal rechaza las consultas automáticas (403): su registro no se usa.
7. Las Releases de GitHub no son una red de distribución. Sirven para el proyecto y para unas pruebas, no para mucha gente a la vez.

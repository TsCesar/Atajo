# Auditoría de partida de la RC3 (Fase 0)

Fecha: 23/12/2026, con lo que se fue encontrando hasta el 24/12. Rama `develop/v2.0-rc3`, creada desde `develop/v2.0-rc2`
(`fe4a9f9`). `main` sigue en `87e1e0e` (1.0) y no se ha tocado.

## Estado del repositorio

| Rama | Contenido |
| --- | --- |
| `main` | Atajo 1.0, la publicada. **Es lo que se ve al entrar en GitHub**: los cambios de la 2.0 están en las ramas de abajo |
| `develop/v2.0` | 2.0.0-RC1 |
| `develop/v2.0-rc2` | 2.0.0-RC2, idéntica al código entregado el 23/12/2026 |
| `develop/v2.0-rc3` | Esta versión |
| `datos-lugares` | Datos generados: índice antiguo de lugares, sondas y resultados del banco |

Releases de datos (preliminares, no son versiones de la app): `regiones` (RC2), `lugares`, `mapas`, `mapas-<continente>` y
`fuentes` (RC3).

Al empezar: 100 % de las pruebas unitarias de la RC2 en verde, `npm audit` sin vulnerabilidades y sin cambios del propietario
en el remoto.

## Problemas comunicados y su causa

| Problema | Causa real | Corrección |
| --- | --- | --- |
| «El buscador de sitios no responde» | La búsqueda por tipo dependía de los servidores públicos de Overpass. Con uno saturado, el otro recibía la misma consulta pesada y también caducaba. El mensaje salía aunque lo que faltara fueran resultados | Los lugares se leen de paquetes propios publicados por país. Overpass queda para donde no hay paquete. «No hay resultados» y «no se ha podido buscar» son mensajes distintos, y el fallo ofrece reintentar |
| «Mezquita de Córdoba» daba un sitio de Madrid | Se ordenaba por parecido del nombre y cercanía al usuario. La población escrita solo sumaba puntos | La población se reconoce sin red (47.000) y manda: lo que está fuera de ella nunca se presenta como exacto y se dice a qué distancia queda |
| Poca cobertura de negocios | El índice abierto era solo de España y de una fuente | Fusión de OpenStreetMap, Overture, registros oficiales y Wikidata, país a país |
| Explore pobre | Wikipedia y poco más, con radio fijo | Guía sobre los mismos paquetes, con ámbitos, secciones y fichas |
| Mapas solo de España | La cadena estaba hecha para provincias españolas | Cadena mundial por zonas y catálogo por continentes |
| Camión sin perfil real | No había datos de restricciones en el grafo | Restricciones en el grafo, comprobación propia y calendario oficial |
| Ajustes en una lista interminable | Todo en una pantalla | Trece apartados por función |

## Errores propios encontrados en la RC2

1. **La cifra de «falsos exactos» de la RC2 era incorrecta.** Se dijo que eran cero. Al revisar el banco con una regla más
   estricta, la RC2 presentaba como bueno un sitio equivocado en 3 de los 55 casos. Los documentos de la RC2 se han corregido.
2. **El banco de la RC2 no servía para demostrar que mejora de verdad**: los 55 casos se habían usado también para ajustar. La
   RC3 usa 500 casos sacados de registros que no son fuentes de los mapas, y separa 311 que no se miran al ajustar.
3. **GPS**: al recuperar la señal tras una parada larga sin cobertura fuera de un túnel conocido, la RC2 recalculaba sin que el
   coche se hubiera salido de la ruta en 6 de 20 simulaciones.

## Errores de la propia RC3, corregidos antes de entregar

| Error | Efecto | Corrección |
| --- | --- | --- |
| El índice de nombres leía primero los trozos más pequeños | «king», «burger» o «plaza» no llegaban a su trozo | La palabra escrita se lee siempre en el suyo |
| La fusión absorbía negocios | «Tienda de la Alhambra» se tragaba a la Alhambra; una farmacia, al pueblo | Reglas por tipo, por palabras de más y por clase de sitio |
| Datos que pasaban al vecino | El Prado salía «gratis» por el Paseo del Prado | Solo se completan fichas del mismo sitio |
| Dos tandas a la vez | El puntero se quedó con 14 de 65 países durante unas horas | El puntero se rehace desde todos los informes, con pruebas |
| La matriz de tiempos del viaje superaba el límite del servidor público | Los itinerarios se hacían siempre en línea recta y las pruebas simuladas no lo veían | Otro servicio que admite tantos sitios; la prueba simulada tiene ahora el mismo límite |
| Nadie leía los nombres que dicen que un sitio ha cerrado | Cientos de cierres por país salían como abiertos | Se leen, con frases cerradas en más de veinte idiomas |
| Los negocios repetidos ya unidos volvían como «información antigua» | 38.900 fichas de más en España en una generación | Todas las fichas que se unen cuentan como usadas, con prueba |
| «Κλειστό» en griego es «cerrado» y también «cubierto» | 560 pabellones deportivos dados por cerrados durante unas horas | Se miran las palabras de al lado en cualquier alfabeto |
| Al comparar nombres solo contaban las letras de la «a» a la «z» | Buscar en griego, japonés o árabe no daba nada, y dos sitios vecinos con el nombre en esas letras se fundían en uno: la guía de Atenas enseñaba 766 de 1.208 | Cada alfabeto se compara como toca y los paquetes se rehacen (D59) |
| El contorno de Rusia y el de Fiyi daban la vuelta al mundo | El norte de Noruega, Suecia, Finlandia, Groenlandia y Alaska contaba como Rusia, y el norte de Australia, como Fiyi: sin lugares, festivos de otro país | Los anillos que tocan el antimeridiano se cuentan bien, con pruebas en veinte ciudades (D60) |
| Las islas pequeñas y Melilla no estaban en los contornos | En Capri, Sérifos o Cayo Hueso se buscaba en los lugares de España; en Melilla, en los de Marruecos | Islas y territorios separados, a partir de los límites municipales (D60) |
| El nomenclátor sin red no tenía los municipios de media Europa ni de América | 7.821 poblaciones de más de 15.000 habitantes sin reconocer; las neerlandesas, todas | Se completa con los paquetes publicados (D62) |
| El municipio llevaba su nombre de registro, a veces en otro alfabeto | «Δήμος Ρόδου», «Municipio de Sintra» o un número en Catar; 1.082.000 sitios ilegibles | Nombre de la población principal, de los propios datos (D63) |
| Un negocio cargaba con el artículo del sitio que le da nombre | «Wall Street» era «63 Wall Street Apartments»; «Siracusa», un club de piragüismo | El artículo exige el mismo nombre; los mal pegados se sueltan (D64) |
| La ciudad y su concejo, dos municipios con el mismo nombre | «Farmacias en Guarda» daba las de uno de los dos | Se juntan al generar los datos |
| «H&M» y «C&A» se partían en letras sueltas | No se encontraban, o salían calles | Una letra, «&» y otra letra son un nombre, con pruebas |
| Las palabras que confirman una comisaría, un hospital o una estación estaban en pocas lenguas | En Polonia salían 68 oficinas de correos de 3.608; en Tailandia, 121 comisarías de 1.563; en Suecia, 2 de 49 | Revisadas con los nombres de cada país, en cuarenta lenguas y con pruebas (D61) |
| Las búsquedas esperaban a Photon | Con Photon caído, siete segundos cada una, y la app podía creerse sin cobertura | Se le esperan 2,5 s, descansa si falla, y un servidor caído ya no cuenta como quedarse sin red |
| Una docena de trabajos preguntando a la vez a la copia pública de Wikidata | El servicio limitó las consultas | Una sola consulta para todos, despacio, y los países usan lo guardado |

## Arquitectura

Se mantiene: aplicación web (TypeScript, Preact, MapLibre) en un WebView con parte nativa en Java, sin Gradle. Lo nuevo son
módulos puros que se prueban fuera del teléfono: `web/src/atlas/` (lugares), `web/src/truck/` (camiones), `web/src/explore/`
(guía y viajes). El generador de datos (`tools/atlas`, `tools/mundo`) usa **el mismo código** que la app para leer, buscar y
comparar nombres.

## Dependencias y seguridad

- Producción: `maplibre-gl` 6.22, `pmtiles` 4.5, `preact` 11 y `@preact/signals` 2. Se añade después la rama 5 de MapLibre, solo
  para equipos sin WebGL 2 (D46).
- `npm audit`: 0 vulnerabilidades (24/12/2026). Hay versiones menores más nuevas de MapLibre y TypeScript; se dejan para
  después de la entrega porque no corrigen nada que afecte.
- Claves: ninguna en el código ni en el APK. Las de firma no están en el repositorio.
- Detalle en [`seguridad.md`](seguridad-rc3.md).

## Componentes obsoletos

| Componente | Estado |
| --- | --- |
| Índice abierto de España (`search/openindex.ts`, rama `datos-lugares:es/`, `lugares.yml`) | Solo respaldo si no se puede leer el paquete de España. Se puede retirar en la 2.0 estable |
| Paquetes regionales de la RC2 (Release `regiones`, `regiones-espana.yml`) | La app sigue leyendo los que ya estén instalados. No se generan más |
| Región de prueba de Andorra con datos de 2013 | Ya no se ofrece; Andorra tiene mapa real |
| Consultas a Overpass | Solo donde no hay paquete de lugares |

## Compatibilidad

Se conservan favoritos, historial, ajustes, viajes, camiones, mapas y guías al actualizar desde la 1.0, la RC1 y la RC2, con la
misma firma y el mismo identificador. Cada salto tiene su prueba automática.

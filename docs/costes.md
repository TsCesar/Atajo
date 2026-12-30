# Costes de Atajo (RC5)

Cuánto cuesta hoy, cuánto costaría crecer y qué alternativas hay. Los tamaños son los publicados el 29/12/2026; los precios, los
de las páginas oficiales enlazadas, consultadas entre el 22 y el 28 de diciembre de 2026, sin impuestos. Cuando un proveedor no
publica un precio, se dice. **No se ha contratado nada ni se ha activado ningún servicio de pago.** El informe se genera con
`tools/informes/costes.py`; el estudio de la RC2 está en [`historico/costes-rc2.md`](historico/costes-rc2.md).

## 1. En una página

- **Hoy: 0 €.** Atajo funciona entero sin ningún servicio de pago. La RC5 no añade ninguno: idiomas, buscador y mapas que se renuevan solos salen de datos abiertos y de las máquinas gratuitas
  que GitHub da a los repositorios públicos.
- **Lo barato es guardar y repartir datos.** Los mapas y lugares de todo el mundo ocupan 151 GB. En un almacenamiento con
  salida gratuita serían unos **2,11 $ al mes**, y cambiar de sitio no obliga a rehacerlos ([`compilacion.md`](compilacion.md)).
- **Lo caro es depender de Google.** Enseñar fotos y valoraciones suyas a 10.000 personas costaría miles de dólares al mes, y sus
  condiciones no dejan guardarlas.
- **Lo primero que se queda corto son los servidores públicos** de rutas y direcciones: a partir de unos miles de usuarios hace
  falta uno propio, desde 97,30 € al mes.
- **Con ingresos, dos cosas dejan de ser gratis**: el tiempo (Open-Meteo no admite uso comercial) y los servidores comunitarios.

## 2. Qué se paga hoy y con qué límites

| Pieza | Dónde está | Coste | Límite |
| --- | --- | --- | --- |
| Mapas del mundo (239 países y territorios, 140,1 GB) | GitHub Releases | 0 € | 2 GB por fichero, 1.000 por Release. No es una red de reparto con garantías |
| Lugares (235 países, 10,6 GB) | GitHub Releases | 0 € | Igual |
| Generar los datos | GitHub Actions, repositorio público | 0 € | 6 horas por trabajo. Una generación de lugares de 91 países: 20,0 horas de máquina; los mapas de todos los países: unas 50 horas. Se reparten en mes y medio, hasta seis países al día |
| Mapa en línea | OpenFreeMap | 0 € | Sin garantía |
| Rutas, direcciones | FOSSGIS, Photon, Nominatim y servicios oficiales | 0 € | Uso moderado |
| Fotos y textos | Wikimedia | 0 € | Identificarse y no abusar |
| Tráfico | DGT, SCT y otros organismos | 0 € | — |

## 3. Guardar y repartir: almacenamiento y CDN

[Cloudflare R2](https://developers.cloudflare.com/r2/pricing/): 0,015 $ por GB y mes, 0,36 $ por millón de lecturas y **salida
gratis**; incluye 10 GB y 10 millones de lecturas. Es la referencia porque el formato de Atajo (leer trozos de ficheros grandes)
encaja sin programar nada. Un proveedor que cobre la salida saldría mucho más caro: aquí lo que pesa es repartir, no guardar.

Supuestos por usuario activo y mes: 2.400 trozos de mapa en línea, 500 trozos de lugares, 26 rutas y 240 peticiones de
direcciones. Son supuestos: la app cuenta las suyas en el teléfono para poder comprobarlos en las pruebas.

| Usuarios activos al mes | Lecturas (millones) | Lecturas | Guardar lo publicado | Total |
| --- | ---: | ---: | ---: | ---: |
| 1.000 | 2,9 | 0 € | 2,11 $ | **2,11 $** |
| 10.000 | 29,0 | 6,84 $ | 2,11 $ | **8,95 $** |
| 100.000 | 290 | 101 $ | 2,11 $ | **103 $** |
| 1.000.000 | 2.900 | 1.040 $ | 2,11 $ | **1.043 $** |

Con los mapas descargados se lee menos: es el caso peor.

## 4. Rutas y direcciones

| Opción | Precio publicado | Comentario |
| --- | --- | --- |
| Servidor propio con Valhalla y Photon ([Hetzner AX42](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/)) | 97,30 € al mes y 49 € de alta | Sin límite de uso. Hay que mantenerlo. Un país o una región caben de sobra; Europa entera pide medir la memoria |
| [GraphHopper](https://www.graphhopper.com/pricing/) | Gratis 500 créditos al día sin uso comercial; 69, 199 y 479 € al mes | Perfiles a medida |
| [openrouteservice](https://openrouteservice.org/plans/) | Gratis: 2.000 rutas al día y 40 por minuto; colaborativo: 10.000 y 60 | Perfil de camión. Fines públicos o de investigación en el plan ampliado |
| [Google Routes](https://developers.google.com/maps/billing-and-pricing/pricing) | 5 $ por 1.000 (10.000 gratis); con tráfico, 10 $ (5.000 gratis) | Sin perfil de camión |
| [HERE](https://developer.here.com/pricing) | 1.000 peticiones al día gratis; direcciones, 30.000 gratis y 0,83 $ por 1.000 | Ruta de camión: partida propia, **precio no publicado donde se ha podido leer**. Los contratos nuevos suben un 6 % desde el 1/4/2026 |
| [Stadia Maps](https://stadiamaps.com/pricing/) | 20, 80 y 250 $ al mes (1, 7,5 y 25 millones de créditos); una ruta, 20 créditos | Valhalla gestionado |

| Usuarios activos al mes | Rutas | Servidor propio | Google con tráfico |
| --- | ---: | --- | ---: |
| 1.000 | 26.000 | No hace falta | 210 $ |
| 10.000 | 260.000 | 1 (≈ 97 € al mes) | Más de 950 $ (precio por volumen) |
| 100.000 | 2.600.000 | 2 (≈ 195 € al mes) | Más de 950 $ (precio por volumen) |
| 1.000.000 | 26.000.000 | Varios: hay que medirlo | Más de 950 $ (precio por volumen) |

## 5. Tener los establecimientos al día

| Opción | Precio | Cobertura | Se puede guardar |
| --- | --- | --- | --- |
| **Live Places (lo que usa Atajo)** | 0 €; con servidor propio, unas horas de máquina al mes | Medida en [`informe-live-places.md`](informe-live-places.md) | Sí |
| Google Places, buscar por texto | 32 $ por 1.000, 5.000 gratis al mes; con horario y teléfono, 35 $ y 1.000 gratis | La más completa | No |
| Google Places, ficha | 17 $ por 1.000 (5.000 gratis); con horario y teléfono, 20 $ (1.000 gratis) | Igual | No |
| TomTom Search | 2,50 $ por 1.000 | Media | Según contrato |
| [Geoapify](https://geoapify.com/pricing) | Gratis 3.000 créditos al día; 59 y 299 $ al mes | OpenStreetMap, la misma base que Atajo | Sí |

Lo que cuesta de Live Places no son los servidores, son las personas: moderar avisos y revisar fuentes.

## 6. Fotografías y valoraciones

| | Commons (lo que usa Atajo) | Google Places |
| --- | --- | --- |
| Fotos | 0 €, con autor y licencia. Monumentos y sitios conocidos; casi ningún negocio | 7 $ por 1.000, 1.000 gratis al mes |
| Valoraciones | No hay fuente abierta | 25 $ por 1.000 fichas, 1.000 gratis al mes |

**Ejemplo con 10.000 usuarios**: diez fotos cada uno son 100.000 al mes, 693 $; cinco fichas con valoraciones,
50.000, 1.225 $. Al mes, 1.918 $. Por eso Atajo no las enseña y lo dice.

## 7. Tráfico

| Opción | Precio | Qué aporta |
| --- | --- | --- |
| Organismos públicos (lo que usa Atajo) | 0 € | Cortes, obras, accidentes y retenciones comunicadas. No la velocidad de cada calle |
| [TomTom](https://developer.tomtom.com/pricing) con la clave de cada usuario | 0 € para Atajo; 50.000 trozos y 2.500 peticiones gratis al día por clave | Atascos en directo |
| TomTom con clave común | 0,08 $ por 1.000 trozos pasado lo gratuito | Igual, para todos |
| Google Routes con tráfico | 10 $ por 1.000 rutas | Tiempo de viaje con atascos |

## 8. Navegación profesional para camiones

| Necesidad | Vía abierta (la de Atajo) | Vía comercial |
| --- | --- | --- |
| Restricciones | OpenStreetMap y calendario oficial: 0 €, incompletas | HERE, TomTom o PTV: a consultar, con contrato |
| Ruta | Valhalla público: uso moderado. Propio, desde 97,30 € al mes | HERE «Routing Truck»: precio a pedir |
| Peajes de camión | No hay fuente abierta | Dentro de los contratos anteriores |
| Aparcamientos con plazas libres | No hay fuente abierta europea completa | A consultar |

Para cobrar por Atajo Truck hace falta el servidor propio como mínimo, y casi seguro una fuente comercial en los países de trabajo.

## 9. Mapas de todo el mundo

| | Publicado hoy: 235 países y territorios |
| --- | ---: |
| Mapas, rutas y redes | 140 GB |
| Lugares | 10,6 GB |
| Guardarlo en R2, al mes | 2,11 $ |
| Generar los mapas una vez | 42 horas de máquina |
| Generar los lugares de 91 países una vez (los de los demás salen al hacer sus mapas) | 20 horas de máquina |

Los mapas ocupan 1,66 veces el extracto de OpenStreetMap. Con un servidor propio, todo el mundo se puede regenerar cada mes en una
sola máquina, bajando el planeta una vez en lugar de país a país.

## 10. Qué haría falta en cada etapa

| Etapa | Infraestructura | Al mes |
| --- | --- | --- |
| Pruebas (hasta 1.000 personas) | La de hoy | 0 € |
| Lanzamiento gratuito (10.000) | Datos en R2, un servidor de rutas y direcciones | ≈ 97 € y 8,95 $ |
| Crecimiento (100.000) | Dos servidores, datos en R2 | ≈ 195 € y 103 $ |
| Con ingresos, en cualquier tamaño | Además, el tiempo de pago o propio, revisión legal y alguien que atienda los servidores | El tiempo: precio no publicado |
| Un millón | Varios servidores y guardias | Miles de euros; el número de máquinas hay que medirlo |

**Publicar en las tiendas** tiene su propio precio: 25 $ una vez en Google Play y 99 $ al año en Apple
([`google-play.md`](google-play.md), [`plataformas.md`](plataformas.md)).

**Necesita tu autorización antes de hacer nada**: contratar almacenamiento o servidores, crear cuentas en Google, Apple, TomTom o HERE,
y cualquier clave de pago. Ninguna clave iría dentro del APK: siempre en un servidor propio.

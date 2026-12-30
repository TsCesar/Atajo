# Limitaciones reales de Atajo 2.0.0-RC5

Lo que Atajo no hace, o hace con condiciones, por orden de lo que puede afectar a quien conduce. El estado de cada incidencia está en el
[registro](incidencias-rc5.md).

## Lo primero

- **Nadie ha usado esta versión en un aparato.** La RC4 se probó en una tablet y salieron 33 incidencias. La RC5 las aborda y pasa sus pruebas automáticas,
  también en emuladores de Android 7 a 16, pero los emuladores ya dijeron antes que estaba bien algo que no lo estaba. Hasta pasar el
  [protocolo de la RC5](protocolo-rc5.md) y el [de carretera](protocolo-carretera.md) no es una versión estable.
- **La posible pérdida larga de GPS sin internet no se ha podido reproducir.** Se han corregido cinco causas que podían provocarla y la aplicación apunta cómo va la
  señal, para poder saberlo la próxima vez que pase.
- **Las señales mandan.** Los límites, las prohibiciones y los sentidos salen de datos abiertos que pueden estar incompletos.

## Buscador

- **No encuentra lo que no está en ningún dato abierto.** El bar «El Gato Negro» de Barrillos de Curueño, del encargo, no consta en ninguno: salen los bares del pueblo
  que sí constan. Lo más flojo son los negocios pequeños sin web y los países con pocos datos. Las cifras, en [`busqueda.md`](busqueda.md).
- «Karting GP León» solo consta en el mapa topográfico del IGN, que se consulta en línea. **Sin conexión no sale**: está otro karting del mismo municipio. El mapa entero se descarga a mano, con sesión, y no se ha metido
  en los paquetes.
- No usa Google ni ningún buscador comercial: los que lo permiten cobran, y los demás lo prohíben.
- Un registro oficial que da la dirección y no el punto se sitúa por su portal, por su calle o por su pueblo, y la ficha dice cuál de las tres.
- En otros idiomas entiende los tipos de sitio y las formas de pedir más corrientes. La jerga solo está trabajada en español.
- Una cadena con varios locales en la misma ciudad sale entera, y el primero puede no ser el que se buscaba.
- Cuando hay varios sitios con el mismo nombre, o el único está lejos y casi nadie lo conoce, enseña la lista en vez de abrir uno. Son unas
  pocas pulsaciones más, a cambio de no llevar a otro sitio.
- Portales exactos con fuente oficial solo en España, Francia, Países Bajos, Suiza, Noruega y Estados Unidos (y códigos postales del Reino
  Unido). En el resto dependen de OpenStreetMap.
- El punto de un sitio es a veces el del edificio y no el de la entrada.
- En japonés, chino, coreano, árabe, hebreo o tailandés no se perdonan erratas: hay que escribir el principio del nombre tal cual.
- «Gasolineras baratas» ordena por precio solo en España, donde hay precios oficiales. «Abierto ahora» quita lo que se sabe cerrado y
  aparta lo que no dice su horario.

## Establecimientos

- **No están todos**, ni en España ni fuera.
- Un cierre reciente tarda en verse. En Madrid, donde hay un censo oficial al día, se corrige antes.
- La tarea diaria rehace España, Portugal y Andorra cada semana y los demás países una vez al mes. GitHub no garantiza la hora: la primera vez la lanzó con casi
  ocho horas de retraso.
- Los registros oficiales cubren 14 países, y en casi todos solo una ciudad o una actividad. De otros 49, en África, solo los centros públicos de salud, y son de
  2019.
- Los avisos de los usuarios se quedan en su teléfono: el servidor para compartirlos existe y no está desplegado.
- No hay valoraciones de usuarios ni fotos de negocios: no hay fuente gratuita que permita reutilizarlas.
- Los horarios se leen con la hora de cada sitio, pero junto al límite de un huso puede tomarse la del otro lado: pasa en 51 de las 46.972 poblaciones que
  conoce la aplicación, como Arbo, en la raya de Portugal.

## Turismo y viajes

- Los monumentos menores no suelen tener foto, texto ni horario. Se dice, y se pone un dibujo propio en vez de una foto de otro sitio.
- El tiempo de visita es una estimación por tipo de sitio, y se marca como tal.
- Los precios de comidas y noches son los que escribe quien viaja; las entradas, las que da una fuente.
- Solo se conocen los festivos nacionales.
- La agenda de actos solo existe en Castilla y León, Euskadi, Cataluña, Madrid y Francia.
- Las rutas a pie son las señalizadas en OpenStreetMap: no dicen si un sendero está cortado.

## Mapas y rutas sin conexión

- Hay mapas de 239 países y territorios. Falta la isla Bouvet, sin habitantes ni datos. De los Territorios Australes Franceses solo están las Islas Dispersas.
- **Los mapas ya se rehacen solos, pero despacio**: hasta seis países al día. Dar la vuelta al mundo lleva mes y medio.
- El mar se cruza en ferri solo si están descargadas las zonas de los dos puertos. No sabe horarios, esperas, precios ni si hay plaza.
- Entre países sin conexión se va por 30 redes de carreteras principales. Un viaje que cruce tres o cuatro países que no están juntos en
  ninguna no se calcula. Las parejas que hay, en [`cobertura-mundial.md`](cobertura-mundial.md).
- La memoria que gastan las zonas más grandes no se ha medido en teléfonos de 2 o 3 GB.
- Los ficheros están en GitHub: sirve para el proyecto y las pruebas, no es una red de distribución con garantías.

## Camiones

- **Atajo no es un navegador profesional certificado.** No sustituye a la señalización, a la norma ni al tacógrafo.
- «Restricciones comprobadas» significa que se han cruzado las que están en los datos. Con pocas para la distancia dice «Comprobación
  incompleta».
- Ninguna ruta se ha contrastado con transportistas.
- El calendario por tramos es el de España, sin Cataluña, y el de 2027 aún no se ha publicado. En otros países solo están las prohibiciones
  generales.
- Los límites de velocidad de camión son los generales de 31 países y las señales que estén en los datos.
- Los peajes de camión no tienen datos abiertos: se escriben a mano.
- Pocos aparcamientos dicen si tienen vigilancia, ducha o sitio libre.

## Navegación y GPS

- En un túnel con salidas dentro no se sabe por cuál se ha ido hasta que vuelve la señal.
- El margen de la posición calculada, el uso del giroscopio y del acelerómetro se han ajustado con simulaciones.
- Algunas marcas cortan las aplicaciones en segundo plano: hay que darle permiso a Atajo, y lo explica.
- Si Android cierra la aplicación entera con la pantalla apagada u otra aplicación delante, no la deja abrirse sola: se avisa con una notificación y hay que
  tocarla. Con Atajo a la vista vuelve sola, tras unos segundos sin indicaciones.
- Los atascos en directo necesitan una clave propia de TomTom. Sin ella hay incidencias oficiales, pero la hora de llegada no cuenta los
  atascos.
- Los radares son los que publican la DGT, el SCT y OpenStreetMap. **En Alemania, Suiza y Francia no salen**, porque allí no está permitido
  avisar de ellos. En los demás países, comprueba la norma antes de viajar.
- El aprendizaje de la hora de llegada necesita al menos tres viajes en cada tipo de vía.

## Coche eléctrico y zonas de bajas emisiones

- En España pocos cargadores dicen su potencia; en Francia y Alemania, la mayoría. No se sabe si están libres, averiados o reservados a una marca.
- El gasto no cuenta cuestas, viento ni frío.
- Las zonas de bajas emisiones son las de la base francesa y las de OpenStreetMap. El servidor de la DGT no contesta: faltan zonas
  españolas, y en 82 de 199 la norma no se puede comprobar.

## Rendimiento

- Las medidas se hacen en un ordenador sin tarjeta gráfica y en emuladores que dibujan con el procesador: sirven para comparar versiones, no dicen los fotogramas por
  segundo de un teléfono ([`optimizacion-rc5.md`](optimizacion-rc5.md)).
- La batería y la temperatura **no se han medido**: hace falta un aparato.
- En una gráfica muy lenta la aplicación baja la resolución del mapa al abrirse por primera vez, y se queda así: se ve menos fino y se mueve mejor. Se puede cambiar en Ajustes ›
  Almacenamiento y rendimiento.
- La aplicación ocupa 6 MB, dos más que la RC4: son los idiomas y las palabras del buscador.
- Sin WebGL 2 el mapa usa un motor anterior, más sencillo: en él los rótulos en árabe y en hebreo salen con las letras sueltas. Sin ningún WebGL no hay
  mapa.

## Plataformas

- Android 7.0 o posterior, con un WebView de finales de 2021 o más nuevo (versión 94). Con uno viejo lo explica y no arranca.
- No hay Android Auto, iPhone ni CarPlay ([`plataformas.md`](plataformas.md)).
- El dictado depende del reconocimiento de voz del teléfono.
- **La aplicación está en nueve idiomas, y solo el español lo ha revisado alguien que lo hable** ([inventario](idiomas.md)). Falta la mayoría de los idiomas del mundo.
- La compilación con Gradle no está verificada; la verificada es `android/build.sh`.

## Servicios de terceros

- Photon, Nominatim, Valhalla de FOSSGIS, OpenFreeMap y Overpass son servicios públicos de uso razonable. Con muchos usuarios hay que tener
  los propios ([`costes.md`](costes.md)).
- Open-Meteo gratuito no permite uso comercial.

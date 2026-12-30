# El buscador de la RC5

Qué encuentra, cuánto se equivoca, de dónde salen los sitios y qué sigue fallando. El informe de la RC4 está en [`historico/busqueda-rc4.md`](historico/busqueda-rc4.md).

## 1. En una página

- **Entiende lo que se pide, y no solo nombres.** «Bar de Barrillos», «chinos», «gasolinera de la A-6» o «parking en el centro de Burgos» fallaban en la RC4 y ahora salen.
- **Una errata ya no lleva a otro país.** De un negocio de cerca mal escrito, sale el primero en el 85 % de los casos; con la RC4, en el 71 %.
- **En cualquier idioma.** De 192 búsquedas en 40 idiomas entiende enteras 187; la RC4, 23.
- **Por el nombre bien escrito, igual que la RC4.** 571 búsquedas nuevas: el primero es el correcto en el 81,6 % (80,9 % en la RC4) y se equivoca estando segura en el 2,3 %, lo mismo.
- **Lo que no está en ningún dato abierto no sale**, y es la causa de la mayoría de los fallos. «El Gato Negro» de Barrillos de Curueño es uno.

## 2. Qué ha cambiado

La RC4 comparaba lo escrito con los nombres. Si el sitio constaba con ese nombre, bien; si no, enseñaba lo que más letras compartía, estuviera donde estuviera. La RC5 se pregunta
primero **qué se está pidiendo**.

Lo que contesta cada versión con los mismos datos publicados, buscando desde León y sin los servicios de internet:

| Se escribe | La RC4 | La RC5 |
| --- | --- | --- |
| karting de valdesogo | «Restaurante Valdesogo», en León | Kartings cerca de Valdesogo: el de Villaturiel, a 4 km. Con internet, antes «Karting GP León», a medio kilómetro |
| karting gp león | El karting de Villaturiel, como parecido | El mismo, y dice que ese nombre no consta. Con internet, «Karting GP León», que solo está en el mapa del IGN |
| bar de barrillos del curueño | La aldea y su cementerio | Los bares de Barrillos: Acari, en la calle Santa Justa. «El Gato Negro» no está en ningún dato abierto |
| chinos | Dos tiendas llamadas «Chinos», en Almorox (Toledo) y Madrigueras (Albacete), y tres parajes | Restaurantes chinos y bazares, por separado, los de al lado |
| italianos | Un mausoleo de Burgos y un bulevar de París | Los restaurantes italianos de León |
| shushi | Abre directamente una catedral de Şuşa, en Azerbaiyán | Los de sushi de León, y dice que ha entendido «sushi» |
| peluqería | Una peluquería de Madrid escrita así | Las de León |
| gasolinera de la a-6 | Tres de León que no están en la A-6 | Las que están a pie de la A-6 |
| hoteles en el centro | Los del distrito Centro de Madrid | Los del centro de León |
| parking en el centro de Burgos | No sabe qué es «el centro de Burgos» | Los de Burgos, empezando por el centro |
| şarj istasyonu | Cargadores de Turquía que se llaman así | Los cargadores de al lado |

**Ninguno de estos ejemplos está escrito en el código ni en los datos.** Salen de las reglas, y se han medido con búsquedas que no son estas.

### Entender

1. **Qué es.** 230 tipos de sitio con unas 5.000 maneras de pedirlos en español: el nombre corriente, el de la calle («la botica», «picar algo»), el plural, la abreviatura y la errata.
2. **Dónde.** «En», «de», «cerca de», «al lado de», una población, una aldea sin ayuntamiento, un monumento o una carretera.
3. **Cómo.** Abierto ahora, de guardia, barato, accesible, veinticuatro horas, en la ruta.
4. **Si puede ser varias cosas**, se enseñan todas con lo que hay cerca de cada una, y se cambia con un toque. No se elige en silencio.
5. **Si parece un nombre y también un tipo**, se buscan las dos cosas.

### Erratas

Una errata se corrige con lo que hay al lado antes que con lo que hay en el mundo. Medido con negocios reales de los paquetes publicados, escritos con una letra de más, de menos, cambiada o en otro
orden, desde un punto cercano ([`erratas.ts`](../tools/search-bench/erratas.ts)):

| Tanda de 640 erratas en 16 ciudades | | La primera es la buena | Está entre las cinco | Sale antes uno de otro país | Se da por seguro otro |
| --- | --- | ---: | ---: | ---: | ---: |
| 1, con la que se ajustó | RC4 | 71,9 % | 80,3 % | 8,4 % | 1,4 % |
| | RC5 | 82,8 % | 91,7 % | 3,4 % | 1,4 % |
| 2, sin mirar | RC4 | 71,1 % | 78,6 % | 6,1 % | 0,8 % |
| | RC5 | 84,2 % | 93,0 % | 1,4 % | 0,6 % |
| 3, sin mirar | RC4 | 70,2 % | 77,5 % | 7,3 % | 1,1 % |
| | RC5 | 85,0 % | 93,9 % | 3,1 % | 0,6 % |

Una errata no gana a lo que suena igual, a la palabra que aún se está escribiendo («el barbap», El Barbapedana) ni a lo que conoce todo el mundo («Brailia» es Brasilia, aunque en Madrid haya una tienda que se llame así).

### En otros idiomas

192 búsquedas en 40 idiomas, escritas como las escribiría alguien de allí ([`idiomas.txt`](../tools/search-bench/idiomas.txt)):

| | RC4 | RC5 la primera vez | RC5 tras corregir reglas generales |
| --- | ---: | ---: | ---: |
| Entiende el tipo de sitio | 16,7 % | 77,1 % | 98,4 % |
| Entiende todo: tipo, sitio y condiciones | 12,0 % | 71,4 % | 97,4 % |

La cifra que mide de verdad es la segunda columna: la tercera es la misma lista después de haberla visto.

Con otra lista que nadie había mirado, 20.008 palabras de [Organic Maps](https://github.com/organicmaps/organicmaps): la RC3 reconocía el 4 %, la RC4 el 12 % y la RC5, sin esa lista dentro, el
28 %. Después se ha incorporado, que para eso su licencia lo permite, y reconoce el 78 %; lo demás son tipos de sitio que Atajo no tiene.

### Los nombres, que sigan siendo nombres

Entender cuarenta idiomas a la vez tiene un riesgo: que un nombre se tome por otra cosa. Se ha medido con 19.205 nombres de establecimientos de 47 países, sacados al azar de los paquetes y escritos desde donde están
([`nombres.ts`](../tools/search-bench/nombres.ts)):

| | RC4 | RC5 antes de medirlo | RC5 |
| --- | ---: | ---: | ---: |
| Se toma por un tipo de sitio en otro lugar | 16 (0,1 %) | 790 (4,1 %) | 25 (0,1 %) |

La primera RC5 leía «Hotel Central» como los hoteles de Centro (en estonio, Centro acabaría en *l*) y «北畑公園» como los parques de otro sitio. Ahora, un tipo de sitio junto a una ciudad se busca antes como nombre, y una lengua que
no es la de aquí tiene que poner algo suyo para que cuente.

## 3. Resultados con búsquedas nuevas

571 búsquedas de los cinco continentes, sacadas con semilla de registros que Atajo no usa para construir sus datos, con la escritura cambiada en una de cada tres
([`generar4.py`](../tools/search-bench/generar4.py), [las búsquedas](../tools/search-bench/casos-rc5-precintado-2.json)). Se pasaron **una sola vez**, el 30 de diciembre de 2026, con el buscador ya cerrado,
con los servicios de verdad y con las mismas respuestas para las dos versiones.

| | RC4 | RC5 |
| --- | ---: | ---: |
| El primero es el correcto | 462 (80,9 %) | 466 (81,6 %) |
| Está entre los cinco primeros | 500 (87,6 %) | 502 (87,9 %) |
| El buscador se presenta seguro del primero | 358 (62,7 %) | 360 (63,0 %) |
| Falsos exactos: seguro del primero, y no es ese | 13 (2,3 %) | 13 (2,3 %) |
| Cuando se presenta seguro, acierta | 96,4 % | 96,4 % |
| Mismo nombre en otro sitio, sin avisar de que está lejos | 8 (1,4 %) | 8 (1,4 %) |
| Sin ningún resultado | 12 (2,1 %) | 11 (1,9 %) |
| Tiempo hasta el primer resultado (mediana) | 0,21 s | 0,17 s |
| Tiempo hasta el resultado buscado (mediana) | 0,21 s | 0,19 s |
| Tiempo hasta el resultado buscado (percentil 90) | 0,78 s | 0,58 s |
| Tiempo total (mediana) | 0,74 s | 0,70 s |
| Tiempo total (percentil 90) | 2,55 s | 2,50 s |
| Datos bajados por búsqueda (mediana, sin nada guardado) | 1325 KB | 1400 KB |
| Peticiones por búsqueda (media) | 37,1 | 45,3 |
| Búsquedas con error o sin acabar en 25 s | 0 | 0 |

**Después de esta medida se tocaron dos cosas del buscador**: un tipo de sitio suelto («farmacias») se entiende en el acto, y lo que parece una errata («shushi») no se da por seguro si está lejos. Se ha comprobado
que ninguna de las 1.698 búsquedas de los tres juegos cambia con eso, así que la tabla vale para lo que se entrega.

**Buscando por el nombre, la RC5 está donde estaba la RC4, y es algo más rápida.** La diferencia de aciertos, cuatro búsquedas, no significa nada. Es lo que se esperaba: esta receta pregunta sobre todo por nombres bien
escritos, y ahí manda lo que hay en los datos. Lo que ha mejorado es lo del [apartado 2](#2-qué-ha-cambiado): las erratas, los tipos de sitio, los idiomas y las frases.

| | Casos | RC4 primero | RC5 primero | RC4 entre 5 | RC5 entre 5 | RC4 falsos exactos | RC5 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| España, Portugal, Francia, Italia, Alemania, Reino Unido y Estados Unidos | 357 | 84,3 % | 84,9 % | 88,5 % | 89,1 % | 3 (0,8 %) | 3 (0,8 %) |
| Resto del mundo | 214 | 75,2 % | 76,2 % | 86,0 % | 86,0 % | 10 (4,7 %) | 10 (4,7 %) |

<details><summary>Por tipo, por forma de escribirlo y según si el sitio está en los datos</summary>

| | Casos | RC4 primero | RC5 primero | RC4 entre 5 | RC5 entre 5 | RC4 falsos exactos | RC5 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Restaurantes | 148 | 79,1 % | 81,1 % | 89,9 % | 90,5 % | 6 (4,1 %) | 6 (4,1 %) |
| Pueblos, cumbres y lagos | 100 | 70,0 % | 70,0 % | 80,0 % | 80,0 % | 5 (5,0 %) | 5 (5,0 %) |
| Comercios (censos) | 61 | 68,9 % | 70,5 % | 73,8 % | 75,4 % | 0 (0,0 %) | 0 (0,0 %) |
| Direcciones con portal | 55 | 98,2 % | 96,4 % | 98,2 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Patrimonio mundial | 33 | 72,7 % | 72,7 % | 81,8 % | 81,8 % | 2 (6,1 %) | 2 (6,1 %) |
| Estaciones | 32 | 90,6 % | 90,6 % | 93,8 % | 93,8 % | 0 (0,0 %) | 0 (0,0 %) |
| Salud | 25 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Servicios | 23 | 56,5 % | 60,9 % | 65,2 % | 60,9 % | 0 (0,0 %) | 0 (0,0 %) |
| Municipios | 23 | 95,7 % | 95,7 % | 95,7 % | 95,7 % | 0 (0,0 %) | 0 (0,0 %) |
| Aeropuertos | 22 | 86,4 % | 86,4 % | 95,5 % | 95,5 % | 0 (0,0 %) | 0 (0,0 %) |
| Monumentos | 20 | 95,0 % | 95,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Códigos postales | 12 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Coordenadas | 10 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| Mercados | 7 | 85,7 % | 85,7 % | 85,7 % | 85,7 % | 0 (0,0 %) | 0 (0,0 %) |

| | Casos | RC4 primero | RC5 primero | RC4 entre 5 | RC5 entre 5 | RC4 falsos exactos | RC5 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| normal | 376 | 83,8 % | 83,8 % | 89,6 % | 90,2 % | 11 (2,9 %) | 11 (2,9 %) |
| incompleto | 50 | 68,0 % | 72,0 % | 78,0 % | 78,0 % | 0 (0,0 %) | 0 (0,0 %) |
| errata | 47 | 70,2 % | 72,3 % | 74,5 % | 74,5 % | 1 (2,1 %) | 1 (2,1 %) |
| sin tildes | 44 | 81,8 % | 84,1 % | 93,2 % | 93,2 % | 1 (2,3 %) | 1 (2,3 %) |
| frase | 42 | 81,0 % | 81,0 % | 88,1 % | 88,1 % | 0 (0,0 %) | 0 (0,0 %) |
| abreviatura | 6 | 100,0 % | 100,0 % | 100,0 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |
| otro idioma | 6 | 66,7 % | 66,7 % | 83,3 % | 83,3 % | 0 (0,0 %) | 0 (0,0 %) |

| | Casos | RC4 primero | RC5 primero | RC4 entre 5 | RC5 entre 5 | RC4 falsos exactos | RC5 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Está | 434 | 86,4 % | 87,6 % | 94,0 % | 94,2 % | 8 (1,8 %) | 8 (1,8 %) |
| No está | 60 | 18,3 % | 18,3 % | 26,7 % | 26,7 % | 5 (8,3 %) | 5 (8,3 %) |
| No va en ellos: direcciones, códigos postales y coordenadas | 77 | 98,7 % | 97,4 % | 98,7 % | 100,0 % | 0 (0,0 %) | 0 (0,0 %) |

</details>

Si el sitio está en los paquetes, sale entre los cinco primeros en el 94 % de los casos. Si no está, en uno de cada cuatro.

Aparte, 17 negocios que su registro da por cerrados: 11 ya no salen y 6 siguen saliendo como abiertos, en las dos versiones.

### El juego anterior enseñó que iba peor

Hubo otro antes, con 592 búsquedas. En él la RC5 se equivocaba más que la RC4: acertaba menos estaciones (82 % frente a 91 %) y aeropuertos (65 % frente a 83 %), y se daba por segura sin razón 19 veces frente a 13. Se abrió, se buscaron las
causas y se corrigieron:

| Qué pasaba | Qué se ha hecho |
| --- | --- |
| «Estación Aranguren» se leía como un aparcamiento, *estacionament* en catalán | Una palabra que en español ya dice algo no se reinterpreta por cómo acaba |
| «Lleida airport» buscaba aeropuertos de Lérida, y no ese | Un tipo de sitio junto a una ciudad puede ser un nombre, y se busca antes así |
| «Gare Briançon» acababa en Briansk, en Rusia | Una lengua de fuera tiene que poner algo suyo, no solo una terminación posible |
| Una errata cercana ganaba a lo que suena igual o a lo que conoce todo el mundo | Solo gana si no hay nada mejor |

Con esas mismas búsquedas, ya corregido, no queda ninguna en la que la RC5 vaya peor: 82,4 % el primero frente a 81,8 %, y 13 falsos exactos en las dos. Esa segunda medida no es independiente. La que cuenta es la de arriba, hecha después con otras.

## 4. Resultados con las 500 de siempre

Ya no son independientes: se han usado para ajustar la RC4. Sirven para ver que lo nuevo no ha estropeado lo que se encontraba.

| | Casos | RC4 primero | RC5 primero | RC4 entre 5 | RC5 entre 5 | RC4 falsos exactos | RC5 falsos exactos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Validación de la RC3 | 311 | 91,3 % | 91,0 % | 93,6 % | 93,9 % | 4 (1,3 %) | 4 (1,3 %) |
| Con las que se ajustó la RC3 | 189 | 91,5 % | 92,1 % | 94,7 % | 95,2 % | 3 (1,6 %) | 2 (1,1 %) |
| Total | 500 | 91,4 % | 91,4 % | 94,0 % | 94,4 % | 7 (1,4 %) | 6 (1,2 %) |

De las 311 de validación:

| | RC4 | RC5 |
| --- | ---: | ---: |
| El buscador se presenta seguro del primero | 226 (72,7 %) | 226 (72,7 %) |
| Cuando se presenta seguro, acierta | 98,2 % | 98,2 % |
| Sin ningún resultado | 4 (1,3 %) | 4 (1,3 %) |
| Tiempo hasta el resultado buscado (mediana) | 0,26 s | 0,20 s |
| Tiempo hasta el resultado buscado (percentil 90) | 0,74 s | 0,65 s |
| Tiempo total (mediana) | 0,79 s | 0,73 s |
| Tiempo total (percentil 90) | 2,56 s | 2,52 s |
| Peticiones por búsqueda (media) | 33,8 | 40,5 |

No se ha perdido nada de lo que se encontraba: el primero, igual; entre los cinco, dos más; y un falso exacto menos.

## 5. De dónde salen los sitios

El buscador pregunta a varios sitios a la vez y junta lo que dicen. Si uno no contesta, los demás siguen.

| Orden | Fuente | Qué da | Licencia o condiciones | Sin conexión |
| ---: | --- | --- | --- | --- |
| 1 | **Los paquetes de Atajo**: OpenStreetMap, Overture Maps y registros oficiales ([lista](live-places.md#2-fuentes-y-licencias)) | 118 millones de sitios de 239 países y territorios | ODbL 1.0 | Sí, lo descargado |
| 2 | El índice de palabras de Atajo | En qué países hay algo con ese nombre | ODbL 1.0 | Lo ya leído |
| 3 | Poblaciones, regiones y países, dentro de la aplicación | 47.000 poblaciones, en cualquier idioma | GeoNames (CC BY 4.0) y Overture | Sí |
| 4 | Callejeros oficiales de España, Francia, Países Bajos, Suiza, Noruega y Estados Unidos | El portal exacto | Abiertos | No |
| 5 | Photon y Nominatim | Calles y nombres de OpenStreetMap | Uso razonable | No |
| 6 | Wikipedia y los registros de empresas de Francia y de alimentación del Reino Unido | Lo que no consta en los paquetes, si se puede comprobar | CC BY-SA y abiertos | Lo ya encontrado |

Todos son gratuitos, y ninguno necesita una clave. El detalle, con lo que recibe cada uno, está en [`proveedores.md`](proveedores.md).

### Lo que se ha añadido

Diez registros más de España y uno de Los Ángeles. Los que solo dan la dirección se sitúan ahora con el callejero abierto, y la ficha dice si el punto es el del portal, el de la calle o el del pueblo
([detalle](live-places.md#registros-que-solo-dan-la-dirección)).

### Lo que no se ha podido usar

| Fuente | Por qué |
| --- | --- |
| Google Search y Google Places | Leer los resultados con un programa va contra sus condiciones, y sus servicios autorizados se pagan. No dejan guardar lo encontrado |
| Foursquare, TomTom y HERE, de pago | Piden contrato o una clave. Los datos abiertos de Foursquare ya llegan por Overture |
| Registros de Galicia, Murcia, Tenerife, Extremadura y Asturias, y el Catastro | Sus servidores no contestan a GitHub |
| Alcobendas, Turismo de Portugal y la DGT | Contestan que no a las descargas automáticas. Se respeta |

## 6. Cómo decide

**Que coincida el nombre no es que coincida el sitio.** Tres preguntas por separado:

1. *¿Se llama así?* Palabra por palabra, con erratas, siglas, abreviaturas, plurales, otros nombres y el sonido.
2. *¿Está donde se ha dicho?* «Santa María», «Toledo» o «Salamanca» pueden ser parte del nombre o el sitio, y se prueban las dos lecturas.
3. *¿Hay alguna duda?* Otro igual cerca, una palabra que cambia lo que es («Mezquita **Bar**»), un nombre que no dice nada por sí solo.

Solo se da por exacto lo que pasa las tres. Lo demás sale igual, sin abrirse solo y con la razón.

Lo de aquí va delante de lo de fuera, salvo que se diga el país o que lo de fuera sea conocido en todo el mundo. Los resultados de otros países van agrupados por país.

| Pieza | Qué hace |
| --- | --- |
| [`sense.ts`](../web/src/search/sense.ts), [`words.ts`](../web/src/search/words.ts), [`intent.ts`](../web/src/search/intent.ts) | Entiende tipos, sitios, condiciones y dobles sentidos |
| [`tongues.ts`](../web/src/search/tongues.ts), [`frames.ts`](../web/src/search/frames.ts) | Lo mismo en 66 idiomas |
| [`hamlet.ts`](../web/src/search/hamlet.ts), [`gazetteer.ts`](../web/src/search/gazetteer.ts), [`regions.ts`](../web/src/search/regions.ts) | Aldeas, poblaciones, regiones y países, sin red |
| [`text.ts`](../web/src/search/text.ts) | Compara nombres y mide erratas |
| [`engine.ts`](../web/src/search/engine.ts) | Pregunta a todos, une repetidos, ordena y decide si está seguro |
| [`search.worker.ts`](../web/src/search/search.worker.ts) | Todo esto, fuera del hilo de la pantalla |
| [`nearby.ts`](../web/src/state/nearby.ts) | Las listas por tipo y sus filtros |

## 7. Los tiempos

{{TIEMPOS}}

## 8. Lo que sigue fallando

- **Lo que no está en ningún dato abierto no sale.** Es la causa de la mayoría de los fallos, y ningún cambio en el buscador lo arregla. «El Gato Negro» de Barrillos de Curueño es uno.
- **Los falsos exactos siguen por encima del 1 %.** Casi siempre es el mismo nombre en otra calle, y no se sabe si el dato viejo es el nuestro o el del registro.
- **La jerga** está trabajada en español. En lo demás se entiende lo que traen dos listas abiertas.
- **En los alfabetos que no son el latino, el griego o el cirílico no se perdonan erratas.**
- **No se sabe** si un sitio está lleno, si ha cambiado de precios o si hoy abre por excepción. Lo que no consta se dice, y no se deduce.

## 9. Coste

**0 €.** Ningún servicio de pago y ninguna clave dentro de la aplicación. Photon y Nominatim son servicios públicos para un uso razonable: con muchos usuarios hay que tener los propios
([`costes.md`](costes.md)).

## 10. Repetirlo

```bash
cd web && npm test                                            # reglas del buscador
node --experimental-strip-types tools/search-bench/erratas.ts <semilla> 40
node --experimental-strip-types tools/search-bench/idiomas.ts
python3 tools/search-bench/informe.py <pasada.json>           # el banco, que se lanza al cambiar pasada.txt
SEMILLA=<otra> python3 tools/search-bench/generar4.py <casos.json>
```

En cuanto se miran los casos de un juego para corregir, deja de servir como medida independiente. Para la siguiente versión hace falta otro.

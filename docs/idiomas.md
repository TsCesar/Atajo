# Idiomas de Atajo

Qué idiomas hay de verdad, cuáles ha revisado alguien que los hable y cuáles faltan. Hasta la RC4 Atajo solo estaba en español.

## En una página

- **La aplicación está en nueve idiomas y una variante**: español, inglés, francés, alemán, italiano, portugués, catalán, gallego y euskera, y el inglés
  de Estados Unidos.
- **Solo el español está revisado.** Los demás los ha traducido el propio desarrollo con ayuda de inteligencia artificial y ninguna persona nativa los ha
  repasado. La aplicación lo dice en Ajustes › Idioma.
- **Se puede buscar en 66 idiomas** aunque la aplicación esté en otro.
- **Añadir un idioma es añadir un fichero.** El código no lleva frases y no hay ningún idioma excluido por cómo está hecho, tampoco los que se escriben de
  derecha a izquierda.

## La aplicación

| Idioma | Mensajes propios | Revisado por una persona nativa | Voz de las indicaciones | Nombres de países, ciudades y regiones |
| --- | ---: | --- | --- | --- |
| Español | 3.455, el original | **Sí** | La del teléfono | Sí |
| Inglés (británico) | 3.455 | No | La del teléfono | Sí |
| Inglés de Estados Unidos | 173, lo que cambia del británico | No | La del teléfono | Los del inglés |
| Francés | 3.432 | No | La del teléfono | Sí |
| Alemán | 3.432 | No | La del teléfono | Sí |
| Italiano | 3.432 | No | La del teléfono | Sí |
| Portugués (europeo) | 3.432 | No | La del teléfono | Sí |
| Catalán | 3.432 | No | Si el teléfono la tiene | Sí |
| Gallego | 3.432 | No | Si el teléfono la tiene; si no, en español y lo dice | Sí |
| Euskera | 3.432 | No | Si el teléfono la tiene; si no, en español y lo dice | Sí |

Los 23 que faltan en ocho de ellos son atribuciones legales con nombres de organismos y tres errores internos: salen en el idioma de respaldo a propósito.

### Qué está traducido

Menús, ajustes, errores, fichas, los 230 tipos de sitio, itinerarios, guía turística, indicaciones habladas y escritas, órdenes de voz, avisos y
notificaciones de Android, permisos, accesos directos y la pantalla que sale cuando el teléfono no puede abrir la aplicación.

### Qué se adapta

| | Cómo |
| --- | --- |
| Idioma | El del teléfono, sin preguntar. Se puede elegir otro en Ajustes › Idioma y región, y en Android 13 o posterior también en los ajustes del sistema |
| Respaldo | Si el idioma del teléfono no está, el primero que sí esté de la lista de idiomas del teléfono. Si no hay ninguno, el que casi seguro se entiende: español para el asturiano, el quechua o el guaraní; francés para el bretón o el wólof; alemán para el luxemburgués; y para todos los demás, inglés. Un mensaje suelto que falte sale en inglés, y en catalán, gallego y euskera, en español |
| Kilómetros o millas | Los del país por el que se circula, porque son los de las señales, o los que se elijan |
| Plurales, fechas, horas, números y monedas | Los de cada idioma y región. Android no trae los del gallego ni los del euskera: Atajo lleva los suyos |
| De derecha a izquierda | La pantalla entera se da la vuelta: textos, iconos que apuntan, hojas laterales y márgenes. Probado con un idioma inventado, porque aún no hay ninguno traducido que se escriba así |
| Letras | La letra de Atajo cubre el alfabeto latino completo; los demás usan la del teléfono |
| El mapa | Rotulado en el idioma de la aplicación si el nombre existe en él; si no, con letras latinas, y si tampoco, como se escribe allí |
| Artículos de Wikipedia | En el idioma de la aplicación, si existe; si no, en el siguiente que se entienda |

### Qué no se traduce

- **Lo que escriben otros**: avisos de tráfico, descripciones de los registros oficiales y comentarios. Se enseñan como llegan. Cuando una descripción
  oficial solo existe en español, lo dice.
- **Los nombres propios** de los negocios y las calles.

### Cómo se comprueba

- `idiomas.test.ts` falla si a un idioma le falta un mensaje, si no lleva los mismos huecos que el original, si le falta una forma de plural o si alguien
  vuelve a escribir una frase dentro del código.
- Dos idiomas inventados, uno con los textos un 30 % más largos y otro de derecha a izquierda, enseñan lo que se corta y lo que se ha escapado.
- El repaso de todas las pantallas se pasa también en otros idiomas ([`pruebas.md`](pruebas.md)).
- Una prueba nativa pone el teléfono en francés y mira la página, la voz, el dictado y los avisos; en los emuladores se hace en alemán.

Nada de esto dice si una frase suena bien. **Eso lo tiene que decir una persona que hable el idioma.**

## El buscador

Se busca igual en cualquier idioma, sea cual sea el de la aplicación, y se pueden mezclar.

| | Idiomas |
| --- | --- |
| **Tipos de sitio** («Apotheke», «şarj istasyonu», «24時間営業のコンビニ») | 66: español, afrikáans, amárico, árabe, asturiano, bielorruso, bengalí, búlgaro, bretón, bosnio, catalán, kurdo central, checo, galés, danés, alemán, griego, inglés, esperanto, estonio, euskera, persa, finés, francés, frisón, irlandés, gan, gallego, hebreo, hindi, croata, húngaro, indonesio, islandés, italiano, japonés, kazajo, canarés, coreano, lituano, letón, maorí, macedonio, maratí, malayo, noruego, neerlandés, panyabí, polaco, portugués, rumano, ruso, sardo, eslovaco, esloveno, serbio, sueco, suajili, tamil, tailandés, turco, ucraniano, urdu, vietnamita, cantonés y chino (tradicional y simplificado), además de las palabras que valen para todos |
| **Cómo se pide** (cerca, abierto ahora, de guardia, barato, en la ruta, qué ver en…) | 39: español, inglés, francés, alemán, italiano, portugués, catalán, gallego, euskera, neerlandés, polaco, checo, eslovaco, húngaro, rumano, sueco, danés, noruego, finés, estonio, letón, lituano, griego, turco, ruso, ucraniano, búlgaro, serbio, esloveno, árabe, hebreo, persa, hindi, indonesio, vietnamita, tailandés, japonés, coreano y chino. Otros 17 usan las de su lengua más cercana |
| **Países** | Cualquier idioma que conozca el teléfono, también declinados: «w Niemczech», «в Испании» |
| **Ciudades y regiones** | 47.000 ciudades y 3.900 regiones con sus nombres en otros idiomas, y cualquier alfabeto |

Son unas 32.600 palabras y expresiones, de [iD](https://github.com/openstreetmap/id-tagging-schema) (licencia ISC) y
[Organic Maps](https://github.com/organicmaps/organicmaps) (Apache 2.0), más las propias en español y las formas de pedir, escritas para Atajo. Las medidas
están en [`busqueda.md`](busqueda.md#en-otros-idiomas).

**La jerga es buena en español y desigual en lo demás.** «Chinos», «la botica» o «picar algo» se han trabajado; en los otros idiomas se entiende lo que
traen esas dos listas.

## Lo que falta

| | Por qué | Qué hace falta |
| --- | --- | --- |
| **Revisar los ocho idiomas y la variante** | No se ha contratado a nadie y el presupuesto es 0 € | Una persona que hable cada uno y un rato con la aplicación delante. Lo primero, las indicaciones habladas |
| **Portugués de Brasil** | Hoy ve el europeo | Una variante, como la de Estados Unidos: solo lo que cambia |
| **Los idiomas más hablados que no están**: chino, hindi, árabe, bengalí, ruso, urdu, indonesio, japonés, turco, coreano, vietnamita, persa, polaco, ucraniano, neerlandés, rumano, griego, sueco, checo, húngaro… | Traducir 3.400 mensajes sin nadie que los revise tiene un límite razonable | Un fichero por idioma |
| **Un idioma real de derecha a izquierda** | Solo se ha probado con el inventado | El árabe o el hebreo |
| **Jerga de otros idiomas** | Pide conocer la calle de cada sitio | Personas de allí |

Quien use el teléfono en uno de los que faltan ve la aplicación en el siguiente idioma de su lista o en inglés, y puede buscar en el suyo.

## Añadir un idioma

1. Copiar [`web/i18n/en.json`](../web/i18n/en.json) como `web/i18n/<código>.json` y traducir los valores. Es la sintaxis ICU, la que entienden las herramientas de
   traducción. Una variante regional lleva solo lo que cambia.
2. `npm test`: dice qué falta o qué no cuadra.
3. `node tools/mundo/empaqueta_nombres.ts` para los nombres de ciudades y regiones en ese idioma.
4. Compilar. Los textos nativos, la lista de idiomas de Android y el selector salen solos de ese fichero.

Si Android no conoce el idioma, se añade a [`idioma-propio.mjs`](../web/tools/idioma-propio.mjs) con sus meses, sus días y sus listas.

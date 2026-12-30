# Hoja de ruta tras la RC5

Por orden. Cada punto dice qué hace falta para empezarlo. Lo que ya está hecho se ve en el [registro de incidencias](incidencias-rc5.md).

## 1. Antes de llamarla estable

| Qué | Necesita |
| --- | --- |
| Pasar el [protocolo de la RC5](protocolo-rc5.md) en el aparato donde falló la RC4 y en otro distinto | Una mañana, y una hora aparte para el GPS sin internet |
| Pasar el [protocolo de aparatos](protocolo-dispositivos.md): teléfonos de tres marcas, uno modesto y una tablet | Una persona con los aparatos. Un día |
| Pasar el [protocolo de carretera](protocolo-carretera.md): túneles, zonas sin cobertura, viaje sin conexión, eléctrico y autocaravana | Un coche. Dos o tres jornadas |
| Revisar con transportistas diez rutas que conozcan, con sus gálibos y sus prohibiciones | Uno o dos transportistas |
| Que alguien que hable cada idioma lo revise, empezando por las indicaciones habladas ([inventario](idiomas.md)) | Una persona por idioma |
| Revisar los [textos de privacidad](privacidad.md) y las condiciones de cada servicio | Asesoría legal |
| Fusionar en `main` y publicar la Release 2.0.0 | **Autorización**, después de lo anterior |

## 2. Google Play

El detalle, con las fechas de cada requisito, está en [`google-play.md`](google-play.md).

1. Registrar `app.atajo` y su clave en la verificación de desarrolladores. Hace falta también para el APK que se baja de GitHub, y en 2027 llega a todo el
   mundo. **Es una gestión del propietario, con su identidad.**
2. Abrir la cuenta de Play Console (25 $, una vez) y decidir quién guarda la clave de firma. **Autorización.**
3. Prueba cerrada con doce personas durante catorce días, si la cuenta es personal.
4. Servidores propios de rutas y direcciones antes de abrirla al público: los de hoy son para uso moderado ([`costes.md`](costes.md)).
5. Pasar los datos de GitHub a un almacenamiento hecho para repartir. La aplicación ya admite cambiar de sitio al compilar.

## 3. Datos

| Qué | Por qué | Necesita |
| --- | --- | --- |
| Rehacer los mapas más deprisa | Ya se rehacen solos, pero la vuelta al mundo lleva mes y medio | Un servidor propio |
| Más registros oficiales: Galicia, Murcia, Extremadura, Asturias, el turismo de Portugal y más ciudades de Italia, Alemania, Estados Unidos y Japón | Es lo que más mejora el buscador: donde hay registro, los sitios están; donde no, falta más de la mitad de los negocios pequeños | Trabajo por registro y servidores que contesten |
| Registro oficial de recarga y zonas de bajas emisiones de la DGT | En España pocos cargadores dicen su potencia; en Francia y Alemania, con su registro, la mayoría | Leerlos desde una máquina en España: a GitHub no le contestan |
| Actualizar con las diferencias diarias de OpenStreetMap | Cierres y horarios antes de un mes | Un servidor propio con el planeta |
| Desplegar el servidor de avisos con moderación | Que un cierre avisado lo vean los demás | Servidor (desde unos euros al mes) y una persona que modere |
| Calendario de camiones de 2027 | Lo publica la DGT entre enero y febrero | La tarea diaria lo mira cada seis días en enero y febrero |

## 4. Buscador

- Cadenas con varios locales en la misma ciudad: aprender cuál suele elegir cada uno, solo en su teléfono.
- Erratas en japonés, chino, coreano, árabe, hebreo y tailandés.
- Portales con fuente oficial en más países.
- Jerga de otros idiomas, con personas de cada sitio.
- Repetir el banco con casos nuevos en cada versión: los de esta ya se han mirado.

## 5. Atajo Truck como producto

1. Validación en carretera (punto 1).
2. Calendarios por tramos de Cataluña, Francia, Italia y Alemania.
3. Servidor de rutas propio.
4. Presupuesto de un proveedor comercial de restricciones y peajes (HERE, TomTom o PTV) y decisión. **Autorización.**
5. Entregas con ventanas horarias y varios conductores.
6. Atajo Business: cuentas, flotas e integraciones.

## 6. Plataformas

Requisitos y trabajo de cada una, en [`plataformas.md`](plataformas.md).

1. **Android Auto**: módulo aparte con la biblioteca de Google, probado en su simulador y después en un coche. Solo admite navegadores publicados en Google
   Play.
2. **iPhone**: hace falta un Mac y la cuenta de Apple (99 $ al año).
3. **CarPlay**: después, con el permiso de Apple.
4. **Más idiomas**: portugués de Brasil, uno que se escriba de derecha a izquierda y los más hablados que faltan ([lista](idiomas.md#lo-que-falta)). Cada uno es un fichero.

## 7. Explore

- Rutas temáticas (románico, faros, vinos) sobre los mismos datos.
- Más agendas abiertas de actos.
- Fotos de los propios usuarios, con moderación y licencia.
- Audioguías grabadas para los sitios más visitados.

## 8. Modalidades

La estructura está lista y todo está incluido. **No hay cobros.** Antes de activar alguno hacen falta precios, cuenta de comerciante, facturación con
comprobación en servidor, textos legales y autorización ([`freemium.md`](freemium.md)).

## 9. Limpieza técnica

- Retirar el índice antiguo de lugares y los paquetes regionales de la RC2 cuando la 2.0 sea estable.
- Quitar el motor de mapa anterior cuando los equipos sin WebGL 2 dejen de contar.
- Borrar la rama de ensayo `prueba/datos-al-dia`: solo tiene la prueba de la tarea programada.

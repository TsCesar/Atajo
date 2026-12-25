# Hoja de ruta tras la RC3

Por orden. Cada punto dice qué hace falta para empezarlo.

## 1. Antes de llamarla estable

| Qué | Necesita |
| --- | --- |
| Pasar el [protocolo físico](protocolo-dispositivos.md): teléfonos de tres marcas, tablet horizontal, coche con túneles y viaje sin conexión | Una persona con los aparatos. Dos o tres jornadas |
| Revisar con transportistas diez rutas que conozcan, con sus gálibos y sus prohibiciones | Uno o dos transportistas |
| Activar la tarea programada que actualiza los lugares | **Autorización** para añadir [un fichero](../tools/programadas/datos-al-dia.yml) a `main` |
| Fusionar en `main` y publicar la Release 2.0.0 | **Autorización**, después de lo anterior |
| Revisar los textos de privacidad y condiciones | Asesoría legal |

## 2. Datos

| Qué | Por qué | Necesita |
| --- | --- | --- |
| Más registros oficiales: Comunitat Valenciana, Galicia, Aragón, Canarias, y los de Portugal, Francia e Italia | Es lo que más mejora la vigencia: el censo de Madrid corrige lo que ninguna otra fuente sabe | Trabajo por registro |
| Registro oficial de recarga y, con él, plan de carga para eléctricos | Hoy solo el 14 % de los puntos dice su potencia | Leerlo desde un servidor en España |
| Terminar América, Asia y África | Cobertura de mapas y lugares | Horas de máquina; los países enormes, partidos por regiones |
| Actualizar por diferencias diarias de OpenStreetMap | Cierres y horarios antes de un mes | Un servidor propio con el planeta |
| Desplegar el servidor de avisos con moderación | Que un cierre avisado lo vean los demás | Servidor (desde unos euros al mes) y una persona que modere |
| Propietarios que gestionan su ficha | Horarios de primera mano | Cuentas, verificación y protección de datos |

## 3. Atajo Truck como producto

1. Validación en carretera (punto 1).
2. Calendarios por tramos de Cataluña, Francia, Italia y Alemania.
3. Servidor de rutas propio: el público es para uso moderado.
4. Presupuesto de un proveedor comercial de restricciones y peajes (HERE, TomTom o PTV) y decisión.
5. Entregas con ventanas horarias y varios conductores.
6. Atajo Business: cuentas, flotas e integraciones.

## 4. Plataformas

1. **Android Auto**: módulo aparte con Gradle, probado en el simulador de Google y después en un coche. Es lo más grande.
2. **iPhone**: hace falta un Mac y una cuenta de desarrollador.
3. **CarPlay**: después, con el permiso de Apple.
4. Otros idiomas y millas.

## 5. Explore

- Rutas temáticas (románico, faros, vinos) sobre los mismos datos.
- Más agendas abiertas de actos.
- Fotos de los propios usuarios, con moderación y licencia.
- Audioguías grabadas para los sitios más visitados.

## 6. Modalidades

La estructura está lista y todo está incluido: Free (navegar y buscar), Premium (experiencias turísticas y funciones avanzadas),
Truck (transportistas) y Business (empresas y flotas). **No hay cobros**. Antes de activar alguno hacen falta precios, cuenta de
comerciante, facturación con comprobación en servidor, textos legales y autorización ([`freemium.md`](freemium.md)).

## 7. Limpieza técnica

- Retirar el índice antiguo de lugares y los paquetes regionales de la RC2 cuando la 2.0 sea estable.
- Pasar los ficheros de GitHub a un almacenamiento con salida gratuita antes de tener muchos usuarios ([`costes.md`](costes.md)).
- Quitar el motor de mapa anterior cuando los equipos sin WebGL 2 dejen de contar.

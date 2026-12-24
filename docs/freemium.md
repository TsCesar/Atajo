# Atajo Free, Premium, Truck y Business

Estructura preparada para el futuro. **Hoy todo está incluido y no se cobra nada**: sin precios a la vista, suscripciones,
anuncios ni bloqueos. No se activará nada de esto sin autorización expresa del propietario.

## Las cuatro modalidades

| Modalidad | Para quién | Qué reúne | En la RC3 |
| --- | --- | --- | --- |
| **Atajo Free** | Todo el mundo | Navegación, buscador mundial, sitios actualizados, qué ver cerca, guía por voz, mapas y rutas sin conexión, paradas, llegada aprendida | Funciona |
| **Atajo Premium** | Viajeros | Itinerarios, viajes de varios días, guías descargables, paradas que aprenden, estadísticas | Funciona, incluido |
| **Atajo Truck** | Transportistas y autónomos | Vehículos profesionales, rutas con restricciones, jornadas y descansos, costes, varias entregas | Funciona, incluido; **sin validar en carretera** |
| **Atajo Business** | Empresas y flotas | Rutas con paradas y vehículo desde otras aplicaciones | Solo los enlaces. Flotas, reparto y paneles no existen |

Las tres de pago son una propuesta de reparto, no una decisión tomada. Lo que ya era gratis en la 1.0 sigue en Free.

## Principios

1. Nunca hay ofertas mientras se conduce, ni se tapa una indicación, ni se interrumpe una ruta.
2. Precio y renovación claros antes de pagar, y cancelar igual de fácil que contratar.
3. Una comprobación de licencia que falle sin conexión no deja a nadie sin navegación: siete días de gracia.
4. La seguridad no se cobra: las restricciones que afectan a una ruta de camión se enseñan siempre que haya ruta de camión.

## Cómo está hecho

Un registro único (`web/src/state/features.ts`) decide qué está activo; ninguna pantalla mira planes por su cuenta.

| Pieza | Qué hace |
| --- | --- |
| `tier` | A qué modalidad pertenece cada función |
| `INCLUDES` | Qué trae cada modalidad. Truck y Premium son independientes y se pueden sumar; Business incluye las dos |
| `LAUNCH_FREE` | Mientras sea `true`, todo está incluido. Una prueba automática falla si alguien lo cambia |
| `on`, `rollout` | Retirar una función con un fallo grave o desplegarla poco a poco, sin publicar versión (`flags.json`). Solo apagan: nunca cambian de plan ni activan cobros |
| `storedEntitlements` | Derechos con caducidad y siete días de gracia. Hoy no hay ninguno |
| `limit()` | Límites por modalidad. Hoy, sin límite |
| `billing/billing.ts` | Interfaz para Google Play Billing con una única implementación, `NoBilling`, que no puede cobrar. El APK no lleva la biblioteca de Google ni el permiso de facturación |

«Cuenta y plan» enseña las cuatro modalidades con lo que incluyen, sin precios ni botones de compra.

Atajo Truck está en módulos propios (`web/src/truck/`, `state/truck.ts`, `ui/truck.tsx`) para poder publicarlo aparte sin
arrastrar el resto.

## Lo que haría falta para cobrar, por orden

1. Autorización del propietario y precios aprobados.
2. **Condiciones de los servicios**: Open-Meteo gratuito no admite uso comercial, y los servidores públicos de rutas y búsqueda
   son para uso moderado. Con ingresos hay que sustituirlos ([`costes.md`](costes.md)).
3. Cuenta de comerciante en Google Play, productos en Play Console e implementación nativa de `Billing`.
4. Servidor propio para comprobar las compras. Nunca solo en el teléfono.
5. Textos legales: condiciones, privacidad, desistimiento, facturación e IVA.
6. Para Truck, además: validación en carretera y, según el país, datos comerciales de restricciones.
7. Para Business: cuentas, servidor y contratos de tratamiento de datos.

**Comisiones de Google Play** ([página oficial](https://support.google.com/googleplay/android-developer/answer/112622),
consultada el 22/12/2026): en el EEE, Reino Unido y Estados Unidos, 10 % de servicio en suscripciones y 5 % más si se usa su
sistema de cobro.

## Business: condiciones que no se negocian

- El seguimiento de conductores exige base legal, información previa y proporcionalidad (RGPD), y en España la participación de
  la representación de los trabajadores. Atajo no lo ofrecerá sin esas garantías.
- Los informes de viaje, solo si el conductor los activa y ve qué se comparte.
- Las claves de servicios de empresa nunca van dentro del APK.

# Atajo Free, Premium y Business

Arquitectura preparada para una posible monetización futura. **Estado en la 2.0: todo desbloqueado y gratis.** No hay cobros, precios públicos, suscripciones, anuncios ni bloqueos artificiales, y no se activará nada de esto sin autorización expresa del autor.

## Principios

1. Lo que hoy es gratis en la 1.0 sigue siendo gratis: buscar, planificar, navegar con voz, avisos de radares e incidencias, mapas sin conexión, favoritos.
2. Nunca se muestra publicidad ni ofertas mientras se conduce, nunca se tapa una indicación ni un aviso urgente, nunca se interrumpe una ruta.
3. Sin trucos: precio y renovación claros antes de pagar, cancelar en dos toques, sin cuentas atrás falsas ni botones confusos.
4. Si algún día se cobra, una función de pago que falle sin conexión sigue funcionando durante un periodo de gracia: nadie se queda sin navegación en un túnel por una comprobación de licencia.

## Cómo está hecho

Un único registro de funciones (`web/src/state/features.ts`) decide qué está activo. Ninguna pantalla comprueba suscripciones por su cuenta: todas preguntan al registro.

| Campo | Para qué |
| --- | --- |
| `id`, `name` | Identificador estable y nombre visible |
| `tier` | `free`, `premium` o `business`: en qué plan estaría si se cobrara |
| `on` | Interruptor general (para retirar una función con problemas sin publicar versión) |
| `rollout` | Porcentaje de despliegue gradual (0-100), calculado con un número aleatorio guardado en el teléfono, sin identificar a nadie |
| `launchFree` | Global. Mientras sea `true` (hoy), todo lo de pago está incluido para todos |

El derecho a usar una función (`entitled`) se calcula en el teléfono: con `launchFree` activo, todo es `true`. Cuando exista un sistema de cobro, su resultado se guardará con fecha de caducidad y periodo de gracia, de modo que funcione sin conexión.

## Planes propuestos (no aprobados para publicación)

| | Free | Premium | Business |
| --- | --- | --- | --- |
| Precio propuesto | 0 € | 3,99 €/mes o 29,99 €/año (configurable) | A medida |
| Navegación, voz, avisos, mapas sin conexión por zonas | ✓ | ✓ | ✓ |
| Candidatas a Premium | — | Personalización avanzada de paradas inteligentes, estadísticas ampliadas, itinerarios de varios días, temas y vehículos extra | ✓ |
| Business | — | — | Destinos compartidos de equipo, favoritos de empresa, informes de viaje con consentimiento |

Las candidatas a Premium son una propuesta. Ninguna está marcada como de pago en la 2.0, y algunas aún no existen (están en [`pendiente.md`](pendiente.md)).

## Cobros en Android e iOS (estudio, sin activar)

- **Google Play.** Para contenido digital dentro de la app hay que usar Google Play Billing o una de las alternativas permitidas. Desde el 30 de junio de 2026, en el EEE, Reino Unido y EE. UU., las suscripciones con renovación automática pagan un 10 % de comisión de servicio y, si se usa el sistema de cobro de Google, un 5 % adicional ([Google](https://support.google.com/googleplay/android-developer/answer/112622)). Requisitos: cuenta de desarrollador, perfil de pagos, la biblioteca Play Billing (necesita compilar con Gradle; la compilación actual sin Gradle no la admite) y verificación de compras en un servidor propio.
- **App Store.** StoreKit 2 cuando exista la versión para iOS.
- **Lo que falta antes de cobrar**: textos legales (condiciones, privacidad, desistimiento), facturación e IVA, servidor de verificación de compras, cambiar los servicios con condiciones no comerciales (Open-Meteo) y revisar las de los demás ([`costes.md`](costes.md)).

## Business (hoja de ruta, solo documentada)

Para flotas y equipos. Nada implementado.

- **Destinos y paradas compartidos** por un responsable, sin seguimiento de los conductores.
- **Informes de viaje** solo si el conductor los activa, ve qué se comparte y puede pararlos.
- **Nada de rastreo encubierto**: el seguimiento de conductores en España exige base legal (RGPD), información previa, proporcionalidad y, en su caso, evaluación de impacto y participación de la representación de los trabajadores. Atajo no lo ofrecerá sin esas garantías.
- **Infraestructura**: requeriría cuentas, servidor propio y acuerdos de tratamiento de datos; su coste no está incluido en [`costes.md`](costes.md).

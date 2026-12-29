# Integraciones: qué funciona, qué está estudiado y qué está bloqueado

Una integración solo cuenta como hecha si está programada y probada. Las que dependen de una aprobación o de una plataforma que
no se puede probar aquí se dicen como lo que son.

| Integración | Estado | Qué falta |
| --- | --- | --- |
| Navigation API, enlaces e *intents* de Android | **Funciona**, con pruebas automáticas y en Android simulado | Dominio propio para enlaces `https` verificados |
| Voz con las manos en el volante | **Funciona** con un toque o con el botón del manos libres | Probar en coche |
| Autocaravana y furgoneta | **Funciona** con sus medidas, restricciones y límites de velocidad; áreas con vaciado, agua y pernocta ([`camiones-tecnico.md`](camiones-tecnico.md)) | Validación en carretera |
| Zonas de bajas emisiones | **Funciona** en 19 países: avisa según el distintivo y el horario, y busca otra ruta o dónde aparcar | Que conteste el servidor de la DGT |
| Coche eléctrico | **Funciona**: batería, consumo y conector, dónde cargar en la ruta y cargas como paradas. En España pocos cargadores dicen su potencia | Mejores datos y prueba en carretera |
| Android Auto | Estudiado. **No compatible** | Todo en [`plataformas.md`](plataformas.md) |
| iPhone | Estudiado. **No existe** | Ídem |
| CarPlay | Estudiado. **No compatible** | Ídem |
| Empresas (Atajo Business) | Solo los enlaces con paradas y vehículo | Cuentas, servidor, contratos ([`freemium.md`](freemium.md)) |

## Otras aplicaciones que abren Atajo

La referencia completa, con ejemplos, está en [`api-navegacion.md`](api-navegacion.md). En resumen, Atajo recibe:

- **Direcciones, coordenadas y nombres comerciales** (`geo:`, `google.navigation:`, `atajo://` y enlaces de Google Maps).
- **Paradas con nombre o por dirección**, en orden, hasta el límite de la app.
- **Vehículo**: tipo, alto, ancho, largo, masa, masa máxima, ejes y mercancía peligrosa. Con un vehículo grande la ruta se
  calcula como en Atajo Truck, con sus avisos.
- **Qué evitar** (peajes, autopistas, ferris).

Todo lo que llega de fuera se comprueba y se limita; una petición rara se rechaza con un mensaje, sin abrir nada a medias.

## Coche eléctrico

En Ajustes › Vehículo se escriben la batería útil, el consumo, la carga máxima y el conector. Con una ruta puesta, Atajo dice con cuánta
batería se llega y, si no alcanza, dónde parar ([`nav/ev.ts`](../web/src/nav/ev.ts)):

- El gasto de cada tramo tiene en cuenta la velocidad de la vía. No tiene en cuenta el viento, el frío ni las cuestas, y se dice.
- Solo propone cargadores con el conector del coche. Si un punto no dice su potencia, no se inventa: se avisa de que el tiempo es
  orientativo.
- Las cargas se añaden como paradas y la batería se vuelve a calcular con la ruta nueva.
- Deja margen: 10 % al llegar a un cargador y 15 % al destino, ajustables.

Comprobado el 28 y el 29/12/2026 con rutas y cargadores reales, para un coche de 58 kWh:

| Viaje | Distancia | Cargas |
| --- | ---: | ---: |
| Madrid–Barcelona | 623 km | 3 |
| León–Málaga | 875 km | 5 |
| París–Lyon | 466 km | 2 |
| Múnich–Hamburgo | 792 km | 4 |

**El límite son los datos.** El 29/12 entraron los registros oficiales de Francia y Alemania, y se nota en las mismas rutas:

| A menos de 1,5 km de la ruta | París–Lyon, antes | París–Lyon, ahora | Múnich–Hamburgo, antes | Múnich–Hamburgo, ahora |
| --- | ---: | ---: | ---: | ---: |
| Cargadores | 336 | **434** | 659 | **835** |
| Dicen su potencia | 81 | **248** | 249 | **650** |
| CCS de 50 kW o más | 54 | **110** | 200 | **352** |

En España, de los 185 puntos junto a la ruta Madrid–Barcelona, 66 dicen el conector y 31 la potencia. El registro oficial los tiene completos, pero no contesta desde
GitHub (502): hay que leerlo desde un servidor en España. Atajo no sabe si un cargador está libre o averiado.

## Zonas de bajas emisiones

199 zonas de 19 países, de la base nacional francesa y de OpenStreetMap; en 117 la norma se puede comprobar con el vehículo (distintivo de la
DGT, Crit'Air, pegatina alemana o norma Euro). Se actualizan solas una vez al mes. En las demás se avisa de que la hay y se pide consultar
la norma. Por rondas y autovías no se afirma que esté prohibido: muchas quedan fuera de la zona aunque la crucen en el plano. **Nunca desvía
por su cuenta**: ofrece una ruta que no entre o aparcar antes.

## Orden propuesto

1. Validar en carretera lo que ya hay ([`protocolo-carretera.md`](protocolo-carretera.md)).
2. Registro oficial de recarga y zonas de la DGT, leídos desde un servidor en España.
3. Android Auto, iPhone y CarPlay, como se explica en [`plataformas.md`](plataformas.md).

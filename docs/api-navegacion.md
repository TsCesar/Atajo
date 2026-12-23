# Atajo Navigation API

Otras apps, páginas web y accesos directos pueden pedir a Atajo que navegue, planifique una ruta, añada una parada o busque algo. La API son enlaces `atajo://` que Android entrega a Atajo esté abierta o cerrada. Atajo valida todo lo que llega y **nunca interrumpe una ruta en curso sin preguntar**.

También siguen funcionando los enlaces de la 1.0: `geo:`, `google.navigation:`, enlaces de Google Maps y texto compartido.

## Acciones

| Enlace | Qué hace |
| --- | --- |
| `atajo://navigate?lat=40.4168&lng=-3.7038` | Calcula la ruta y empieza a guiar |
| `atajo://navigate?address=Calle%20de%20Alcalá%2050,%20Madrid` | Igual, buscando la dirección |
| `atajo://add-stop?lat=40.42&lng=-3.69&name=Gasolinera` | Añade una parada a la ruta en curso (pregunta antes) |
| `atajo://plan?from=40.41,-3.70&to=40.45,-3.68&via=40.42,-3.69` | Muestra la ruta sin arrancar, con paradas intermedias |
| `atajo://plan?to=Toledo&stop=42.59,-5.57,Almacén&stop=Calle%20Mayor%201,%20Madrid` | Ruta con paradas con nombre o por dirección |
| `atajo://navigate?lat=..&lng=..&vehicle=articulado&height=4&weight=38` | Ruta para un vehículo grande, con sus medidas |
| `atajo://search?q=farmacia` | Abre el buscador con ese texto |

### Parámetros

| Parámetro | Acciones | Formato | Límites |
| --- | --- | --- | --- |
| `lat`, `lng` (o `lon`) | navigate, add-stop | Grados decimales con punto, sin exponentes | lat −90 a 90, lng −180 a 180; hasta 7 decimales |
| `ll` | navigate, add-stop | `lat,lng` | Igual |
| `address` (o `q`) | navigate, add-stop | Texto | 2 a 200 caracteres |
| `name` | navigate, add-stop, plan | Nombre que se mostrará | Hasta 80 caracteres |
| `mode` | navigate, plan | `car`, `moto`, `bike`, `foot`, `truck` (también `driving`, `walking`, `cycling`, `motorcycle`, `lorry`) | — |
| `from` | plan | `lat,lng` o `here` | — |
| `to` | plan | `lat,lng` o una dirección | — |
| `via` | plan | `lat,lng\|lat,lng\|…` | Hasta 8 paradas |
| `stop` (repetible) | plan | `lat,lng,Nombre` o una dirección | Hasta 8 paradas entre `via` y `stop` |
| `vehicle` | navigate, plan | `rigido`, `tractora`, `articulado`, `tren`, `remolque`, `cisterna`, `furgoneta`, `autocaravana` (también en inglés: `rigid`, `semi`, `tanker`, `van`, `motorhome`…) | — |
| `height`, `width`, `length` | navigate, plan | Metros con punto decimal | 6, 5 y 45 |
| `weight`, `gvw`, `axleload` | navigate, plan | Toneladas: masa real, masa máxima autorizada y eje más cargado | 120, 120 y 30 |
| `axles` | navigate, plan | Número de ejes | 2 a 12 |
| `hazmat` | navigate, plan | `yes` o el código de restricción en túneles (`B`, `C`, `D`, `E`) | — |
| `vehiclename` | navigate, plan | Nombre del vehículo | 40 caracteres |
| `q` | search | Texto | 2 a 120 caracteres |

Los parámetros desconocidos se ignoran. Si se repite uno, vale el primero. El enlace completo puede tener hasta 2.000 caracteres.

### Validación

Atajo rechaza el enlace, muestra el motivo y no hace nada si:

- la acción no existe (`atajo://borrar-todo` → «Acción desconocida»),
- las coordenadas no son números normales o están fuera de rango (`1e2`, `0x10`, `NaN`, `Infinity`, `91`),
- falta el destino o la dirección está vacía,
- el modo de transporte no es uno de los admitidos,
- hay más de 8 paradas intermedias o el enlace es demasiado largo,
- las medidas del vehículo son imposibles o se contradicen (más masa real que máxima, una furgoneta de 12 t…).

Si llega un vehículo, lo que falta se rellena con la plantilla de su tipo, el perfil se guarda en «Vehículos grandes» y se enseña cuál se está usando. Una ruta de camión con tramos no aptos no arranca sola aunque la acción sea `navigate`: se muestra para revisarla.

Los textos (`name`, `address`, `q`) se limpian de caracteres de control y de cambio de dirección del texto, y se recortan a su largo máximo.

### Con una ruta en curso

| Llega | Qué hace Atajo |
| --- | --- |
| `navigate` | Pregunta: **Ir ahora** (cambia el destino) o **Añadir parada** |
| `add-stop` | Pregunta: **Añadir parada** o **Ahora no**. Si se añade, va en su sitio a lo largo de la ruta, se conservan el destino y las demás paradas, y la ruta actual sigue guiando hasta que la nueva está lista |
| `plan` | Pregunta si terminar la navegación para ver la ruta nueva |
| `search` | Abre el buscador sin parar la navegación |

Sin respuesta en 30 segundos, no se cambia nada.

## Ejemplos

### URI desde la terminal (ADB)

```bash
adb shell am start -a android.intent.action.VIEW -d "atajo://navigate?lat=40.4168\&lng=-3.7038\&name=Puerta%20del%20Sol"
```

### Java (Android)

```java
Uri uri = new Uri.Builder().scheme("atajo").authority("navigate")
        .appendQueryParameter("lat", "40.4168")
        .appendQueryParameter("lng", "-3.7038")
        .appendQueryParameter("name", "Puerta del Sol")
        .appendQueryParameter("mode", "car")
        .build();
Intent i = new Intent(Intent.ACTION_VIEW, uri);
i.setPackage("app.atajo"); // opcional: sin esto, Android deja elegir app
try {
    startActivity(i);
} catch (ActivityNotFoundException e) {
    // Atajo no está instalada: abrir otra app de mapas con geo:
    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("geo:40.4168,-3.7038?q=40.4168,-3.7038(Puerta del Sol)")));
}
```

En Android 11 o posterior, la app que llama debe declarar que va a consultar Atajo para poder comprobar si está instalada:

```xml
<queries>
    <intent>
        <action android:name="android.intent.action.VIEW" />
        <data android:scheme="atajo" />
    </intent>
</queries>
```

### Kotlin

```kotlin
fun navegarConAtajo(context: Context, lat: Double, lng: Double, nombre: String) {
    val uri = Uri.Builder().scheme("atajo").authority("navigate")
        .appendQueryParameter("lat", "%.6f".format(Locale.ROOT, lat))
        .appendQueryParameter("lng", "%.6f".format(Locale.ROOT, lng))
        .appendQueryParameter("name", nombre)
        .build()
    val intent = Intent(Intent.ACTION_VIEW, uri).setPackage("app.atajo")
    runCatching { context.startActivity(intent) }
        .onFailure { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:$lat,$lng"))) }
}

// Añadir una parada a la ruta en curso
context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("atajo://add-stop?lat=40.42&lng=-3.69&name=Gasolinera")))
```

Usa siempre `Locale.ROOT` (o `Locale.US`) al formatear coordenadas: en español el separador decimal es la coma y el enlace sería rechazado.

### JavaScript (página web)

```html
<a href="atajo://navigate?lat=40.4168&lng=-3.7038&name=Puerta%20del%20Sol">Ir con Atajo</a>
```

```js
const u = new URL('atajo://plan');
u.searchParams.set('from', 'here');
u.searchParams.set('to', '40.4530,-3.6883');
u.searchParams.set('via', ['40.4200,-3.6900', '40.4300,-3.6950'].join('|'));
u.searchParams.set('mode', 'car');
location.href = u.toString(); // en Android abre Atajo si está instalada
```

Desde el navegador del móvil el enlace solo funciona si lo pulsa el usuario (los navegadores bloquean los cambios de página automáticos a esquemas de apps).

### Accesos directos y automatizaciones

Cualquier app de automatización que pueda abrir una URL (por ejemplo, un acceso directo a «Casa» en la pantalla de inicio) puede usar `atajo://navigate?…`. Los accesos `atajo:casa`, `atajo:trabajo` y `atajo:gasolineras` de la 1.0 siguen existiendo.

### Varias peticiones seguidas

Si llegan dos peticiones casi a la vez (por ejemplo, una automatización que manda dos destinos), **gana la última**: la anterior se descarta aunque su dirección se resuelva más tarde, y un `plan` nunca se arranca por culpa de un `navigate` anterior. Probado en e2e («Navigation API: peticiones seguidas…»).

## Integración empresarial

Para flotas, reparto o servicios técnicos, el patrón recomendado sin servidor de Atajo es:

1. La app de la empresa (o una página interna) genera la URI `atajo://plan?to=…&via=…|…&mode=car` con las paradas del día (hasta 8 intermedias) o `atajo://navigate?…` para un único destino.
2. El conductor ve la ruta y la arranca él (con `plan`) o se arranca sola (con `navigate`). En plena ruta, Atajo pregunta siempre antes de cambiar nada.
3. Para añadir una parada urgente sin perder la ruta: `atajo://add-stop?lat=…&lng=…&name=…` (pide confirmación).
4. Para rutas preparadas en un SIG o en otra app de mapas: exportar a **GPX** y abrirlo en Atajo («Abrir una ruta GPX»), o al revés, guardar la ruta de Atajo como GPX.

Límites que conviene conocer: sin respuesta a la app que llama (no se avisa de la llegada), sin perfiles de camión, y los servicios públicos de rutas y búsqueda no admiten uso intensivo de una flota (habría que alojarlos; ver [`costes.md`](costes.md)). Business está solo documentado ([`freemium.md`](freemium.md)).

## App Links (preparado, sin activar)

Cuando haya un dominio propio (por ejemplo `atajo.app`), los enlaces `https://atajo.app/navigate?…` podrán abrir la app directamente:

1. Publicar en `https://atajo.app/.well-known/assetlinks.json`:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": { "namespace": "android_app", "package_name": "app.atajo",
    "sha256_cert_fingerprints": ["A5:8A:82:45:59:90:A3:4A:BC:B6:4E:DA:52:E6:DD:F1:28:98:E6:D5:3B:B3:4B:18:0D:54:CB:E1:E0:E2:0F:3B"] }
}]
```

   La huella es la del certificado oficial (la misma de la 1.0); es pública y no permite firmar nada.
2. Añadir al manifiesto un filtro `https` con `android:autoVerify="true"` para ese dominio y las rutas `/navigate`, `/plan`, `/add-stop` y `/search`, que `parseLink` ya entiende con los mismos parámetros.
3. No se añade hoy: declarar `autoVerify` para un dominio que no es nuestro haría que Android intentara verificarlo en cada instalación y fallara.

## Pendiente

- **App Links (`https://`)**: preparado arriba; falta el dominio.
- **iOS**: el mismo esquema `atajo://` serviría como URL scheme en iOS y la validación está en TypeScript, compartible con una futura versión para iPhone.
- Respuesta a la app que llama (por ejemplo, avisar cuando se llega al destino): no existe todavía.

## Referencia del código

- Análisis y validación: [`web/src/api/links.ts`](../web/src/api/links.ts), con pruebas en [`web/test/unit/links.test.ts`](../web/test/unit/links.test.ts).
- Acciones y confirmaciones: `runLink` en [`web/src/main.tsx`](../web/src/main.tsx).
- Registro del esquema en Android: filtro `atajo` en [`AndroidManifest.xml`](../android/app/src/main/AndroidManifest.xml).

## Novedades de la RC2

### Preferencias de la ruta: `avoid`

`navigate` y `plan` aceptan `avoid` con una lista separada por comas: `tolls` (peajes), `motorways`
(autopistas y autovías), `ferries` y `unpaved` (sin asfaltar). También en español: `peajes`,
`autopistas`, `ferri`, `tierra`. Un valor desconocido se rechaza con su motivo y no se hace nada. La
preferencia se aplica a esa ruta y queda visible en Ajustes → Rutas (la persona puede cambiarla).

```
atajo://navigate?q=Karting%20GP%20de%20Le%C3%B3n&mode=car&avoid=tolls
atajo://plan?to=40.4168,-3.7038&via=41.6523,-4.7245&avoid=tolls,motorways
```

### Nombres de sitios: Universal Search

`address`, `q` y `to` sin coordenadas se resuelven con Universal Search (OpenStreetMap, CartoCiudad,
índice abierto de lugares y lo descargado), igual que en el buscador de la app: valen nombres de
comercios, direcciones con portal, códigos postales, pueblos y coordenadas. Si lo encontrado solo
coincide en parte, la app no navega a ciegas: abre la ficha o el buscador para que la persona elija.

### Ejemplo completo para una empresa de reparto

```
atajo://plan?from=here&to=42.5987,-5.5706&via=42.5473,-5.5133|42.5185,-4.9030&mode=car&avoid=tolls
```

Valida en tu lado que las coordenadas son de España o del país cubierto; Atajo vuelve a validarlo todo
(longitud máxima 2.000 caracteres, hasta 8 paradas intermedias).

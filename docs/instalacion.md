# Instalar Atajo 2.0

> **Versión de desarrollo para evaluación.** Aún no se ha probado en teléfonos físicos ni en carretera. Respeta siempre la señalización de la vía.

## Qué fichero elegir

| Fichero | Para qué | Identificador | Firma |
| --- | --- | --- | --- |
| `Atajo-2.0.0-RC5.apk` | Actualizar la versión que tengas, conservando favoritos, ajustes y mapas | `app.atajo` | La misma clave que la 1.0 |
| `Atajo-2.0.0-RC5-eval.apk` | Probar la 2.0 sin tocar la que tienes: se instala aparte, con el nombre «Atajo Eval» | `app.atajo.eval` | Clave de pruebas distinta |
| `Atajo-2.0.0-RC5-eval.aab` | Solo para probar el envío a Google Play. **No se puede instalar directamente** | `app.atajo.eval` | Clave de pruebas |

Hace falta Android 7.0 o posterior y un Android System WebView de finales de 2021 o más nuevo (versión 94). Con uno más viejo, Atajo lo explica al abrir y no arranca: se actualiza
desde Google Play.

## Pasos

1. Descarga el APK y comprueba su huella SHA-256 con la publicada junto a él. Si no coincide, no lo instales.
   - Windows (PowerShell): `Get-FileHash .\Atajo-2.0.0-RC5.apk -Algorithm SHA256`
   - Linux o macOS: `sha256sum Atajo-2.0.0-RC5.apk`
2. Ábrelo en el teléfono. Si Android lo pide, permite instalar desde esa fuente solo mientras instalas.
3. Al abrir Atajo, concede la ubicación **precisa**. Con la aproximada la app funciona, pero avisa de que no puede guiar bien.
4. Para navegar con la pantalla apagada, permite las notificaciones y, si el fabricante lo hace, quita a Atajo el ahorro de batería (la app avisa una vez y lleva directamente al ajuste).

## Actualizar desde otra versión

Instala `Atajo-2.0.0-RC5.apk` encima de la 1.0 o de cualquiera de las candidatas, de la RC1 a la RC4. Android lo acepta porque está firmado con la misma clave, y Atajo conserva todo lo
guardado. No desinstales la anterior antes, o perderás los datos. Los mapas descargados siguen valiendo.

Volver a una versión anterior obliga a desinstalar, y eso borra los datos: antes, guarda una copia en **Ajustes › General › Copia de seguridad**.

## Probar sin arriesgar nada

Instala `Atajo-2.0.0-RC5-eval.apk`. Convive con la versión normal; sus datos están separados. Para quitarla, desinstala «Atajo Eval».

## Con ADB

```bash
adb install -r Atajo-2.0.0-RC5.apk          # actualizar la que haya
adb install Atajo-2.0.0-RC5-eval.apk        # versión de evaluación, aparte
adb shell am start -d "atajo://navigate?lat=40.4168\&lng=-3.7038"   # probar la Navigation API
```

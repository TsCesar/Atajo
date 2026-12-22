# Instalar Atajo 2.0

> **Versión de desarrollo para evaluación.** Aún no se ha probado en teléfonos físicos ni en carretera. Respeta siempre la señalización de la vía.

## Qué APK elegir

| APK | Para qué | Identificador | Firma |
| --- | --- | --- | --- |
| `Atajo-2.0.0.apk` | Actualizar la 1.0 conservando favoritos, ajustes y zonas descargadas | `app.atajo` | La misma clave que la 1.0 |
| `Atajo-2.0.0-eval.apk` | Probar la 2.0 sin tocar la instalación actual: se instala aparte, con el nombre «Atajo Eval» | `app.atajo.eval` | Clave de pruebas distinta |

Los dos necesitan Android 7.0 o posterior (API 24) y Android System WebView actualizado.

## Pasos

1. Descarga el APK y comprueba su huella SHA-256 con la publicada junto a él. Si no coincide, no lo instales.
   - Windows (PowerShell): `Get-FileHash .\Atajo-2.0.0.apk -Algorithm SHA256`
   - Linux o macOS: `sha256sum Atajo-2.0.0.apk`
2. Ábrelo en el teléfono. Si Android lo pide, permite instalar desde esa fuente solo mientras instalas.
3. Al abrir Atajo, concede la ubicación **precisa**. Con la aproximada la app funciona, pero avisa de que no puede guiar bien.
4. Para navegar con la pantalla apagada, permite las notificaciones y, si el fabricante lo hace, quita a Atajo el ahorro de batería (la app avisa una vez y lleva directamente al ajuste).

## Actualizar desde la 1.0

Instala `Atajo-2.0.0.apk` encima de la 1.0: Android lo acepta porque está firmado con la misma clave, y Atajo conserva todo lo guardado. No desinstales la 1.0 antes, o perderás los datos.

## Probar sin arriesgar nada

Instala `Atajo-2.0.0-eval.apk`. Convive con la versión normal; sus datos están separados. Para quitarla, desinstala «Atajo Eval».

## Con ADB

```bash
adb install -r Atajo-2.0.0.apk          # actualizar la 1.0
adb install Atajo-2.0.0-eval.apk        # versión de evaluación, aparte
adb shell am start -d "atajo://navigate?lat=40.4168\&lng=-3.7038"   # probar la Navigation API
```

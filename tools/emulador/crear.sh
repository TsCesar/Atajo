#!/usr/bin/env bash
# Crea y arranca un emulador:  crear.sh <nombre> <api> <ancho> <alto> <densidad> <memoria MB> <gestos|botones>
set -euo pipefail
mkdir -p resultados; exec > >(tee "resultados/$1-arranque.log") 2>&1
# Sin permisos para leer los registros de Actions desde fuera, el motivo de un fallo sale como aviso del trabajo
falla() { echo "::error title=$1::$2 $(tail -c 1500 emulador.log 2>/dev/null | tr '\n' ' ' | cut -c1-1400)"; cp emulador.log "resultados/$name-emulador.log" 2>/dev/null || true; exit 1; }
name=$1 api=$2 w=$3 h=$4 dpi=$5 ram=$6 nav=$7
sdk="${ANDROID_HOME:?}"; export PATH="$sdk/cmdline-tools/latest/bin:$sdk/platform-tools:$sdk/emulator:$PATH"
img="system-images;android-$api;google_apis;x86_64"
# avdmanager y emulator no siempre buscan en la misma carpeta (XDG_CONFIG_HOME): se les dice
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
yes 2>/dev/null | sdkmanager --licenses > /dev/null || true
echo "$(date -u +%T) descarga"; timeout 900 sdkmanager --install platform-tools emulator "$img" < /dev/null > sdk.log 2>&1 || { tail -c 1200 sdk.log > emulador.log; falla "$name" 'No se instala la imagen:'; }
echo "$(date -u +%T) avd"; echo no | avdmanager create avd --force -n prueba -k "$img" > sdk.log 2>&1 || { tail -c 1200 sdk.log > emulador.log; falla "$name" 'No se crea el aparato:'; }
ini="$ANDROID_AVD_HOME/prueba.avd/config.ini"; [ -f "$ini" ] || falla "$name" "Sin config.ini en $ANDROID_AVD_HOME"
sed -i '/^hw.lcd\|^hw.ramSize\|^hw.gpu\|^disk.dataPartition\|^hw.initialOrientation\|^showDeviceFrame\|^skin\|^hw.cpu.ncore\|^hw.keyboard/d' "$ini"
cat >> "$ini" <<INI
hw.lcd.width=$w
hw.lcd.height=$h
hw.lcd.density=$dpi
hw.ramSize=$ram
hw.cpu.ncore=2
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
disk.dataPartition.size=6G
showDeviceFrame=no
skin.name=${w}x${h}
skin.path=_no_skin
hw.keyboard=yes
INI
nohup emulator -avd prueba -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back none -camera-front none -accel on > emulador.log 2>&1 &
pid=$!; echo "$(date -u +%T) arranque"
timeout 180 adb wait-for-device || falla "$name" 'adb no ve el aparato:'
for i in $(seq 240); do
  [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
  kill -0 $pid 2>/dev/null || falla "$name" 'El emulador se ha cerrado:'; sleep 2
done
[ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] || falla "$name" 'El emulador no termina de arrancar:'
echo "$(date -u +%T) arrancado"
sleep 12; adb shell input keyevent 82 || true; adb shell wm dismiss-keyguard || true
if [ "$api" -ge 29 ]; then
  if [ "$nav" = botones ]; then adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton || true
  else adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural || true; fi
fi
adb shell settings put secure immersive_mode_confirmations confirmed || true
adb shell settings put global hidden_api_policy 1 || true
echo "$name: Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell wm size | tail -1), $(adb shell wm density | tail -1)"

#!/usr/bin/env bash
# Crea y arranca un emulador:  crear.sh <nombre> <api> <ancho> <alto> <densidad> <memoria MB> <gestos|botones>
set -euo pipefail
name=$1 api=$2 w=$3 h=$4 dpi=$5 ram=$6 nav=$7
sdk="${ANDROID_HOME:?}"; export PATH="$sdk/cmdline-tools/latest/bin:$sdk/platform-tools:$sdk/emulator:$PATH"
img="system-images;android-$api;google_apis;x86_64"
yes 2>/dev/null | sdkmanager --licenses > /dev/null || true
sdkmanager --install platform-tools emulator "$img" > /dev/null
echo no | avdmanager create avd --force -n prueba -k "$img" > /dev/null
ini=~/.android/avd/prueba.avd/config.ini; [ -f "$ini" ] || ini="$(find ~ -path '*prueba.avd/config.ini' 2>/dev/null | head -1)"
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
adb wait-for-device
for i in $(seq 150); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 2; done
[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] || { tail -30 emulador.log; echo 'El emulador no arranca' >&2; exit 1; }
sleep 12; adb shell input keyevent 82 || true; adb shell wm dismiss-keyguard || true
if [ "$api" -ge 29 ]; then
  if [ "$nav" = botones ]; then adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton || true
  else adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural || true; fi
fi
adb shell settings put secure immersive_mode_confirmations confirmed || true
adb shell settings put global hidden_api_policy 1 || true
echo "$name: Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell wm size | tail -1), $(adb shell wm density | tail -1)"

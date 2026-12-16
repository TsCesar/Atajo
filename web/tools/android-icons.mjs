// Dibuja el icono de la app y los accesos directos, como vectores de Android y como PNG para móviles antiguos.
//   node tools/android-icons.mjs   (necesita Chrome instalado)
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const RES = new URL('../../android/app/src/main/res/', import.meta.url).pathname;
const write = (f, s) => { fs.mkdirSync(RES + f.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(RES + f, s); };

// El atajo: dos calles en ángulo, apagadas, y la diagonal con flecha que las evita. Cuadrícula de 108.
const A = 36, B = 73;
const SLOW = `M${A},${B - 1}V${A}H${B - 26}`;
const FAST = `M${A},${B - 1}L${B - 2},${A + 1}`;
const HEAD = `M${B - 21},${A}H${B - 1}V${A + 20}`;
const PINK = '#C4006B', WHITE = '#FFFFFF';
const stroke = (d, w, color = WHITE, alpha = 1) =>
  `    <path android:pathData="${d}" android:strokeColor="${color}" android:strokeWidth="${w}" android:strokeAlpha="${alpha}" android:strokeLineCap="round" android:strokeLineJoin="round" />\n`;
const vector = (dp, view, body) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${dp}dp" android:height="${dp}dp" android:viewportWidth="${view}" android:viewportHeight="${view}">
${body}</vector>
`;
const fg = stroke(SLOW, 7, WHITE, 0.38) + stroke(FAST, 9) + stroke(HEAD, 9);
write('drawable/ic_fg.xml', vector(108, 108, fg));
write('mipmap-anydpi-v26/ic_launcher.xml', `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/road" />
    <foreground android:drawable="@drawable/ic_fg" />
    <monochrome android:drawable="@drawable/ic_fg" />
</adaptive-icon>
`);
// Barra de estado: solo la flecha, en 24
write('drawable/ic_nav.xml', vector(24, 24, stroke('M4.5,19.5L19,5', 3) + stroke('M9,4.5H19.5V15', 3)));

// Accesos directos del icono
const glyph = (n) => /d="([^"]+)"/.exec(fs.readFileSync(new URL(`../node_modules/@phosphor-icons/core/assets/fill/${n}-fill.svg`, import.meta.url), 'utf8'))[1];
for (const [id, n] of [['home', 'house'], ['work', 'briefcase'], ['fuel', 'gas-pump']]) {
  const at = (view, size) => `    <group android:scaleX="${size / 256}" android:scaleY="${size / 256}" android:translateX="${(view - size) / 2}" android:translateY="${(view - size) / 2}">\n        <path android:pathData="${glyph(n)}" android:fillColor="${WHITE}" />\n    </group>\n`;
  write(`drawable/sc_${id}_fg.xml`, vector(108, 108, at(108, 42)));
  write(`drawable/sc_${id}.xml`, vector(48, 48, `    <path android:pathData="M24,2a22,22 0,1 1,0 44a22,22 0,1 1,0 -44z" android:fillColor="${PINK}" />\n` + at(48, 26)));
  write(`drawable-anydpi-v26/sc_${id}.xml`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/road" />
    <foreground android:drawable="@drawable/sc_${id}_fg" />
</adaptive-icon>
`);
}

// PNG para Android 7
const S = (d, w, o = 1) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round"/>`;
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" style="display:block" viewBox="18 18 72 72"><rect x="21" y="21" width="66" height="66" rx="15" fill="${PINK}"/>${S(SLOW, 7, 0.38)}${S(FAST, 9)}${S(HEAD, 9)}</svg>`;
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] }), p = await b.newPage();
for (const [d, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:transparent">${svg(size)}`);
  fs.mkdirSync(`${RES}mipmap-${d}`, { recursive: true });
  await p.screenshot({ path: `${RES}mipmap-${d}/ic_launcher.png`, omitBackground: true });
}
await b.close();

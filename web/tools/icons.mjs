// Extrae solo los iconos que usa la app -> src/ui/icons.gen.ts (interfaz, Phosphor MIT) y src/map/maki.gen.ts (mapa, Maki CC0)
import fs from 'node:fs';
const P = new URL('../node_modules/@phosphor-icons/core/assets/', import.meta.url), M = new URL('../node_modules/@mapbox/maki/icons/', import.meta.url);
const bold = 'plugs-connected magnifying-glass x caret-left caret-right caret-down caret-up plus minus arrows-down-up arrow-left check trash pencil-simple share-network phone globe download-simple arrows-clockwise list clock clock-counter-clockwise dots-three-vertical info plus-circle wifi-slash gps-slash sliders-horizontal arrow-u-up-left play skip-forward copy arrow-square-out microphone sun moon cloud cloud-sun cloud-moon cloud-rain cloud-snow cloud-fog cloud-lightning eye eye-slash snowflake wheelchair ticket compass shield-check database upload-simple chart-line book-open pause stop repeat wifi-low x-circle sign-in check-circle question warning-circle seal-check seal-question arrows-vertical arrows-horizontal arrows-out-line-horizontal ruler scales bookmark-simple images calendar-check suitcase-rolling gauge user-circle flag swap paper-plane-tilt equals translate hourglass-medium cloud-arrow-down'.split(' ');
const fill = 'warning-diamond van jeep navigation-arrow gps-fix crosshair-simple stack gas-pump fork-knife coffee shopping-cart letter-circle-p bed charging-station car car-profile motorcycle bicycle person-simple-walk house briefcase star warning traffic-cone police-car siren speaker-high speaker-slash speaker-low bell flag-checkered path gear-six video-camera mountains wind hospital pill map-pin map-trifold receipt coins road-horizon barricade hand-palm paw-print calendar-blank cube planet push-pin toilet binoculars bank timer broadcast fire wrench leaf traffic-signal users-three drop tree church castle-turret sparkle buildings frame-corners map-pin-area truck truck-trailer flame lightning heart steering-wheel package storefront shield-warning graduation-cap wine baby paint-brush'.split(' ');
const d = (u) => [...fs.readFileSync(u, 'utf8').matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1].replace(/&#x[0-9a-f]+;|\s+/gi, ' ').trim()).join('');
const ui = {};
for (const n of bold) ui[n] = d(new URL(`bold/${n}-bold.svg`, P));
for (const n of fill) ui[n] = d(new URL(`fill/${n}-fill.svg`, P));
fs.writeFileSync(new URL('../src/ui/icons.gen.ts', import.meta.url), `// Generado por tools/icons.mjs: Phosphor Icons (MIT), caja de 256\nexport const ICONS = ${JSON.stringify(ui)} as const;\n`);
const src = ['../src/api/kinds.ts', '../src/search/catalog.ts', '../src/search/categories.ts'].map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('');
const names = new Set([...src.matchAll(/'([a-z][a-z-]+)'/g)].map((m) => m[1]).filter((n) => fs.existsSync(new URL(n + '.svg', M))));
['marker', 'star', 'home', 'road-accident', 'construction', 'roadblock', 'caution', 'ferry'].forEach((n) => names.add(n));
const maki = {};
for (const n of [...names].sort()) maki[n] = d(new URL(n + '.svg', M));
fs.mkdirSync(new URL('../src/map/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../src/map/maki.gen.ts', import.meta.url), `// Generado por tools/icons.mjs: Maki (CC0), caja de 15\nexport const MAKI: Record<string, string> = ${JSON.stringify(maki)};\n`);
console.log(Object.keys(ui).length, 'iconos de interfaz;', names.size, 'de mapa;', Object.entries(ui).filter(([, v]) => !v).map(([k]) => k));

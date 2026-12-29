import { fmtDur } from '../nav/phrases.ts';
import { msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { host } from '../native/bridge.ts';
import { batteryFree, clock, darkOff, firstFix, fix, gnss, locStatus, motion, precise, quality, requestLocation } from '../state/location.ts';
import { conn, netInfo } from '../state/net.ts';
import { nav, session } from '../state/nav.ts';
import { say } from '../state/app.ts';
import { Btn } from './kit.tsx';
import { Cards } from './panels.tsx';

const SRC: Record<string, string> = { fused: 'Combinado del teléfono (satélites, wifi y antenas)', gps: 'Satélites (GPS, Galileo…)', network: 'Wifi y antenas de telefonía', sim: 'Simulación' };
const QUALITY: Record<string, string> = { gps: 'Medida con precisión', approx: 'Aproximada', old: 'Antigua', none: 'Sin posición' };
const STATUS: Record<string, string> = { idle: 'Sin pedir', asking: 'Pidiendo permiso', searching: 'Buscando señal', ok: 'Recibiendo posiciones', denied: 'Permiso denegado', off: 'Ubicación del teléfono apagada' };
const age = (ms: number) => (ms < 1500 ? msg('hace.ahora') : ms < 90_000 ? msg('hace.segundos', { n: Math.round(ms / 1000) }) : msg('hace.rato', { dur: fmtDur(ms / 1000) }));

/**
 * Qué hay que tocar en cada marca para que no cierre la app con la pantalla apagada. Son menús del fabricante que
 * Android no deja abrir a una app: se explican. Pueden llamarse distinto según la versión.
 */
const MAKER: [RegExp, string][] = [
  [/xiaomi|redmi|poco/, 'Xiaomi, Redmi y POCO: en la información de la app, activa «Inicio automático» y pon el ahorro de batería en «Sin restricciones».'],
  [/huawei|honor/, 'Huawei y Honor: en Batería, «Inicio de aplicaciones», pon Atajo en manual y permite que se ejecute en segundo plano.'],
  [/samsung/, 'Samsung: en Batería, «Límites de uso en segundo plano», añade Atajo a las apps que nunca se suspenden.'],
  [/oppo|realme|oneplus/, 'OPPO, realme y OnePlus: en Uso de la batería de la app, permite la actividad en segundo plano y el inicio automático.'],
  [/vivo|iqoo/, 'vivo: en Batería, permite el consumo alto en segundo plano para Atajo.'],
];
export const makerTip = (maker = '') => MAKER.find(([re]) => re.test(maker))?.[1] ?? '';

/**
 * Por qué un teléfono o una tablet no localiza bien: qué proveedor da la posición, con qué precisión
 * y antigüedad, cuántos satélites se usan, permisos, red y método. Se puede copiar para pedir ayuda.
 */
export function GpsDiagnostics() {
  const info = useSignal<Record<string, any>>({});
  useEffect(() => {
    const read = () => { try { info.value = JSON.parse(host?.info() ?? '{}'); } catch { /* nada */ } };
    read();
    const id = setInterval(read, 3000);
    return () => clearInterval(id);
  }, []);
  const f = fix.value, now = clock.value, g = gnss.value, s = nav.value, ses = session.value;
  const method = ses && s ? { ok: 'Ajustada a la ruta', waiting: 'Esperando la primera posición buena', estimated: `Calculada sobre la ruta (sin señal), margen ±${s.uncertainty} m`, lost: `Sin señal: la última, de ${age(s.silent)}` }[s.gps] : f ? QUALITY[quality.value] : 'Sin posición';
  const rows: [string, string][] = [
    ['Estado', STATUS[locStatus.value] ?? locStatus.value],
    ['Proveedor', f ? SRC[f.src ?? ''] ?? f.src ?? 'Desconocido' : '—'],
    ['Precisión', f ? `±${Math.round(f.acc)} m` : '—'],
    ['Antigüedad de la posición', f ? `${age(now - f.t)}${f.old ? ' (última conocida guardada)' : ''}` : '—'],
    ['Método', method],
    ['Satélites', g ? `${g.used} usados de ${g.view} a la vista (${age(now - g.t)})` : 'El teléfono no da el dato'],
    ['Primera posición', firstFix.value !== null ? `A los ${firstFix.value} s de encender el GPS` : '—'],
    ['Velocidad', f?.speed != null ? `${Math.round(f.speed * 3.6)} km/h` : '—'],
    ['Movimiento', motion.value === 'moving' ? 'En marcha' : motion.value === 'still' ? 'Parado' : 'Sin datos del sensor'],
    ['Permiso', info.value.granted === false ? 'Sin permiso de ubicación' : info.value.fine === false || !precise.value ? 'Solo ubicación aproximada' : info.value.granted ? 'Ubicación precisa' : '—'],
    ['Ahorro de batería', batteryFree.value ? 'Sin restricciones para Atajo' : 'Restringido: puede cortar la ubicación en segundo plano'],
    ['Conexión', conn.value === 'offline' ? 'Sin conexión' : conn.value === 'weak' ? 'Débil' : `Conectado${netInfo.value.type ? ` (${netInfo.value.type === 'wifi' ? 'wifi' : netInfo.value.type === 'cell' ? 'datos móviles' : netInfo.value.type})` : ''}`],
    ['Simulada por otra app', f?.mock ? 'Sí: las opciones de desarrollador fingen la ubicación' : 'No'],
    ['Android', info.value.sdk ? `API ${info.value.sdk}, Atajo ${info.value.version ?? ''}` : 'Navegador'],
  ];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  const tips: string[] = [];
  if (locStatus.value === 'off') tips.push('Activa la ubicación del teléfono.');
  if (info.value.fine === false || !precise.value) tips.push('Da permiso de ubicación precisa: con la aproximada, el error puede ser de cientos de metros.');
  if (f && f.src === 'network') tips.push('La posición viene de wifi y antenas: sal a cielo abierto para que entren los satélites.');
  if (g && g.view > 0 && g.used < 4) tips.push('Hay pocos satélites en uso: el techo del coche, un parasol metalizado o estar en interior lo empeoran.');
  if (!g && f && f.src !== 'sim') tips.push('Este teléfono no informa de los satélites (es normal en algunas tablets sin GPS propio).');
  if (!batteryFree.value) tips.push('Quita a Atajo del ahorro de batería para que no se corte la ubicación con la pantalla apagada.');
  if (darkOff.value) tips.push('El ahorro de batería del móvil está puesto y apaga el GPS al apagar la pantalla: deja la pantalla encendida o quítalo durante el viaje.');
  const mk = makerTip(info.value.maker);
  if (mk) tips.push(mk);
  if (f && now - f.t > 30_000) tips.push('No llegan posiciones nuevas desde hace un rato.');
  return (
    <Cards title="Diagnóstico de ubicación">
      <dl class="diag">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {tips.length > 0 && <><h3 class="sec">Qué se puede hacer</h3><ul class="tips">{tips.map((t) => <li key={t}>{t}</li>)}</ul></>}
      <div class="dl-acts pad">
        <Btn n="gps-fix" label="Pedir la posición ahora" kind="main" onClick={requestLocation} />
        {host?.settings && <Btn n="gear-six" label="Ajustes de ubicación" onClick={() => host!.settings!('location')} />}
        <Btn n="copy" label="Copiar el informe" onClick={() => navigator.clipboard?.writeText(text).then(() => say('Informe copiado'), () => say('No se ha podido copiar'))} />
      </div>
      <p class="fine">No sale del teléfono: solo lo ves tú. «Sin conexión» se refiere a internet; la señal de los satélites es otra cosa y funciona sin datos.</p>
    </Cards>
  );
}

import { fmtClock, fmtDur } from '../nav/phrases.ts';
import { msg, when } from '../i18n/index.ts';
import { unit, velocity } from '../i18n/units.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { host } from '../native/bridge.ts';
import { batteryFree, clock, darkOff, firstFix, fix, gnss, lateClock, locStatus, motion, precise, quality, requestLocation } from '../state/location.ts';
import { conn, netInfo } from '../state/net.ts';
import { nav, session } from '../state/nav.ts';
import { clearSkyLog, readSkyLog, skyBook } from '../state/skylog.ts';
import type { Hole, Leg } from '../nav/skylog.ts';
import { causeOf } from './where.ts';
import { say } from '../state/app.ts';
import { Btn } from './kit.tsx';
import { Cards } from './panels.tsx';

const SRC: Record<string, string> = { fused: msg('diagnostico.combinado_del_telefono_satelites_wifi'), gps: msg('diagnostico.satelites_gps_galileo'), network: msg('diagnostico.wifi_y_antenas_de_telefonia'), sim: msg('diagnostico.simulacion') };
const QUALITY: Record<string, string> = { gps: msg('diagnostico.medida_con_precision'), approx: msg('diagnostico.aproximada'), old: msg('diagnostico.antigua'), none: msg('diagnostico.sin_posicion') };
const STATUS: Record<string, string> = { idle: msg('diagnostico.sin_pedir'), asking: msg('diagnostico.pidiendo_permiso'), searching: msg('diagnostico.buscando_senal'), ok: msg('diagnostico.recibiendo_posiciones'), denied: msg('diagnostico.permiso_denegado'), off: msg('diagnostico.ubicacion_del_telefono_apagada') };
const age = (ms: number) => (ms < 1500 ? msg('hace.ahora') : ms < 90_000 ? msg('hace.segundos', { n: Math.round(ms / 1000) }) : msg('hace.rato', { dur: fmtDur(ms / 1000) }));

/**
 * Qué hay que tocar en cada marca para que no cierre la app con la pantalla apagada. Son menús del fabricante que
 * Android no deja abrir a una app: se explican. Pueden llamarse distinto según la versión.
 */
const MAKER: [RegExp, string][] = [
  [/xiaomi|redmi|poco/, msg('diagnostico.xiaomi_redmi_y_poco_en_la_informacion')],
  [/huawei|honor/, msg('diagnostico.huawei_y_honor_en_bateria_inicio_de')],
  [/samsung/, msg('diagnostico.samsung_en_bateria_limites_de_uso_en')],
  [/oppo|realme|oneplus/, msg('diagnostico.oppo_realme_y_oneplus_en_uso_de_la')],
  [/vivo|iqoo/, msg('diagnostico.vivo_en_bateria_permite_el_consumo')],
];
export const makerTip = (maker = '') => MAKER.find(([re]) => re.test(maker))?.[1] ?? '';

const span = (s: number) => (s < 300 ? unit(Math.round(s), 'second') : fmtDur(s));
const at = (t: number, day = false) => (day ? `${when(t, { day: 'numeric', month: 'short' })}, ` : '') + fmtClock(t);
const legTitle = (l: Leg) => `${at(l.a, true)} – ${at(l.b)}`;
const legText = (l: Leg) => [msg('diagnostico.tramo_red', { red: l.online, ruta: l.nav }), l.n ? msg('diagnostico.tramo_cuenta', { n: l.n, m: Math.round(l.acc), dur: span(l.worst) }) : msg('diagnostico.sin_posicion'), l.out > 0 && msg('diagnostico.tramo_descartadas', { n: l.out })].filter(Boolean).join('. ');
const holeText = (h: Hole) => [h.first ? msg('diagnostico.hueco_primera', { dur: span(h.s) }) : msg('diagnostico.hueco', { dur: span(h.s) }), h.why && causeOf(h.why), h.used >= 0 && msg('diagnostico.hueco_satelites', { usados: h.used, vistos: h.view }), h.asked && msg('diagnostico.hueco_pedida', { n: h.asked })].filter(Boolean).join('. ');
/** Los ratos con posiciones, del último al primero, cada uno con sus huecos. */
const story = (legs: Leg[], holes: Hole[]) => [...legs].reverse().map((l) => ({ l, h: holes.filter((h) => h.t + h.s * 1000 >= l.a && h.t <= l.b && h.online === l.online && h.nav === l.nav) }));

/** Cómo ha ido la señal los últimos días, para quien la pierde en un sitio y lo cuenta en otro. */
function SkyStory() {
  useEffect(() => { readSkyLog(); const id = setInterval(readSkyLog, 5000); return () => clearInterval(id); }, []);
  const all = story(skyBook.value.legs, skyBook.value.holes);
  return (
    <>
      <h3 class="sec">{msg('diagnostico.como_ha_ido')}</h3>
      {all.length ? (
        <ul class="sky">
          {all.slice(0, 12).map(({ l, h }) => (
            <li key={l.a}>
              <b>{legTitle(l)}</b><span>{legText(l)}</span>
              {h.length ? h.slice(-5).reverse().map((x) => <span key={x.t} class="hole">{at(x.t)} · {holeText(x)}</span>) : <span>{msg('diagnostico.sin_huecos')}</span>}
            </li>
          ))}
        </ul>
      ) : <p class="fine">{msg('diagnostico.como_ha_ido_vacio')}</p>}
      <p class="fine">{msg('diagnostico.como_ha_ido_nota')}</p>
      {all.length > 0 && <div class="dl-acts pad"><Btn n="trash" label={msg('comun.borrar')} onClick={clearSkyLog} /></div>}
    </>
  );
}
const storyText = () => story(skyBook.value.legs, skyBook.value.holes).map(({ l, h }) => [`${legTitle(l)} · ${legText(l)}`, ...h.map((x) => `   ${at(x.t)} · ${holeText(x)}`)].join('\n')).join('\n');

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
  const method = ses && s ? { ok: msg('diagnostico.ajustada_a_la_ruta'), waiting: msg('diagnostico.esperando_la_primera_posicion_buena'), estimated: msg('diagnostico.calculada_sobre_la_ruta_sin_senal', { dist: s.uncertainty }), lost: msg('diagnostico.sin_senal_la_ultima_de', { hace: age(s.silent) }) }[s.gps] : f ? QUALITY[quality.value] : msg('diagnostico.sin_posicion');
  const rows: [string, string][] = [
    [msg('diagnostico.estado'), STATUS[locStatus.value] ?? locStatus.value],
    [msg('diagnostico.proveedor'), f ? SRC[f.src ?? ''] ?? f.src ?? msg('diagnostico.desconocido') : '—'],
    [msg('diagnostico.precision'), f ? `±${Math.round(f.acc)} m` : '—'],
    [msg('diagnostico.antiguedad_de_la_posicion'), f ? msg('diagnostico.ultima_conocida_guardada', { hace: age(now - f.t), old: !!(f.old) }) : '—'],
    [msg('diagnostico.metodo'), method],
    [msg('diagnostico.satelites'), g ? msg('diagnostico.usados_de_a_la_vista', { usados: g.used, vistos: g.view, hace: age(now - g.t) }) : msg('diagnostico.el_telefono_no_da_el_dato')],
    [msg('diagnostico.primera_posicion'), firstFix.value !== null ? msg('diagnostico.a_los_s_de_encender_el_gps', { dur: firstFix.value }) : '—'],
    ...(lateClock.value ? [[msg('diagnostico.reloj_del_receptor'), msg('diagnostico.reloj_atrasa', { dur: fmtDur(lateClock.value) })] as [string, string]] : []),
    [msg('diagnostico.velocidad'), f?.speed != null ? velocity(f.speed * 3.6) : '—'],
    [msg('diagnostico.movimiento'), motion.value === 'moving' ? msg('diagnostico.en_marcha') : motion.value === 'still' ? msg('diagnostico.parado') : msg('diagnostico.sin_datos_del_sensor')],
    [msg('diagnostico.permiso'), info.value.granted === false ? msg('comun.sin_permiso_de_ubicacion') : info.value.fine === false || !precise.value ? msg('diagnostico.solo_ubicacion_aproximada') : info.value.granted ? msg('diagnostico.ubicacion_precisa') : '—'],
    [msg('comun.ahorro_de_bateria'), batteryFree.value ? msg('comun.sin_restricciones_para_atajo') : msg('diagnostico.restringido_puede_cortar_la_ubicacion')],
    [msg('diagnostico.conexion'), conn.value === 'offline' ? msg('diagnostico.sin_conexion') : conn.value === 'weak' ? msg('diagnostico.debil') : msg('diagnostico.conectado', { x: netInfo.value.type ? ` (${netInfo.value.type === 'wifi' ? msg('diagnostico.wifi') : netInfo.value.type === 'cell' ? msg('diagnostico.datos_moviles') : netInfo.value.type})` : '' })],
    [msg('diagnostico.simulada_por_otra_app'), f?.mock ? msg('diagnostico.si_las_opciones_de_desarrollador') : msg('comun.no')],
    [msg('diagnostico.android'), info.value.sdk ? `API ${info.value.sdk}, Atajo ${info.value.version ?? ''}` : msg('diagnostico.navegador')],
  ];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  const tips: string[] = [];
  if (locStatus.value === 'off') tips.push(msg('diagnostico.activa_la_ubicacion_del_telefono'));
  if (info.value.fine === false || !precise.value) tips.push(msg('diagnostico.da_permiso_de_ubicacion_precisa_con_la'));
  if (f && f.src === 'network') tips.push(msg('diagnostico.la_posicion_viene_de_wifi_y_antenas'));
  if (g && g.view > 0 && g.used < 4) tips.push(msg('diagnostico.hay_pocos_satelites_en_uso_el_techo'));
  if (!g && f && f.src !== 'sim') tips.push(msg('diagnostico.este_telefono_no_informa_de_los'));
  if (!batteryFree.value) tips.push(msg('diagnostico.quita_a_atajo_del_ahorro_de_bateria'));
  if (darkOff.value) tips.push(msg('diagnostico.el_ahorro_de_bateria_del_movil_esta'));
  const mk = makerTip(info.value.maker);
  if (mk) tips.push(mk);
  if (f && now - f.t > 30_000) tips.push(msg('diagnostico.no_llegan_posiciones_nuevas_desde_hace'));
  return (
    <Cards title={msg('comun.diagnostico_de_ubicacion')}>
      <dl class="diag">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {tips.length > 0 && <><h3 class="sec">{msg('diagnostico.que_se_puede_hacer')}</h3><ul class="tips">{tips.map((t) => <li key={t}>{t}</li>)}</ul></>}
      <div class="dl-acts pad">
        <Btn n="gps-fix" label={msg('diagnostico.pedir_la_posicion_ahora')} kind="main" onClick={requestLocation} />
        {host?.settings && <Btn n="gear-six" label={msg('diagnostico.ajustes_de_ubicacion')} onClick={() => host!.settings!('location')} />}
        <Btn n="copy" label={msg('diagnostico.copiar_el_informe')} onClick={() => navigator.clipboard?.writeText([text, msg('diagnostico.como_ha_ido'), storyText()].filter(Boolean).join('\n\n')).then(() => say(msg('diagnostico.informe_copiado')), () => say(msg('diagnostico.no_se_ha_podido_copiar')))} />
      </div>
      <p class="fine">{msg('diagnostico.no_sale_del_telefono_solo_lo_ves_tu')}</p>
      <SkyStory />
    </Cards>
  );
}

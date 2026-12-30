import { unit } from '../i18n/units.ts';
import { clock, low, msg, when } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { accuracy, bandAt, MIN_SECONDS, MIN_TRIPS, type Band, type RoadKind, type TripRecord } from '../nav/eta.ts';
import { fmtDur } from '../nav/phrases.ts';
import { say } from '../state/app.ts';
import { etaModel, etaTrips, forgetEta, forgetTrip } from '../state/eta.ts';
import { limit } from '../state/features.ts';
import { set, settings } from '../state/settings.ts';
import { Btn, Row, Toggle } from './kit.tsx';
import { Cards } from './panels.tsx';

const KINDS: { id: RoadKind; label: string }[] = [{ id: 'urbana', label: msg('llegada.ciudad') }, { id: 'carretera', label: msg('llegada.carretera') }, { id: 'autovia', label: msg('llegada.autovia_y_autopista') }];
const BANDS: { id: Band; label: string }[] = [
  { id: 'madrugada', label: msg('llegada.madrugada_0_6_h') }, { id: 'manana', label: msg('llegada.manana_6_10_h') }, { id: 'mediodia', label: msg('llegada.mediodia_10_16_h') },
  { id: 'tarde', label: msg('llegada.tarde_16_20_h') }, { id: 'noche', label: msg('llegada.noche_20_24_h') }, { id: 'finde', label: msg('llegada.fin_de_semana_8_22_h') },
];
const pct = (f: number) => `${f >= 1 ? '+' : '−'}${Math.abs(Math.round((f - 1) * 100))} %`;
const min = (s: number) => Math.max(1, Math.round(s / 60));

/** Factor medio (tiempo real / previsto) por tipo de vía o por franja, pesado por lo observado. */
function agg(by: 'kind' | 'band'): { id: string; f: number; obs: number }[] {
  const m: Record<string, { w: number; f: number }> = {};
  for (const [k, c] of Object.entries(etaModel.value.cells)) {
    const [, kind, band] = k.split('|'), id = by === 'kind' ? kind : band, o = (m[id] ??= { w: 0, f: 0 });
    o.f += c.f * c.obs;
    o.w += c.obs;
  }
  return Object.entries(m).map(([id, o]) => ({ id, f: o.f / o.w, obs: o.w }));
}

/**
 * Lo que tardas de más o de menos en cada caso: el nombre y su dato en el mismo renglón, y debajo la barra, que sale del centro hacia la derecha
 * (tardas más) o hacia la izquierda (menos). Donde no hay datos suficientes se dice, sin barra.
 */
function Diverging({ rows, label }: { rows: { label: string; f: number | null; obs: number }[]; label: string }) {
  const max = Math.max(0.15, ...rows.map((r) => (r.f === null ? 0 : Math.abs(r.f - 1))));
  return (
    <figure class="dv" aria-label={label}>
      <dl>
        {rows.map((r) => (
          <div key={r.label} class="dv-row" title={r.f === null ? undefined : msg('llegada.frente_a_lo_previsto_de_conduccion', { que: r.label, pct: pct(r.f), dur: fmtDur(r.obs) })}>
            <dt>{r.label}</dt>
            <dd class={r.f === null ? 'none' : ''}>{r.f === null ? msg('llegada.pocos_datos') : pct(r.f)}</dd>
            {r.f !== null && <span class="dv-bar" aria-hidden="true"><i class={r.f >= 1 ? 'slow' : 'fast'} style={{ width: `${Math.max(1, (Math.abs(r.f - 1) / max) * 50).toFixed(1)}%` }} /></span>}
          </div>
        ))}
      </dl>
      {rows.some((r) => r.f !== null) && <figcaption>{msg('llegada.hacia_la_derecha_tardas_mas_de_lo')}</figcaption>}
    </figure>
  );
}

/** Viaje a viaje: previsto por el servidor, tu previsión al salir y lo que tardaste (minutos). */
function Trips({ list }: { list: TripRecord[] }) {
  const l = list.slice(-10), W = 320, row = 30, max = Math.max(...l.flatMap((t) => [t.base, t.learned, t.real])) || 1;
  const x = (s: number) => 8 + (s / max) * (W - 24);
  return (
    <figure class="viz" aria-label={msg('llegada.viaje_a_viaje')}>
      <div class="viz-legend">
        <span><i class="viz-m base" />{msg('llegada.servidor')}</span><span><i class="viz-m mine" />{msg('llegada.tu_prevision')}</span><span><i class="viz-m real" />{msg('llegada.real')}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${l.length * row + 8}`} role="img" aria-label={msg('llegada.minutos_previstos_y_reales_de_los')}>
        {l.map((t, i) => {
          const y = i * row + 16, d = new Date(t.t);
          return (
            <g key={t.t}>
              <title>{msg('llegada.previsto_min_tu_prevision_real_min', { cuando: when(d), servidor: min(t.base), tuya: t.personal ? unit(min(t.learned), 'minute') : msg('llegada.sin_datos'), real: min(t.real) })}</title>
              <line x1={x(Math.min(t.base, t.real, t.learned))} x2={x(Math.max(t.base, t.real, t.learned))} y1={y} y2={y} class="viz-grid" />
              <rect x={x(t.base) - 5} y={y - 5} width="10" height="10" class="viz-m base" />
              {t.personal && <path d={`M${x(t.learned)},${y - 6} L${x(t.learned) + 6},${y + 5} L${x(t.learned) - 6},${y + 5} Z`} class="viz-m mine" />}
              <circle cx={x(t.real)} cy={y} r="5.5" class="viz-m real" />
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function EtaStats() {
  const sure = useSignal('');
  const m = etaModel.value, trips = etaTrips.value, acc = accuracy(trips), st = settings.value;
  const enough = m.trips >= MIN_TRIPS;
  const byKind = agg('kind'), byBand = agg('band');
  const f = (l: { id: string; f: number; obs: number }[], id: string) => { const x = l.find((r) => r.id === id); return x && x.obs >= MIN_SECONDS && enough ? x : null; };
  const days = limit('eta.history.days');
  const confirm = (k: string, f: () => void, done: string) => {
    if (sure.value !== k) return void (sure.value = k);
    sure.value = '';
    f();
    say(done);
  };
  return (
    <Cards title={msg('llegada.llegada_segun_tus_viajes')}>
      <Toggle on={st.etaLearn} label={msg('comun.aprender_de_mis_viajes')} sub={msg('llegada.solo_en_este_telefono_compara_lo')} onChange={(v) => set({ etaLearn: v })} />
      <p class="fine">
        {m.trips ? msg('llegada.viaje_aprendido', { n: m.trips }) : msg('llegada.todavia_no_hay_viajes')}{' '}{msg('llegada.con_viajes_o_mas_se_corrige_la_hora_de', { min: MIN_TRIPS })}</p>

      <h3 class="sec">{msg('llegada.acierta_mas')}</h3>
      {acc.n === 0 ? (
        <p class="hint">{msg('llegada.aun_no_se_puede_saber_hace_falta', { min: MIN_TRIPS + 1 })}</p>
      ) : (
        <>
          <p class="hint">{msg('llegada.en_viaje_con_prevision_personal_el', { n: acc.n, tuya: Math.round(acc.learned * 100), servidor: Math.round(acc.base * 100), n2: acc.n < 5 })}</p>
          <p class="fine">{msg('llegada.cada_prevision_se_calcula_al_salir')}</p>
        </>
      )}

      <h3 class="sec">{msg('llegada.por_tipo_de_via')}</h3>
      <Diverging label={msg('llegada.tiempo_real_frente_al_previsto_por')} rows={KINDS.map((k) => ({ label: k.label, f: f(byKind, k.id)?.f ?? null, obs: f(byKind, k.id)?.obs ?? 0 }))} />
      <h3 class="sec">{msg('llegada.por_franja_horaria')}</h3>
      <Diverging label={msg('llegada.tiempo_real_frente_al_previsto_por_2')} rows={BANDS.map((b) => ({ label: b.label, f: f(byBand, b.id)?.f ?? null, obs: f(byBand, b.id)?.obs ?? 0 }))} />
      <p class="fine">{msg('llegada.ahora_es', { que: low(BANDS.find((b) => b.id === bandAt(Date.now()))!.label) })}</p>

      <h3 class="sec">{msg('llegada.viaje_a_viaje')}</h3>
      {trips.length ? <Trips list={trips} /> : <p class="hint">{msg('llegada.los_viajes_terminados_apareceran_aqui')}</p>}
      {[...trips].reverse().slice(0, 30).map((t) => (
        <Row
          key={t.t}
          title={`${when(t.t, { day: 'numeric', month: 'short' })}, ${clock(t.t)} · ${unit(t.km, 'kilometer', 1)}`}
          sub={msg('llegada.servidor_min_tuya_real_min', { servidor: min(t.base), tuya: t.personal ? unit(min(t.learned), 'minute') : msg('llegada.sin_datos'), real: min(t.real), n: t.longStops ? ` · ${msg('llegada.parada_larga_no_cuentan', { n: t.longStops, dur: fmtDur(t.longStopS) })}` : '' })}
          end={<Btn n="trash" label={msg('llegada.borrar_este_viaje')} hideLabel kind="plain" onClick={() => { forgetTrip(t.t); say(msg('llegada.viaje_borrado')); }} />}
        />
      ))}
      <p class="fine">{Number.isFinite(days) ? msg('llegada.guardan_dias', { n: days }) : msg('llegada.guardan_todos')}</p>
      <div class="dl-acts pad">
        <Btn n="trash" label={sure.value === 'all' ? msg('llegada.toca_otra_vez_para_borrarlo_todo') : msg('llegada.borrar_lo_aprendido_y_el_historial')} kind={sure.value === 'all' ? 'danger' : 'soft'} onClick={() => confirm('all', forgetEta, msg('comun.aprendizaje_borrado'))} />
      </div>
    </Cards>
  );
}

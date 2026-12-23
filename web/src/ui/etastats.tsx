import { useSignal } from '@preact/signals';
import { accuracy, bandAt, MIN_SECONDS, MIN_TRIPS, type Band, type RoadKind, type TripRecord } from '../nav/eta.ts';
import { fmtDur } from '../nav/phrases.ts';
import { say } from '../state/app.ts';
import { etaModel, etaTrips, forgetEta, forgetTrip } from '../state/eta.ts';
import { limit } from '../state/features.ts';
import { set, settings } from '../state/settings.ts';
import { Btn, Row, Toggle } from './kit.tsx';
import { Page } from './panels.tsx';

const KINDS: { id: RoadKind; label: string }[] = [{ id: 'urbana', label: 'Ciudad' }, { id: 'carretera', label: 'Carretera' }, { id: 'autovia', label: 'Autovía y autopista' }];
const BANDS: { id: Band; label: string }[] = [
  { id: 'madrugada', label: 'Madrugada (0–6 h)' }, { id: 'manana', label: 'Mañana (6–10 h)' }, { id: 'mediodia', label: 'Mediodía (10–16 h)' },
  { id: 'tarde', label: 'Tarde (16–20 h)' }, { id: 'noche', label: 'Noche (20–24 h)' }, { id: 'finde', label: 'Fin de semana (8–22 h)' },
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
 * Barras divergentes: a la derecha (rojo) tardas más de lo previsto; a la izquierda (azul), menos.
 * Las filas sin datos suficientes se dicen, no se pintan.
 */
function Diverging({ rows, label }: { rows: { label: string; f: number | null; obs: number }[]; label: string }) {
  const W = 320, mid = W / 2, row = 46, max = Math.max(0.15, ...rows.map((r) => (r.f === null ? 0 : Math.abs(r.f - 1))));
  const H = rows.length * row + 4;
  return (
    <figure class="viz">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <line x1={mid} x2={mid} y1="2" y2={H} class="viz-axis" />
        {rows.map((r, i) => {
          const y = i * row + 4;
          const head = <text x="0" y={y + 12} class="viz-label">{r.label}</text>;
          if (r.f === null) return <g key={r.label}>{head}<text x={mid + 8} y={y + 33} class="viz-note">Pocos datos</text></g>;
          const w = Math.max(2, (Math.abs(r.f - 1) / max) * (mid - 58)), slow = r.f >= 1;
          return (
            <g key={r.label}>
              <title>{`${r.label}: ${pct(r.f)} frente a lo previsto (${fmtDur(r.obs)} de conducción observadas)`}</title>
              {head}
              <rect x={slow ? mid + 1 : mid - 1 - w} y={y + 20} width={w} height="16" rx="4" class={slow ? 'viz-slow' : 'viz-fast'} />
              <text x={slow ? mid + w + 8 : mid - w - 8} y={y + 33} text-anchor={slow ? 'start' : 'end'} class="viz-val">{pct(r.f)}</text>
            </g>
          );
        })}
      </svg>
      <figcaption>A la derecha, tardas más de lo previsto; a la izquierda, menos.</figcaption>
    </figure>
  );
}

/** Viaje a viaje: previsto por el servidor, tu previsión al salir y lo que tardaste (minutos). */
function Trips({ list }: { list: TripRecord[] }) {
  const l = list.slice(-10), W = 320, row = 30, max = Math.max(...l.flatMap((t) => [t.base, t.learned, t.real])) || 1;
  const x = (s: number) => 8 + (s / max) * (W - 24);
  return (
    <figure class="viz" aria-label="Viaje a viaje">
      <div class="viz-legend">
        <span><i class="viz-m base" />Servidor</span><span><i class="viz-m mine" />Tu previsión</span><span><i class="viz-m real" />Real</span>
      </div>
      <svg viewBox={`0 0 ${W} ${l.length * row + 8}`} role="img" aria-label="Minutos previstos y reales de los últimos viajes">
        {l.map((t, i) => {
          const y = i * row + 16, d = new Date(t.t);
          return (
            <g key={t.t}>
              <title>{`${d.toLocaleDateString('es-ES')}: previsto ${min(t.base)} min, tu previsión ${t.personal ? min(t.learned) + ' min' : 'sin datos'}, real ${min(t.real)} min`}</title>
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
    <Page title="Llegada según tus viajes">
      <Toggle on={st.etaLearn} label="Aprender de mis viajes" sub="Solo en este teléfono. Compara lo previsto con lo que tardas en coche o moto" onChange={(v) => set({ etaLearn: v })} />
      <p class="fine">
        {m.trips ? `${m.trips} ${m.trips === 1 ? 'viaje aprendido' : 'viajes aprendidos'}.` : 'Todavía no hay viajes.'} Con {MIN_TRIPS} viajes o más se corrige la hora de llegada; durante el viaje,
        además, se ajusta a cómo vas en cada tipo de vía. Las paradas de más de 2 minutos no cuentan. Nunca supone ir por encima del límite.
      </p>

      <h3 class="sec">¿Acierta más?</h3>
      {acc.n === 0 ? (
        <p class="hint">Aún no se puede saber: hace falta terminar viajes con previsión personal (a partir del viaje {MIN_TRIPS + 1}).</p>
      ) : (
        <>
          <p class="hint">
            En {acc.n} {acc.n === 1 ? 'viaje' : 'viajes'} con previsión personal, el error medio fue del {Math.round(acc.learned * 100)} % con tu previsión y del {Math.round(acc.base * 100)} % con la del servidor.
            {acc.n < 5 ? ' Con tan pocos viajes la comparación no es fiable.' : ''}
          </p>
          <p class="fine">Cada previsión se calcula al salir, antes de aprender de ese viaje: se mide con viajes que el modelo no había visto.</p>
        </>
      )}

      <h3 class="sec">Por tipo de vía</h3>
      <Diverging label="Tiempo real frente al previsto, por tipo de vía" rows={KINDS.map((k) => ({ label: k.label, f: f(byKind, k.id)?.f ?? null, obs: f(byKind, k.id)?.obs ?? 0 }))} />
      <h3 class="sec">Por franja horaria</h3>
      <Diverging label="Tiempo real frente al previsto, por franja horaria" rows={BANDS.map((b) => ({ label: b.label, f: f(byBand, b.id)?.f ?? null, obs: f(byBand, b.id)?.obs ?? 0 }))} />
      <p class="fine">Ahora es {BANDS.find((b) => b.id === bandAt(Date.now()))!.label.toLowerCase()}.</p>

      <h3 class="sec">Viaje a viaje</h3>
      {trips.length ? <Trips list={trips} /> : <p class="hint">Los viajes terminados aparecerán aquí.</p>}
      {[...trips].reverse().slice(0, 30).map((t) => (
        <Row
          key={t.t}
          title={`${new Date(t.t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}, ${new Date(t.t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · ${String(t.km).replace('.', ',')} km`}
          sub={`Servidor ${min(t.base)} min · Tuya ${t.personal ? `${min(t.learned)} min` : 'sin datos'} · Real ${min(t.real)} min${t.longStops ? ` · ${t.longStops} ${t.longStops === 1 ? 'parada larga' : 'paradas largas'} (${fmtDur(t.longStopS)}, no cuentan)` : ''}`}
          end={<Btn n="trash" label="Borrar este viaje" hideLabel kind="plain" onClick={() => { forgetTrip(t.t); say('Viaje borrado'); }} />}
        />
      ))}
      <p class="fine">Se guardan {Number.isFinite(days) ? `los viajes de los últimos ${days} días` : 'los últimos 500 viajes'}: fecha, kilómetros y minutos. Ni lugares ni recorridos.</p>
      <div class="dl-acts pad">
        <Btn n="trash" label={sure.value === 'all' ? 'Toca otra vez para borrarlo todo' : 'Borrar lo aprendido y el historial'} kind={sure.value === 'all' ? 'danger' : 'soft'} onClick={() => confirm('all', forgetEta, 'Aprendizaje borrado')} />
      </div>
    </Page>
  );
}

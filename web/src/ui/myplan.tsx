import { msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { billing } from '../billing/billing.ts';
import { bucket, enabled, featureList, LAUNCH_FREE, type Tier } from '../state/features.ts';
import { Icon, Row } from './kit.tsx';
import { Cards } from './panels.tsx';

const PLANS: [Tier, string, string][] = [
  ['free', msg('cuenta.atajo_free'), msg('cuenta.navegacion_y_busqueda_gratis_siempre')],
  ['premium', msg('cuenta.atajo_premium'), msg('cuenta.turismo_y_funciones_avanzadas_incluido')],
  ['truck', msg('cuenta.atajo_truck'), msg('cuenta.transporte_profesional_incluido_sin')],
  ['business', msg('cuenta.atajo_business'), msg('cuenta.empresas_y_flotas_incluido_lo_que_ya')],
];

/**
 * Tu plan: qué incluye Atajo hoy. Sin precios (no están aprobados) y sin botón de compra (la app no
 * cobra). Si una función está apagada a distancia o aún no ha llegado a este teléfono, se dice.
 */
export function MyPlan() {
  const can = useSignal<boolean | null>(null);
  useEffect(() => void billing.available().then((v) => (can.value = v)), []);
  const b = bucket();
  return (
    <Cards title={msg('cuenta.tu_plan')}>
      <p class="lead">{LAUNCH_FREE ? msg('cuenta.durante_el_lanzamiento_atajo_es_gratis') : msg('cuenta.funciones_de_tu_plan')}</p>
      {PLANS.map(([tier, name, about]) => (
        <section class="set" key={tier}>
          <h3 class="sec">{name}</h3>
          <div class="card">{featureList().filter((f) => f.tier === tier).map((f) => {
            const why = !f.on ? msg('cuenta.desactivada_temporalmente') : b >= f.rollout ? msg('cuenta.llegara_pronto_a_tu_telefono') : undefined;
            return <Row key={f.id} lead={<Icon n={enabled(f.id) ? 'check' : 'clock'} s={20} />} title={f.name} sub={why} />;
          })}</div>
          <p class="fine">{about}</p>
        </section>
      ))}
      <h3 class="sec">{msg('cuenta.compras')}</h3>
      <p class="fine">{msg('cuenta.no_hay_compras_esta_version_no_tiene', { puede: !!(can.value === false || can.value === null) })}</p>
    </Cards>
  );
}

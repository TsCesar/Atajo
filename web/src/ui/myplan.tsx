import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { billing } from '../billing/billing.ts';
import { bucket, enabled, featureList, LAUNCH_FREE, type Tier } from '../state/features.ts';
import { Icon, Row } from './kit.tsx';
import { Cards } from './panels.tsx';

const PLANS: [Tier, string, string][] = [
  ['free', 'Atajo Free', 'Navegación y búsqueda. Gratis siempre'],
  ['premium', 'Atajo Premium', 'Turismo y funciones avanzadas. Incluido, sin coste'],
  ['truck', 'Atajo Truck', 'Transporte profesional. Incluido, sin coste'],
  ['business', 'Atajo Business', 'Empresas y flotas. Incluido lo que ya existe, sin coste'],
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
    <Cards title="Tu plan">
      <p class="lead">{LAUNCH_FREE ? 'Durante el lanzamiento, Atajo es gratis y completo: todas las funciones incluidas, sin anuncios, sin cuentas y sin cobros.' : 'Funciones de tu plan.'}</p>
      {PLANS.map(([tier, name, about]) => (
        <section class="set" key={tier}>
          <h3 class="sec">{name}</h3>
          <div class="card">{featureList().filter((f) => f.tier === tier).map((f) => {
            const why = !f.on ? 'Desactivada temporalmente' : b >= f.rollout ? 'Llegará pronto a tu teléfono' : undefined;
            return <Row key={f.id} lead={<Icon n={enabled(f.id) ? 'check' : 'clock'} s={20} />} title={f.name} sub={why} />;
          })}</div>
          <p class="fine">{about}</p>
        </section>
      ))}
      <h3 class="sec">Compras</h3>
      <p class="fine">{can.value === false || can.value === null ? 'No hay compras: esta versión no tiene ningún sistema de cobro.' : 'Compras disponibles.'} Nada de lo que usas hoy dejará de funcionar sin avisar antes.</p>
    </Cards>
  );
}

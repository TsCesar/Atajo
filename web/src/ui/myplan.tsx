import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { billing } from '../billing/billing.ts';
import { bucket, enabled, featureList, LAUNCH_FREE, type Tier } from '../state/features.ts';
import { Icon, Row } from './kit.tsx';
import { Page } from './panels.tsx';

const TIER: Record<Tier, string> = { free: 'Gratis siempre', premium: 'Incluida durante el lanzamiento', business: 'Incluida durante el lanzamiento' };

/**
 * Tu plan: qué incluye Atajo hoy. Sin precios (no están aprobados) y sin botón de compra (la app no
 * cobra). Si una función está apagada a distancia o aún no ha llegado a este teléfono, se dice.
 */
export function MyPlan() {
  const can = useSignal<boolean | null>(null);
  useEffect(() => void billing.available().then((v) => (can.value = v)), []);
  const b = bucket();
  return (
    <Page title="Tu plan">
      <p>{LAUNCH_FREE ? 'Durante el lanzamiento, Atajo es gratis y completo: todas las funciones incluidas, sin anuncios, sin cuentas y sin cobros.' : 'Funciones de tu plan.'}</p>
      {featureList().map((f) => {
        const on = enabled(f.id);
        const why = !f.on ? 'Desactivada temporalmente' : b >= f.rollout ? 'Llegará pronto a tu teléfono' : TIER[f.tier];
        return <Row key={f.id} lead={<Icon n={on ? 'check' : 'clock'} s={20} />} title={f.name} sub={why} />;
      })}
      <h3 class="sec">Compras</h3>
      <p class="fine">{can.value === false || can.value === null ? 'No hay compras: esta versión no tiene ningún sistema de cobro.' : 'Compras disponibles.'} Nada de lo que usas hoy dejará de funcionar sin avisar antes.</p>
    </Page>
  );
}

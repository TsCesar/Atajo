/**
 * Colores de la señalización española (norma 8.1-IC): el mapa, los escudos y el cartel de
 * navegación usan el mismo código que se ve en la carretera.
 */
export type SignKind = 'blue' | 'red' | 'orange' | 'green' | 'yellow' | 'euro' | 'white';

export const SIGN: Record<SignKind, { bg: string; fg: string }> = {
  blue: { bg: '#0B4EA2', fg: '#FFFFFF' },
  red: { bg: '#C1121F', fg: '#FFFFFF' },
  orange: { bg: '#F39200', fg: '#16191B' },
  green: { bg: '#007A4D', fg: '#FFFFFF' },
  yellow: { bg: '#FFD400', fg: '#16191B' },
  euro: { bg: '#00843D', fg: '#FFFFFF' },
  white: { bg: '#FFFFFF', fg: '#16191B' },
};

/** Rondas y accesos del Estado: sigla de provincia y dos cifras (M-40, SE-30, V-30). Las autonómicas no cuentan. */
const ring = (ref: string) => /^(?:[BHJMOPSTVZ]|[A-Z]{2})-?\d{2}$/.test(ref) && !/^(?:AS|CG|CL|CM|CV|EI|EX|FV|GC|HI|LP|LR|LZ|NA|PM|RM|TF)/.test(ref);

/** Cajetín que corresponde a una referencia: A-7 azul, N-340 rojo, M-607 naranja… */
export function signOf(ref: string, motorway = false, cls?: string): SignKind {
  const r = ref.toUpperCase().replace(/\s/g, '');
  if (/^E-?\d/.test(r)) return 'euro';
  if (/^N-?[IVX\d]/.test(r)) return 'red';
  if (motorway || /^A[PG]-?\d/.test(r) || /^[AR]-?\d{1,2}$/.test(r) || ring(ref.trim())) return 'blue';
  if (cls === 'secondary') return 'green';
  if (cls === 'tertiary') return 'yellow';
  const digits = r.replace(/\D/g, '').length;
  return digits >= 4 ? 'yellow' : 'orange';
}

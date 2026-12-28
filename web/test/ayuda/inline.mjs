// En las unitarias, los módulos que el empaquetador incrusta como texto («inline:…», los de los hilos) quedan vacíos: así se pueden
// probar los que los importan sin montar el paquete entero.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) { return s.startsWith('inline:') ? { url: 'data:text/javascript,export default ""', shortCircuit: true } : next(s, c); }
`));

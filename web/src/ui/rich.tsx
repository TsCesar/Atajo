import { rich, type Key, type Vars } from '../i18n/index.ts';

/** Un mensaje con una parte destacada: las marcas `<b>…</b>` van dentro del propio texto, donde le toque en cada idioma. */
export const Rich = ({ k, v }: { k: Key; v?: Vars }) => <>{rich(k, { b: (s) => <b>{s}</b>, small: (s) => <small>{s}</small> }, v)}</>;

import { rpc, type Port } from '../util/rpc.ts';
import { serveOffline } from './sirve.ts';
serveOffline((fns) => rpc(self as unknown as Port, fns));

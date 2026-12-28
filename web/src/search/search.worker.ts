import { serve, type Port } from './remote.ts';
serve(self as unknown as Port);

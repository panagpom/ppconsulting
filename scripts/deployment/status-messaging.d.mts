import type {ProductionTarget} from './production.mjs';
import type {Check} from './status-report.mjs';
export function collectMessagingStatus(target:ProductionTarget,dependencies?:{runAws?:(args:string[],region:string)=>Promise<unknown>;fetch?:typeof fetch;now?:()=>Date;resolveDns?:(name:string)=>Promise<string[]>;tinaToken?:string;tinaVersion?:string}):Promise<Check[]>;

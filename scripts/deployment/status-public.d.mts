import type {ProductionTarget} from './production.mjs';
import type {Check} from './status-report.mjs';
export function collectPublicStatus(target:ProductionTarget, options?:{fetch?:typeof fetch;resolveDns?:(name:string,type:'A'|'TXT')=>Promise<string[]|string[][]>;token?:string;now?:()=>Date}):Promise<Check[]>;

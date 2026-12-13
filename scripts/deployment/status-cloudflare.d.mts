import type {ProductionTarget} from './production.mjs';
import type {Check} from './status-report.mjs';
export function collectCloudflareStatus(target:ProductionTarget,options:{d1Metadata:boolean;head?:string},dependencies?:{fetch?:typeof fetch;token?:string;now?:()=>Date;listMigrationFiles?:()=>string[]}):Promise<Check[]>;

import type {ProductionTarget} from './production.mjs';
import type {Check, Report} from './status-report.mjs';
export interface StatusOptions {config:string;mode:'local'|'public'|'hosted';d1Metadata:boolean;json:boolean}
export function parseStatusArgs(args:string[]):StatusOptions;
export function runStatus(options:StatusOptions, dependencies:{target:ProductionTarget;git():{repository?:string;branch?:string;commit?:string;dirty?:boolean};publicStatus(target:ProductionTarget):Promise<Check[]>;cloudflare(target:ProductionTarget,options:{d1Metadata:boolean;head?:string}):Promise<Check[]>;messaging(target:ProductionTarget):Promise<Check[]>}):Promise<Report>;

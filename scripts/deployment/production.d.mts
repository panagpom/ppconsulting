import type {ProjectConfig} from '../../packages/config/project.mjs';
export interface ProductionTarget {application:string;accountId:string;project:ProjectConfig;status?:{github?:{repository:string;branch:string};aws?:{accountId:string};tina?:{clientId:string;branch:string}}}
export function parseProductionTarget(raw:unknown,source:ProjectConfig):ProductionTarget;
export function productionIssues(target:ProductionTarget):string[];

export interface Check {key:string;scope:string;status:'verified'|'configured'|'unverified'|'needs_action'|'not_applicable';message:string;observedAt?:string;value?:unknown;action?:string}
export interface Report {target:{application:string;siteUrl:string;mode:string};checks:Check[];nextAction:string}
export function sha(value:unknown):string|undefined;
export function uuid(value:unknown):string|undefined;
export function check(key:string,scope:string,status:Check['status'],message:string,details?:Pick<Check,'observedAt'|'value'|'action'>):Check;
export function nextAction(checks:Check[]):string;
export function request(fetcher:typeof fetch,url:string,init?:RequestInit):Promise<Response>;
export function boundedText(response:Response):Promise<string>;

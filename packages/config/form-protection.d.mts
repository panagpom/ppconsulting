import type {ProjectConfig} from './project.mjs';
export interface FormProtection {mode:'local'|'turnstile'|'unavailable';siteKey:string}
export function publicNewsletterEnabled(infrastructure:Pick<Partial<ProjectConfig['infrastructure']>,'publicFormsEnabled'|'publicNewsletterEnabled'|'newsletterCommissioning'>):boolean;
export function formProtection(project:ProjectConfig,preview?:boolean,kind?:'contact'|'newsletter'):FormProtection;

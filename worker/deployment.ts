import identityMarker from '../.generated/deployment-identity-text.json';
import {identityText,type DeploymentIdentity} from '../packages/config/deployment-identity.mjs';
import project from '../project.json';
import type {Env} from './types';
export const newsletterCommissioning =
 'newsletterCommissioning' in project.infrastructure && project.infrastructure.newsletterCommissioning === true;
export const newsletterRetentionEnabled =
 'newsletterRetentionEnabled' in project.infrastructure && project.infrastructure.newsletterRetentionEnabled === true;

export function commissioningRecipient(env:Pick<Env,'ALLOWED_RECIPIENTS'>) {
 const recipients:readonly string[]=project.infrastructure.allowedRecipients;
 const [recipient]=recipients;
 return recipients.length===1&&env.ALLOWED_RECIPIENTS===recipient?recipient:undefined;
}

/** Run before metering, DB, dispatch or provider calls. */
export function validateDeploymentIdentity(built:DeploymentIdentity|null,env:Partial<Env>){
 if(built===null){if(env.DEPLOYMENT_IDENTITY)throw Error('Deployment identity mismatch');return;}
 if(env.DEPLOYMENT_IDENTITY!==identityText(built)||env.ENVIRONMENT!==built.environment||env.SITE_URL!==built.siteUrl||env.PROFILE!==built.profile||env.TURNSTILE_SITE_KEY!==built.turnstileSiteKey)throw Error('Deployment identity mismatch');
}

const builtIdentity:DeploymentIdentity|null=identityMarker?JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(identityMarker),character=>character.charCodeAt(0)))):null;
export function validateRuntimeDeployment(env:Partial<Env>){validateDeploymentIdentity(builtIdentity,env);}

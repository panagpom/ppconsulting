import { jwtVerify, createRemoteJWKSet, SignJWT, customFetch, jwksCache, type JWKSCacheInput } from 'jose';
import {chargeExternal} from './budget';
import { hash } from '../packages/contracts';
import type { Env } from './types';
import { accessEmail, accessEmails } from '../packages/config/access.mjs';
export type AccessEnvironment = Pick<Env, 'ENVIRONMENT' | 'ADMIN_EMAILS' | 'EDITOR_EMAILS' | 'ACCESS_ISSUER' | 'ACCESS_AUDIENCE'>;
const encoder = new TextEncoder();
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function isLocal(request: Request, env: Pick<Env, 'ENVIRONMENT'>) {
  return (
    env.ENVIRONMENT === 'local' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(request.url).hostname)
  );
}
function localOrigins(env: Env):string[] {
 try { const values:unknown=JSON.parse(env.LOCAL_ORIGINS || '[]');
 return Array.isArray(values)?values.filter((value):value is string=>typeof value==='string' && /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(value)):[];
 } catch {return [];}
}
export function requireOrigin(request: Request, env: Env) {
  const origin = request.headers.get('origin');
  if (
    !origin ||
    (origin !== new URL(env.SITE_URL).origin &&
      !(
        isLocal(request, env) &&
        localOrigins(env).includes(origin)
      ))
  )
    throw new HttpError(403, 'Request origin is not allowed.');
}
export async function readRequestText(request:Request, max:number) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'Missing request body.');
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > max) {
      await reader.cancel();
      throw new HttpError(413, 'Request is too large.');
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(bytes);
  let offset = 0;
  for (const c of chunks) {
    buffer.set(c, offset);
    offset += c.length;
  }
  return new TextDecoder().decode(buffer);
}
export async function body(request: Request, max = 16384, requireJson = true) {
  if (requireJson && !request.headers.get('content-type')?.startsWith('application/json'))
    throw new HttpError(415, 'Send JSON.');
  const text = await readRequestText(request, max);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Invalid JSON.');
  }
}
export async function verifyTurnstile(request: Request, env: Env, token: string, action: string) {
  if (isLocal(request, env)) return;
  if(typeof token!=='string'||!token||token.length>2048||token==='local-preview')throw new HttpError(400,'Please complete the security check again.');
  if (!env.TURNSTILE_SECRET) throw new HttpError(503, 'Form protection is not configured.');
  chargeExternal(env);
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000);
  try{
    const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
      method:'POST',redirect:'manual',signal:controller.signal,
      body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token}),
    });
    if(!response.ok)throw Error('Provider unavailable');
    const data:unknown=await response.json();
    if(!data||typeof data!=='object')throw Error('Invalid response');
    const result=data as {success:unknown;hostname:unknown;action:unknown};
    if(result.success!==true||result.hostname!==new URL(env.SITE_URL).hostname||result.action!==action)
      throw new HttpError(400,'Please complete the security check again.');
  }catch(error){
    if(error instanceof HttpError)throw error;
    throw new HttpError(503,'Form protection is temporarily unavailable. Please try again.');
  }finally{clearTimeout(timeout);}
}
export async function ipKey(request: Request) {
  return hash(request.headers.get('cf-connecting-ip') || 'local');
}
function secret(env: Env) {
  if (env.TOKEN_SECRET) return encoder.encode(env.TOKEN_SECRET);
  if (env.ENVIRONMENT === 'local')
    return encoder.encode('local-only-replace-before-deployment-00000000');
  throw new HttpError(503, 'Token signing is not configured.');
}
export async function newsletterAddressKey(env: Env, normalizedEmail: string) {
  const key = await crypto.subtle.importKey('raw', secret(env), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`newsletter-retention:${normalizedEmail}`)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function scopedToken(
  env: Env,
  subject: string,
  generation: number,
  purpose: string,
  expiry = '365d',
) {
  return new SignJWT({ generation, purpose })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime(expiry)
    .sign(secret(env));
}
export async function readToken(env: Env, token: string, purpose: string) {
  try {
    const { payload } = await jwtVerify(token, secret(env), { algorithms: ['HS256'] });
    if (payload.purpose !== purpose || !payload.sub || !Number.isInteger(payload.generation))
      throw Error();
    return { id: payload.sub, generation: payload.generation as number };
  } catch {
    throw new HttpError(400, 'This link is invalid or has expired.');
  }
}
const keys = new Map<string,JWKSCacheInput>();
function roleLists(env: AccessEnvironment) {
  try {
    return {
      admins: accessEmails.parse(JSON.parse(env.ADMIN_EMAILS)),
      editors: accessEmails.parse(JSON.parse(env.EDITOR_EMAILS)),
    };
  } catch {
    throw new HttpError(503, 'Access roles are not configured.');
  }
}
async function authorize(request: Request, env: AccessEnvironment, role: 'admin' | 'editor') {
  if (isLocal(request, env)) return 'local-developer';
  const lists = roleLists(env);
  if (!env.ACCESS_ISSUER || !env.ACCESS_AUDIENCE)
    throw new HttpError(503, 'Administration is not configured.');
  const issuer = env.ACCESS_ISSUER.replace(/\/$/, '');
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))
    throw new HttpError(503, 'Invalid Access issuer.');
  let cache=keys.get(issuer);if(!cache){cache={};keys.set(issuer,cache);}
  const key=createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`),{[jwksCache]:cache,[customFetch]:async(url,options)=>{chargeExternal(env);return fetch(url,options);}});
  try {
    const { payload } = await jwtVerify(request.headers.get('cf-access-jwt-assertion') || '', key, {
      issuer,
      audience: env.ACCESS_AUDIENCE,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'email'],
    });
    const email = accessEmail.parse(payload.email);
    if (!lists.admins.includes(email) && !(role === 'editor' && lists.editors.includes(email)))
      throw Error();
    return email;
  } catch {
    throw new HttpError(403, role === 'admin' ? 'Administrator access is required.' : 'Editor access is required.');
  }
}
export async function admin(request: Request, env: Env) {
  return authorize(request, env, 'admin');
}
export async function editor(request: Request, env: AccessEnvironment) {
  return authorize(request, env, 'editor');
}

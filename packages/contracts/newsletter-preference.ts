export type NewsletterPreference = 'allow' | 'deny';

const cookieName = 'newsletter_preferences';
const version = 'v1';
const maxAge = 180 * 86400;

export function readNewsletterPreference(cookies: string): NewsletterPreference | undefined {
  const prefix = `${cookieName}=${version}.`;
  const choice = cookies.split(';').map(part => part.trim()).find(part => part.startsWith(prefix))?.slice(prefix.length);
  return choice === 'allow' || choice === 'deny' ? choice : undefined;
}

export function newsletterPreferenceCookie(choice: NewsletterPreference, secure: boolean) {
  return `${cookieName}=${version}.${choice}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

import { escapeHtml } from '../contracts';
export interface Message {
  to: string;
  subject: string;
  text: string;
  html: string;
  unsubscribe?: string;
  replyTo?: string;
}
interface MessageOptions {
  language?: 'en' | 'el';
  links?: { href: string; label: string }[];
}
export function message(
  to: string,
  subject: string,
  text: string,
  unsubscribe?: string,
  replyTo?: string,
  { language = 'en', links = [] }: MessageOptions = {},
): Message {
  if (/[\r\n]/.test(subject) || /[\r\n]/.test(to) || (replyTo && /[\r\n]/.test(replyTo)))
    throw Error('Unsafe email header');
  const bodyLinks = unsubscribe
    ? [...links, { href: unsubscribe, label: language === 'el' ? 'Κατάργηση εγγραφής' : 'Unsubscribe from all marketing emails' }]
    : links;
  return {
    to,
    subject,
    text: [text, ...bodyLinks.map(({label,href}) => `${label}: ${href}`)].join('\n\n'),
    unsubscribe,
    replyTo,
    html: `<!doctype html><html lang="${language}"><body style="font-family:Arial,sans-serif;color:#28382c;max-width:600px;margin:auto;padding:32px"><h1 style="font-family:Georgia,serif">${escapeHtml(subject)}</h1>${text
      .split('\n')
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join(
        '',
      )}${bodyLinks.map(({label,href}) => `<p><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></p>`).join('')}</body></html>`,
  };
}

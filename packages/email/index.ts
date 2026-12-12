import { escapeHtml } from '../contracts';
import advisory from '../design-system/themes/advisory.json';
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

interface NewsletterConfirmation {
  to: string;
  brandName: string;
  logoUrl?: string;
  confirmationUrl: string;
  unsubscribeUrl: string;
  privacyUrl: string;
}

export function newsletterConfirmation({ to, brandName, logoUrl, confirmationUrl, unsubscribeUrl, privacyUrl }: NewsletterConfirmation): Message {
  const title = 'Επιβεβαιώστε την εγγραφή σας';
  const intro = `Ένα τελευταίο βήμα για να λαμβάνετε τις ενημερώσεις της ${brandName}.`;
  const expiry = 'Ο σύνδεσμος ισχύει για 48 ώρες.';
  const ignore = 'Αν δεν ζητήσατε εγγραφή, αγνοήστε αυτό το email.';
  const confirm = { href: confirmationUrl, label: 'Επιβεβαίωση εγγραφής' };
  const footer = [
    { href: privacyUrl, label: 'Πολιτική Απορρήτου' },
    { href: unsubscribeUrl, label: 'Κατάργηση εγγραφής' },
  ];
  const email = message(to, `${title} | ${brandName}`, [intro, expiry, ignore].join('\n\n'), undefined, undefined, {
    language: 'el', links: [confirm, ...footer],
  });
  const { canvas, ink, muted, line, surfaceSoft, action, white } = advisory.primitiveColors;
  const brandMark = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" width="88" alt="${escapeHtml(brandName)}" style="display:block;width:88px;height:auto;border:0;color:${ink};font-size:14px;font-weight:bold">`
    : `<strong style="color:${ink};font-size:20px">${escapeHtml(brandName)}</strong>`;
  const footerLinks = footer.map(({ href, label }) =>
    `<a href="${escapeHtml(href)}" style="color:${action};text-decoration:underline;display:inline-block">${escapeHtml(label)}</a>`,
  ).join(' &nbsp;·&nbsp; ');

  return {
    ...email,
    html: `<!doctype html>
<html lang="el">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="margin:0;padding:0;background-color:${surfaceSoft};font-family:Arial,sans-serif;color:${ink}">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${surfaceSoft}">
    <tr><td align="center" style="padding:28px 12px">
      <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${canvas}" style="max-width:560px;border:1px solid ${line};border-top:4px solid ${action};border-radius:8px">
        <tr><td style="padding:26px 26px 0">${brandMark}</td></tr>
        <tr><td style="padding:24px 26px 28px">
          <h1 style="margin:0 0 12px;font-size:30px;line-height:1.2;color:${ink}">${title}</h1>
          <p style="margin:0 0 22px;font-size:16px;line-height:1.55;color:${muted}">${escapeHtml(intro)}</p>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr><td bgcolor="${action}" style="border-radius:4px;mso-padding-alt:13px 18px">
              <a href="${escapeHtml(confirm.href)}" style="display:inline-block;padding:13px 18px;border-radius:4px;background-color:${action};color:${white};font-size:16px;font-weight:bold;line-height:1.25;text-decoration:none;mso-padding-alt:0">${confirm.label}</a>
            </td></tr>
          </table>
          <p style="margin:14px 0 0;font-size:14px;line-height:1.5;color:${muted}">${expiry}</p>
        </td></tr>
        <tr><td bgcolor="${surfaceSoft}" style="padding:18px 26px;border-top:1px solid ${line};font-size:14px;line-height:1.6;color:${muted}">
          <p style="margin:0 0 8px">${ignore}</p>
          <p style="margin:0">${footerLinks}</p>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`,
  };
}

import { expect, it } from 'vitest';
import { inquiryNotification } from '../packages/email';

const sample = {
  to: 'office@example.com', brandName: 'PPConsulting',
  name: 'Δοκιμή <επισκέπτης>', email: 'visitor+contact@example.com',
  body: 'Πρώτη γραμμή\n\nΔεύτερη γραμμή <script>',
};

it('shows the chosen topic in the subject and both email formats', () => {
  const mail = inquiryNotification({...sample, topic:'Λογιστική\r\nυποστήριξη', phone:'+30 210 123 4567', logoUrl:'https://example.com/logo.png'});
  expect(mail.subject).toBe('Νέο αίτημα επικοινωνίας | Λογιστική υποστήριξη');
  expect(mail.replyTo).toBe(sample.email);
  expect(mail.text).toContain('Θέμα ενδιαφέροντος: Λογιστική υποστήριξη');
  expect(mail.html).toContain('Λογιστική υποστήριξη');
  expect(mail.html).toContain('alt="PPConsulting"');
  expect(mail.html).toContain('mailto:visitor%2Bcontact@example.com');
  expect(mail.html).toContain('tel:+302101234567');
  expect(mail.html).toContain('Πρώτη γραμμή<br><br>Δεύτερη γραμμή &lt;script&gt;');
  expect(mail.html).not.toContain('<script>');
});

it('uses the general question label and omits the optional phone when empty', () => {
  const mail = inquiryNotification(sample);
  expect(mail.subject).toBe('Νέο αίτημα επικοινωνίας | Γενική ερώτηση');
  expect(mail.html).not.toContain('Τηλέφωνο');
  expect(mail.text).not.toContain('Τηλέφωνο');
});

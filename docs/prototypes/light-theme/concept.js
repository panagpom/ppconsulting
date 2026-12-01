// Throwaway design prototype. No submissions, analytics, or live integrations.
const menu = document.querySelector('#mobile-menu');
const opener = document.querySelector('.menu-toggle');
opener.addEventListener('click', () => { menu.showModal(); opener.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; });
document.querySelector('.menu-close').addEventListener('click', () => menu.close());
menu.addEventListener('close', () => { opener.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; opener.focus(); });
menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => menu.close()));
matchMedia('(min-width:1024px)').addEventListener('change', event => { if(event.matches && menu.open) menu.close(); });
document.querySelector('#contact-preview').addEventListener('click', () => { document.querySelector('#contact-notice').hidden = false; });

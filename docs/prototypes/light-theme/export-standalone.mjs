// Package the approved homepage mockup for offline design review.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(root, '../../../.superpowers/brainstorm/959-1795026497/content');
const cache = path.resolve(root, '../../../.superpowers/export-assets');
const output = path.join(root, 'share/PPConsulting-mockup.html');
await fs.mkdir(cache, { recursive: true });
const types = { '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const embedded = new Map();

async function embed(url) {
  if (embedded.has(url)) return embedded.get(url);
  let bytes;
  const ext = path.extname(url).toLowerCase();
  assert.ok(types[ext], `Unsupported asset: ${url}`);
  if (url.startsWith('/files/')) {
    bytes = await fs.readFile(path.join(assets, path.basename(url)));
  } else {
    assert.ok(url.startsWith('https://aegeanconsulting.gr/wp-content/uploads/'), `Unexpected remote asset: ${url}`);
    const file = path.join(cache, path.basename(url));
    try { bytes = await fs.readFile(file); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      assert.ok(response.ok, `${response.status} for ${url}`);
      assert.ok(response.headers.get('content-type')?.startsWith('image/'), `Not an image: ${url}`);
      bytes = Buffer.from(await response.arrayBuffer());
      await fs.writeFile(file, bytes);
    }
  }
  const result = `data:${types[ext]};base64,${bytes.toString('base64')}`;
  embedded.set(url, result);
  return result;
}

let html = await fs.readFile(path.join(root, 'index-v11.html'), 'utf8');
for (const match of [...html.matchAll(/<link rel="stylesheet" href="\/files\/([^"]+)">/g)]) {
  let css = await fs.readFile(path.join(root, match[1]), 'utf8');
  for (const asset of [...css.matchAll(/url\(['"]?([^'"\)]+)['"]?\)/g)]) {
    if (asset[1].startsWith('#') || asset[1].startsWith('data:')) continue;
    css = css.replaceAll(asset[0], `url('${await embed(asset[1])}')`);
  }
  html = html.replace(match[0], `<style>\n${css}\n</style>`);
}
for (const match of [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g)]) {
  html = html.replace(match[0], match[0].replace(match[1], await embed(match[1])));
}
const menuScript = await fs.readFile(path.join(root, 'navbar-v7.js'), 'utf8');
html = html.replace('<script src="/files/navbar-v7.js" defer></script>', '');
html = html.replace(/href="http:\/\/127\.0\.0\.1:4330\/el\/[^\"]+"/g, 'href="#preview-info" data-preview-link');
html = html.replace('<title>PPConsulting · Aegean layout study</title>', '<title>PPConsulting — Μακέτα αρχικής σελίδας</title>');
html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">');
const notice = `
<style>
#preview-info{border:1px solid #c7dfe5;background:#fff;color:#2c3766;border-radius:6px;padding:28px;width:min(480px,calc(100% - 40px));max-height:calc(100vh - 40px)}
#preview-info::backdrop{background:#172a45aa}
#preview-info h2{font-size:24px;line-height:1.35;margin-bottom:16px}
#preview-info p{font-size:16px;line-height:1.7}
#preview-info button{border:0;background:#087f95;color:white;padding:10px 22px;margin-top:22px;min-height:44px}
</style>
<dialog id="preview-info" aria-labelledby="preview-info-title"><h2 id="preview-info-title">Προεπισκόπηση αρχικής σελίδας</h2><p>Αυτό το αρχείο παρουσιάζει τη μακέτα της αρχικής σελίδας. Οι αναλυτικές σελίδες και η φόρμα επικοινωνίας δεν περιλαμβάνονται στην προεπισκόπηση.</p><form method="dialog"><button autofocus>Κλείσιμο</button></form></dialog>
<script>
${menuScript}
const previewInfo = document.querySelector('#preview-info');
document.querySelectorAll('[data-preview-link]').forEach(link => link.addEventListener('click', event => {
  event.preventDefault();
  previewInfo.showModal();
}));
</script>
`;
html = html.replace('</body>', notice + '</body>');
assert.ok(!/\/files\/|127\.0\.0\.1|localhost/.test(html), 'Local dependency remains');
assert.ok(!/<(?:script|link)[^>]+(?:src|href)=/.test(html), 'External script or stylesheet remains');
assert.ok(!/url\(['"]?https?:|<img[^>]+src="https?:/.test(html), 'Remote image remains');
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, html);
console.log(JSON.stringify({ output, bytes: Buffer.byteLength(html), embeddedAssets: embedded.size }));

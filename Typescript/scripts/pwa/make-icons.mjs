// Generates the PWA icons from the QR.me face of the cleaker.me cover (scripts/pwa/qrme-mark.png) with Chromium's canvas.
//   node scripts/pwa/make-icons.mjs [--bg '#f4f7f8'] [--mark scripts/pwa/qrme-mark.png] [--out public/pwa]
// qrme-mark.png is the QR.me slab (the rounded QR face with the .me wordmark, its ring and its shadow) captured from the
// rendered cover with a transparent background, without the namespace label and status dot. To recapture it, see PWA.md.
// icon-192.png / icon-512.png: the QR.me on a rounded tile ("any"). icon-maskable-512.png: full-bleed, the QR.me inside the
// 80% safe circle, so any platform mask (circle, squircle) keeps it whole. favicon-64.png: the tab icon.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };
const bg = arg('bg', '#f4f7f8');
const mark = path.resolve(root, arg('mark', 'scripts/pwa/qrme-mark.png'));
const out = path.resolve(root, arg('out', 'public/pwa'));
fs.mkdirSync(out, { recursive: true });
const markUrl = 'data:image/png;base64,' + fs.readFileSync(mark).toString('base64');

const browser = await chromium.launch({ channel: 'chromium', headless: true });
const page = await browser.newPage();
const png = await page.evaluate(async ({ markUrl, bg }) => {
  const img = new Image(); img.src = markUrl; await img.decode();
  const draw = (size, kind) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = bg;
    if (kind === 'maskable') g.fillRect(0, 0, size, size);
    else { const r = size * 0.22; g.beginPath(); g.roundRect(0, 0, size, size, r); g.fill(); }
    // fraction of the side taken by the mark's longer side (the mark carries its own shadow margin)
    const frac = kind === 'maskable' ? 0.56 : kind === 'favicon' ? 0.92 : 0.84;
    const scale = (size * frac) / Math.max(img.naturalWidth, img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return c.toDataURL('image/png').split(',')[1];
  };
  return { 'icon-192.png': draw(192, 'any'), 'icon-512.png': draw(512, 'any'), 'icon-maskable-512.png': draw(512, 'maskable'), 'favicon-64.png': draw(64, 'favicon') };
}, { markUrl, bg });
await browser.close();
for (const [name, b64] of Object.entries(png)) { fs.writeFileSync(path.join(out, name), Buffer.from(b64, 'base64')); console.log('wrote', path.join(out, name)); }


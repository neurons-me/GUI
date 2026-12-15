// Rasterizes the QR.me SVG icon (qrme-svg.mjs) into the install icons, with the colours of the theme that draws the
// light-blue QR.me Sui picked: MUI dark (primary #90caf9). Output: a candidates folder, never public/pwa directly.
//   node scripts/pwa/make-svg-icons.mjs [--out DIR] [--theme mui] [--mode dark] [--style flat|emboss|glass|depth|keys|framed]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { qrMeIconColors, qrMeIconSvg, qrMeIconSvg3d } from './qrme-svg.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };
const out = path.resolve(arg('out', '/Users/suign/gro49-pwa-icon-candidates/gui-svg'));
const themeId = arg('theme', 'mui');
const mode = arg('mode', 'dark');
// --style: the icon's look in the edge-to-edge layout (qrMeIconSvg3d): flat (default, Sui t284u: the flat QR.me with
// the big .me), or emboss|glass|depth|keys. Every file uses it, the maskable one too (full-bleed: Chrome on macOS shows
// the maskable icon in the Dock). --style framed: the older layout (qrMeIconSvg, one-module quiet zone, small .me).
const style = arg('style', 'flat');
const draw = (size, variant) => (style === 'framed' ? qrMeIconSvg({ size, colors, variant }) : qrMeIconSvg3d({ size, style, colors }));

// The theme's tokens, read from the GUI's theme catalog (read-only).
const dir = { mui: 'MUI', 'neurons.me': 'neurons', luna: 'LunaHex', seafoam: 'Seafoam', cherrybyte: 'CherryByte', 'ghost.shell': 'GhostShell', 'prince-of-darkness': 'PrinceOfDarkness', 'mdrn.church': 'MdrnChurch' }[themeId] || themeId;
const tokens = (await import(pathToFileURL(path.join(root, 'src/gui/Theme/Catalog/themes', dir, mode + '.tokens.ts')).href).catch(() => null))?.default;
async function loadTokens() {
  if (tokens) return tokens;
  const src = fs.readFileSync(path.join(root, 'src/gui/Theme/Catalog/themes', dir, mode + '.tokens.ts'), 'utf8');
  const body = src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1);
  return new Function('return (' + body + ');')();
}
const t = await loadTokens();
const v = (o) => (o && typeof o === 'object' ? o.$value : o);
const col = t.color || {};
const palette = {
  mode,
  primary: v(col.primary),
  background: v(col.background?.default) || v(col.default),
  paper: v(col.background?.paper),
  section: mode === 'dark' ? (v(col.section?.subtle) || '#1a1a1a') : (v(col.section?.default) || '#f5f5f5'),
  textPrimary: v(col.textPrimary) || (mode === 'dark' ? '#ffffff' : '#111111'),
  textSecondary: v(col.textSecondary),
};
// --from-live <url>: use the palette the GUI actually renders (its --palette-* CSS variables), which can differ slightly
// from the catalog token file (MUI dark renders paper #161618 while its token says #181a1c).
const liveUrl = arg('from-live', null);
if (liveUrl) {
  const b = await chromium.launch({ channel: 'chromium', headless: true });
  const pg = await b.newPage({ colorScheme: mode });
  await pg.addInitScript(([t, m]) => { localStorage.setItem('this.gui:themeId', t); localStorage.setItem('this.gui:themeMode', m); }, [themeId, mode]);
  await pg.goto(liveUrl, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1500);
  const live = await pg.evaluate(async (m) => {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim() || undefined;
    return { mode: m, primary: v('--palette-primary-main'), primaryLight: v('--palette-primary-light'), primaryDark: v('--palette-primary-dark'),
      background: v('--palette-background-default'), paper: v('--palette-background-paper'),
      section: m === 'dark' ? v('--palette-section-subtle') : v('--palette-section-default'),
      textPrimary: v('--palette-text-primary'), textSecondary: v('--palette-text-secondary'), textDisabled: v('--palette-text-disabled'),
      warning: v('--palette-warning-main'), error: v('--palette-error-main') };
  }, mode);
  await b.close();
  if (!live.primary || !live.background) throw new Error('live palette not found at ' + liveUrl);
  Object.assign(palette, live);
  palette.source = 'live ' + liveUrl;
}
const colors = qrMeIconColors(palette);
fs.mkdirSync(out, { recursive: true });

const files = [
  ['icon.svg', 512, 'any'],
  ['icon-192.png', 192, 'any'],
  ['icon-512.png', 512, 'any'],
  ['icon-maskable-512.png', 512, 'maskable'],
  ['favicon-64.png', 64, 'favicon'],
];
const browser = await chromium.launch({ channel: 'chromium', headless: true });
for (const [name, size, variant] of files) {
  const svg = draw(size, variant);
  if (name.endsWith('.svg')) { fs.writeFileSync(path.join(out, name), svg + '\n'); console.log('wrote', path.join(out, name)); continue; }
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent('<body style="margin:0;background:transparent">' + svg.replace('<svg ', '<svg style="display:block" ') + '</body>');
  await page.screenshot({ path: path.join(out, name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log('wrote', path.join(out, name));
}
await browser.close();
fs.writeFileSync(path.join(out, 'icon-maskable.svg'), draw(512, 'maskable') + '\n');
fs.writeFileSync(path.join(out, 'colors.json'), JSON.stringify({ themeId, mode, palette, colors }, null, 2) + '\n');
console.log('theme', themeId, mode, JSON.stringify(colors));


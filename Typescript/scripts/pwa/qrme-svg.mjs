// The QR.me as an SVG icon, in the GUI's own QR.me style, coloured by the active theme.
//
// Pure: no DOM, no Node APIs, so the same file draws the static install icons (scripts/pwa/make-svg-icons.mjs) and the
// theme-following tab favicon in the browser (scripts/pwa/favicon-theme.mjs).
//
// Colours come from the theme, the way QR.me.tsx picks them (resolveQrMeColors in qrContrast.ts):
//   page   background.default            the tile behind the slab
//   slab   background.paper              qrBg: the plate the code sits on
//   rim    background.paper -> section   the rim band (QR.me's rimBackground gradient, 145deg)
//   ink    qrFg                          the modules and the .me wordmark: primary, stepped lighter/darker or mixed
//                                        toward white/black until it reads 4.5:1 on the slab, then text
//   ring   ringAccent                    the outer ring and the soft glow: the same steps at 3:1 against the page
//   bevel  ring mixed 48% with black (dark) / black 16% (light)   the hard band under the slab's lower edge
import modules from './qrme-modules.json' with { type: 'json' };

export const QRME_MODULES = modules;

// ---- colour helpers (sRGB, the few MUI does, reimplemented so this file stays dependency-free) ----
export function parseColor(c) {
  const s = String(c || '').trim();
  let m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  return null;
}
const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
export const toHex = ({ r, g, b }) => '#' + hex2(r) + hex2(g) + hex2(b);
const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const over = (c, bg) => ({ r: c.r * c.a + bg.r * (1 - c.a), g: c.g * c.a + bg.g * (1 - c.a), b: c.b * c.a + bg.b * (1 - c.a), a: 1 });
export function contrast(a, b) {
  const B = parseColor(b); if (!B) return 0;
  let A = parseColor(a); if (!A) return 0;
  A = over(A, B);
  const [l1, l2] = [lum(A), lum(B)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
const isLight = (bg) => contrast('#000000', bg) > contrast('#ffffff', bg);
const mix = (a, b, t) => { const A = parseColor(a), B = parseColor(b); return toHex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t }); };
export const alpha = (c, a) => { const C = parseColor(c); return 'rgba(' + Math.round(C.r) + ',' + Math.round(C.g) + ',' + Math.round(C.b) + ',' + a + ')'; };

// MUI lighten/darken work in HSL; approximate with a mix toward white/black by the same fraction (close enough for a fallback step).
const lighten = (c, t) => mix(c, '#ffffff', t);
const darken = (c, t) => mix(c, '#000000', t);

/**
 * The icon colours for one theme palette, as CSS colour strings:
 * { mode, primary, primaryLight?, primaryDark?, background, paper, section?, textPrimary, textSecondary?, textDisabled?, warning?, error? }
 */
export function qrMeIconColors(p, { status = 'idle' } = {}) {
  const mode = p.mode === 'dark' ? 'dark' : 'light';
  const step = mode === 'dark' ? (p.primaryLight || lighten(p.primary, 0.2)) : (p.primaryDark || darken(p.primary, 0.2));
  const family = status === 'checking' ? p.warning : status === 'error' ? p.error : status === 'off' ? (p.textDisabled || p.textSecondary) : undefined;
  const base = family || p.primary;
  const baseStep = family ? undefined : step;
  const slab = p.paper || p.background;
  const page = p.background || p.paper;
  const candidatesOn = (bg) => {
    const light = isLight(bg);
    const tints = Array.from({ length: 9 }, (_, i) => (light ? darken(base, (i + 1) / 10) : lighten(base, (i + 1) / 10)));
    const textFirst = light ? ['#000000', p.textPrimary] : [p.textPrimary, '#ffffff'];
    return [base, baseStep, ...tints, ...textFirst].filter(Boolean);
  };
  const first = (bg, min, cands) => cands.find((c) => contrast(c, bg) >= min)
    || [p.textPrimary, '#000000', '#ffffff'].reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a));
  const ink = first(slab, 4.5, candidatesOn(slab));
  const ring = first(page, 3, candidatesOn(page));
  const section = p.section || slab;
  return {
    mode,
    page,
    slab,
    rimFrom: slab,
    rimTo: section,
    ink,
    ring,
    ringSoft: alpha(ring, 0.33),
    bevel: mode === 'dark' ? mix(ring, '#000000', 0.52) : 'rgba(0,0,0,0.16)',
    pill: slab,
  };
}

/** Reads the palette from CSS custom properties (--palette-*), as the GUI writes them on <html>. */
export function paletteFromCssVars(get, mode) {
  const v = (name) => { const x = String(get(name) || '').trim(); return x || undefined; };
  return {
    mode,
    primary: v('--palette-primary-main'),
    primaryLight: v('--palette-primary-light'),
    primaryDark: v('--palette-primary-dark'),
    background: v('--palette-background-default'),
    paper: v('--palette-background-paper'),
    section: mode === 'dark' ? v('--palette-section-subtle') : v('--palette-section-default'),
    textPrimary: v('--palette-text-primary'),
    textSecondary: v('--palette-text-secondary'),
    textDisabled: v('--palette-text-disabled'),
    warning: v('--palette-warning-main'),
    error: v('--palette-error-main'),
  };
}

// ---- the .me wordmark bitmap (meMark.ts, ME_WORDMARK_EMBED_BITMAP) ----
const ME_BITMAP = [
  '0000000000000',
  '0001101100110',
  '0001010101001',
  '0001010101111',
  '0001010101000',
  '1101010100111',
  '1100000000000',
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const n2 = (x) => Math.round(x * 100) / 100;

/**
 * The icon SVG.
 *  size      canvas side (the viewBox is 0 0 size size)
 *  colors    from qrMeIconColors
 *  variant   'any' (rounded tile), 'maskable' (full-bleed, slab inside the 80% safe circle) or 'favicon' (rounded tile)
 *  slabFrac  slab side as a fraction of the canvas; default 0.80 for every variant. The maskable one used to keep the
 *            whole mark inside the spec's 80% safe circle (0.58), which left a small QR in the macOS Dock (Chrome masks
 *            it with the squircle). 0.80 fills the squircle; a round launcher mask trims the ring's corners.
 */
export function qrMeIconSvg({ size = 512, colors, variant = 'any', slabFrac, title = 'cleaker.me' } = {}) {
  const c = colors;
  const frac = slabFrac ?? 0.80;
  const S = size * frac;            // slab side
  const x0 = (size - S) / 2, y0 = (size - S) / 2;
  const u = S / 160;                // the cover draws the slab at 160px: scale its pixels from there
  const radius = 12 * u * 1.25;     // slab corner radius (cover: 12px on the 160px face), a touch rounder
  const ringW = 2.2 * u;            // outer ring
  const rimW = 4.2 * u;             // rim band between the outer ring and the dark gap
  const gap = 1.5 * u;

  // code area inside ring + rim
  const inset = rimW + gap + 1.4 * u + gap * 0.6 + 2.5 * u;
  const codeSide = S - 2 * inset;
  const rows = QRME_MODULES.rows;
  const n = rows.length;
  const quiet = 1;
  const cell = codeSide / (n + 2 * quiet);
  const cx0 = x0 + inset + quiet * cell, cy0 = y0 + inset + quiet * cell;
  let d = '';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (rows[r][k] === '1') {
    const x = cx0 + k * cell, y = cy0 + r * cell;
    d += 'M' + n2(x) + ' ' + n2(y) + 'h' + n2(cell) + 'v' + n2(cell) + 'h-' + n2(cell) + 'z';
  }

  // .me wordmark, centred, on a pill of the slab colour
  const bw = ME_BITMAP[0].length, bh = ME_BITMAP.length;
  const px = cell * 0.62;
  const ww = bw * px, wh = bh * px;
  const wx = size / 2 - ww / 2, wy = size / 2 - wh / 2;
  let m = '';
  for (let r = 0; r < bh; r++) for (let k = 0; k < bw; k++) if (ME_BITMAP[r][k] === '1') {
    m += 'M' + n2(wx + k * px) + ' ' + n2(wy + r * px) + 'h' + n2(px) + 'v' + n2(px) + 'h-' + n2(px) + 'z';
  }
  const padX = px * 2.2, padY = px * 1.6;

  const tileRadius = size * 0.225;
  const id = 'q' + Math.abs(hash(JSON.stringify(c) + variant + size)).toString(36);
  const parts = [];
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(title) + '">');
  parts.push('<title>' + esc(title) + '</title>');
  parts.push('<defs>'
    + '<linearGradient id="' + id + 'rim" x1="0" y1="0" x2="0.82" y2="1"><stop offset="0" stop-color="' + esc(c.rimFrom) + '"/><stop offset="1" stop-color="' + esc(c.rimTo) + '"/></linearGradient>'
    + '<filter id="' + id + 'glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + n2(7 * u) + '"/></filter>'
    + '<filter id="' + id + 'shadow" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="' + n2(6 * u) + '"/></filter>'
    + '</defs>');
  // tile
  if (variant === 'maskable') parts.push('<rect width="' + size + '" height="' + size + '" fill="' + esc(c.page) + '"/>');
  else parts.push('<rect width="' + size + '" height="' + size + '" rx="' + n2(tileRadius) + '" fill="' + esc(c.page) + '"/>');
  // drop shadow below the slab
  parts.push('<rect x="' + n2(x0) + '" y="' + n2(y0 + 7 * u) + '" width="' + n2(S) + '" height="' + n2(S) + '" rx="' + n2(radius + ringW) + '" fill="rgba(0,0,0,' + (c.mode === 'dark' ? 0.62 : 0.22) + ')" filter="url(#' + id + 'shadow)"/>');
  // soft outer glow
  parts.push('<rect x="' + n2(x0 - ringW) + '" y="' + n2(y0 - ringW) + '" width="' + n2(S + 2 * ringW) + '" height="' + n2(S + 2 * ringW) + '" rx="' + n2(radius + ringW) + '" fill="none" stroke="' + esc(c.ring) + '" stroke-opacity="0.55" stroke-width="' + n2(4 * u) + '" filter="url(#' + id + 'glow)"/>');
  // bevel: the hard band under the lower edge
  parts.push('<rect x="' + n2(x0 - ringW) + '" y="' + n2(y0 - ringW + 3 * u) + '" width="' + n2(S + 2 * ringW) + '" height="' + n2(S + 2 * ringW) + '" rx="' + n2(radius + ringW) + '" fill="' + esc(c.bevel) + '"/>');
  // outer ring
  parts.push('<rect x="' + n2(x0 - ringW) + '" y="' + n2(y0 - ringW) + '" width="' + n2(S + 2 * ringW) + '" height="' + n2(S + 2 * ringW) + '" rx="' + n2(radius + ringW) + '" fill="' + esc(c.ring) + '"/>');
  // double rim: the rim band, then a thin dark gap, then a thin inner rim line around the code
  parts.push('<rect x="' + n2(x0) + '" y="' + n2(y0) + '" width="' + n2(S) + '" height="' + n2(S) + '" rx="' + n2(radius) + '" fill="url(#' + id + 'rim)"/>');
  const g0 = x0 + rimW, gs = S - 2 * rimW;
  parts.push('<rect x="' + n2(g0) + '" y="' + n2(g0) + '" width="' + n2(gs) + '" height="' + n2(gs) + '" rx="' + n2(Math.max(2, radius - rimW)) + '" fill="' + esc(c.slab) + '"/>');
  const i0 = g0 + gap, is = gs - 2 * gap;
  parts.push('<rect x="' + n2(i0) + '" y="' + n2(i0) + '" width="' + n2(is) + '" height="' + n2(is) + '" rx="' + n2(Math.max(2, radius - rimW - gap)) + '" fill="none" stroke="' + esc(c.ring) + '" stroke-opacity="0.85" stroke-width="' + n2(1.4 * u) + '"/>');
  const p0 = i0 + 1.4 * u + gap * 0.6, ps = S - 2 * (p0 - x0);
  parts.push('<rect x="' + n2(p0) + '" y="' + n2(p0) + '" width="' + n2(ps) + '" height="' + n2(ps) + '" rx="' + n2(Math.max(2, radius - rimW - gap - 2 * u)) + '" fill="' + esc(c.slab) + '"/>');
  // modules
  parts.push('<path d="' + d + '" fill="' + esc(c.ink) + '" shape-rendering="crispEdges"/>');
  // pill + .me
  parts.push('<rect x="' + n2(wx - padX) + '" y="' + n2(wy - padY) + '" width="' + n2(ww + 2 * padX) + '" height="' + n2(wh + 2 * padY) + '" rx="' + n2((wh + 2 * padY) / 2) + '" fill="' + esc(c.pill) + '"/>');
  parts.push('<path d="' + m + '" fill="' + esc(c.ink) + '" shape-rendering="crispEdges"/>');
  parts.push('</svg>');
  return parts.join('');
}

function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }

export const qrMeIconDataUri = (o) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrMeIconSvg(o));

/** Geometry for tests: the slab (with its ring) side and its farthest corner from the centre, as fractions of the canvas. */
export function qrMeIconGeometry({ size = 512, variant = 'any', slabFrac } = {}) {
  const frac = slabFrac ?? 0.80;
  const S = size * frac, u = S / 160, ringW = 2.2 * u;
  const outer = S + 2 * ringW;
  const radius = 12 * u * 1.25 + ringW;
  const half = outer / 2;
  const far = Math.SQRT2 * (half - radius) + radius; // farthest point of the rounded outer ring from the centre
  return { slabFrac: frac, outerFrac: outer / size, farthestFrac: far / size };
}


// The QR.me as an SVG icon, in the GUI's own QR.me style, coloured by the active theme.
//
// Pure: no DOM, no Node APIs, so the same file draws the static install icons (scripts/pwa/make-svg-icons.mjs) and the
// theme-following tab favicon in the browser (scripts/pwa/favicon-theme.mjs).
//
// Colours come from the theme, the way QR.me.tsx picks them (resolveQrMeColors in qrContrast.ts): the icon draws only
//   page   background.default            the whole canvas (no frame: the platform's mask rounds it)
//   ink    qrFg                          the modules and the .me wordmark: primary, stepped lighter/darker or mixed
//                                        toward white/black until it reads 4.5:1 on paper, then text
// qrMeIconColors still returns slab/ring/rim/bevel for callers that draw the framed QR.me; the icon ignores them.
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

// Layout per variant (fractions of the canvas). No frames, rings, rims, bevels or pills: the code IS the icon, on the
// theme background, and the platform's own mask rounds the corners.
//   any / favicon  the code edge to edge, with a one-module quiet zone (it reads inverted: light modules on dark)
//   maskable       the code spans 84% of the canvas: the macOS Dock squircle (Chrome uses this variant there) keeps the
//                  finder corners whole; a round launcher mask would trim them, the price of a big code in the Dock.
const LAYOUT = { any: { quiet: 1, span: null }, favicon: { quiet: 1, span: null }, maskable: { quiet: 0, span: 0.84 } };
// The .me wordmark: each bitmap pixel is this many modules, and the modules behind it (plus a one-module margin) are
// left out. ecc H (QRME_MODULES) restores up to 30% of the code; this clears about 13%.
const ME_PX_MODULES = 1.2;
const ME_MARGIN_MODULES = 1;

/**
 * The icon SVG.
 *  size      canvas side (the viewBox is 0 0 size size)
 *  colors    from qrMeIconColors (page = background, ink = modules and .me)
 *  variant   'any', 'maskable' or 'favicon' (see LAYOUT)
 */
export function qrMeIconSvg({ size = 512, colors, variant = 'any', title = 'cleaker.me' } = {}) {
  const c = colors;
  const g = qrMeIconGeometry({ size, variant });
  const rows = QRME_MODULES.rows;
  const n = rows.length;
  const cell = g.cell;
  const cx0 = g.codeX, cy0 = g.codeY;

  // the cleared centre and the .me in it
  const bw = ME_BITMAP[0].length, bh = ME_BITMAP.length;
  const px = cell * ME_PX_MODULES;
  const ww = bw * px, wh = bh * px;
  const wx = size / 2 - ww / 2, wy = size / 2 - wh / 2;
  const clr = { x0: wx - ME_MARGIN_MODULES * cell, y0: wy - ME_MARGIN_MODULES * cell, x1: wx + ww + ME_MARGIN_MODULES * cell, y1: wy + wh + ME_MARGIN_MODULES * cell };
  const cleared = (x, y) => x + cell > clr.x0 && x < clr.x1 && y + cell > clr.y0 && y < clr.y1;

  let d = '';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (rows[r][k] === '1') {
    const x = cx0 + k * cell, y = cy0 + r * cell;
    if (cleared(x, y)) continue;
    d += 'M' + n2(x) + ' ' + n2(y) + 'h' + n2(cell) + 'v' + n2(cell) + 'h-' + n2(cell) + 'z';
  }
  let m = '';
  for (let r = 0; r < bh; r++) for (let k = 0; k < bw; k++) if (ME_BITMAP[r][k] === '1') {
    // each pixel overlaps its neighbours by half a px, so antialiasing leaves no seams inside a letter
    const o = 0.5;
    m += 'M' + n2(wx + k * px - o / 2) + ' ' + n2(wy + r * px - o / 2) + 'h' + n2(px + o) + 'v' + n2(px + o) + 'h-' + n2(px + o) + 'z';
  }

  const parts = [];
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(title) + '">');
  parts.push('<title>' + esc(title) + '</title>');
  parts.push('<rect width="' + size + '" height="' + size + '" fill="' + esc(c.page) + '"/>');
  parts.push('<path d="' + d + '" fill="' + esc(c.ink) + '" shape-rendering="crispEdges"/>');
  parts.push('<path d="' + m + '" fill="' + esc(c.ink) + '" shape-rendering="crispEdges"/>');
  parts.push('</svg>');
  return parts.join('');
}

// ---- the 3D app icon (2026-12-14, Sui t283u): edge to edge, a big raised .me, optical depth ----
// No frame, ring, rim or pill: the platform's mask rounds the canvas. Depth comes from light, not outlines:
// a top light on the background, a soft vignette, modules with a bevel (and, per style, gloss or an extrusion),
// and the .me raised above the code with its own shadow. Styles:
//   flat    the default install icon: theme background + theme ink only (no light), in this layout
//   emboss  subtle: lifted charcoal background, matte modules with a fine bevel, .me with a soft shadow
//   glass   glossy: deep-blue-to-ice modules with a thick lit top edge, a specular sheen, a bright raised .me
//   keys    each module a small rounded glass key with its own gloss (the look of an LED/keycap grid; does not scan)
//   depth   deep 3D: a strong top light, modules extruded downward, the .me extruded and floating with a long shadow
const ICON3D = {
  emboss: { bgTop: '#1e2638', bgMid: '#12141a', bgEdge: '#090a0d', modTop: '#a6d6ff', modBot: '#5ba5ee', bevel: 0.08, hi: 0.30, lo: 0.22, extrude: 0, sheen: 0, vig: 0.24, meTop: '#ffffff', meBot: '#cfe8ff', meLift: 0.28, meShadow: 0.60 },
  glass:  { bgTop: '#1b2538', bgMid: '#11141b', bgEdge: '#07080b', modTop: '#c6e7ff', modBot: '#4f9be8', bevel: 0.2, hi: 0.5, lo: 0.32, extrude: 0, sheen: 0.12, vig: 0.24, meTop: '#ffffff', meBot: '#d6ecff', meLift: 0.42, meShadow: 0.75 },
  keys:   { bgTop: '#1b2538', bgMid: '#11141b', bgEdge: '#07080b', modTop: '#c6e7ff', modBot: '#4f9be8', tiles: true, tileInset: 0.07, tileRadius: 0.22, tileTop: '#e2f3ff', tileMid: '#92cdff', tileBot: '#4c97e2', hiTile: 0.55, extrude: 0, sheen: 0.14, vig: 0.24, meTop: '#ffffff', meBot: '#d6ecff', meLift: 0.42, meShadow: 0.75 },
  depth:  { bgTop: '#2a3a5a', bgMid: '#141923', bgEdge: '#07080b', modTop: '#b2dcff', modBot: '#5fa8ee', bevel: 0.08, hi: 0.40, lo: 0.20, extrude: 0.26, extrudeTop: '#3c79b2', extrudeBot: '#1d4469', sheen: 0.06, vig: 0.26, meTop: '#ffffff', meBot: '#c4e3ff', meLift: 0.70, meShadow: 0.85, meExtrude: 0.34 },
};
// How big the .me is (bitmap pixel in modules) and the cleared margin around it, in modules.
// Sui t285u: the .me keeps the air around it that the first flat icon had (margin ≈ 0.8 of a .me pixel), so it is a hair
// smaller than the largest that scans (1.55 with a 0.5 margin). 1.45 with this air no longer decodes; 1.4 does.
export const ICON3D_ME = { px: 1.4, margin: 1.12 };

export function qrMeIconSvg3d({ size = 1024, style = 'glass', mePx = ICON3D_ME.px, meMargin = ICON3D_ME.margin, title = 'cleaker.me', palette, colors } = {}) {
  const P = { ...ICON3D[style] || ICON3D.glass, ...(palette || {}) };
  const rows = QRME_MODULES.rows, n = rows.length;
  const cell = size / n;                       // edge to edge: no quiet zone, the dark around the screen is the quiet zone
  const ov = Math.max(0.35, size / 1400);      // overlap, so adjacent modules fuse without antialiasing seams
  // the .me, centred on the bounding box of its lit pixels (optical centre: nudged up a hair, the eye reads low)
  const B = ME_BITMAP, bw = B[0].length, bh = B.length;
  let minR = bh, maxR = -1, minC = bw, maxC = -1;
  for (let r = 0; r < bh; r++) for (let k = 0; k < bw; k++) if (B[r][k] === '1') { minR = Math.min(minR, r); maxR = Math.max(maxR, r); minC = Math.min(minC, k); maxC = Math.max(maxC, k); }
  const px = cell * mePx;
  const ww = (maxC - minC + 1) * px, wh = (maxR - minR + 1) * px;
  const wx = size / 2 - ww / 2 - minC * px, wy = size / 2 - wh / 2 - minR * px - size * 0.006;
  const clr = { x0: wx + minC * px - meMargin * cell, y0: wy + minR * px - meMargin * cell, x1: wx + (maxC + 1) * px + meMargin * cell, y1: wy + (maxR + 1) * px + meMargin * cell };
  const cleared = (x, y) => x + cell > clr.x0 + 0.01 && x < clr.x1 - 0.01 && y + cell > clr.y0 + 0.01 && y < clr.y1 - 0.01;
  let d = '';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (rows[r][k] === '1') {
    const x = k * cell, y = r * cell;
    if (cleared(x, y)) continue;
    d += 'M' + n2(x - ov / 2) + ' ' + n2(y - ov / 2) + 'h' + n2(cell + ov) + 'v' + n2(cell + ov) + 'h-' + n2(cell + ov) + 'z';
  }
  let m = '';
  for (let r = 0; r < bh; r++) for (let k = 0; k < bw; k++) if (B[r][k] === '1') {
    m += 'M' + n2(wx + k * px - ov / 2) + ' ' + n2(wy + r * px - ov / 2) + 'h' + n2(px + ov) + 'v' + n2(px + ov) + 'h-' + n2(px + ov) + 'z';
  }
  if (style === 'flat') {
    // Sui's pick (t284u): the flat QR.me (theme background + theme ink, no gradient, filter or bevel) in this layout:
    // edge to edge, the big .me centred in its cleared margin.
    const page = colors?.page || '#121214', ink = colors?.ink || '#90caf9';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(title) + '">'
      + '<title>' + esc(title) + '</title>'
      + '<rect width="' + size + '" height="' + size + '" fill="' + esc(page) + '"/>'
      + '<path d="' + d + '" fill="' + esc(ink) + '" shape-rendering="crispEdges"/>'
      + '<path d="' + m + '" fill="' + esc(ink) + '" shape-rendering="crispEdges"/>'
      + '</svg>';
  }
  const id = 'i' + Math.abs(hash(style + size + mePx + meMargin + JSON.stringify(P))).toString(36);
  const bev = cell * (P.bevel || 0.08);
  const meBev = px * 0.12;
  const out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(title) + '">');
  out.push('<title>' + esc(title) + '</title><defs>');
  out.push('<radialGradient id="' + id + 'bg" cx="0.5" cy="0.12" r="1.05" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="' + P.bgTop + '"/><stop offset="0.55" stop-color="' + P.bgMid + '"/><stop offset="1" stop-color="' + P.bgEdge + '"/></radialGradient>');
  out.push('<radialGradient id="' + id + 'vig" cx="0.5" cy="0.46" r="0.72"><stop offset="0.62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="' + (P.vig ?? 0.3) + '"/></radialGradient>');
  out.push('<radialGradient id="' + id + 'well" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="0.38"/><stop offset="0.7" stop-color="#000" stop-opacity="0.18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>');
  out.push('<linearGradient id="' + id + 'mod" x1="0" y1="0" x2="0" y2="' + size + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + P.modTop + '"/><stop offset="1" stop-color="' + P.modBot + '"/></linearGradient>');
  out.push('<linearGradient id="' + id + 'me" x1="0" y1="' + n2(wy + minR * px) + '" x2="0" y2="' + n2(wy + (maxR + 1) * px) + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + P.meTop + '"/><stop offset="1" stop-color="' + P.meBot + '"/></linearGradient>');
  out.push('<linearGradient id="' + id + 'sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="' + P.sheen + '"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>');
  // bevel: a light band along each shape's top edge, a dark band along its bottom edge (blurred a touch: light, not lines)
  const bevelFilter = (fid, k, hi, lo) => '<filter id="' + fid + '" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">'
    + '<feOffset in="SourceAlpha" dy="' + n2(k) + '" result="dn"/><feComposite in="SourceAlpha" in2="dn" operator="out" result="topBand"/>'
    + '<feGaussianBlur in="topBand" stdDeviation="' + n2(k * 0.35) + '" result="topSoft"/>'
    + '<feFlood flood-color="#ffffff" flood-opacity="' + hi + '"/><feComposite in2="topSoft" operator="in" result="hl"/>'
    + '<feOffset in="SourceAlpha" dy="' + n2(-k) + '" result="up"/><feComposite in="SourceAlpha" in2="up" operator="out" result="botBand"/>'
    + '<feGaussianBlur in="botBand" stdDeviation="' + n2(k * 0.35) + '" result="botSoft"/>'
    + '<feFlood flood-color="#06121f" flood-opacity="' + lo + '"/><feComposite in2="botSoft" operator="in" result="sh"/>'
    + '<feComposite in="hl" in2="SourceAlpha" operator="in" result="hlIn"/><feComposite in="sh" in2="SourceAlpha" operator="in" result="shIn"/>'
    + '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="hlIn"/><feMergeNode in="shIn"/></feMerge></filter>';
  out.push(bevelFilter(id + 'bev', bev, P.hi ?? 0.3, P.lo ?? 0.3));
  out.push(bevelFilter(id + 'mebev', meBev, Math.min(0.8, (P.hi ?? 0.4) + 0.2), P.lo ?? 0.3));
  out.push('<filter id="' + id + 'modsh" x="-5%" y="-5%" width="110%" height="115%"><feDropShadow dx="0" dy="' + n2(cell * 0.10) + '" stdDeviation="' + n2(cell * 0.12) + '" flood-color="#000" flood-opacity="0.55"/></filter>');
  out.push('<filter id="' + id + 'mesh" x="-30%" y="-40%" width="160%" height="200%"><feDropShadow dx="0" dy="' + n2(px * P.meLift) + '" stdDeviation="' + n2(px * P.meLift * 0.9) + '" flood-color="#000" flood-opacity="' + P.meShadow + '"/></filter>');
  if (P.tiles) {
    out.push('<linearGradient id="' + id + 'tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.tileTop + '"/><stop offset="0.48" stop-color="' + P.tileMid + '"/><stop offset="1" stop-color="' + P.tileBot + '"/></linearGradient>');
    out.push('<linearGradient id="' + id + 'gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="' + P.hiTile + '"/><stop offset="1" stop-color="#fff" stop-opacity="0.04"/></linearGradient>');
  }
  if (P.extrude) out.push('<linearGradient id="' + id + 'ext" x1="0" y1="0" x2="0" y2="' + size + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + P.extrudeTop + '"/><stop offset="1" stop-color="' + P.extrudeBot + '"/></linearGradient>');
  out.push('<clipPath id="' + id + 'clip"><rect width="' + size + '" height="' + size + '"/></clipPath>');
  out.push('</defs><g clip-path="url(#' + id + 'clip)">');
  out.push('<rect width="' + size + '" height="' + size + '" fill="url(#' + id + 'bg)"/>');
  // the well: a soft darkening where the .me sits, so it reads in front of the code (a shadow, not a shape)
  const wcx = (clr.x0 + clr.x1) / 2, wcy = (clr.y0 + clr.y1) / 2, wrx = (clr.x1 - clr.x0) * 0.62, wry = (clr.y1 - clr.y0) * 0.75;
  out.push('<ellipse cx="' + n2(wcx) + '" cy="' + n2(wcy) + '" rx="' + n2(wrx) + '" ry="' + n2(wry) + '" fill="url(#' + id + 'well)"/>');
  // modules
  if (P.tiles) {
    // glass tiles: each module its own rounded key, lit from above, with a gloss on its upper half
    const ins = cell * P.tileInset, side = cell - 2 * ins, rx = side * P.tileRadius;
    let tiles = '', gloss = '';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (rows[r][k] === '1') {
      const x = k * cell, y = r * cell;
      if (cleared(x, y)) continue;
      tiles += '<rect x="' + n2(x + ins) + '" y="' + n2(y + ins) + '" width="' + n2(side) + '" height="' + n2(side) + '" rx="' + n2(rx) + '"/>';
      gloss += '<rect x="' + n2(x + ins + side * 0.12) + '" y="' + n2(y + ins + side * 0.07) + '" width="' + n2(side * 0.76) + '" height="' + n2(side * 0.42) + '" rx="' + n2(rx * 0.8) + '"/>';
    }
    out.push('<g filter="url(#' + id + 'modsh)" fill="url(#' + id + 'tile)">' + tiles + '</g>');
    out.push('<g fill="url(#' + id + 'gloss)">' + gloss + '</g>');
  } else {
    if (P.extrude) {
      const steps = 5;
      for (let s = steps; s >= 1; s--) out.push('<path d="' + d + '" transform="translate(0 ' + n2(cell * P.extrude * s / steps) + ')" fill="url(#' + id + 'ext)"' + (s === steps ? ' filter="url(#' + id + 'modsh)"' : '') + '/>');
      out.push('<path d="' + d + '" fill="url(#' + id + 'mod)" filter="url(#' + id + 'bev)"/>');
    } else {
      out.push('<g filter="url(#' + id + 'modsh)"><path d="' + d + '" fill="url(#' + id + 'mod)" filter="url(#' + id + 'bev)"/></g>');
    }
  }
  // the .me: raised (extruded in depth), shadowed, bevelled
  if (P.meExtrude) {
    const steps = 6;
    for (let s = steps; s >= 1; s--) out.push('<path d="' + m + '" transform="translate(0 ' + n2(px * P.meExtrude * s / steps) + ')" fill="' + (s === steps ? '#123150' : '#2f6aa0') + '"/>');
  }
  out.push('<g filter="url(#' + id + 'mesh)"><path d="' + m + '" fill="url(#' + id + 'me)" filter="url(#' + id + 'mebev)"/></g>');
  if (P.sheen) out.push('<ellipse cx="' + n2(size / 2) + '" cy="' + n2(-size * 0.42) + '" rx="' + n2(size * 1.05) + '" ry="' + n2(size * 0.86) + '" fill="url(#' + id + 'sheen)"/>');
  out.push('<rect width="' + size + '" height="' + size + '" fill="url(#' + id + 'vig)"/>');
  out.push('</g></svg>');
  return out.join('');
}

function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }

export const qrMeIconDataUri = (o) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrMeIconSvg(o));

/** Geometry (also for tests): the module side and the code's origin in px, and the code's span as a fraction of the canvas. */
export function qrMeIconGeometry({ size = 512, variant = 'any' } = {}) {
  const n = QRME_MODULES.rows.length;
  const L = LAYOUT[variant] || LAYOUT.any;
  const cell = L.span ? (size * L.span) / n : size / (n + 2 * L.quiet);
  const side = cell * n;
  const codeX = (size - side) / 2;
  return { cell, codeX, codeY: codeX, codeFrac: side / size, quietModules: codeX / cell, farthestFrac: (Math.SQRT2 * side / 2) / size };
}

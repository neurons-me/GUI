// glassSurface.ts — a surface over media (a hero video or image) that follows the active Theme.
//
// One atmosphere, derived from the theme instead of hardcoded colours: the scrim over the media (overlayBg), the glass
// card on it (glass), the brand mark (accent) and the text (ink / mutedInk). The hue is the theme's primary; the mode
// decides depth: dark themes get a deep, rich scrim and smoked glass; light themes a translucent tinted veil and frosted
// glass. Every colour that carries meaning (text, mark) is checked for contrast against the glass it sits on.
//
// The glass is translucent, so what is behind it (a bright frame, a dark frame) shows through and changes the contrast.
// Contrast is therefore measured on the real alpha-composited surface in the two worst cases — the glass over pure black
// and over pure white — and a foreground that is itself translucent (mutedInk as rgba(...)) is composited over each of
// those before measuring. When the worst case falls short, the glass opacity is raised by the minimum needed and the
// foreground's alpha / lightness is nudged (hue kept), so ink, mutedInk and accent read on any media behind the glass.
//
// Pure (no React): useGlassSurface() in the same folder is the hook form.
import { decomposeColor, type Theme } from '@mui/material/styles';
import { colorToHsl, type Hsl } from './OverlaySwatch/overlaySwatchCore';
import { RADIUS } from './harmony';

/** Minimum contrast for body text on the glass (WCAG AA, normal text). */
export const GLASS_INK_MIN_CONTRAST = 4.5;
/** Minimum contrast for secondary text on the glass. */
export const GLASS_MUTED_MIN_CONTRAST = 3.5;
/** Minimum contrast for the brand mark on the glass (WCAG non-text graphics). */
export const GLASS_ACCENT_MIN_CONTRAST = 3;
/** The glass blur (shared by every glass surface, so a card and the panel it becomes read as one material). */
export const GLASS_BACKDROP = 'blur(14px) saturate(140%)';

/** The contrast each colour is held to on the composited glass (the minimum plus the margin glassSurface always kept). */
const INK_TARGET = GLASS_INK_MIN_CONTRAST + 2.5; // 7
const MUTED_TARGET = GLASS_MUTED_MIN_CONTRAST + 1; // 4.5
const ACCENT_TARGET = GLASS_ACCENT_MIN_CONTRAST; // 3
/** Glass opacity before any worst-case correction (smoked in dark mode, frosted in light mode). */
const GLASS_ALPHA = { dark: 0.58, light: 0.66 };

export type GlassStyle = {
  bgcolor: string;
  backdropFilter: string;
  WebkitBackdropFilter: string;
  border: string;
  boxShadow: string;
  color: string;
};

export type GlassSurface = {
  mode: 'light' | 'dark';
  /** The scrim over the media: a CSS background (gradient) tinted by the theme's primary hue. */
  overlayBg: string;
  /** The same scrim as one flat colour (for places that need a colour, not a gradient). */
  overlayColor: string;
  /** The glass surface: spread it into an sx (bgcolor, backdropFilter, border, boxShadow, color). */
  glass: GlassStyle;
  /** The opaque colour the glass reads as (its tint at full strength). Contrast is checked on the translucent glass
   *  composited over black and over white, not on this colour. */
  glassBase: string;
  /** The brand mark's colour: primary.main, moved only as far as needed to stay visible on the glass. */
  accent: string;
  /** Primary and secondary text on the glass. */
  ink: string;
  mutedInk: string;
  /** Hairlines / dividers on the glass. */
  divider: string;
};

// Colour math -----------------------------------------------------------------------------------------------------

/** sRGB colour with alpha, channels 0..255, alpha 0..1. */
export type Rgba = { r: number; g: number; b: number; a: number };
export type Rgb = { r: number; g: number; b: number };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function hslToRgb(h: number, s: number, l: number): Rgb {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1))));
  };
  return { r: f(0), g: f(8), b: f(4) };
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

/** Any CSS colour MUI understands (hex, rgb/rgba, hsl/hsla, with comma or slash alpha) → RGBA. null if unreadable. */
export function parseColor(color: string): Rgba | null {
  try {
    const d = decomposeColor(String(color).trim());
    const a = d.values.length > 3 ? Number(d.values[3]) : 1;
    if (d.type === 'hsl' || d.type === 'hsla') {
      return { ...hslToRgb(d.values[0], d.values[1] / 100, d.values[2] / 100), a };
    }
    if (d.type === 'rgb' || d.type === 'rgba') return { r: d.values[0], g: d.values[1], b: d.values[2], a };
  } catch { /* unreadable */ }
  return null;
}

/** Source-over alpha compositing in sRGB (as browsers blend): fg over an opaque bg → opaque RGB. */
export function compositeOver(fg: Rgba, bg: Rgb): Rgb {
  const a = clamp(fg.a, 0, 1);
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  };
}

/** WCAG 2.1 relative luminance of an opaque sRGB colour. */
export function relativeLuminance({ r, g, b }: Rgb): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2.1 contrast ratio between two opaque colours (1..21). */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a), lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const BLACK: Rgb = { r: 0, g: 0, b: 0 };
const WHITE: Rgb = { r: 255, g: 255, b: 255 };

/**
 * The real contrast of a (possibly translucent) foreground on a (possibly translucent) glass, in the worst case of the
 * media behind the glass: the glass composited over pure black and over pure white, the foreground composited over each.
 */
export function glassContrast(foreground: string, glass: string): { overBlack: number; overWhite: number; worst: number } {
  const fg = parseColor(foreground);
  const g = parseColor(glass);
  if (!fg || !g) return { overBlack: 0, overWhite: 0, worst: 0 };
  const on = (media: Rgb) => {
    const bg = compositeOver(g, media);
    return contrastRatio(compositeOver(fg, bg), bg);
  };
  const overBlack = on(BLACK);
  const overWhite = on(WHITE);
  return { overBlack, overWhite, worst: Math.min(overBlack, overWhite) };
}

const hsl = ({ h, s, l }: Hsl, a = 1) => 'hsla(' + h.toFixed(1) + ', ' + s.toFixed(1) + '%, ' + l.toFixed(1) + '%, ' + a + ')';
const fmtAlpha = (a: number) => String(Math.round(a * 1000) / 1000);
const rgbString = ({ r, g, b }: Rgb, a = 1) => {
  const c = [r, g, b].map((v) => Math.round(clamp(v, 0, 255))).join(', ');
  return a >= 1 ? 'rgb(' + c + ')' : 'rgba(' + c + ', ' + fmtAlpha(a) + ')';
};

type Ground = { css: string };

/** Worst-case contrast of a colour over every glass in grounds. */
const worstOver = (color: string, grounds: Ground[]) => Math.min(...grounds.map((g) => glassContrast(color, g.css).worst));

/**
 * Moves color until it reaches min contrast, in the worst case, on every glass in grounds (each a CSS colour, with its
 * alpha). Order, least change first: raise the colour's own alpha (a translucent mutedInk), then move its lightness in
 * small steps toward light (towardLight) or dark, keeping hue and saturation; if that direction cannot reach min (the
 * other side of the backgrounds reads better), the other direction is tried. Falls back to white or black.
 */
export function ensureContrastOnGlass(color: string, grounds: string[], min: number, towardLight: boolean): string {
  const gs = grounds.map((css) => ({ css }));
  if (worstOver(color, gs) >= min) return color;
  const c = parseColor(color);
  if (!c) return towardLight ? '#ffffff' : '#000000';

  let base = color;
  if (c.a < 1) {
    for (let a = c.a + 0.05; a < 0.9999; a += 0.05) {
      const next = rgbString(c, a);
      if (worstOver(next, gs) >= min) return next;
    }
    base = rgbString(c, 1);
    if (worstOver(base, gs) >= min) return base;
  }

  const { h, s, l } = rgbToHsl(c);
  const sweep = (light: boolean): string | null => {
    for (let k = 1; k <= 100; k += 1) {
      const nl = light ? l + k : l - k;
      if (nl < 0 || nl > 100) break;
      const next = rgbString(hslToRgb(h, s / 100, nl / 100));
      if (worstOver(next, gs) >= min) return next;
    }
    return null;
  };
  return sweep(towardLight) ?? sweep(!towardLight) ?? (worstOver('#ffffff', gs) >= worstOver('#000000', gs) ? '#ffffff' : '#000000');
}

/**
 * Moves color toward light (on dark glass) or dark (on light glass) until it reaches min contrast.
 * Alpha-aware: if against is translucent it is composited over black and over white and the worst case counts; a
 * translucent color is composited over that background.
 */
export function ensureContrast(color: string, against: string, min: number, towardLight: boolean): string {
  return ensureContrastOnGlass(color, [against], min, towardLight);
}

/**
 * The best worst-case contrast any opaque foreground can reach on this glass over black and over white: the largest of
 * black text, white text, or the mid tone that balances both backgrounds.
 */
function bestWorstCase(glass: Rgba): number {
  const lb = relativeLuminance(compositeOver(glass, BLACK));
  const lw = relativeLuminance(compositeOver(glass, WHITE));
  const lo = Math.min(lb, lw), hi = Math.max(lb, lw);
  const blackText = (lo + 0.05) / 0.05;
  const whiteText = 1.05 / (hi + 0.05);
  const mid = Math.sqrt((hi + 0.05) / (lo + 0.05));
  return Math.max(blackText, whiteText, mid);
}

/**
 * The theme-reactive surface over media. Pass the active MUI theme (useTheme()); everything follows its primary hue,
 * its mode and its text colours, so switching Theme or light/dark re-tints the scrim, the glass, the mark and the text.
 */
export function glassSurface(theme: Theme): GlassSurface {
  const { palette } = theme;
  const dark = palette.mode === 'dark';
  const primary = palette.primary.main;
  const p = colorToHsl(primary);
  // keep the hue; temper the saturation so a loud primary tints rather than paints
  const s = clamp(p.s, 8, 62);

  // The scrim: deep and rich in dark mode, a translucent tinted veil in light mode.
  const overlayTop = dark ? { h: p.h, s, l: 9 } : { h: p.h, s: clamp(s, 8, 48), l: 88 };
  const overlayBottom = dark ? { h: p.h, s: clamp(s - 6, 6, 56), l: 5 } : { h: p.h, s: clamp(s, 8, 44), l: 78 };
  const overlayBg = 'linear-gradient(180deg, ' + hsl(overlayTop, dark ? 0.62 : 0.4) + ' 0%, ' + hsl(overlayBottom, dark ? 0.8 : 0.58) + ' 100%)';
  const overlayColor = hsl(dark ? { h: p.h, s, l: 7 } : { h: p.h, s: clamp(s, 8, 46), l: 84 }, dark ? 0.7 : 0.48);

  // The glass: smoked (dark) or frosted (light), tinted by the hue; strong enough for text and QR codes.
  const base: Hsl = dark ? { h: p.h, s: clamp(s * 0.55, 4, 30), l: 13 } : { h: p.h, s: clamp(s * 0.4, 4, 24), l: 97 };
  const glassBase = hsl(base, 1);
  const edge = dark ? hsl({ h: p.h, s: clamp(s, 8, 40), l: 80 }, 0.16) : hsl({ h: p.h, s: clamp(s, 8, 40), l: 30 }, 0.14);
  const shadow = dark
    ? '0 8px 32px ' + hsl({ h: p.h, s: clamp(s, 6, 40), l: 3 }, 0.5) + ', inset 0 1px 0 rgba(255, 255, 255, 0.06)'
    : '0 8px 32px ' + hsl({ h: p.h, s: clamp(s, 8, 40), l: 22 }, 0.16) + ', inset 0 1px 0 rgba(255, 255, 255, 0.5)';

  const startAlpha = dark ? GLASS_ALPHA.dark : GLASS_ALPHA.light;
  const tint = hslToRgb(base.h, base.s / 100, base.l / 100);

  // Raise the opacity (in 1% steps) only while even the best possible foreground could not reach the ink target on both
  // worst-case media; then fit the three foregrounds, and keep raising if one of them still falls short.
  const fit = (a: number) => {
    const glass = hsl(base, a);
    const g = [{ css: glass }];
    const ink = ensureContrastOnGlass(palette.text.primary, [glass], INK_TARGET, dark);
    const mutedInk = ensureContrastOnGlass(palette.text.secondary, [glass], MUTED_TARGET, dark);
    const accent = ensureContrastOnGlass(primary, [glass], ACCENT_TARGET, dark);
    const ok =
      worstOver(ink, g) >= INK_TARGET - 1e-9 &&
      worstOver(mutedInk, g) >= MUTED_TARGET - 1e-9 &&
      worstOver(accent, g) >= ACCENT_TARGET - 1e-9;
    return { glass, ink, mutedInk, accent, ok };
  };
  let a = startAlpha;
  let fitted = fit(a);
  while (a < 1 && (bestWorstCase({ ...tint, a }) < INK_TARGET + 0.05 || !fitted.ok)) {
    a = Math.min(1, Math.round((a + 0.01) * 100) / 100);
    fitted = fit(a);
  }

  return {
    mode: dark ? 'dark' : 'light',
    overlayBg,
    overlayColor,
    glass: {
      bgcolor: fitted.glass,
      backdropFilter: GLASS_BACKDROP,
      WebkitBackdropFilter: GLASS_BACKDROP,
      border: '1px solid ' + edge,
      boxShadow: shadow,
      color: fitted.ink,
    },
    glassBase,
    accent: fitted.accent,
    ink: fitted.ink,
    mutedInk: fitted.mutedInk,
    divider: edge,
  };
}

/** Same radius language as the theme's cards (harmony RADIUS), for hosts that want the glass to match the panel. */
export const GLASS_RADIUS = RADIUS.card;

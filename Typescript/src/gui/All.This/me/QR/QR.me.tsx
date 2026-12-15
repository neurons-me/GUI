import React from 'react';
import { truncateMiddlePath } from './truncateMiddlePath';
import { Avatar, Box, Tooltip, Typography } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';
import { useGuiTheme } from '@/gui-internals/Hooks';
import QR, { getQrModuleCount, snapQrCellSize } from '../QR';
import PixelWordmark from './PixelWordmark';
import { ME_WORDMARK_EMBED_BITMAP } from './meMark';
import { firstContrasting, resolveQrMeColors, withHexAlpha } from './qrContrast';
// One curve for the whole gesture: a quick press, then the release, the resize and the folds settle together.
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const PRESS = '120ms ' + EASE;
export const SETTLE = '320ms ' + EASE;

// Must match the ecc/quietZone passed to <QR> below: together they decide how many modules a value needs.
const QR_ECC = 'H' as const;
const QR_QUIET_ZONE_MODULES = 1;
// Floor for snapQrCellSize: a longer value grows the QR rather than shrinking modules below scannable whole pixels.
const MIN_PX_PER_MODULE = 4;
// qrInset ≈ 1.5% of the diameter.
const QR_INSET_RATIO = 0.015;
// φ sizes the status dot and its gap from the perimeter text.
const GOLDEN_RATIO = 1.618;
// The hard ring around the QR face; perimeter air is measured from it.
const FACE_RING_PX = 2;
// Perimeter monospace extents in em (ink of tall glyphs / of the lowercase body).
const PERIMETER_ASCENT_EM = 0.72;
const PERIMETER_BODY_EM = 0.62;
// Compact label: the gray path starts flush with the namespace (no step) and sinks under the slab along a smoothstep
// over this many glyphs, then stays at full depth. A baseline-shift is per glyph, so the ramp is one tspan per character.
const PERIMETER_TUCK_RAMP_GLYPHS = 10;
function tuckRampWeight(glyph: number): number {
  const t = Math.min(1, Math.max(0, glyph / PERIMETER_TUCK_RAMP_GLYPHS));
  return t * t * (3 - 2 * t);
}
const ROOT_EDIT_PENCIL_FONT_SIZE = '0.8rem';
const ROOT_EDIT_PENCIL_EM = 0.8;
// The editor and its scrim fade in together.
const editFadeIn = {
  animation: 'qrmeEditIn 160ms ease-out',
  '@keyframes qrmeEditIn': { from: { opacity: 0 }, to: { opacity: 1 } },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
};

/** The size `<QRme variant="topbar">` renders at for `value` (capped at `maxDiameter`): callers placing something beside the badge read it to match exactly. */
export function resolveTopbarQrSize(value: string, maxDiameter: number = 40): number {
  const moduleCount = getQrModuleCount(value, QR_ECC);
  const totalModules = moduleCount + QR_QUIET_ZONE_MODULES * 2;
  const { size } = snapQrCellSize(totalModules, maxDiameter);
  return size;
}

export type QRmeProps = {
  value: string;
  username?: string;
  avatarSrc?: string;
  avatarAlt?: string;
  avatarFallback?: string;
  variant?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'topbar';
  diameter?: number;
  size?: number;
  /** Stay within `diameter` (whole-pixel modules) instead of growing to at least 4px per module. */
  fitDiameter?: boolean;
  /** Keep the face and outer box at `diameter`: the whole-pixel pattern is scaled to fill it, whatever `value` or the label needs. */
  lockSize?: boolean;
  /** The caller animates this box's size: everything inside scales with it on the same 320ms curve instead of snapping. */
  animateResize?: boolean;
  /** Tuck the gray path 13% (of its ink) under the slab: the compact resting state. Pressing, or the full size, brings it out. */
  tuckPath?: boolean;
  bg?: string;
  fg?: string;
  defaultFace?: 'qr' | 'avatar';
  hoverFlip?: boolean;
  clickFlip?: boolean;
  /** Overrides the hover cursor (default `clickFlip ? 'pointer' : 'default'`), for callers that make the QR a click target themselves. */
  cursor?: React.CSSProperties['cursor'];
  showAvatarLabel?: boolean;
  /** Connection state of `value`: 'checking' / 'error' recolour the ring, ink and namespace, 'off' dims them; 'idle' / 'confirmed' keep the normal colour. */
  status?: 'idle' | 'checking' | 'confirmed' | 'error' | 'off';
  /** Accessible text describing `status`. */
  statusLabel?: string;
  /** The expression the QR sits at (e.g. "local.cleaker"), drawn as decorative curved text around its edges, coloured by `status`. */
  perimeterLabel?: string;
  /** The bare root namespace inside `perimeterLabel` (`<handle>.<root>[/path]`): drawn bold in the accent; the handle before it and the path after keep their own treatment. */
  perimeterRootLabel?: string;
  /** Makes the handle (before the root) a link, opened in a new tab. */
  perimeterHandleHref?: string;
  /** Shows a pencil after the label (on hover / focus) that opens the address editor on `editableRootValue`. */
  editableRoot?: boolean;
  /** What the editor opens with: the whole .me address (`me://namespace/path @ surface`), selected. Ignored unless `editableRoot`. */
  editableRootValue?: string;
  /** Fires with the trimmed address on Enter. Return a string to refuse it: the editor stays open showing the reason. */
  onEditableRootChange?: (next: string) => string | void | null | undefined;
  className?: string;
  style?: React.CSSProperties;
  'data-gui-node-id'?: string;
  'data-gui-component'?: string;
};

const DIAMETER_BY_VARIANT = {
  xs: 72,
  sm: 96,
  md: 112,
  lg: 148,
  xl: 184,
  topbar: 40,
} as const;

// Bottom edge left→right, then right edge bottom→top: the only two directions SVG textPath keeps upright (the top and
// left edges read upside down). Local (0,0)-(s,s) space, starting at (r, s) just past the bottom-left curve; text longer
// than the path is cut at its end.
function buildPerimeterPath(s: number, r: number): string {
  return [
    `M ${r},${s}`,
    `L ${s - r},${s}`,
    `A ${r},${r} 0 0 0 ${s},${s - r}`,
    `L ${s},${r}`,
  ].join(' ');
}

// Split perimeter, for an address too long for the bottom and right edges: the identity (handle + namespace) runs along
// the top edge and down the right one; the expression (/path and @ surface) takes the rest — left edge, bottom, and up
// the right edge to under the identity. Glyphs are never upside down.
function buildIdentityPath(s: number, r: number): string {
  return ['M ' + r + ',0', 'L ' + (s - r) + ',0', 'A ' + r + ',' + r + ' 0 0 1 ' + s + ',' + r, 'L ' + s + ',' + (s - r)].join(' ');
}

/** Left edge down, bottom left to right, right edge up to "top" (local y), in the bottom label's own square. */
function buildExpressionPath(s: number, r: number, top: number): string {
  const stop = Math.min(s - r, Math.max(r, top));
  return [
    'M 0,' + r, 'L 0,' + (s - r), 'A ' + r + ',' + r + ' 0 0 0 ' + r + ',' + s,
    'L ' + (s - r) + ',' + s, 'A ' + r + ',' + r + ' 0 0 0 ' + s + ',' + (s - r), 'L ' + s + ',' + stop,
  ].join(' ');
}

/** The longest head…tail cut of the text that fits (most of it from the head, which names where). */
function clipMiddle(text: string, fits: (candidate: string) => boolean): string {
  for (let keep = text.length - 1; keep >= 2; keep -= 1) {
    const head = Math.ceil(keep * 0.6);
    const candidate = text.slice(0, head) + '…' + text.slice(text.length - (keep - head));
    if (fits(candidate)) return candidate;
  }
  return '…';
}

type RootEditAnchor = {
  pencil: { left: number; top: number };
  hit: { left: number; top: number; width: number; height: number };
};

type PerimeterSplit = { identity: string; expression: string; exprStart: number; exprTop: number };

// The pencil sits just after the last glyph of the label, continuing along its path.
function measurePerimeterEditAnchor(textEl: SVGTextElement, pencilPx: number, gap: number, fontSize: number): RootEditAnchor | null {
  if (typeof textEl.getNumberOfChars !== 'function' || typeof textEl.getEndPositionOfChar !== 'function') return null;
  try {
    const last = textEl.getNumberOfChars() - 1;
    if (last < 0) return null;
    const end = textEl.getEndPositionOfChar(last);
    const rad = (textEl.getRotationOfChar(last) * Math.PI) / 180;
    const tx = Math.cos(rad);
    const ty = Math.sin(rad);
    // Inward normal (toward the QR) = tangent rotated −90°.
    const reach = gap + pencilPx / 2;
    const mid = fontSize * 0.35;
    const left = end.x + tx * reach + ty * mid - pencilPx / 2;
    const top = end.y + ty * reach - tx * mid - pencilPx / 2;
    const pad = 4;
    return { pencil: { left, top }, hit: { left: left - pad, top: top - pad, width: pencilPx + pad * 2, height: pencilPx + pad * 2 } };
  } catch {
    return null;
  }
}

function fallbackInitial(username: string, avatarFallback: string): string {
  const direct = String(avatarFallback || '').trim();
  if (direct) return direct.slice(0, 2).toUpperCase();
  const source = String(username || '').trim();
  if (!source) return '.m';
  return source.slice(0, 2).toUpperCase();
}

export default function QRme({
  value,
  username = '',
  avatarSrc = '',
  avatarAlt = '',
  avatarFallback = '',
  variant = 'md',
  diameter,
  size = 112,
  fitDiameter = false,
  lockSize = false,
  animateResize = false,
  tuckPath = false,
  bg,
  fg,
  defaultFace = 'qr',
  hoverFlip = true,
  clickFlip = true,
  cursor,
  showAvatarLabel = false,
  status = 'idle',
  statusLabel,
  perimeterLabel,
  perimeterRootLabel,
  perimeterHandleHref,
  editableRoot = false,
  editableRootValue = '',
  onEditableRootChange,
  className,
  style,
  'data-gui-node-id': dataGuiNodeId,
  'data-gui-component': dataGuiComponent,
}: QRmeProps) {
  const theme = useGuiTheme();
  const resolvedDiameter = Math.max(
    48,
    Number.isFinite(diameter as number)
      ? Number(diameter)
      : Number.isFinite(size as number)
        ? Number(size)
        : DIAMETER_BY_VARIANT[variant]
  );
  const isTopbar = variant === 'topbar';
  // Fixed corner radius, kept in sync across the QR face, its crop and the avatar face; the topbar's tiny badge needs a smaller one to stay square-ish.
  const faceRadius = isTopbar ? '5px' : '12px';
  // The frame is sized from snapQrCellSize first, to exactly what <QR> renders: a CSS-stretched, fractional pixel per
  // module blurs and breaks scanning. The topbar badge is never scanned and keeps its own cap (40); every other
  // variant grows past the request when a longer `value` would push modules under MIN_PX_PER_MODULE.
  const { qrSize, effectiveDiameter, qrInset, faceScale } = React.useMemo(() => {
    if (isTopbar) {
      const size = resolveTopbarQrSize(value, Math.min(resolvedDiameter, 40));
      return { qrSize: size, effectiveDiameter: size, qrInset: 0, faceScale: 1 };
    }
    const totalModules = getQrModuleCount(value, QR_ECC) + QR_QUIET_ZONE_MODULES * 2;
    const inset = Math.max(2, Math.round(resolvedDiameter * QR_INSET_RATIO));
    const requestedQrSize = resolvedDiameter - inset * 2;
    if (fitDiameter || lockSize) {
      // Nearest whole-pixel cell that fills the request, without the scan floor growing the badge past it.
      const size = Math.max(1, Math.round(requestedQrSize / Math.max(1, totalModules))) * totalModules;
      // lockSize: the frame stays at `diameter` and the pattern is scaled to fill it, so `value` cannot move its centre.
      return lockSize
        ? { qrSize: size, effectiveDiameter: resolvedDiameter, qrInset: inset, faceScale: size > 0 ? requestedQrSize / size : 1 }
        : { qrSize: size, effectiveDiameter: size + inset * 2, qrInset: inset, faceScale: 1 };
    }
    const { size } = snapQrCellSize(totalModules, requestedQrSize, MIN_PX_PER_MODULE);
    return { qrSize: size, effectiveDiameter: size + inset * 2, qrInset: inset, faceScale: 1 };
  }, [value, resolvedDiameter, isTopbar, fitDiameter, lockSize]);
  // The wordmark's floor beats qrSize / 100 at every real size, so the topbar gets a smaller one to fit its tiny face.
  const wordmarkPixelSize = isTopbar ? 0.9 : Math.max(1.4, qrSize / 100);
  const [hovered, setHovered] = React.useState(false);
  const [pinned, setPinned] = React.useState(defaultFace === 'avatar');
  const [editingRoot, setEditingRoot] = React.useState(false);
  const [rootDraft, setRootDraft] = React.useState(editableRootValue);
  const rootEditInputRef = React.useRef<HTMLTextAreaElement>(null);
  const [rootCopied, setRootCopied] = React.useState(false);
  const [rootEditError, setRootEditError] = React.useState<string | null>(null);
  const rootEditFormRef = React.useRef<HTMLFormElement | null>(null);
  const openRootEditor = () => {
    setRootDraft(editableRootValue);
    setRootCopied(false);
    setRootEditError(null);
    setEditingRoot(true);
  };
  const cancelRootEdit = () => {
    setRootEditError(null);
    setEditingRoot(false);
  };
  const commitRootEdit = () => {
    // One address: a line break the square wrapped or a person typed reads as a space.
    const next = rootDraft.replace(/\s*\n\s*/g, ' ').trim();
    if (next && next === String(editableRootValue || '').trim()) { cancelRootEdit(); return; }
    const refused = onEditableRootChange ? onEditableRootChange(next) : undefined;
    if (typeof refused === 'string' && refused) {
      // Refused: nothing was applied. Say why, and leave the text where it is to be corrected.
      setRootEditError(refused);
      rootEditInputRef.current?.focus({ preventScroll: true });
      return;
    }
    cancelRootEdit();
  };
  // Copy what is in the square (the address as it is now, edited or not). Clipboard API first; a hidden textarea and
  // execCommand where that is not allowed (an insecure page). The tick only says so when the copy really happened.
  const copyRootDraft = async () => {
    const text = rootDraft.replace(/\s*\n\s*/g, ' ').trim();
    let ok = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); ok = true; }
    } catch { ok = false; }
    if (!ok && typeof document !== 'undefined') {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand('copy');
        area.remove();
      } catch { ok = false; }
    }
    rootEditInputRef.current?.focus({ preventScroll: true });
    if (!ok) return;
    setRootCopied(true);
    window.setTimeout(() => setRootCopied(false), 1400);
  };
  // The editor opens on top of the QR with the whole address selected: a person clicked the pencil to type.
  React.useEffect(() => {
    if (!editingRoot) return;
    const input = rootEditInputRef.current;
    input?.focus({ preventScroll: true });
    input?.select();
  }, [editingRoot]);
  // A press anywhere outside the editor cancels it, and only that: the press is not also taken by what is under it
  // (the QR would toggle the door, the background would close it). Window capture runs before every other listener.
  React.useEffect(() => {
    if (!editingRoot || typeof window === 'undefined') return;
    const onPointerDown = (event: PointerEvent) => {
      const form = rootEditFormRef.current;
      if (form && event.target instanceof Node && form.contains(event.target)) return;
      event.stopPropagation();
      event.preventDefault();
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
        window.removeEventListener('click', swallow, true);
      };
      window.addEventListener('click', swallow, true);
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 600);
      cancelRootEdit();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [editingRoot]);

  const showingAvatar = pinned || (hoverFlip && hovered);
  const faceRotation = showingAvatar ? 180 : 0;
  const rootNodeId = String(dataGuiNodeId || 'QR.me');
  // With a `<qr>.code` id, the namespace and status are its siblings (`<qr>.namespace`, `<qr>.status`), not children.
  const qrBase = rootNodeId.endsWith('.code') ? rootNodeId.slice(0, -'.code'.length) : rootNodeId;
  const rootNodeType = String(dataGuiComponent || (rootNodeId.endsWith('.code') ? 'code' : 'QR.me'));
  // Ink and ring are contrast-checked (qrContrast.ts): ink 4.5:1 against the QR background, ring 3:1 against the page;
  // an explicit `fg` / `bg` is never touched.
  const { qrBg, qrFg, ringAccent } = resolveQrMeColors(theme.palette, { status, fg, bg });
  // Everything outside the QR frame sits on the page, so it must read against it: `readable` keeps a colour with at
  // least 3:1 against the page, else steps through the fallbacks and ends at the theme's text colour.
  const pageBg = theme.palette.background.default ?? theme.palette.background.paper;
  const readable = (color: string, ...fallbacks: string[]): string =>
    firstContrasting(pageBg, 3, [color, ...fallbacks], theme.palette.text.primary, false);
  // The status hue is kept when the theme's main shade is too light for the page: its darker shade is tried before the
  // neutral fallback (a light theme's success.main failed 3:1 and a confirmed dot drew grey, i.e. "never green").
  const statusPalette = status === 'checking' ? theme.palette.warning
    : status === 'error' ? theme.palette.error
    : status === 'confirmed' ? theme.palette.success
    : null;
  const statusDotColor = statusPalette
    ? readable(statusPalette.main, statusPalette.dark, theme.palette.text.secondary)
    : readable(theme.palette.text.disabled, theme.palette.text.secondary);
  const [perimeterShown, setPerimeterShown] = React.useState<string | undefined>(undefined);
  // Set when the whole address does not fit the bottom and right edges (see the fit effect); null = one run, bottom then right.
  const [perimeterSplit, setPerimeterSplit] = React.useState<PerimeterSplit | null>(null);
  // username. in the theme's secondary accent, the namespace in primary / status colour, /path @ surface muted; each is
  // contrast-checked against the page.
  const perimeterHandleColor = readable(
    theme.palette.secondary.main,
    theme.palette.mode === 'dark' ? theme.palette.secondary.light : theme.palette.secondary.dark,
  );
  // The label reads `<handle>.<root>[<path>][ @ <surface>]`; the root is found as a whole segment run (after a `.` or at the
  // start, before the end or one of `/ ? # @` or a space).
  const findRootStart = (text: string | undefined): number => {
    if (!perimeterRootLabel || !text) return -1;
    let from = 0;
    for (;;) {
      const at = text.indexOf(perimeterRootLabel, from);
      if (at < 0) return -1;
      const next = text[at + perimeterRootLabel.length];
      const startsSegment = at === 0 || text[at - 1] === '.';
      const endsSegment = next === undefined || next === '/' || next === '?' || next === '#' || next === '@' || next === ' ';
      if (startsSegment && endsSegment) return at;
      from = at + 1;
    }
  };
  // Drawn: the full label, or its middle cut (truncateMiddlePath) when it does not fit the two edges.
  const shownLabel = perimeterSplit ? perimeterSplit.identity + perimeterSplit.expression : (perimeterShown ?? perimeterLabel);
  const perimeterTruncated = perimeterSplit
    ? shownLabel !== perimeterLabel
    : perimeterShown !== undefined && perimeterShown !== perimeterLabel;
  // Split: the identity is read on its own (the space before an "@" that trails it stays out of its colours).
  const identitySource = (perimeterSplit ? perimeterSplit.identity.trimEnd() : shownLabel) ?? '';
  const perimeterIdentityTrail = perimeterSplit ? perimeterSplit.identity.slice(identitySource.length) : '';
  const perimeterRootStart = findRootStart(identitySource);
  const perimeterPrefixText = perimeterRootStart >= 0 ? identitySource!.slice(0, perimeterRootStart) : identitySource;
  const perimeterRootText = perimeterRootStart >= 0 ? perimeterRootLabel! : '';
  const perimeterPathText = perimeterSplit
    ? perimeterSplit.expression
    : perimeterRootStart >= 0 ? identitySource!.slice(perimeterRootStart + perimeterRootLabel!.length) : '';
  // The namespace takes the primary accent; a warning or error still recolours it, 'off' only dims it.
  const perimeterRootColor = readable(
    status === 'checking' || status === 'error' ? ringAccent : theme.palette.primary.main,
    theme.palette.primary.light,
  );
  const perimeterRootOpacity = status === 'off' ? 0.7 : 1;
  const perimeterPathColor = readable(theme.palette.text.secondary);

  // The label's ring sits around the QR face (never over it) and scales with it.
  const pathId = React.useId();
  const showPerimeterLabel = !isTopbar && Boolean(perimeterLabel);
  // sqrt, not linear: ~11px at the default size, ~15px expanded.
  const perimeterFontSize = Math.max(9, Math.round(Math.sqrt(effectiveDiameter)));
  const pathTuck = tuckPath ? perimeterFontSize * (PERIMETER_BODY_EM + 0.13 * PERIMETER_ASCENT_EM) : 0;
  // Air from the visible contours: the hard ring, then the ink's ascent plus one body-height of gutter.
  const ringOffset = showPerimeterLabel
    ? Math.round(FACE_RING_PX + perimeterFontSize * (PERIMETER_ASCENT_EM + PERIMETER_BODY_EM))
    : 0;
  const perimeterPathSize = effectiveDiameter + ringOffset * 2;
  // Concentric with the face's 12px corner.
  const perimeterRadius = Math.max(8, Math.round(12 + ringOffset));
  // Room for the path and its glyphs, plus a slot past the end for the pencil when editable.
  const rootEditPencilPx = ROOT_EDIT_PENCIL_EM * (Number(theme.typography.htmlFontSize) || 16);
  const rootEditOutside = editableRoot && showPerimeterLabel
    ? Math.ceil(rootEditPencilPx) + Math.max(4, Math.round(perimeterFontSize * 0.25))
    : 0;
  const outerSize = showPerimeterLabel
    ? perimeterPathSize + perimeterFontSize + rootEditOutside
    : effectiveDiameter;
  const perimeterInset = (outerSize - perimeterPathSize) / 2;
  // Dot:fontSize and gap:dot are both 1:φ, so dot + gap is exactly one font size.
  const statusDotDiameter = perimeterFontSize / GOLDEN_RATIO;
  const statusDotRadius = Math.max(2, statusDotDiameter / 2);
  const statusDotGap = statusDotDiameter / GOLDEN_RATIO;
  // Split: the identity runs along the top edge, started by the dot. That path sits closer to the QR than the bottom one
  // (its glyphs rise away from the face): its baseline is one body-height of air from the ring.
  const identityOffset = FACE_RING_PX + perimeterFontSize * PERIMETER_BODY_EM;
  const identityPathSize = effectiveDiameter + identityOffset * 2;
  const identityRadius = Math.max(8, Math.round(12 + identityOffset));
  const identityInset = (outerSize - identityPathSize) / 2;
  const statusDotCx = perimeterSplit ? identityInset + identityRadius : perimeterInset + perimeterRadius;
  // The dot sits at the label's start, lifted by its radius from the baseline to the text's midline.
  const statusDotCy = perimeterSplit ? identityInset - statusDotRadius : perimeterInset + perimeterPathSize - statusDotRadius;
  const perimeterTextStartOffset = statusDotDiameter + statusDotGap;
  const avatarBg = avatarSrc ? 'transparent' : theme.palette.primary.main;
  const avatarTextColor = avatarSrc
    ? theme.palette.primary.contrastText
    : theme.palette.getContrastText(theme.palette.primary.main);
  // Three planes: the perimeter text is the ground (under the slab's cast shadow); the QR face is a slab above it — status
  // ring, bevel (a hard band under its lower edge), a near and a deep cast shadow falling across the gutter onto the text,
  // a thin light along the top edge; the .me on the face is one more step up (the wordmark's filter). Black is nearly
  // invisible on a dark page, so the dark values are far heavier.
  const darkSlab = theme.palette.mode === 'dark';
  const slabInk = (dark: number, light: number) => 'rgba(0,0,0,' + (darkSlab ? dark : light) + ')';
  const slabRim = 'inset 0 1px 0 ' + (darkSlab ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.9)');
  // The slab's edge: on a dark page a black band disappears, so it is the ring's own colour in shadow (a coin's rim).
  const slabEdge = darkSlab ? 'color-mix(in srgb, ' + ringAccent + ' 48%, #000)' : slabInk(0, 0.16);
  const slabEdgeDrop = darkSlab ? 3 : 2;
  const qrSlabShadow = [
    '0 0 0 ' + FACE_RING_PX + 'px ' + ringAccent,
    '0 0 14px 3px ' + withHexAlpha(ringAccent, '33'),
    '0 ' + slabEdgeDrop + 'px 0 ' + FACE_RING_PX + 'px ' + slabEdge,
    '0 6px 14px -2px ' + slabInk(0.62, 0.20),
    '0 16px 32px -6px ' + slabInk(0.72, 0.28),
    slabRim,
  ].join(', ');
  // Pressed: the slab seats into the ground -- the bevel and the cast shadows collapse to one flush contact line (same layer count as the slab, so the release interpolates instead of snapping).
  const qrSlabShadowPressed = [
    '0 0 0 ' + FACE_RING_PX + 'px ' + ringAccent,
    '0 0 8px 2px ' + withHexAlpha(ringAccent, '26'),
    '0 1px 0 ' + FACE_RING_PX + 'px ' + slabEdge,
    '0 1px 3px 0 ' + slabInk(0.55, 0.18),
    '0 0 0 0 transparent',
    slabRim,
  ].join(', ');
  // Press-down: the face sinks and the perimeter text is squeezed outward around it (CSS transforms only; no layout).
  const [pressed, setPressed] = React.useState(false);
  // clickable: it flips itself (clickFlip) or its caller makes it a pointer target (the landing's door toggle)
  const pressEnabled = !isTopbar && (clickFlip || cursor === 'pointer') && !editingRoot;
  React.useEffect(() => { if (!pressEnabled) setPressed(false); }, [pressEnabled]);
  const pressOn = () => { if (pressEnabled) setPressed(true); };
  const pressOff = () => setPressed(false);
  const rimBackground =
    theme.palette.mode === 'dark'
      ? `linear-gradient(145deg, ${theme.palette.background.paper}, ${theme.palette.section.subtle})`
      : `linear-gradient(145deg, ${theme.palette.background.paper}, ${theme.palette.section.default})`;
  const showAvatarLabelOverlay = !isTopbar && showAvatarLabel && !avatarSrc;

  // Browsers don't paint `outline` on SVG children, so the grid overlay / Inspector never saw the dot and the text:
  // mirror their boxes as transparent, pointer-events:none HTML boxes carrying the node ids.
  const perimeterTextRef = React.useRef<SVGTextElement>(null);
  const perimeterPathRef = React.useRef<SVGPathElement>(null);
  const identityPathRef = React.useRef<SVGPathElement>(null);
  // Fit the label to its path (the frame pushed out by ringOffset), measured with the SVG's own text engine. When the
  // whole address does not fit the bottom and right edges it is split: the identity goes along the top and down the right
  // edge, the expression takes the rest, backing up the left edge only as far as it needs. Only the expression is cut
  // (from its middle); the namespace never gives way.
  React.useLayoutEffect(() => {
    if (!showPerimeterLabel || !perimeterLabel) { setPerimeterShown(undefined); setPerimeterSplit(null); return; }
    const pathEl = perimeterPathRef.current; const textEl = perimeterTextRef.current;
    const identityEl = identityPathRef.current;
    const svg = textEl?.ownerSVGElement;
    if (!pathEl || !textEl || !svg || typeof pathEl.getTotalLength !== 'function') return;
    let room = 0;
    try { room = pathEl.getTotalLength() - perimeterTextStartOffset; } catch { return; }
    if (room <= 0) return;
    const probe = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    probe.setAttribute('font-family', textEl.getAttribute('font-family') || 'monospace');
    probe.setAttribute('font-size', String(perimeterFontSize));
    probe.setAttribute('font-weight', '700'); // widest weight used in the label
    probe.setAttribute('visibility', 'hidden');
    svg.appendChild(probe);
    const width = (c: string) => { probe.textContent = c; try { return probe.getComputedTextLength(); } catch { return Infinity; } };
    let nextShown = perimeterLabel;
    let nextSplit: PerimeterSplit | null = null;
    if (width(perimeterLabel) > room + 0.5) {
      const rootAt = findRootStart(perimeterLabel);
      const rootEnd = rootAt >= 0 ? rootAt + perimeterRootLabel!.length : -1;
      const rest = rootEnd >= 0 ? perimeterLabel.slice(rootEnd) : '';
      if (rootEnd >= 0 && rest.trim() && identityEl) {
        const lead = (rest.match(/^\s*/) || [''])[0];
        let identity = perimeterLabel.slice(0, rootEnd);
        let expression = rest.slice(lead.length);
        // The identity first: top edge, then round the corner and down the right edge, whole while that holds it.
        const identityLen = identityEl.getTotalLength();
        const identityRoom = identityLen - perimeterTextStartOffset;
        if (width(identity) > identityRoom + 0.5) identity = truncateMiddlePath(identity, (c) => width(c) <= identityRoom + 0.5);
        const identityRun = perimeterTextStartOffset + width(identity);
        const identityEnd = identityEl.getPointAtLength(Math.min(identityLen, identityRun));
        // The expression: left edge, bottom, right edge up to under the identity's last letter. While the identity stays
        // on the top edge, the whole right edge is the expression's; once it turns the corner, a turned glyph's cell
        // (about one font size) plus air is kept clear under where it ended, so the pencil never lands on it.
        const ps = perimeterPathSize; const pr = perimeterRadius;
        const identityTurned = identityRun > identityPathSize - 2 * identityRadius + 0.5;
        const top = Math.min(ps - pr, identityTurned
          ? Math.max(pr, identityInset + identityEnd.y - perimeterInset + perimeterFontSize * 1.25)
          : pr);
        const straight = Math.max(0, ps - 2 * pr); const arc = (Math.PI * pr) / 2;
        const total = straight + arc + straight + arc + Math.max(0, ps - pr - top);
        const pencilPad = rootEditPencilPx + 6; // the pencil follows the last glyph along the same run
        const room = Math.max(0, total - pencilPad);
        if (width(expression) > room + 0.5) expression = clipMiddle(expression, (c) => width(c) <= room + 0.5);
        const w = width(expression);
        // From the bottom-left when it fits from there; otherwise back up the left edge just as far as it needs.
        const exprStart = w <= room - straight + 0.5 ? straight : Math.max(0, room - w);
        nextSplit = { identity: identity + lead, expression, exprStart: Math.round(exprStart * 100) / 100, exprTop: Math.round(top * 100) / 100 };
      } else {
        nextShown = truncateMiddlePath(perimeterLabel, (c) => width(c) <= room + 0.5);
      }
    }
    probe.remove();
    setPerimeterShown((prev) => (prev === nextShown ? prev : nextShown));
    setPerimeterSplit((prev) => (prev === nextSplit || (prev && nextSplit && prev.identity === nextSplit.identity && prev.expression === nextSplit.expression && prev.exprStart === nextSplit.exprStart && prev.exprTop === nextSplit.exprTop) ? prev : nextSplit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPerimeterLabel, perimeterLabel, perimeterRootLabel, perimeterFontSize, perimeterPathSize, perimeterRadius, perimeterTextStartOffset, identityPathSize, identityRadius, identityInset, perimeterInset, rootEditPencilPx]);
  const [perimeterTextBox, setPerimeterTextBox] = React.useState<{ x: number; y: number; width: number; height: number } | null>(null);
  React.useLayoutEffect(() => {
    if (!showPerimeterLabel) {
      setPerimeterTextBox(null);
      return;
    }
    const el = perimeterTextRef.current;
    if (!el || typeof el.getBBox !== 'function') return;
    try {
      const b = el.getBBox();
      setPerimeterTextBox((prev) => (prev && prev.x === b.x && prev.y === b.y && prev.width === b.width && prev.height === b.height ? prev : { x: b.x, y: b.y, width: b.width, height: b.height }));
    } catch {
      // Not rendered yet: nothing to mirror.
    }
  }, [showPerimeterLabel, perimeterLabel, perimeterShown, perimeterSplit, perimeterRootLabel, perimeterFontSize, outerSize]);

  const [rootEditAnchor, setRootEditAnchor] = React.useState<RootEditAnchor | null>(null);
  const rootEditGap = typeof theme.spacing === 'function'
    ? (parseFloat(String(theme.spacing(0.5))) || 4)
    : 4;
  React.useLayoutEffect(() => {
    if (!editableRoot || !showPerimeterLabel) {
      setRootEditAnchor(null);
      return;
    }
    const el = perimeterTextRef.current;
    if (!el) return;
    const next = measurePerimeterEditAnchor(el, rootEditPencilPx, rootEditGap, perimeterFontSize);
    setRootEditAnchor((prev) => (!next ? null : prev && prev.pencil.left === next.pencil.left && prev.pencil.top === next.pencil.top && prev.hit.left === next.hit.left && prev.hit.top === next.hit.top && prev.hit.width === next.hit.width && prev.hit.height === next.hit.height ? prev : next));
  }, [editableRoot, showPerimeterLabel, perimeterLabel, perimeterShown, perimeterSplit, shownLabel, perimeterFontSize, outerSize, rootEditPencilPx, rootEditGap]);

  const handlePointerEnter = () => { if (hoverFlip) setHovered(true); };
  const handlePointerLeave = () => { if (hoverFlip) setHovered(false); };

  const fitRef = React.useRef<HTMLDivElement | null>(null);
  const lastOuterRef = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    const el = fitRef.current;
    const last = lastOuterRef.current;
    lastOuterRef.current = outerSize;
    if (!animateResize || !el || last == null || last === outerSize || typeof el.animate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // The box is mid-transition from where it visibly is now: scale the content from that size to the new one.
    const from = el.parentElement ? el.parentElement.getBoundingClientRect().width : last;
    if (!from || Math.abs(from - outerSize) < 0.5) return;
    el.animate(
      [{ transform: 'scale(' + from / outerSize + ')' }, { transform: 'scale(1)' }],
      { duration: 320, easing: EASE },
    );
  }, [outerSize, animateResize]);

  const handleToggle = () => { if (clickFlip) setPinned((current) => !current); };

  return (
    <Box
      data-pressed={pressed ? 'true' : undefined}
      className={className}
      style={style}
      sx={{
        position: 'relative',
        width: outerSize,
        height: outerSize,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...(animateResize ? { transition: 'width ' + SETTLE + ', height ' + SETTLE } : null),
        // The pencil lives at the end of the perimeter label and stays
        // hidden until the card (or the control itself) is pointed at
        // or keyboard-focused.
        '& .qrme-root-edit-pencil': { opacity: 0, transition: 'opacity 160ms ease' },
        '&:hover .qrme-root-edit-pencil, &:focus-within .qrme-root-edit-pencil': { opacity: 1 },
        // The ground plane: the perimeter text lies a little back (under the slab's shadow), and comes forward when the
        // card is pointed at. Pressing the QR squeezes it outward (and its pencil with it) while the face sinks.
        '& .qrme-perimeter': { opacity: 0.84, transition: 'opacity ' + SETTLE + ', transform ' + SETTLE, transformOrigin: 'center' },
        '&:hover .qrme-perimeter, &:focus-within .qrme-perimeter': { opacity: 1 },
        '--qrme-tuck': pathTuck + 'px',
        '& .qrme-path': { baselineShift: 'calc(var(--qrme-tuck) * var(--qrme-w, 1))', transition: 'baseline-shift ' + SETTLE },
        '& .qrme-face-root, & .qrme-root-edit-trigger': { transition: 'transform ' + SETTLE },
        '&[data-pressed="true"] :is(.qrme-perimeter, .qrme-face-root, .qrme-root-edit-trigger, .qrme-path)': { transition: 'opacity ' + PRESS + ', transform ' + PRESS + ', baseline-shift ' + PRESS },
        '&[data-pressed="true"] .qrme-path': { baselineShift: 0 },
        '&[data-pressed="true"] .qrme-perimeter': { transform: 'scale(1.038)', opacity: 1 },
        '&[data-pressed="true"] .qrme-face-root': { transform: 'translateY(2px) scale(0.985)' },
        '&[data-pressed="true"] .qrme-root-edit-trigger': { transform: 'scale(1.038)' },
        '@media (prefers-reduced-motion: reduce)': {
          '&, & .qrme-root-edit-pencil, & .qrme-perimeter, & .qrme-face-root, & .qrme-root-edit-trigger, & .qrme-path': { transition: 'none' },
          '&[data-pressed="true"] .qrme-perimeter, &[data-pressed="true"] .qrme-face-root, &[data-pressed="true"] .qrme-root-edit-trigger': { transform: 'none' },
        },
      }}
    >
      <Box
        ref={fitRef}
        sx={animateResize ? { position: 'absolute', left: 0, top: 0, width: outerSize, height: outerSize, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transformOrigin: '0 0' } : { display: 'contents' }}
      >
      {showPerimeterLabel && (
        <svg
          width={outerSize}
          height={outerSize}
          viewBox={`0 0 ${outerSize} ${outerSize}`}
          className="qrme-perimeter"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}
          // The handle can be a real link, so the group is only hidden when nothing inside it is interactive.
          aria-hidden={perimeterHandleHref ? undefined : 'true'}
        >
          <defs>
            <path
              ref={perimeterPathRef}
              id={pathId}
              d={buildPerimeterPath(perimeterPathSize, perimeterRadius)}
              transform={`translate(${perimeterInset}, ${perimeterInset})`}
            />
            <path
              ref={identityPathRef}
              id={`${pathId}-identity`}
              d={buildIdentityPath(identityPathSize, identityRadius)}
              transform={`translate(${identityInset}, ${identityInset})`}
            />
            <path
              id={`${pathId}-expression`}
              d={buildExpressionPath(perimeterPathSize, perimeterRadius, perimeterSplit ? perimeterSplit.exprTop : perimeterRadius)}
              transform={`translate(${perimeterInset}, ${perimeterInset})`}
            />
          </defs>
          {status === 'error' ? (
            // A cross, not a red dot: a red circle read as the theme control. "No", drawn.
            <g stroke={statusDotColor} strokeWidth={Math.max(1.4, statusDotRadius * 0.55)} strokeLinecap="round" data-gui-status-glyph="error">
              <line x1={statusDotCx - statusDotRadius} y1={statusDotCy - statusDotRadius} x2={statusDotCx + statusDotRadius} y2={statusDotCy + statusDotRadius} />
              <line x1={statusDotCx - statusDotRadius} y1={statusDotCy + statusDotRadius} x2={statusDotCx + statusDotRadius} y2={statusDotCy - statusDotRadius} />
            </g>
          ) : status === 'checking' ? (
            // A loader, not a yellow dot: something is being tried right now.
            <circle
              cx={statusDotCx}
              cy={statusDotCy}
              r={statusDotRadius * 0.9}
              fill="none"
              stroke={statusDotColor}
              strokeWidth={Math.max(1.4, statusDotRadius * 0.5)}
              strokeLinecap="round"
              strokeDasharray={`${statusDotRadius * 0.9 * 2 * Math.PI * 0.3} ${statusDotRadius * 0.9 * 2 * Math.PI}`}
              data-gui-status-glyph="loading"
            >
              <animateTransform attributeName="transform" type="rotate" from={`0 ${statusDotCx} ${statusDotCy}`} to={`360 ${statusDotCx} ${statusDotCy}`} dur="0.8s" repeatCount="indefinite" />
            </circle>
          ) : (
            <circle cx={statusDotCx} cy={statusDotCy} r={statusDotRadius} fill={statusDotColor} />
          )}
          <text
            ref={perimeterTextRef} fontFamily="monospace" fontSize={perimeterFontSize}
            data-perimeter-full={perimeterLabel} data-perimeter-truncated={perimeterTruncated ? 'true' : undefined}
            data-perimeter-mode={perimeterSplit ? 'split' : 'compact'}
          >
            {perimeterTruncated && <title>{perimeterLabel}</title>}
            <textPath href={perimeterSplit ? `#${pathId}-identity` : `#${pathId}`} startOffset={perimeterTextStartOffset}>
              {perimeterPrefixText && (
                perimeterHandleHref ? (
                  <a
                    href={perimeterHandleHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={perimeterTruncated ? `Open ${perimeterLabel}` : `Open ${perimeterPrefixText}${perimeterRootText}`}
                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                    // Inside the QR's click-to-toggle region: opening the link must not also toggle it.
                    onClick={(event) => event.stopPropagation()}
                  >
                    <tspan fill={perimeterHandleColor} fontWeight={500}>
                      {perimeterPrefixText}
                    </tspan>
                  </a>
                ) : (
                  <tspan fill={perimeterHandleColor} fontWeight={500}>
                    {perimeterPrefixText}
                  </tspan>
                )
              )}
              {perimeterRootText && (
                <tspan fill={perimeterRootColor} fillOpacity={perimeterRootOpacity} fontWeight={700} data-gui-part="namespace">
                  {perimeterRootText}
                </tspan>
              )}
              {perimeterIdentityTrail && <tspan>{perimeterIdentityTrail}</tspan>}
              {!perimeterSplit && perimeterPathText && (
                tuckPath ? (
                  // The outer tspan carries no shift (nested baseline-shifts add up); each glyph carries its own share.
                  <tspan fill={perimeterPathColor} fontWeight={400} data-gui-part="path">
                    {Array.from(perimeterPathText).map((ch, i, all) => (
                      <tspan
                        key={i} className="qrme-path"
                        style={{ '--qrme-w': tuckRampWeight(i - Math.max(0, all.findIndex((c) => c.trim() !== ''))).toFixed(3) } as React.CSSProperties}
                      >
                        {ch}
                      </tspan>
                    ))}
                  </tspan>
                ) : (
                  <tspan className="qrme-path" fill={perimeterPathColor} fontWeight={400} data-gui-part="path">
                    {perimeterPathText}
                  </tspan>
                )
              )}
            </textPath>
            {perimeterSplit && perimeterPathText && (
              <textPath href={`#${pathId}-expression`} startOffset={perimeterSplit.exprStart}>
                <tspan className="qrme-path" fill={perimeterPathColor} fontWeight={400} data-gui-part="path">
                  {perimeterPathText}
                </tspan>
              </textPath>
            )}
          </text>
        </svg>
      )}
      {showPerimeterLabel && (
        <>
          {/* Hover target for the status dot. aria-hidden: the accessible label is the root box's aria-label. It needs
              pointerEvents 'auto' and a z-index to win over the root box stacked above it. */}
          <Tooltip title={statusLabel || ''} disableHoverListener={!statusLabel} disableFocusListener disableTouchListener={!statusLabel}>
          <Box
            aria-hidden="true"
            data-gui-node-id={`${qrBase}.status`}
            data-gui-component="status"
            sx={{
              position: 'absolute',
              // 2px of air, so the box's outline is distinguishable from the dot.
              left: statusDotCx - statusDotRadius - 2,
              top: statusDotCy - statusDotRadius - 2,
              width: statusDotRadius * 2 + 4,
              height: statusDotRadius * 2 + 4,
              pointerEvents: statusLabel ? 'auto' : 'none',
              zIndex: 1,
              borderRadius: '50%',
            }}
          />
          </Tooltip>
          {perimeterTextBox && (
            <Box
              aria-hidden="true"
              data-gui-node-id={`${qrBase}.namespace`}
              data-gui-component="namespace"
              // Cut label: hovering it shows the whole address (the link, if any, keeps its own target instead).
              title={perimeterTruncated && !perimeterHandleHref ? perimeterLabel : undefined}
              sx={{
                position: 'absolute',
                left: perimeterTextBox.x,
                top: perimeterTextBox.y,
                width: perimeterTextBox.width,
                height: perimeterTextBox.height,
                // (not when split: its box is the square both runs span, over the QR face itself)
                pointerEvents: perimeterTruncated && !perimeterHandleHref && !perimeterSplit ? 'auto' : 'none',
              }}
            />
          )}
        </>
      )}
      <Box
        data-gui-node-id={rootNodeId}
      data-gui-component={rootNodeType}
      data-qr-value={value}
      // Named by the GUI, so the Inspector says what this is instead of guessing.
      data-gui-label={rootNodeId.endsWith('.code') ? 'QR code' : undefined}
      role={clickFlip ? 'button' : undefined}
      tabIndex={clickFlip ? 0 : undefined}
      aria-label={[showingAvatar ? 'Show .me QR' : 'Show avatar', statusLabel, perimeterTruncated ? perimeterLabel : null].filter(Boolean).join(' — ')}
      onMouseEnter={handlePointerEnter}
      onMouseLeave={handlePointerLeave}
      onFocus={handlePointerEnter}
      onBlur={() => { pressOff(); handlePointerLeave(); }}
      onClick={handleToggle}
      className="qrme-face-root"
      onPointerDown={(event: React.PointerEvent) => { if (event.button === 0) pressOn(); }}
      onPointerUp={pressOff}
      onPointerCancel={pressOff}
      onPointerLeave={pressOff}
      onKeyUp={pressOff}
      onKeyDown={(event) => {
        if (!clickFlip) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (!event.repeat) pressOn();
          handleToggle();
        }
      }}
      sx={{
        // Above the perimeter text (z 0): the slab's shadow falls across the gutter onto it.
        position: 'relative',
        zIndex: 2,
        width: effectiveDiameter,
        height: effectiveDiameter,
        display: 'inline-flex',
        perspective: `${effectiveDiameter * 6}px`,
        cursor: cursor ?? (clickFlip ? 'pointer' : 'default'),
        userSelect: 'none',
      }}
    >
      <Box
        sx={{
          position: 'relative',
          width: '100%',
          height: '100%',
          transformStyle: 'preserve-3d',
          transform: `rotateY(${faceRotation}deg)`,
          transition: isTopbar
            ? 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            // Square, not circular: a circle clips the finder patterns and scans worse as the QR grows denser.
            borderRadius: faceRadius,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: rimBackground,
            border: '1px solid',
            borderColor: withHexAlpha(ringAccent, '55'),
            boxShadow: isTopbar
              // One thin status-coloured ring: quiet while fine, full strength on checking / error.
              ? `0 0 0 1px ${status === 'error' || status === 'checking' ? ringAccent : withHexAlpha(ringAccent, '8c')}`
              : showingAvatar
                ? `0 0 0 1px ${theme.palette.primary.main}22, 0 12px 22px rgba(0,0,0,0.18)`
                // The slab tier of the pyramid (see qrSlabShadow). Static: motion over the pattern stops cameras locking on.
                : pressed ? qrSlabShadowPressed : qrSlabShadow,
            overflow: 'hidden',
            transition: isTopbar ? undefined : 'box-shadow ' + (pressed ? PRESS : SETTLE),
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              // `inset` alone sizes this box: an explicit width/height too would over-constrain it and drop right/bottom.
              inset: qrInset,
              borderRadius: faceRadius,
              overflow: 'hidden',
              bgcolor: 'background.paper',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Box
              sx={faceScale !== 1 ? {
                width: qrSize,
                height: qrSize,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                transform: `scale(${faceScale})`,
                transformOrigin: 'center center',
              } : undefined}
            >
            <QR
              value={value}
              size={qrSize}
              bg={qrBg}
              fg={qrFg}
              ecc="H"
              // One module, not the library's 4: tested reliably scannable with whole-pixel modules.
              quietZone={1}
              // Fixed 12px is a third of the topbar's tiny QR: scale it down there.
              cornerRadius={isTopbar ? 3 : 12}
              // No embed props: a full QR underneath, the wordmark drawn on top without a backing patch (sparse strokes
              // are well within what ECC H tolerates).
            />
            <PixelWordmark
              bitmap={ME_WORDMARK_EMBED_BITMAP}
              pixelSize={wordmarkPixelSize}
              // Cells wider than tall.
              pixelAspect={1.8}
              fg={qrFg}
              // Stacked halos in qrBg separate it from the QR noise (radii capped at 0.5x-2x the pixel size so they hug the glyphs).
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                // ...then the apex step: one crisp contact shadow under the halo (a soft one greyed the halo), so the .me reads
                // as sitting one plane above the face (GRO-26). Not on the topbar's tiny QR.
                filter: Array.from(
                  { length: 4 },
                  (_, i) => `drop-shadow(0 0 ${wordmarkPixelSize * (i + 1) * 0.5}px ${qrBg})`,
                ).concat(isTopbar ? [] : ['drop-shadow(0 1px 0 ' + slabInk(0.6, 0.24) + ')', 'drop-shadow(0 2px 1.5px ' + slabInk(0.32, 0.10) + ')']).join(' '),
              }}
              data-gui-node-id={`${rootNodeId}.wordmark`}
            />
            </Box>
          </Box>
        </Box>

        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            // Same shape as the QR face, so the flip never morphs it.
            borderRadius: faceRadius,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            // Transparent marks should not acquire an app-icon plate.
            background: 'transparent',
            overflow: 'hidden',
          }}
        >
          <Avatar
            src={avatarSrc || undefined}
            alt={String(avatarAlt || username || '.me avatar')}
            sx={{
              width: effectiveDiameter - (isTopbar ? 6 : 10),
              height: effectiveDiameter - (isTopbar ? 6 : 10),
              bgcolor: avatarBg,
              color: avatarTextColor,
              fontSize: isTopbar
                ? Math.max(11, Math.round(effectiveDiameter * 0.24))
                : Math.max(18, Math.round(effectiveDiameter * 0.22)),
              fontWeight: 800,
              letterSpacing: '-0.03em',
              border: avatarSrc ? 'none' : isTopbar ? '1.5px solid' : '2px solid',
              borderColor: theme.palette.background.paper,
              '& .MuiAvatar-img': {
                objectFit: 'contain',
                backgroundColor: 'transparent',
              },
            }}
          >
            {fallbackInitial(username, avatarFallback)}
          </Avatar>

          {showAvatarLabelOverlay ? (
            <Box
              sx={{
                position: 'absolute',
                bottom: Math.max(6, Math.round(effectiveDiameter * 0.04)),
                left: '50%',
                transform: 'translateX(-50%)',
                px: 0.9,
                py: 0.35,
                borderRadius: 999,
                bgcolor: `${theme.palette.background.paper}E8`,
                backdropFilter: 'blur(10px)',
                border: '1px solid',
                borderColor: `${theme.palette.primary.main}30`,
                minWidth: Math.max(44, Math.round(effectiveDiameter * 0.42)),
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  textAlign: 'center',
                  color: 'text.primary',
                  fontFamily: 'monospace',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  lineHeight: 1.1,
                }}
              >
                {username ? `@${username}` : '.me'}
              </Typography>
            </Box>
          ) : null}
        </Box>
      </Box>
      </Box>

      {/* A pencil after the last glyph of the whole curved label, shown
          only while the card is hovered or the control is focused. */}
      {editableRoot && rootEditAnchor && (
        editingRoot ? (
          <>
            {/* The QR stays exactly where it is, dimmed behind the editor: nothing around it moves. */}
            <Box
              aria-hidden="true"
              className="qrme-root-edit-scrim"
              sx={{
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                borderRadius: perimeterRadius + 'px',
                bgcolor: 'color-mix(in srgb, ' + theme.palette.background.default + ' 64%, transparent)',
                backdropFilter: 'blur(2px)',
                WebkitBackdropFilter: 'blur(2px)',
                pointerEvents: 'none',
                ...editFadeIn,
              }}
              data-gui-node-id={qrBase + '.namespace.edit.scrim'}
            />
            <Box
              component="form"
              ref={rootEditFormRef}
              role="dialog"
              aria-label="Edit .me address"
              noValidate
              onSubmit={(event: React.FormEvent) => { event.preventDefault(); commitRootEdit(); }}
              onClick={(event: React.MouseEvent) => event.stopPropagation()}
              sx={{
                // The QR becomes its text: the square takes the QR face's own footprint, centred where the QR is, out
                // of every flow (nothing around it moves), and the whole expression wraps inside it.
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 3,
                width: effectiveDiameter,
                height: effectiveDiameter,
                boxSizing: 'border-box',
                ...editFadeIn,
              }}
              data-gui-node-id={qrBase + '.namespace.edit.form'}
            >
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  boxSizing: 'border-box',
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: faceRadius,
                  overflow: 'hidden',
                  bgcolor: theme.palette.background.paper,
                  border: '1px solid',
                  borderColor: rootEditError ? 'error.main' : withHexAlpha(ringAccent, 'aa'),
                  boxShadow: qrSlabShadow,
                }}
              >
                <textarea
                  ref={rootEditInputRef}
                  value={rootDraft}
                  onChange={(event) => { setRootDraft(event.target.value); if (rootEditError) setRootEditError(null); }}
                  onBlur={(event) => {
                    // Focus moved to something else on the page (Tab): that is leaving, like a press outside.
                    const next = event.relatedTarget as Node | null;
                    if (next && !rootEditFormRef.current?.contains(next)) cancelRootEdit();
                  }}
                  onKeyDown={(event) => {
                    // Stopped unconditionally: the landing listens for Enter / Space (the QR's own toggle) and Escape
                    // (closing the door); while typing an address only the editor hears them.
                    event.stopPropagation();
                    if (event.key === 'Escape') { event.preventDefault(); cancelRootEdit(); return; }
                    // Enter applies (the square wraps the text, so a line break is never needed); Shift+Enter does nothing.
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); if (!event.shiftKey) commitRootEdit(); }
                  }}
                  placeholder="me://namespace/path @ surface"
                  aria-label="Edit .me address"
                  aria-invalid={rootEditError ? 'true' : undefined}
                  aria-describedby={rootEditError ? qrBase + '.namespace.edit.error' : undefined}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  enterKeyHint="go"
                  wrap="soft"
                  style={{
                    flex: 1,
                    minHeight: 0,
                    width: '100%',
                    boxSizing: 'border-box',
                    resize: 'none',
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    margin: 0,
                    padding: '8px 9px 0',
                    fontFamily: 'monospace',
                    fontSize: (effectiveDiameter < 150 ? 10 : 11) + 'px',
                    lineHeight: 1.35,
                    color: theme.palette.text.primary,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    overflowWrap: 'anywhere',
                    overflowY: 'auto',
                  }}
                  data-gui-node-id={qrBase + '.namespace.edit.input'}
                />
                <Box sx={{ flex: '0 0 auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', p: '2px 4px 4px' }}>
                  <Box
                    component="button"
                    type="button"
                    aria-label="Copy .me address"
                    title={rootCopied ? 'Copied' : 'Copy .me address'}
                    onClick={(event: React.MouseEvent) => { event.stopPropagation(); void copyRootDraft(); }}
                    sx={{
                      width: 28,
                      height: 28,
                      p: 0,
                      border: 0,
                      borderRadius: '6px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: 'transparent',
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus': { outline: 'none' },
                      '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                    }}
                    data-gui-node-id={qrBase + '.namespace.edit.copy'}
                    data-copied={rootCopied ? 'true' : undefined}
                  >
                    <Icon
                      name={rootCopied ? 'check' : 'content_copy'}
                      fontSize={16}
                      iconColor={rootCopied ? theme.palette.success.main : theme.palette.text.secondary}
                    />
                  </Box>
                </Box>
              </Box>
              {rootEditError && (
                <Box
                  id={qrBase + '.namespace.edit.error'}
                  role="alert"
                  sx={{
                    // Under the square, out of the flow: nothing moves when a reason appears. One line, centred on the
                    // square, as wide as the reason needs (the square itself is narrower than most reasons).
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: 'max-content',
                    maxWidth: '85vw',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    lineHeight: 1.35,
                    color: 'error.main',
                  }}
                  data-gui-node-id={qrBase + '.namespace.edit.error'}
                >
                  {rootEditError}
                </Box>
              )}
            </Box>
          </>
        ) : (
          <Box
            component="button"
            type="button"
            className="qrme-root-edit-trigger"
            aria-label="Edit namespace"
            onClick={(event: React.MouseEvent) => { event.stopPropagation(); openRootEditor(); }}
            sx={{
              position: 'absolute',
              left: rootEditAnchor.hit.left,
              top: rootEditAnchor.hit.top,
              width: rootEditAnchor.hit.width,
              height: rootEditAnchor.hit.height,
              zIndex: 2,
              p: 0,
              border: 0,
              bgcolor: 'transparent',
              cursor: 'pointer',
              '&:focus': { outline: 'none' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2, borderRadius: '4px' },
            }}
            data-gui-node-id={`${qrBase}.namespace.edit`}
            style={{ transformOrigin: (outerSize / 2 - rootEditAnchor.hit.left) + 'px ' + (outerSize / 2 - rootEditAnchor.hit.top) + 'px' }}
          >
            <Box
              aria-hidden="true"
              className="qrme-root-edit-pencil"
              sx={{
                position: 'absolute',
                left: rootEditAnchor.pencil.left - rootEditAnchor.hit.left,
                top: rootEditAnchor.pencil.top - rootEditAnchor.hit.top,
                display: 'inline-flex',
              }}
            >
              <Icon name="edit" fontSize={ROOT_EDIT_PENCIL_FONT_SIZE} iconColor={theme.palette.text.primary} />
            </Box>
          </Box>
        )
      )}
      </Box>
    </Box>
  );
}

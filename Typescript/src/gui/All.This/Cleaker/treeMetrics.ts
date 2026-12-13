// treeMetrics.ts — the identity/keys tree's sizes, in rem so they follow the
// user's own font size (browser setting or zoom), like the .GUI theme's
// typography (fromTokens pxToRem). One node box = 2.625rem (42px at 16px, TYPE.h1 — +23.5% optical scale).
// JS layout that needs pixels converts with remPx() at measure time.
export const NODE_REM = 2.625;
export const NODE_SIZE = `${NODE_REM}rem`;
/** Icon inside a node / preset tile (ServiceIcon's default, Icon fontSize). */
export const NODE_ICON = '1.5rem';
/** Current root font size in px (16 by default; larger when the user raised it). */
export function remPx(): number {
  if (typeof document === 'undefined') return 16;
  const n = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(n) && n > 0 ? n : 16;
}
export const nodePx = () => NODE_REM * remPx();

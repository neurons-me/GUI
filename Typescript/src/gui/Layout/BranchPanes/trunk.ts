// trunk.ts — the connector between the rail and the open branches as ONE shared line (a spine / central highway), not
// one line per branch: every open rail icon joins the spine just right of the rail; the spine runs to a lane above the
// panes (side by side) or down the left of them (stacked); only short stubs leave it for each pane. Routes of
// different branches share their segments exactly (same spine x, same lane y), so they merge into one drawn line.
// The shortest way first: a pane in the column next to the rail whose height the icon is level with is entered straight
// across (icon → pane edge, one segment); only the others climb to the lane (or run down the spine).
// When a pane's bottom is known the line does not stop at the pane: it BECOMES the pane's left edge (top to bottom), so
// the pane has no border of its own — one line from the rail icon down the side of everything in that branch.
// Pure geometry (coordinates relative to the panes' box): no DOM, no React.

export type TrunkIcon = { id: string; /** right edge */ x: number; /** vertical centre */ y: number };
export type TrunkPane = { id: string; left: number; top: number; /** known: a level icon goes straight in */ bottom?: number };
export type TrunkRoute = { id: string; /** icon → spine → (lane) → stub into the pane */ d: string; end: { x: number; y: number } };

export interface TrunkOptions {
  /** Gap between the rail icons and the spine. */
  spineGap?: number;
  /** Lane height above the panes' top (side by side). */
  laneAbove?: number;
  /** Where a stub enters: this far right of a pane's left (side) or below its top (stacked). */
  entry?: number;
  /** Each next route's spine and lane sit this far apart from the one before (px), so lines of different colours that
   *  share the trunk run side by side instead of covering each other. 0: one merged line. */
  offset?: number;
}

export function trunkRoutes(icons: readonly TrunkIcon[], panes: readonly TrunkPane[], stacked: boolean, o: TrunkOptions = {}): { routes: TrunkRoute[]; spineX: number; laneY: number | null } {
  const gap = o.spineGap ?? 8, above = o.laneAbove ?? 8, entry = o.entry ?? 14, off = o.offset ?? 0;
  const pairs = panes.map((p) => ({ p, i: icons.find((x) => x.id === p.id) })).filter((x): x is { p: TrunkPane; i: TrunkIcon } => Boolean(x.i));
  if (!pairs.length) return { routes: [], spineX: 0, laneY: null };
  // one spine for all: just right of the rightmost icon edge, and never inside the panes
  const minLeft = Math.min(...pairs.map(({ p }) => p.left));
  const spineX = Math.round(Math.min(Math.max(...pairs.map(({ i }) => i.x)) + gap, minLeft - 4));
  // the pane's left edge, top to bottom (nothing when its bottom is not known)
  const edge = (p: TrunkPane) => (p.bottom === undefined ? '' : ' M' + Math.round(p.left) + ' ' + Math.round(p.top) + ' V' + Math.round(p.bottom));
  // a pane in the column next to the rail: straight across from the icon, and the pane's edge reaches up or down to
  // meet it (one line) — unless another pane sits on that stretch of the edge (stacked panes share the column)
  const straight = (p: TrunkPane, i: TrunkIcon): TrunkRoute | null => {
    if (p.bottom === undefined || Math.abs(p.left - minLeft) > 1) return null;
    const y = Math.round(i.y);
    const from = Math.min(p.top, y), to = Math.max(p.bottom, y);
    const blocked = pairs.some(({ p: o }) => o.id !== p.id && Math.abs(o.left - p.left) <= 1 && o.bottom !== undefined && o.top < to && o.bottom > from);
    if (blocked) return null;
    const x = Math.round(p.left);
    return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + y + ' H' + x + ' M' + x + ' ' + Math.round(from) + ' V' + Math.round(to), end: { x, y } };
  };
  if (stacked) {
    const routes = pairs.map(({ p, i }, k) => {
      const s = straight(p, i);
      if (s) return s;
      const y = Math.round(p.top + entry);
      return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + Math.round(i.y) + ' H' + (spineX - k * off) + ' V' + y + ' H' + Math.round(p.left) + edge(p), end: { x: Math.round(p.left), y } };
    });
    return { routes, spineX, laneY: null };
  }
  const laneY = Math.round(Math.min(...pairs.map(({ p }) => p.top)) - above);
  const routes = pairs.map(({ p, i }, k) => {
    const s = straight(p, i);
    if (s) return s;
    // a known pane is entered at its top-left corner and the line runs on down its edge; otherwise a stub into its top
    if (p.bottom !== undefined) {
      const x = Math.round(p.left);
      return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + Math.round(i.y) + ' H' + (spineX - k * off) + ' V' + (laneY - k * off) + ' H' + x + ' V' + Math.round(p.bottom), end: { x, y: Math.round(p.top) } };
    }
    const sx = Math.round(p.left + entry);
    return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + Math.round(i.y) + ' H' + (spineX - k * off) + ' V' + (laneY - k * off) + ' H' + sx + ' V' + Math.round(p.top), end: { x: sx, y: Math.round(p.top) } };
  });
  return { routes, spineX, laneY };
}

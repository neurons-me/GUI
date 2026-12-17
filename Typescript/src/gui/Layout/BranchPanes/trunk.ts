// trunk.ts — the connector between the rail and the open branches as ONE shared line (a spine / central highway), not
// one line per branch: every open rail icon joins the spine just right of the rail; the spine runs to a lane above the
// panes (side by side) or down the left of them (stacked); only short stubs leave it for each pane. Routes of
// different branches share their segments exactly (same spine x, same lane y), so they merge into one drawn line.
// The shortest way first: a pane in the column next to the rail whose height the icon is level with is entered straight
// across (icon → pane edge, one segment); only the others climb to the lane (or run down the spine).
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
}

export function trunkRoutes(icons: readonly TrunkIcon[], panes: readonly TrunkPane[], stacked: boolean, o: TrunkOptions = {}): { routes: TrunkRoute[]; spineX: number; laneY: number | null } {
  const gap = o.spineGap ?? 8, above = o.laneAbove ?? 8, entry = o.entry ?? 14;
  const pairs = panes.map((p) => ({ p, i: icons.find((x) => x.id === p.id) })).filter((x): x is { p: TrunkPane; i: TrunkIcon } => Boolean(x.i));
  if (!pairs.length) return { routes: [], spineX: 0, laneY: null };
  // one spine for all: just right of the rightmost icon edge, and never inside the panes
  const minLeft = Math.min(...pairs.map(({ p }) => p.left));
  const spineX = Math.round(Math.min(Math.max(...pairs.map(({ i }) => i.x)) + gap, minLeft - 4));
  const straight = (p: TrunkPane, i: TrunkIcon): TrunkRoute | null => {
    if (p.bottom === undefined || Math.abs(p.left - minLeft) > 1) return null;
    if (i.y < p.top + entry || i.y > p.bottom - entry) return null;
    const y = Math.round(i.y);
    return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + y + ' H' + Math.round(p.left), end: { x: Math.round(p.left), y } };
  };
  if (stacked) {
    const routes = pairs.map(({ p, i }) => {
      const s = straight(p, i);
      if (s) return s;
      const y = Math.round(p.top + entry);
      return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + Math.round(i.y) + ' H' + spineX + ' V' + y + ' H' + Math.round(p.left), end: { x: Math.round(p.left), y } };
    });
    return { routes, spineX, laneY: null };
  }
  const laneY = Math.round(Math.min(...pairs.map(({ p }) => p.top)) - above);
  const routes = pairs.map(({ p, i }) => {
    const s = straight(p, i);
    if (s) return s;
    const sx = Math.round(p.left + entry);
    return { id: p.id, d: 'M' + Math.round(i.x) + ' ' + Math.round(i.y) + ' H' + spineX + ' V' + laneY + ' H' + sx + ' V' + Math.round(p.top), end: { x: sx, y: Math.round(p.top) } };
  });
  return { routes, spineX, laneY };
}

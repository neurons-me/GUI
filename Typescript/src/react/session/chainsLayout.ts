// chainsLayout.ts — the chains view's git-graph layout (GRO-46). Pure: positions only, no React.
//
// Rows are the model's nodes in depth-first order (a folded node hides its descendants), indented by depth. Each
// thread (claims that share a key, chainsModel.ts) gets a vertical LANE in the left gutter running from its first
// visible claim row to its last, with a stop at each of them; lanes are reused once a thread has ended (interval
// colouring, greedy by first row), so the gutter is as narrow as the most threads open at once. A thread with fewer
// than two visible claims draws no lane (its claim keeps its key mark on the row).
import type { ChainNode, ChainsModel } from '../../core/session/chainsModel';

export const ROW_H = 26;
export const LANE_W = 12;
export const INDENT_W = 14;
export const GUTTER_PAD = 8;

export type LayoutRow = { nodeId: string; index: number; y: number; x: number; depth: number; hasChildren: boolean; collapsed: boolean };
export type LayoutLane = { threadId: string; color: number; lane: number; x: number; fromY: number; toY: number; stops: { nodeId: string; y: number }[] };
export type ChainsLayout = { rows: LayoutRow[]; lanes: LayoutLane[]; gutter: number; height: number; rowOf: Record<string, number> };

/** The nodes drawn: every node whose ancestors are all unfolded. */
export function visibleNodes(model: Pick<ChainsModel, 'nodes' | 'byId'>, collapsed: ReadonlySet<string> = new Set()): ChainNode[] {
  const hidden = (n: ChainNode): boolean => {
    let p = n.parentId;
    while (p) {
      if (collapsed.has(p)) return true;
      p = model.byId[p]?.parentId ?? null;
    }
    return false;
  };
  return model.nodes.filter((n) => !hidden(n));
}

export function layoutChains(model: Pick<ChainsModel, 'nodes' | 'byId' | 'threads'>, collapsed: ReadonlySet<string> = new Set()): ChainsLayout {
  const shown = visibleNodes(model, collapsed);
  const rowOf: Record<string, number> = {};
  shown.forEach((n, i) => { rowOf[n.id] = i; });

  const spans = model.threads
    .map((t) => ({ t, at: t.nodeIds.filter((id) => rowOf[id] !== undefined).map((id) => rowOf[id]).sort((a, b) => a - b) }))
    .filter((s) => s.at.length >= 2)
    .sort((a, b) => a.at[0] - b.at[0] || a.at[a.at.length - 1] - b.at[b.at.length - 1]);

  const laneEnds: number[] = [];
  const assigned = spans.map((s) => {
    const first = s.at[0], last = s.at[s.at.length - 1];
    let lane = laneEnds.findIndex((end) => end < first);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(last); } else laneEnds[lane] = last;
    return { ...s, lane };
  });

  const lanesUsed = laneEnds.length;
  const gutter = GUTTER_PAD * 2 + Math.max(1, lanesUsed) * LANE_W;
  const yOf = (i: number) => i * ROW_H + ROW_H / 2;
  const rows: LayoutRow[] = shown.map((n, i) => ({
    nodeId: n.id, index: i, y: yOf(i), x: gutter + n.depth * INDENT_W, depth: n.depth,
    hasChildren: n.childIds.length > 0, collapsed: collapsed.has(n.id),
  }));
  const lanes: LayoutLane[] = assigned.map((s) => ({
    threadId: s.t.id, color: s.t.color, lane: s.lane, x: GUTTER_PAD + s.lane * LANE_W + LANE_W / 2,
    fromY: yOf(s.at[0]), toY: yOf(s.at[s.at.length - 1]),
    stops: s.at.map((i) => ({ nodeId: shown[i].id, y: yOf(i) })),
  }));
  return { rows, lanes, gutter, height: Math.max(ROW_H, shown.length * ROW_H), rowOf };
}

// qrShell.ts — the closed tree model of the namespace's shell (Address-Design.md §13), as one pure state machine.
//
// Four parts, one tree:
//   1. the QR is the ROOT: every level climbs (sums up) into it, and it carries the final .me expression;
//   2. GUI.Address (me://) is the PATH, root -> selected leaf; the last part's ▾ is the level beside the leaf;
//   3. the railview is ← (the parent, climbing until the QR) + the SIBLINGS of the current level;
//   4. the User Focus Screen Area (the centre) is the LEAF, drawn at one stable focus position, unfolding its children
//      downward -- the tree moves around that position, never the other way round.
//
// This file holds the state of the QR's shell (its stage, the open .GUI node, the full .me card, the search), the ONE
// reducer every surface dispatches to (the QR, ←, ⤢, Settings, Escape, ⌘K, a route change, the card), the tree
// derivation of an address (parent / siblings' level / leaf) and the geometry of the focus area for any of the 4 corners.
// Pure: no React, no window.
import type { MarkCorner } from '@/gui/Layout/Position/placeMarks';

/** collapsed: the docked QR alone · railview: ← + siblings + GUI.Address unfolded beside it · expanded: the full bars. */
export type QrShellStage = 'collapsed' | 'railview' | 'expanded';

export type QrShellState = {
  stage: QrShellStage;
  /** The open node of the .GUI level (null: the QR's root level). */
  node: string | null;
  /** The full QR.me card (the "‹.me›" action). */
  card: boolean;
  /** The search palette (🔍, ⌘K). */
  search: boolean;
};

/** Which shell the reducer serves: signed in on the namespace's own page (entriesInRail) or the bare landing. */
export type QrShellContext = { entriesInRail: boolean; bareLanding: boolean };

export type QrShellEvent =
  | { type: 'pressQr' }
  | { type: 'expand' }
  | { type: 'collapse' }
  | { type: 'toRailview' }
  | { type: 'openSettings'; node: string }
  | { type: 'climb' }
  | { type: 'navigate'; node: string | null }
  | { type: 'escape'; inMenu?: boolean }
  | { type: 'routeChange'; landing: boolean }
  | { type: 'openCard' }
  | { type: 'closeCard' }
  | { type: 'openSearch' }
  | { type: 'closeSearch' }
  | { type: 'sessionStart'; stage?: QrShellStage | null }
  | { type: 'sessionReset' };

export const QR_SHELL_INITIAL: QrShellState = { stage: 'collapsed', node: null, card: false, search: false };

const same = (a: QrShellState, b: QrShellState) => a.stage === b.stage && a.node === b.node && a.card === b.card && a.search === b.search;
const keep = (prev: QrShellState, next: QrShellState) => (same(prev, next) ? prev : next);

/** One level up the tree: out of a .GUI node back to the QR's root level (its railview signed in, the centred QR.me bare). */
function climbed(s: QrShellState, ctx: QrShellContext): QrShellState {
  return { ...s, node: null, stage: ctx.entriesInRail ? 'railview' : 'collapsed' };
}

/** The ONE transition table of the QR's shell. Returns the same object when nothing changes. */
export function qrShellNext(s: QrShellState, event: QrShellEvent, ctx: QrShellContext): QrShellState {
  switch (event.type) {
    case 'pressQr': {
      if (ctx.entriesInRail) {
        // the QR folds what is open over it, nearest first: the card, a .GUI node, the expanded bars; else it toggles railview
        if (s.card) return keep(s, { ...s, card: false });
        if (s.node) return climbed(s, ctx);
        if (s.stage === 'expanded') return { ...s, stage: 'collapsed' };
        return { ...s, stage: s.stage === 'railview' ? 'collapsed' : 'railview' };
      }
      if (ctx.bareLanding && s.node) return climbed(s, ctx);
      return { ...s, card: !s.card };
    }
    case 'expand':
      return ctx.entriesInRail ? keep(s, { ...s, stage: 'expanded', node: null }) : s;
    // the expanded bar's < chevron: back to the open tree as railview (not folded, not the bar narrowed to its icon rail)
    case 'toRailview':
      return ctx.entriesInRail && s.stage === 'expanded' ? keep(s, { ...s, stage: 'railview' }) : s;
    case 'collapse':
      return keep(s, { ...s, stage: 'collapsed' });
    // The tree stage is STICKY: once the person opens the tree (railview or expanded) nothing but the QR's own press (or
    // the session ending) closes it -- a place followed, a route change, a climb, the search and the card leave it as it is.
    case 'openSettings':
    case 'navigate': {
      // a .GUI node: the tree's Settings level. The expanded bars give way to it (they are under the unfolded view), the
      // tree stays open as railview; a collapsed QR stays collapsed (its .GUI capsule is the tree)
      if (event.node) return keep(s, { ...s, node: event.node, card: false, stage: s.stage === 'expanded' ? 'railview' : s.stage });
      // a place outside the .GUI level: leave Settings, the tree stays open (a level opened from collapsed is a tree too)
      return keep(s, { ...s, node: null, stage: s.node && ctx.entriesInRail && s.stage === 'collapsed' ? 'railview' : s.stage });
    }
    case 'climb':
      return s.node ? climbed(s, ctx) : s;
    case 'escape': {
      // Escape inside GUI.Address's ▾ closes that menu only, never the level under it
      if (event.inMenu) return s;
      // nearest first: search -> card -> a .GUI node (climbs to the root level, the tree stays open) -> at the root level
      // the tree folds into the QR (the second Escape of a climb from Settings)
      if (s.search) return { ...s, search: false };
      if (s.card) return { ...s, card: false };
      if (s.node) return climbed(s, ctx);
      if (s.stage === 'railview') return { ...s, stage: 'collapsed' };
      return s;
    }
    case 'routeChange':
      return keep(s, { ...s, card: event.landing ? false : s.card });
    case 'openCard':
      return keep(s, { ...s, card: true });
    case 'closeCard':
      return keep(s, { ...s, card: false });
    case 'openSearch':
      return keep(s, { ...s, search: true });
    case 'closeSearch':
      return keep(s, { ...s, search: false });
    // Signed in on the namespace's own page: the tree opens (railview, its entries displayed) unless the identity's own
    // saved .GUI state says collapsed. expanded is never restored (an excursion): it opens as railview.
    case 'sessionStart':
      return ctx.entriesInRail ? keep(s, { ...s, stage: event.stage === 'collapsed' ? 'collapsed' : 'railview' }) : s;
    case 'sessionReset':
      return keep(s, { ...s, stage: 'collapsed' });
    default:
      return s;
  }
}

/** What the shell's surfaces read off the state. */
export function qrShellView(s: QrShellState, ctx: QrShellContext) {
  return {
    /** data-shell-stage (only the signed-in shell has stages) */
    shellStage: ctx.entriesInRail ? s.stage : undefined,
    railOpen: s.stage === 'railview',
    expanded: s.stage === 'expanded',
    /** data-qr-tree-level */
    treeLevel: s.node ? ('gui' as const) : ('root' as const),
    /** a .GUI node is unfolded into the focus area */
    unfolded: (ctx.bareLanding || ctx.entriesInRail) && s.node !== null,
  };
}

// ── the tree of an address ─────────────────────────────────────────────────────────────────────────────────────────

export type QrTreePosition = {
  /** the path's parts, root excluded ('/.gui/themes' -> ['.gui', 'themes']) */
  path: string[];
  /** the selected leaf: the last part, or null at the root (the QR) */
  leaf: string | null;
  /** where ← climbs: the parent path, or null when the parent is the root (the QR itself) */
  parent: string | null;
  /** depth of the leaf (0: the root) */
  depth: number;
};

/** The tree position an address stands at: root (the QR) -> ... -> leaf (the focus area). */
export function qrTreePosition(pathname: string): QrTreePosition {
  const path = String(pathname || '').split('/').filter(Boolean);
  const leaf = path.length ? path[path.length - 1] : null;
  const parent = path.length > 1 ? '/' + path.slice(0, -1).join('/') : null;
  return { path, leaf, parent, depth: path.length };
}

/** The data-gui-node-id of the focus node for a leaf ('themes' -> GUI.window.layout.focus.themes). */
export function focusNodeId(pathname: string): string {
  const { leaf } = qrTreePosition(pathname);
  return 'GUI.window.layout.focus.' + (leaf ? leaf.replace(/^\./, '') : 'me');
}

// ── the User Focus Screen Area ─────────────────────────────────────────────────────────────────────────────────────

export type FocusInsets = { top: number; right: number; bottom: number; left: number };
export type FocusArea = FocusInsets & {
  /** the stable focus position: the column's centre x and the leaf's top y */
  centerX: number;
  focusTop: number;
  width: number;
  height: number;
  /** true when both axes are symmetric (the focus position does not move when the QR hops corners) */
  symmetric: boolean;
};

/** Room the anchored tree takes from its corner: the QR's column (the QR + the capsule along it) and its row (GUI.Address). */
export const FOCUS_CLEAR = 76;
/** The margin of the far sides on a narrow screen (where mirroring the QR's room would leave too little). */
export const FOCUS_EDGE = 12;
/** Below this width the area keeps only the QR's own side clear (a phone has no room to mirror it). */
export const FOCUS_SYMMETRIC_MIN_WIDTH = 720;
/** Below this height the area keeps only the QR's own edge clear. */
export const FOCUS_SYMMETRIC_MIN_HEIGHT = 480;

/**
 * The free screen area the selected node is centred in, clear of the QR + railview + GUI.Address at any corner. On a
 * roomy viewport the clearance is mirrored on the opposite sides, so the focus position (centre x, top y) is the SAME in
 * all 4 corners: hopping the QR moves the tree around the leaf, never the leaf. A narrow/short viewport keeps only the
 * QR's own side/edge clear (still never overlapping it).
 */
export function computeFocusArea(
  corner: MarkCorner,
  viewport: { width: number; height: number },
  options: { clear?: number; edge?: number } = {},
): FocusArea {
  const clear = options.clear ?? FOCUS_CLEAR;
  const edge = options.edge ?? FOCUS_EDGE;
  const top = corner.startsWith('top');
  const left = corner.endsWith('left');
  const symX = viewport.width >= FOCUS_SYMMETRIC_MIN_WIDTH;
  const symY = viewport.height >= FOCUS_SYMMETRIC_MIN_HEIGHT;
  const insets: FocusInsets = {
    top: top || symY ? clear : edge,
    bottom: !top || symY ? clear : edge,
    left: left || symX ? clear : edge,
    right: !left || symX ? clear : edge,
  };
  const width = Math.max(0, viewport.width - insets.left - insets.right);
  const height = Math.max(0, viewport.height - insets.top - insets.bottom);
  return { ...insets, width, height, centerX: insets.left + width / 2, focusTop: insets.top, symmetric: symX && symY };
}

/** The same insets as CSS (with the device's safe areas), for the focus stage's box. */
export function focusAreaPadding(area: FocusInsets): { pt: string; pr: string; pb: string; pl: string } {
  const side = (px: number, env: string) => 'max(' + px + 'px, calc(env(safe-area-inset-' + env + ') + ' + px + 'px))';
  return { pt: side(area.top, 'top'), pr: side(area.right, 'right'), pb: side(area.bottom, 'bottom'), pl: side(area.left, 'left') };
}

/**
 * The focus area as a responsive style (no JS viewport): the QR's own side/edge always cleared, the opposite ones mirrored
 * from FOCUS_SYMMETRIC_MIN_WIDTH / _HEIGHT up -- the same two cases computeFocusArea returns, chosen by media queries so
 * a resize never re-renders the shell.
 */
export function focusAreaSx(corner: MarkCorner): Record<string, unknown> {
  const narrow = focusAreaPadding(computeFocusArea(corner, { width: 0, height: 0 }));
  const wide = focusAreaPadding(computeFocusArea(corner, { width: FOCUS_SYMMETRIC_MIN_WIDTH, height: FOCUS_SYMMETRIC_MIN_HEIGHT }));
  return {
    ...narrow,
    ['@media (min-width: ' + FOCUS_SYMMETRIC_MIN_WIDTH + 'px)']: { pl: wide.pl, pr: wide.pr },
    ['@media (min-height: ' + FOCUS_SYMMETRIC_MIN_HEIGHT + 'px)']: { pt: wide.pt, pb: wide.pb },
  };
}

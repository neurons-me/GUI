// branchPath.ts — the one pure model of the branch pattern: which rail branches are open and how far each was walked,
// and how a walk moves through a branch's tree of nodes. No React, no window.
//
//   #keys.facebook          the address shows ONE .me path: the focused branch's (one dot is one step)
//
// Which branches are open side by side is VIEW STATE (kept on this device by useBranchFragment), not part of the
// address: the fragment never joins branches. A comma in an old link (#keys.facebook,wallet.accounts) still READS — it
// opens those branches, focuses the first, and the address is rewritten to that one path (LEGACY_BRANCH_SEPARATOR).
// No operator is added here: a shareable "both at once" would be the NRP's own + (union), not a new one. The older
// slash form (#keys/facebook) and a page's own old links (through `legacy`) read too.
//
// A branch is a tree of nodes, each one of:
//   branch  navigable, has children of its own         (wallet.accounts)
//   leaf    navigable, ends the walk with its content   (keys.facebook)
//   row     data inside a level, not a place            (a movement of wallet.accounts.main)

//
// A branch's open tree is a SET of walks: any node opens and closes on its own, at any depth (opening one never closes
// another). `path` is the walk the address shows (the one acted on last); `walks` are all the open ones (no walk is a
// prefix of another: a deeper walk already opens its ancestors). An OpenBranch without `walks` has just its path open.
export type OpenBranch = { id: string; path: string[]; walks?: string[][] };
export type NodeKind = 'branch' | 'leaf' | 'row';
export interface LevelNodeBase { id: string; kind: NodeKind; group?: string }

/** Between open branches in OLD links only (read, never written). */
export const LEGACY_BRANCH_SEPARATOR = ',';
/** Between the steps of one branch. */
export const STEP_SEPARATOR = '.';

export interface ParseOptions {
  /** The branches this page can draw, in the rail's order. */
  known: readonly string[];
  /** What opens when the fragment names none. */
  fallback: readonly OpenBranch[];
  /** An old fragment that is not a branch (`#twitch`): which branch and path it means, or null. */
  legacy?: (segments: string[]) => OpenBranch | null;
  /** Per branch: what its path may hold (drops steps older pages used for actions). */
  normalize?: Readonly<Record<string, (path: readonly string[]) => string[]>>;
}

const order = (known: readonly string[]) => (a: OpenBranch, b: OpenBranch) => known.indexOf(a.id) - known.indexOf(b.id);
/** A step that itself holds a dot (or a separator) is escaped, so the path stays one .me path. */
const encodeStep = (s: string) => encodeURIComponent(s).replace(/\./g, '%2E');
const decodeStep = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** One branch's .me path: { id: 'keys', path: ['facebook'] } → keys.facebook */
export function branchExpression(b: { id: string; path: readonly string[] }): string {
  return [b.id, ...b.path].map(encodeStep).join(STEP_SEPARATOR);
}

/** The branches a fragment names, in the order it names them (an old comma link may name several; the first is the focus). */
export function parseBranches(hash: string, { known, fallback, legacy, normalize }: ParseOptions): OpenBranch[] {
  const raw = String(hash || '').replace(/^#/, '');
  const out: OpenBranch[] = [];
  for (const part of raw.split(LEGACY_BRANCH_SEPARATOR)) {
    // the older slash form splits on '/', the .me form on '.'; steps are decoded after the split
    const segs = part.split(part.includes('/') ? '/' : STEP_SEPARATOR).map((s) => decodeStep(s.trim())).filter(Boolean);
    if (!segs.length) continue;
    const b = known.includes(segs[0]) ? { id: segs[0], path: segs.slice(1) } : legacy?.(segs) ?? null;
    if (b && known.includes(b.id) && !out.some((o) => o.id === b.id)) out.push(b);
  }
  return (out.length ? out : fallback)
    .map((b) => ({ id: b.id, path: normalize?.[b.id] ? normalize[b.id](b.path) : [...b.path] }));
}

/** The open branches (view state) and which one the address shows. */
export interface ViewState { open: OpenBranch[]; focus: string | null }

/** The fragment: the focused branch's one .me path (nothing when nothing is open). */
export function focusHash(view: ViewState): string {
  const b = view.open.find((o) => o.id === view.focus) ?? view.open[0];
  return b ? '#' + branchExpression(b) : '';
}

/** What a fragment says about the view: its branches are open at their paths and the first is focused. A fragment that
 *  names none leaves the view as it is. (An old comma link names several: all open, the first focused.) */
export function applyFragment(view: ViewState, named: readonly OpenBranch[], known: readonly string[]): ViewState {
  if (!named.length) return view;
  // a branch already open keeps its other walks: the fragment only says which one the address shows
  const open = [...view.open.filter((o) => !named.some((n) => n.id === o.id)), ...named.map((n) => {
    const was = view.open.find((o) => o.id === n.id);
    return was?.walks ? { id: n.id, path: [...n.path], walks: normalizeWalks([...was.walks, n.path]) } : { id: n.id, path: [...n.path] };
  })].sort(order(known));
  return { open, focus: named[0].id };
}

/** Keep `focus` pointing at an open branch (the first one when it was closed). */
export const settleFocus = (open: OpenBranch[], focus: string | null): ViewState => ({ open, focus: open.some((o) => o.id === focus) ? focus : open[0]?.id ?? null });

/** A rail icon: opens its branch beside the others, walked back to where it was left; closes an open one (never the last). */
export function toggleBranch(open: readonly OpenBranch[], id: string, known: readonly string[], remembered?: Readonly<Record<string, readonly string[]>>): OpenBranch[] {
  if (open.some((b) => b.id === id)) return open.length > 1 ? open.filter((b) => b.id !== id) : [...open];
  return [...open, { id, path: [...(remembered?.[id] ?? [])] }].sort(order(known));
}

export function closeBranch(open: readonly OpenBranch[], id: string): OpenBranch[] {
  return open.filter((b) => b.id !== id);
}

/** Go deeper (or back up) along the address's walk of one branch; its other open walks and the other branches stay. */
export function setBranchPath(open: readonly OpenBranch[], id: string, path: readonly string[]): OpenBranch[] {
  return open.map((b) => {
    if (b.id !== id) return b;
    const p = path.filter(Boolean);
    if (!b.walks) return { id, path: p };
    const others = walksOf(b).filter((w) => !samePath(w, b.path));
    return { id, path: p, walks: normalizeWalks([...others, p]) };
  });
}

const startsWith = (w: readonly string[], p: readonly string[]) => p.length <= w.length && p.every((s, i) => w[i] === s);
const samePath = (a: readonly string[], b: readonly string[]) => a.length === b.length && startsWith(a, b);

/** The open walks as a set: empty ones dropped, duplicates and walks that are a prefix of another folded in (first order kept). */
export function normalizeWalks(walks: readonly (readonly string[])[]): string[][] {
  const out: string[][] = [];
  for (const w of walks) {
    const c = w.filter(Boolean);
    // already open (equal to, or an ancestor of, a walk kept): nothing new
    if (!c.length || out.some((o) => startsWith(o, c))) continue;
    // deeper than a walk kept: it takes that walk's place (kept walks are never prefixes of each other, so at most one)
    const i = out.findIndex((o) => startsWith(c, o));
    if (i >= 0) out[i] = [...c]; else out.push([...c]);
  }
  return out;
}

/** Every walk open in a branch (just its path for a branch that never opened a second one). */
export function walksOf(b: { path: readonly string[]; walks?: readonly (readonly string[])[] } | undefined): string[][] {
  if (!b) return [];
  return normalizeWalks(b.walks ?? [b.path]);
}

/** Is the node at `node` open (on some walk)? */
export const isOpenNode = (walks: readonly (readonly string[])[], node: readonly string[]) => walks.some((w) => startsWith(w, node));

/**
 * A node clicked: a closed one opens BESIDE what is open (and becomes the address); an open one closes with everything
 * under it, its parent staying open (and becoming the address). Nothing else moves.
 */
export function toggleWalk(walks: readonly (readonly string[])[], node: readonly string[]): { walks: string[][]; path: string[] } {
  const n = node.filter(Boolean);
  if (!n.length) return { walks: normalizeWalks(walks), path: [] };
  if (isOpenNode(walks, n)) {
    const parent = n.slice(0, -1);
    return { walks: normalizeWalks(walks.map((w) => (startsWith(w, n) ? parent : [...w]))), path: parent };
  }
  return { walks: normalizeWalks([...walks, n]), path: [...n] };
}

/** One branch's walk toggled at `node`; the other branches stay as they are. */
export function toggleBranchNode(open: readonly OpenBranch[], id: string, node: readonly string[]): OpenBranch[] {
  return open.map((b) => {
    if (b.id !== id) return b;
    const t = toggleWalk(walksOf(b), node);
    return { id, path: t.path, walks: t.walks };
  });
}

export function pathOf(open: readonly OpenBranch[], id: string): string[] {
  return open.find((b) => b.id === id)?.path ?? [];
}

/** Fold the open branches' walks into what is remembered (a closed branch keeps its last walk). */
export function rememberWalks(remembered: Readonly<Record<string, readonly string[]>>, open: readonly OpenBranch[]): Record<string, string[]> {
  const next: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(remembered)) next[k] = [...v];
  for (const b of open) next[b.id] = [...b.path];
  return next;
}

/** The prefix of `path` that exists: each step is a navigable child of the one before; a leaf ends the walk. */
export function resolveWalk<N extends LevelNodeBase>(path: readonly string[], childrenOf: (at: readonly string[]) => readonly N[]): { walked: string[]; last: N | null } {
  const walked: string[] = [];
  let last: N | null = null;
  for (const id of path) {
    if (last && last.kind !== 'branch') break;
    const n = childrenOf(walked).find((c) => c.id === id && c.kind !== 'row');
    if (!n) break;
    walked.push(id);
    last = n;
  }
  return { walked, last };
}

/** Where "+ Add" creates a child: the walked branch itself, or — when the walk ended on a leaf — that leaf's parent. */
export function addTarget(walked: readonly string[], last: LevelNodeBase | null): string[] {
  return last && last.kind !== 'branch' ? walked.slice(0, -1) : [...walked];
}

/** A level's children in groups, in order of first appearance (a derived view: the group is each node's property). */
export function groupNodes<N extends LevelNodeBase>(nodes: readonly N[]): { group: string | null; nodes: N[] }[] {
  if (!nodes.some((n) => n.group)) return nodes.length ? [{ group: null, nodes: [...nodes] }] : [];
  const out: { group: string | null; nodes: N[] }[] = [];
  for (const n of nodes) {
    const g = n.group ?? null;
    let bucket = out.find((b) => b.group === g);
    if (!bucket) { bucket = { group: g, nodes: [] }; out.push(bucket); }
    bucket.nodes.push(n);
  }
  return out;
}

/** "Travel fund" → "travel-fund"; taken ids get -2, -3, … */
export function childId(label: string, taken: readonly string[]): string {
  const base = String(label ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  if (!taken.includes(base)) return base;
  let i = 2;
  while (taken.includes(base + '-' + i)) i += 1;
  return base + '-' + i;
}

/** What kind of child a branch accepts at a level — declared by each branch's adapter (BranchLevel `accepts`), so "+ Add"
 *  is generic in form and specific in content:
 *    secret   a secret to keep (keys: a key group)
 *    next     the next in a sequence, nothing to type (wallet.ethereum.<network>: the next account)
 *    name     just a name (+ an optional value)       (a network, wallet.accounts.<name>)
 *    address  an address to watch                     (wallet.ethereum.<network>: a watched address) */
export type ChildKind = 'secret' | 'next' | 'name' | 'address';
export const CHILD_KIND_LABEL: Readonly<Record<ChildKind, string>> = { secret: 'a secret', next: 'the next one', name: 'a name', address: 'an address' };

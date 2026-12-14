// namespaceRoutes.ts — GRO-39: the namespace view's ONE declared route table (Address-Design.md, section 11).
//
// Every navigation surface of the namespace's shell reads this table through addressLevels.ts (levelSiblings): the
// parts and ▾ of GUI.Address (up + the active part's level), the docked QR's vertical capsule (railview) and the
// LeftBar (expanded) -- the lateral axis -- so there is no second list anywhere.
//
//   - the identity's own pages (/keychain, /wallet, /profile, /contacts): their own set (group 'identity') at the top
//     level, with the labels and icons the QR's capsule draws;
//   - the .GUI branch (/.gui, a branch without a page of its own that leads to /.gui/position) and its nodes
//     (/.gui/position, /.gui/themes): the Settings level walked from the QR (group 'gui' at the top level);
//   - the rest of the document's pages, as the document declares them; its top-level pages are the site's set
//     (group 'site') so they never mix with the identity's.
// Pure: no React, no window.
import type { DeclaredRoute, LevelSibling } from '@/gui/Layout/Position/addressLevels';
import { activeLevelIndex, levelSiblings } from '@/gui/Layout/Position/addressLevels';

export const GUI_BRANCH = '/.gui';
export type GuiNodeDecl = { id: string; label: string; icon: string };
export type PersonalDecl = { id: string; label: string; to: string; icon: string };

const clean = (p: string) => '/' + String(p || '').replace(/^\/+/, '').replace(/\/+$/, '');
const depth = (p: string) => clean(p).split('/').filter(Boolean).length;

/** The route of a .GUI node (`position` -> `/.gui/position`). */
export const guiNodeRoute = (id: string) => GUI_BRANCH + '/' + id;
/** The .GUI node a path is (`/.gui/themes` -> `themes`), or null. */
export function guiNodeOf(path: string, nodes: readonly GuiNodeDecl[]): string | null {
  const p = clean(path);
  if (p === GUI_BRANCH) return nodes[0]?.id ?? null;
  if (!p.startsWith(GUI_BRANCH + '/')) return null;
  const id = p.slice(GUI_BRANCH.length + 1).split('/')[0];
  return nodes.some((n) => n.id === id) ? id : null;
}

/** The namespace view's table: the document's pages + the identity's pages + the .GUI branch, one list. */
export function namespaceDeclaredRoutes(
  documentRoutes: readonly DeclaredRoute[],
  personal: readonly PersonalDecl[],
  guiNodes: readonly GuiNodeDecl[],
): DeclaredRoute[] {
  const own = new Map(personal.map((e) => [clean(e.to), e] as const));
  const out: DeclaredRoute[] = [];
  const seen = new Set<string>();
  for (const r of documentRoutes) {
    const route = clean(r.route);
    if (route === '/' || seen.has(route) || route === GUI_BRANCH || route.startsWith(GUI_BRANCH + '/')) continue;
    seen.add(route);
    const p = own.get(route);
    out.push(p
      ? { ...r, route, label: p.label, icon: p.icon, group: 'identity' }
      : { ...r, route, ...(depth(route) === 1 ? { group: 'site' } : null) });
  }
  for (const p of personal) {
    const route = clean(p.to);
    if (seen.has(route)) continue;
    seen.add(route);
    out.push({ route, label: p.label, icon: p.icon, group: 'identity' });
  }
  if (guiNodes.length) {
    out.push({ route: GUI_BRANCH, label: '.GUI', icon: 'settings', href: guiNodeRoute(guiNodes[0].id), group: 'gui' });
    for (const n of guiNodes) out.push({ route: guiNodeRoute(n.id), label: n.label, icon: n.icon });
  }
  return out;
}

/**
 * What the docked QR's vertical capsule lists (railview), the lateral axis: the siblings of the active level (exactly
 * the active part's ▾). Signed in, the namespace's own landing (the identity root) lists no pages: Keys, Wallet,
 * Profile and Contacts are its children, drawn in the focus centre. A path with no declared level lists them. `up`: the parent the bare ← climbs to (null at the top level).
 */
export function qrCapsuleLevel(
  routes: readonly DeclaredRoute[],
  pathname: string,
  options: { landing?: boolean } = {},
): { siblings: LevelSibling[]; at: number; up: string | null } {
  const at = options.landing ? -1 : activeLevelIndex(routes, pathname);
  const level = at < 0 ? null : levelSiblings(routes, pathname, at);
  // GRO-42 (tree model, t180u): signed in, the identity's own pages are CHILDREN of the identity root (/.me), not its
  // siblings. At the root the lateral axis lists none of them (they are drawn as child nodes in the focus centre);
  // on one of them the level is ← (back to the root) + its siblings (the identity's pages).
  if (options.landing) return { siblings: [], at: -1, up: null };
  if (level && at === 0 && routes.some((r) => r.group === 'identity' && clean(r.route) === level.find((x) => x.current)?.route)) {
    return { siblings: level, at, up: '/.me' };
  }
  if (!level) {
    const top = routes
      .filter((r) => r.group === 'identity' && depth(r.route) === 1)
      .map((r) => ({ text: r.label || clean(r.route).slice(1), href: r.href ? clean(r.href) : clean(r.route), route: clean(r.route), current: false, ...(r.icon !== undefined ? { icon: r.icon } : {}) }));
    return { siblings: top, at: -1, up: null };
  }
  if (at === 0) return { siblings: level, at, up: null };
  const segs = clean(pathname).split('/').filter(Boolean);
  const parent = '/' + segs.slice(0, at).join('/');
  const branch = routes.find((r) => clean(r.route) === parent && r.href);
  return { siblings: level, at, up: branch ? clean(branch.href!) : parent };
}

/** The identity root's children: Keys, Wallet, Profile, Contacts (group 'identity'), none current. */
export function identityChildren(routes: readonly DeclaredRoute[]): LevelSibling[] {
  return routes
    .filter((r) => r.group === 'identity' && depth(r.route) === 1)
    .map((r) => ({ text: r.label || clean(r.route).slice(1), href: r.href ? clean(r.href) : clean(r.route), route: clean(r.route), current: false, ...(r.icon !== undefined ? { icon: r.icon } : {}) }));
}

/** A child of the leaf, for the children tree beside the focus box (GRO-43): one level deep, its own children only counted (folded). */
export type LeafChild = { text: string; href: string; route: string; folded: number };

/**
 * Where the leaf's content navigates to: its children. The identity root (the namespace's own landing) has Keys, Wallet,
 * Profile and Contacts; any other leaf, the declared routes one level under it. Grandchildren are folded (counted).
 */
export function leafChildren(routes: readonly DeclaredRoute[], pathname: string, options: { landing?: boolean } = {}): LeafChild[] {
  const under = (p: string) => routes.filter((r) => { const c = clean(r.route); return c.startsWith(p === '/' ? '/' : p + '/') && depth(c) === depth(p) + 1; });
  if (options.landing) {
    return identityChildren(routes).map((c) => ({ text: c.text, href: c.href, route: c.route, folded: under(c.route).length }));
  }
  const p = clean(pathname);
  if (p === '/') return [];
  return under(p).map((r) => ({ text: r.label || clean(r.route).split('/').pop() || '', href: r.href ? clean(r.href) : clean(r.route), route: clean(r.route), folded: under(clean(r.route)).length }));
}

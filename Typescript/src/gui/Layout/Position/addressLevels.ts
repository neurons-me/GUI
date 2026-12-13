// What GUI.Address draws, from what is declared: the parts of a route, the pages beside each part (the document's
// routes) and the root's level when the root is the namespace (the person's open links). Pure: no React, no window.
import type { ReactNode } from 'react';
import type { AddressLevel, AddressPart } from './Address';

const clean = (p: string) => `/${String(p || '').replace(/^\/+/, '').replace(/\/+$/, '')}`;
const segsOf = (p: string) => clean(p).split('/').filter(Boolean);

/**
 * A page a site (or the namespace's document) declares. ONE table per site feeds every navigation surface of .GUI's
 * three axes (Address-Design.md, section 11): the parts and ▾ of GUI.Address and the LeftBar's entries.
 */
export type DeclaredRoute = {
  route: string;
  label?: string;
  /**
   * Where choosing this entry leads when the route has no page of its own: a branch whose first page is deeper
   * (`/open-source` -> `/open-source/roadmap`). It still sits at the route's own level. Default: the route.
   */
  href?: string;
  /** Other paths that ARE this page (`/business-solutions` is `/business`): resolved before any level is read. */
  also?: readonly string[];
  /** The entry's icon in the LeftBar (an icon name or a node). */
  icon?: string | ReactNode;
  /**
   * A level can hold separate sets that never mix (the namespace's own pages beside a site's pages, the .GUI branch):
   * only routes of the current part's group are listed beside it. Default: one group per level.
   */
  group?: string;
};

/** One sibling of a level, as both GUI.Address's ▾ and the LeftBar draw it. */
export type LevelSibling = { text: string; href: string; route: string; current: boolean; icon?: string | ReactNode };

/** The declared path a pathname IS: aliases (`also`) resolved to their route, trailing slash dropped. */
export function resolveRoutePath(routes: readonly DeclaredRoute[], pathname: string): string {
  const p = clean(pathname);
  for (const r of routes) {
    for (const a of r.also ?? []) {
      const alias = clean(a);
      if (alias !== '/' && (p === alias || p.startsWith(`${alias}/`))) return clean(clean(r.route) + p.slice(alias.length));
    }
  }
  return p;
}

/**
 * The parts under the root for a route: `/GUI/themes` -> GUI (a link to /GUI), themes (this page). A fragment (`#twitch`)
 * is a place inside the page, its own part after a "#": the page before it becomes a link to the page itself (its top).
 * The query (`?…`) is parameters, not a place: it is not drawn (it stays in the full position, the address's title).
 * With `routes`, aliases are resolved first and a part whose route has no page of its own links to its `href`.
 */
export function routeParts(pathname: string, hash = '', routes?: readonly DeclaredRoute[]): AddressPart[] {
  const segs = segsOf(routes ? resolveRoutePath(routes, pathname) : pathname);
  const landing = (href: string) => {
    const r = routes?.find((x) => x.href && clean(x.route) === href);
    return r ? clean(r.href!) : href;
  };
  const fragment = decodeURIComponent(String(hash || '').replace(/^#/, ''));
  const parts: AddressPart[] = segs.map((s, i) => {
    const href = landing(`/${segs.slice(0, i + 1).join('/')}`);
    const isPage = i === segs.length - 1;
    return isPage && !fragment ? { text: decodeURIComponent(s) } : { text: decodeURIComponent(s), href };
  });
  if (fragment) parts.push({ text: fragment, fragment: true });
  return parts;
}

/**
 * The siblings of the part at `index` (default: the last part, this page): the declared routes one level under that
 * part's parent, the part itself marked `current`. Null when the part is not declared. A level of one is returned (the
 * page alone): the LeftBar still shows the page, the Address draws no ▾ (nothing to choose). Parent and children never
 * appear: only routes with exactly the part's depth and the part's parent.
 */
export function levelSiblings(routes: readonly DeclaredRoute[], pathname: string, index?: number): LevelSibling[] | null {
  const segs = segsOf(resolveRoutePath(routes, pathname));
  const at = index ?? segs.length - 1;
  if (at < 0 || at >= segs.length) return null;
  const parent = segs.slice(0, at);
  const here = `/${segs.slice(0, at + 1).join('/')}`;
  const seen = new Set<string>();
  const items: LevelSibling[] = [];
  const group = routes.find((r) => clean(r.route) === here)?.group;
  for (const r of routes) {
    const route = clean(r.route);
    const rs = route.split('/').filter(Boolean);
    if (rs.length !== parent.length + 1 || parent.some((s, i) => rs[i] !== s) || seen.has(route) || r.group !== group) continue;
    seen.add(route);
    items.push({
      text: r.label || rs[rs.length - 1],
      href: r.href ? clean(r.href) : route,
      route,
      current: route === here,
      ...(r.icon !== undefined ? { icon: r.icon } : {}),
    });
  }
  return items.some((x) => x.current) ? items : null;
}

/**
 * The pages beside the part at `index` of `pathname`: what that part's ▾ lists (levelSiblings, the same source as the
 * LeftBar). Only when the part itself is declared and has something beside it; otherwise null (no ▾).
 */
export function routeLevel(routes: readonly DeclaredRoute[], pathname: string, index: number): AddressLevel | null {
  const s = levelSiblings(routes, pathname, index);
  return s && s.length > 1 ? s.map(({ text, href, current }) => ({ text, href, current })) : null;
}

/** The active level: the deepest part of the path that is declared (normally the last one, this page). -1: none. */
export function activeLevelIndex(routes: readonly DeclaredRoute[], pathname: string): number {
  const n = segsOf(resolveRoutePath(routes, pathname)).length;
  for (let i = n - 1; i >= 0; i--) if (levelSiblings(routes, pathname, i)) return i;
  return -1;
}

/** A LeftBar link entry (LeftBar.types' `{ type: 'link' }`). */
export type RouteLeftBarElement = {
  type: 'link';
  props: { id: string; label: string; to?: string; icon?: string | ReactNode; active: boolean; onClick?: () => void; 'data-gui-node-id'?: string };
};

/**
 * The LeftBar's entries: the siblings of the active level, exactly the set the active part's Address ▾ lists
 * (levelSiblings at activeLevelIndex). Up is the Address, down is the Content: neither appears here. At the root (or an
 * undeclared path) there is no level: no entries. `onNavigate`: an onClick instead of `to` (an app without a router).
 */
export function routeLeftBarElements(
  routes: readonly DeclaredRoute[],
  pathname: string,
  options: { onNavigate?: (href: string) => void; nodeIdPrefix?: string } = {},
): RouteLeftBarElement[] {
  const at = activeLevelIndex(routes, pathname);
  const level = at < 0 ? null : levelSiblings(routes, pathname, at);
  return (level ?? []).map((e) => ({
    type: 'link' as const,
    props: {
      id: e.route,
      label: e.text,
      ...(options.onNavigate ? { onClick: () => options.onNavigate!(e.href) } : { to: e.href }),
      ...(e.icon !== undefined ? { icon: e.icon } : {}),
      active: e.current,
      ...(options.nodeIdPrefix ? { 'data-gui-node-id': `${options.nodeIdPrefix}.${e.route.replace(/^\//, '').replace(/\//g, '.')}` } : {}),
    },
  }));
}

export type LinkLike = { id: string; semanticNamespace: string | null; transportOrigin: string };

/**
 * The root's level when the root is the namespace: the person's open links (one entry per namespace + transport), the
 * selected one marked. Choosing one selects that link (`select`), it navigates nowhere. Fewer than two: no ▾.
 */
export function linksLevel(
  links: readonly LinkLike[],
  selectedId: string | null,
  select: (target: { namespace: string; transport?: string }) => void,
  pageOrigin: string,
): AddressLevel | null {
  const seen = new Set<string>();
  const items = [] as { text: string; current: boolean; title: string; onSelect: () => void }[];
  for (const l of links) {
    const ns = String(l.semanticNamespace || '').trim();
    if (!ns) continue;
    const origin = String(l.transportOrigin || '').replace(/\/+$/, '');
    const key = `${ns}|${origin}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const remote = origin && origin !== pageOrigin.replace(/\/+$/, '');
    items.push({
      text: ns,
      current: l.id === selectedId,
      title: remote ? `${ns} @ ${origin}` : ns,
      onSelect: () => select(remote ? { namespace: ns, transport: origin } : { namespace: ns }),
    });
  }
  return items.length > 1 ? items : null;
}

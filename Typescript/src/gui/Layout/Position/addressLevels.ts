// What GUI.Address draws, from what is declared: the parts of a route, the pages beside each part (the document's
// routes) and the root's level when the root is the namespace (the person's open links). Pure: no React, no window.
import type { AddressLevel, AddressPart } from './Address';

const clean = (p: string) => `/${String(p || '').replace(/^\/+/, '').replace(/\/+$/, '')}`;

/**
 * The parts under the root for a route: `/GUI/themes` -> GUI (a link to /GUI), themes (this page). A fragment (`#twitch`)
 * is a place inside the page, its own part after a "#": the page before it becomes a link to the page itself (its top).
 * The query (`?…`) is parameters, not a place: it is not drawn (it stays in the full position, the address's title).
 */
export function routeParts(pathname: string, hash = ''): AddressPart[] {
  const segs = clean(pathname).split('/').filter(Boolean);
  const fragment = decodeURIComponent(String(hash || '').replace(/^#/, ''));
  const parts: AddressPart[] = segs.map((s, i) => {
    const href = `/${segs.slice(0, i + 1).join('/')}`;
    const isPage = i === segs.length - 1;
    return isPage && !fragment ? { text: decodeURIComponent(s) } : { text: decodeURIComponent(s), href };
  });
  if (fragment) parts.push({ text: fragment, fragment: true });
  return parts;
}

export type DeclaredRoute = { route: string; label?: string };

/**
 * The pages beside the part at `index` of `pathname`: the declared routes one level under that part's parent. Only when
 * the part itself is one of them (a level is declared for it); otherwise null (no ▾).
 */
export function routeLevel(routes: readonly DeclaredRoute[], pathname: string, index: number): AddressLevel | null {
  const segs = clean(pathname).split('/').filter(Boolean);
  if (index < 0 || index >= segs.length) return null;
  const parent = segs.slice(0, index);
  const here = `/${segs.slice(0, index + 1).join('/')}`;
  const seen = new Set<string>();
  const items: { text: string; href: string; current: boolean }[] = [];
  for (const r of routes) {
    const route = clean(r.route);
    const rs = route.split('/').filter(Boolean);
    if (rs.length !== parent.length + 1 || parent.some((s, i) => rs[i] !== s) || seen.has(route)) continue;
    seen.add(route);
    items.push({ text: r.label || rs[rs.length - 1], href: route, current: route === here });
  }
  return items.some((x) => x.current) && items.length > 1 ? items : null;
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

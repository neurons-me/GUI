// Case 2 (a site over the namespace): which navigations are the site's and which open a place of the namespace over
// the page. Pure; Namespace.tsx holds the result (namespacePlace).

/**
 * Case 2: where a navigation goes when the page is a site over the namespace. A route the site declares (or one under
 * it) is the site's: null, the browser follows it. Anything else, the namespace's root `/` included (its landing: the
 * QR and the way in), is a place of the namespace, held over the page: the path as given.
 */
export function namespacePlaceOver(siteRoutes: readonly string[], to: string): string | null {
  const path = (to.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  if (siteRoutes.some((r) => (r === '/' ? path === '/' : path === r || path.startsWith(r + '/')))) return null;
  return to;
}

/**
 * Case 2: the identity's own pages (`/.me`, `/keychain`, `/wallet`…) are never drawn in a site's page -- anything drawn
 * there is readable by the site's scripts. They open in the namespace's own tab, on its own origin
 * (App-Keys-And-Personas.md §9). True when `to` is one of them or under one.
 */
export function isPrivatePlace(privateRoutes: readonly string[], to: string): boolean {
  const path = (to.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  return privateRoutes.some((r) => path === r || path.startsWith(r + '/'));
}

/**
 * The namespace's own tab for a place: its root's own origin, where the page IS the namespace (Case 1). `origin` names
 * it when the app knows it (a port, a dev door); otherwise `https://<root>`. null when there is no root to open.
 */
export function namespaceTabHref(input: { root: string | null | undefined; origin?: string | null; to: string }): string | null {
  const to = input.to.startsWith('/') ? input.to : `/${input.to}`;
  const origin = String(input.origin ?? '').trim().replace(/\/+$/, '');
  if (origin) return `${origin}${to}`;
  const root = String(input.root ?? '').trim().toLowerCase();
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(root)) return null;
  return `https://${root}${to}`;
}

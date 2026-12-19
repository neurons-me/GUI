// Query the GUI's own graph for the top-bar Search.
//
// The index is the document the shell already declares (`flattenGuiDocument`:
// pages and bar links with a route or `to`) plus the two ThemeLauncher tools
// (Inspector, Grid) that live on the selection store rather than as routes.
// Directory handles and recents are passed in by the caller — this module
// does not fetch. this.me is not called: its public search APIs are vector
// search, and `explain` needs a path you already know.
import { flattenGuiDocument, GUI_DOCUMENT, type GuiDocument, type GuiDocumentEntry } from '@/runtime/guiDocument';

export const SEARCH_GRAPH_MAX = 8;

export type SearchGraphKind = 'page' | 'tool' | 'handle' | 'recent' | 'url';

export type SearchGraphItem = {
  id: string;
  label: string;
  path: string;
  kind: SearchGraphKind;
  icon: string;
  route?: string;
  tool?: 'grid' | 'inspector';
  handle?: string;
  recent?: boolean;
  avatarSrc?: string | null;
  avatarFallback?: string;
};

export type SearchGraphHandles = {
  username: string;
  profileImg?: string | null;
};

/**
 * What the search looks in, Instagram-style: `top` (everything, ranked), `users` (the namespace's directory: who has a
 * claim here), `pages` (the GUI's own pages and tools). A query starting with `@` is a users query in any scope.
 */
export type SearchScope = 'top' | 'users' | 'pages';
export const SEARCH_SCOPES: ReadonlyArray<{ id: SearchScope; label: string; icon: string }> = [
  { id: 'top', label: 'Top', icon: 'search' },
  { id: 'users', label: 'Users', icon: 'group' },
  { id: 'pages', label: 'Pages', icon: 'space_dashboard' },
];

/** The scope a query actually searches: `@…` is always users; otherwise the chosen one. */
export function effectiveScope(query: string, scope: SearchScope = 'top'): SearchScope {
  return /^\s*@/.test(query) ? 'users' : scope;
}

/** Users scope: a cap that lists a namespace's directory, not the 8 of the ranked top. */
export const SEARCH_USERS_MAX = 50;

export type SearchGraphSources = {
  /** Which kind of thing to look for (default `top`). */
  scope?: SearchScope;
  /** The page /url has open, if any: a walk starts there. */
  openHref?: string | null;
  recents?: string[];
  handles?: SearchGraphHandles[];
  /** The signed-in identity's own branches (Keys, Wallet, Profile…): places of its tree, listed with the pages. */
  entries?: ReadonlyArray<{ id: string; label: string; to: string; icon?: string }>;
  document?: GuiDocument;
};

const TOOL_ITEMS: SearchGraphItem[] = [
  {
    id: 'GUI.window.layout.bars.left.theme.inspector',
    label: 'Inspector',
    path: 'inspector',
    kind: 'tool',
    icon: 'code',
    tool: 'inspector',
  },
  {
    id: 'GUI.window.layout.bars.left.theme.grid',
    label: 'Grid',
    path: 'grid',
    kind: 'tool',
    icon: 'grid_on',
    tool: 'grid',
  },
];

const ICONS: Record<string, string> = {
  home: 'home',
  landing: 'home',
  users: 'group',
  blockchain: 'hub',
  url: 'link',
  keychain: 'key',
  keys: 'key',
  netget: 'public',
  claim: 'how_to_reg',
  sign: 'draw',
  gui: 'space_dashboard',
  themes: 'palette',
  typography: 'text_fields',
  layout: 'account_tree',
  theme: 'palette',
};

function iconFor(entry: GuiDocumentEntry, dest: string): string {
  if (entry.icon) return entry.icon;
  const leaf = (entry.type || entry.id.split('.').pop() || '').toLowerCase();
  const destLeaf = dest.replace(/\/$/, '').split('/').pop()?.toLowerCase() || '';
  return ICONS[leaf] || ICONS[destLeaf] || 'chevron_right';
}

/** Pages and bar links the document already exposes — not a hand-written catalog. */
export function documentSearchItems(doc: GuiDocument = GUI_DOCUMENT): SearchGraphItem[] {
  const out: SearchGraphItem[] = [];
  const seen = new Set<string>();
  for (const entry of flattenGuiDocument(doc)) {
    const dest = entry.route || entry.to;
    const label = entry.label?.trim();
    if (!dest || !label) continue;
    const key = `${dest.toLowerCase()}::${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: entry.id,
      label,
      path: entry.id,
      kind: 'page',
      icon: iconFor(entry, dest),
      route: dest,
    });
  }
  return out;
}

function handleOf(value: unknown): string {
  return String(value ?? '').trim().replace(/^@+/, '');
}

function recentItems(recents: string[]): SearchGraphItem[] {
  const out: SearchGraphItem[] = [];
  const seen = new Set<string>();
  for (const raw of recents) {
    const handle = handleOf(raw);
    const key = handle.toLowerCase();
    if (!handle || seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `recent:${handle}`,
      label: `@${handle}`,
      path: handle,
      kind: 'recent',
      icon: 'history',
      handle,
      recent: true,
      avatarFallback: handle,
    });
  }
  return out;
}

function handleItems(handles: SearchGraphHandles[], skip: Set<string>): SearchGraphItem[] {
  const out: SearchGraphItem[] = [];
  for (const row of handles) {
    const handle = handleOf(row.username);
    const key = handle.toLowerCase();
    if (!handle || skip.has(key)) continue;
    skip.add(key);
    out.push({
      id: `handle:${handle}`,
      label: `@${handle}`,
      path: handle,
      kind: 'handle',
      icon: 'person',
      handle,
      avatarSrc: row.profileImg,
      avatarFallback: handle,
    });
  }
  return out;
}

// Document ids all live under `GUI.window.layout`, so a raw substring on
// the full path would make "layout" (or "window") match every page. Search
// the label, the route, the handle, and the path after that shared prefix.
function pathHaystack(path: string): string {
  return path.replace(/^GUI\.window\.layout\.(content\.|bars\.)?/i, '');
}

function haystack(item: SearchGraphItem): string {
  return [item.label, pathHaystack(item.path), item.route, item.handle].filter(Boolean).join('\n').toLowerCase();
}

function matches(item: SearchGraphItem, query: string): boolean {
  return haystack(item).includes(query);
}

function score(item: SearchGraphItem, query: string): number {
  const label = item.label.toLowerCase().replace(/^@+/, '');
  const pathLeaf = (item.path.split('.').pop() || '').toLowerCase();
  if (label === query || pathLeaf === query) return 0;
  if (label.startsWith(query) || pathLeaf.startsWith(query)) return 1;
  if (item.handle?.toLowerCase() === query) return 0;
  if (item.handle?.toLowerCase().startsWith(query)) return 1;
  if (item.route?.toLowerCase().includes(query)) return 2;
  return 3;
}

const KIND_ORDER: Record<SearchGraphKind, number> = {
  url: -1,
  recent: 0,
  tool: 1,
  page: 2,
  handle: 3,
};

// kind 'url': the query IS a place or a walk, not a word to look for.
//   https://es.wikipedia.org/wiki/Perro   -> "Open" that exact page in /url (this.url's view, inside cleaker)
//   links[path == "/wiki/Alemania"]...      -> "Walk" it from the page /url has open (only when one is open)
// Only the shape is checked here; place() and the walk grammar (this.url) decide the rest, and say no there.
export const URL_ROUTE = '/url';

export function isPlaceQuery(query: string): boolean {
  const q = query.trim();
  if (!/^https?:\/\/\S+$/i.test(q)) return false;
  try { return Boolean(new URL(q).host); } catch { return false; }
}

export function isWalkQuery(query: string): boolean {
  return /^links(\[|\.|$)/.test(query.trim());
}

/** The url-kind results for a query: Open for a place, Walk for an expression (from `openHref`, the page /url shows). */
export function urlQueryItems(query: string, openHref?: string | null): SearchGraphItem[] {
  const q = query.trim();
  if (isPlaceQuery(q)) {
    const href = new URL(q).href;
    return [{ id: `url:open:${href}`, label: `Open ${href}`, path: href, kind: 'url', icon: 'link', route: `${URL_ROUTE}?open=${encodeURIComponent(href)}` }];
  }
  if (isWalkQuery(q) && openHref) {
    return [{
      id: `url:walk:${q}`, label: `Walk ${q}`, path: q, kind: 'url', icon: 'route',
      route: `${URL_ROUTE}?open=${encodeURIComponent(openHref)}&walk=${encodeURIComponent(q)}`,
    }];
  }
  return [];
}

/**
 * Substring, case-insensitive match over path and label (and route / handle).
 * Empty query returns only recents. Capped, recents first, no duplicates.
 */
export function querySearchGraph(
  query: string,
  sources: SearchGraphSources = {},
  max = SEARCH_GRAPH_MAX,
): SearchGraphItem[] {
  const recents = recentItems(sources.recents ?? []);
  const scope = effectiveScope(query, sources.scope);
  if (scope === 'users') return userItems(query, recents, sources.handles ?? [], max);
  const q = query.trim().toLowerCase();
  const mine = entryItems(sources.entries ?? []);
  // a branch of mine and the document's page for the same route are one place: the branch is kept
  const mineRoutes = new Set(mine.map((item) => item.route));
  const docs = documentSearchItems(sources.document).filter((item) => !mineRoutes.has(item.route));
  if (scope === 'pages') {
    const pages = [...mine, ...TOOL_ITEMS, ...docs];
    return (q ? pages.filter((item) => matches(item, q)).sort((a, b) => score(a, q) - score(b, q)) : pages).slice(0, max);
  }
  if (!q) return recents.slice(0, max);
  const direct = urlQueryItems(query, sources.openHref);
  if (direct.length || isPlaceQuery(query) || isWalkQuery(query)) return direct; // a place or a walk is not a word to match

  const skipHandles = new Set(
    recents
      .filter((item) => matches(item, q))
      .map((item) => (item.handle || '').toLowerCase())
      .filter(Boolean),
  );
  const hits = [
    ...recents,
    ...mine,
    ...TOOL_ITEMS,
    ...docs,
    ...handleItems(sources.handles ?? [], skipHandles),
  ].filter((item) => matches(item, q));

  const seen = new Set<string>();
  const ranked = hits
    .map((item, index) => ({ item, index, score: score(item, q), kind: KIND_ORDER[item.kind] }))
    .sort((a, b) => a.score - b.score || a.kind - b.kind || a.index - b.index)
    .map((row) => row.item)
    .filter((item) => {
      const key = item.handle ? `h:${item.handle.toLowerCase()}` : item.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return ranked.slice(0, max);
}

/**
 * The users scope: the namespace's directory (who has a claim here), recents first. With nothing typed (or only `@`)
 * it is the whole directory in its own order; typed, a case-insensitive match on the handle, starts-with first.
 */
function userItems(query: string, recents: SearchGraphItem[], handles: SearchGraphHandles[], max: number): SearchGraphItem[] {
  const q = query.trim().replace(/^@+/, '').toLowerCase();
  const directory = handleItems(handles, new Set());
  const known = new Set(directory.map((item) => (item.handle || '').toLowerCase()));
  // a recent is listed here only while it is still in the directory (users, not every handle ever typed)
  const rows = [...recents.filter((item) => known.has((item.handle || '').toLowerCase())), ...directory];
  const seen = new Set<string>();
  const unique = rows.filter((item) => {
    const key = (item.handle || '').toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!q) return unique.slice(0, max);
  return unique
    .map((item, index) => ({ item, index, h: (item.handle || '').toLowerCase() }))
    .filter((row) => row.h.includes(q))
    .sort((a, b) => Number(!a.h.startsWith(q)) - Number(!b.h.startsWith(q)) || a.index - b.index)
    .map((row) => row.item)
    .slice(0, max);
}

function entryItems(entries: NonNullable<SearchGraphSources['entries']>): SearchGraphItem[] {
  return entries.map((e) => ({ id: `entry:${e.id}`, label: e.label, path: e.id, kind: 'page' as const, icon: e.icon || 'chevron_right', route: e.to }));
}

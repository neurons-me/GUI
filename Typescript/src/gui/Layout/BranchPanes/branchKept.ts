// branchKept.ts — a branch page's view as this device keeps it (localStorage, per page), and where a link to one branch
// lands: the page with that branch open beside what was kept. Pure but for the storage; no React.
import { normalizeWalks, parseBranches, settleFocus, viewHash, type OpenBranch, type ParseOptions, type ViewState } from './branchPath';

/** localStorage key prefix (per pathname) of the view state of a branch page. */
export const WALKED_KEY = 'gui.branches:';
export type Stored = { view: ViewState; walks: Record<string, string[]>; collapsed: string[] };

const asPath = (p: unknown): string[] => (Array.isArray(p) ? p.map(String) : []);
const asWalks = (w: unknown): string[][] | undefined => (Array.isArray(w) ? normalizeWalks(w.map(asPath)) : undefined);

export function readStored(key: string, parse: (hash: string) => OpenBranch[]): Stored {
  const empty: Stored = { view: { open: [], focus: null }, walks: {}, collapsed: [] };
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null');
    if (!v || typeof v !== 'object') return empty;
    // the view is kept under `view` (writeStored); older forms kept it at the top, or one fragment string (possibly
    // comma-joined), read as legacy input
    const kv = v.view && typeof v.view === 'object' ? v.view : v;
    const open: OpenBranch[] = Array.isArray(kv.open) ? kv.open.filter((b: any) => b && typeof b.id === 'string').map((b: any) => { const walks = asWalks(b.walks); return walks ? { id: b.id, path: asPath(b.path), walks } : { id: b.id, path: asPath(b.path) }; }) : typeof kv.hash === 'string' ? parse(kv.hash) : [];
    return {
      view: settleFocus(open, typeof kv.focus === 'string' ? kv.focus : null),
      walks: v.walks && typeof v.walks === 'object' ? Object.fromEntries(Object.entries(v.walks).map(([k, p]) => [k, asPath(p)])) : {},
      collapsed: Array.isArray(v.collapsed) ? v.collapsed.map(String) : [],
    };
  } catch { return empty; }
}
export function writeStored(key: string, state: Stored) {
  try { globalThis.localStorage?.setItem(key, JSON.stringify(state)); } catch { /* storage full or blocked: the address still holds the focused path */ }
}

/**
 * Where a link to one branch goes: the branch page with that branch open (and focused) beside what this device kept
 * open there — `/profile` lands on `/keychain#profile+keys+wallet`, never on a page of its own that closes the rest.
 */
export function branchPageHref(page: string, id: string, { known, legacy, normalize }: Pick<ParseOptions, 'known' | 'legacy' | 'normalize'>): string {
  const kept = readStored(WALKED_KEY + page, (hash) => parseBranches(hash, { known, legacy, normalize, fallback: [] })).view;
  const open = kept.open.some((b) => b.id === id) ? kept.open : [...kept.open, { id, path: [] }];
  return page + viewHash({ open, focus: id });
}

// useBranchFragment.ts — a branch page's open tree as one hook. Which branches are open side by side is VIEW STATE: kept
// here and on this device (so a branch reopened, or the page reached without a fragment, comes back as it was left).
// The address carries only the FOCUSED branch's .me path (#keys.facebook); an older link that joins branches with a
// comma still reads — it opens them all, focuses the first, and the address is rewritten to that one path.
// Wired to the rail (its icons toggle branches) and to the address (its steps walk the focused branch back up).
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useRailBranches } from './BranchPanes';
import { useAddressBranches } from './branchHover';
import { applyFragment, closeBranch, focusHash, normalizeWalks, parseBranches, rememberWalks, setBranchPath, settleFocus, toggleBranch, toggleBranchNode, type OpenBranch, type ParseOptions, type ViewState } from './branchPath';

/** localStorage key prefix (per pathname) of the view state of a branch page. */
const WALKED_KEY = 'gui.branches:';
type Stored = { view: ViewState; walks: Record<string, string[]>; collapsed: string[] };

const asPath = (p: unknown): string[] => (Array.isArray(p) ? p.map(String) : []);
const asWalks = (w: unknown): string[][] | undefined => (Array.isArray(w) ? normalizeWalks(w.map(asPath)) : undefined);

function readStored(key: string, parse: (hash: string) => OpenBranch[]): Stored {
  const empty: Stored = { view: { open: [], focus: null }, walks: {}, collapsed: [] };
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null');
    if (!v || typeof v !== 'object') return empty;
    // the earlier form kept one fragment string (possibly comma-joined): read it as legacy input
    const open: OpenBranch[] = Array.isArray(v.open) ? v.open.filter((b: any) => b && typeof b.id === 'string').map((b: any) => { const walks = asWalks(b.walks); return walks ? { id: b.id, path: asPath(b.path), walks } : { id: b.id, path: asPath(b.path) }; }) : typeof v.hash === 'string' ? parse(v.hash) : [];
    return {
      view: settleFocus(open, typeof v.focus === 'string' ? v.focus : null),
      walks: v.walks && typeof v.walks === 'object' ? Object.fromEntries(Object.entries(v.walks).map(([k, p]) => [k, asPath(p)])) : {},
      collapsed: Array.isArray(v.collapsed) ? v.collapsed.map(String) : [],
    };
  } catch { return empty; }
}
function writeStored(key: string, state: Stored) {
  try { globalThis.localStorage?.setItem(key, JSON.stringify(state)); } catch { /* storage full or blocked: the address still holds the focused path */ }
}

export function useBranchFragment({ known, legacy, normalize }: Pick<ParseOptions, 'known' | 'legacy' | 'normalize'>) {
  const location = useLocation();
  const navigate = useNavigate();
  const walkedKey = WALKED_KEY + location.pathname;
  const parse = React.useCallback((hash: string) => parseBranches(hash, { known, legacy, normalize, fallback: [] }), [known, legacy, normalize]);
  const stored = React.useMemo(() => readStored(walkedKey, parse), [walkedKey, parse]);
  const [viewState, setViewState] = React.useState<ViewState>(stored.view);
  const walksRef = React.useRef<Record<string, string[]>>(stored.walks);

  // the view as the address says it: the fragment's branches at their paths, the first focused; no fragment, the view as kept
  const named = parse(location.hash);
  const applied = applyFragment(viewState, named, known);
  const view = settleFocus(applied.open.length ? applied.open : [{ id: known[0], path: [] }], applied.focus);
  // several changes can land in one tick (a click that closes a panel AND toggles a rail branch): each builds on the last
  const viewRef = React.useRef<ViewState>(view);
  viewRef.current = view;
  const commit = React.useCallback((next: ViewState) => {
    viewRef.current = next;
    setViewState(next);
    navigate({ pathname: location.pathname, search: location.search, hash: focusHash(next) });
  }, [navigate, location.pathname, location.search]);
  const [collapsed, setCollapsed] = React.useState<string[]>(stored.collapsed);

  // acting on a branch focuses it: the address follows
  const setPath = React.useCallback((id: string, path: string[]) => commit({ open: setBranchPath(viewRef.current.open, id, path), focus: id }), [commit]);
  // a node of one branch clicked: it opens beside what is open, or closes with what hangs under it (branchPath toggleWalk)
  const toggleNode = React.useCallback((id: string, node: string[]) => commit({ open: toggleBranchNode(viewRef.current.open, id, node), focus: id }), [commit]);
  const toggle = React.useCallback((id: string) => {
    const wasOpen = viewRef.current.open.some((o) => o.id === id);
    commit(settleFocus(toggleBranch(viewRef.current.open, id, known, walksRef.current), wasOpen ? viewRef.current.focus : id));
  }, [commit, known]);
  const close = React.useCallback((id: string) => {
    setCollapsed((c) => c.filter((x) => x !== id));
    commit(settleFocus(closeBranch(viewRef.current.open, id), viewRef.current.focus));
  }, [commit]);
  const toggleCollapsed = React.useCallback((id: string) => setCollapsed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])), []);
  const focused = view.open.filter((b) => b.id === view.focus);
  useRailBranches(known, view.open.map((b) => b.id), toggle);
  useAddressBranches(focused, React.useCallback((id: string, depth: number) => {
    const b = viewRef.current.open.find((o) => o.id === id);
    if (b) setPath(id, b.path.slice(0, depth));
  }, [setPath]));

  const expr = focusHash(view);
  const kept = JSON.stringify(view);
  React.useEffect(() => {
    walksRef.current = rememberWalks(walksRef.current, viewRef.current.open);
    writeStored(walkedKey, { view: viewRef.current, walks: walksRef.current, collapsed });
    // what the fragment opened (an old comma link names several) becomes the kept view before the address drops the others
    setViewState((v) => (JSON.stringify(v) === kept ? v : viewRef.current));
    // no fragment, or an older form (slash, comma, '#twitch', keys.add): the address shows the focused path in its current form
    if (expr && location.hash !== expr) navigate({ pathname: location.pathname, search: location.search, hash: expr }, { replace: true });
  }, [walkedKey, expr, kept, collapsed, location.hash, location.pathname, location.search, navigate]);

  return { branches: view.open, focus: view.focus, setPath, toggleNode, close, collapsed, toggleCollapsed };
}

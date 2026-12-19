// useBranchFragment.ts — a branch page's open tree as one hook. The fragment IS the view, in its canonical form
// (branchPath viewHash: #keys.facebook+wallet.ethereum.sepolia, the focus first): reading it gives what is open, every
// change writes it back. The view is also kept on this device, for the page reached with no fragment at all. Old
// links (comma, slash, a page's own) read and are rewritten to the canonical form.
// Wired to the rail (its icons toggle branches) and to the address (its steps walk the focused branch back up).
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BrandFoldedContext, useBrandBranches, useRailBranches, type BrandBranchHost } from './BranchPanes';
import type { BranchTone } from './branchTone';
import { useAddressBranches } from './branchHover';
import { readStored, WALKED_KEY, writeStored } from './branchKept';
export { branchPageHref } from './branchKept';
import { closeBranch, focusBranchNode, parseBranches, parseView, viewHash, rememberWalks, setBranchPath, settleFocus, toggleBranch, toggleBranchNode, walksOf, type OpenBranch, type ParseOptions, type ViewState } from './branchPath';

export function useBranchFragment({ known, legacy, normalize, tones, emptyTo = '/', brand }: Pick<ParseOptions, 'known' | 'legacy' | 'normalize'> & {
  tones?: Readonly<Record<string, BranchTone>>;
  /** A site's own tree: its branches unfold out of the site's BRAND (these are its icons), not the QR's rail. */
  brand?: BrandBranchHost['items'];
  /** Where the page folds back to when its last branch closes (the namespace's first row of icons). */
  emptyTo?: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const walkedKey = WALKED_KEY + location.pathname;
  const parse = React.useCallback((hash: string) => parseBranches(hash, { known, legacy, normalize, fallback: [] }), [known, legacy, normalize]);
  const stored = React.useMemo(() => readStored(walkedKey, parse), [walkedKey, parse]);
  const [viewState, setViewState] = React.useState<ViewState>(stored.view);
  const walksRef = React.useRef<Record<string, string[]>>(stored.walks);
  const brandRef = React.useRef(Boolean(brand));
  brandRef.current = Boolean(brand);

  // the view as the address says it (canonical: every open walk, the focus first); no fragment, the view as kept
  const named = parseView(location.hash, { known, legacy, normalize });
  const base = named ?? viewState;
  // the QR's pages always show a branch (none open: the first); a site's tree out of its brand may close to nothing —
  // only the brand's icons left (and, folded, the site's own landing)
  const view = settleFocus(base.open.length || brand ? base.open : [{ id: known[0], path: [] }], base.focus);
  // several changes can land in one tick (a click that closes a panel AND toggles a rail branch): each builds on the last
  const viewRef = React.useRef<ViewState>(view);
  viewRef.current = view;
  const commit = React.useCallback((next: ViewState) => {
    if (!next.open.length && brandRef.current) {
      // a site's tree closed to nothing: stay on the page, nothing open (no fragment)
      walksRef.current = rememberWalks(walksRef.current, viewRef.current.open);
      writeStored(walkedKey, { view: { open: [], focus: null }, walks: walksRef.current, collapsed: [] });
      viewRef.current = { open: [], focus: null };
      setViewState(viewRef.current);
      navigate({ pathname: location.pathname, search: location.search, hash: '' });
      return;
    }
    if (!next.open.length) {
      // everything closed: keep that (nothing open) and fold back to where the branches came from
      walksRef.current = rememberWalks(walksRef.current, viewRef.current.open);
      writeStored(walkedKey, { view: { open: [], focus: null }, walks: walksRef.current, collapsed: [] });
      navigate(emptyTo);
      return;
    }
    viewRef.current = next;
    setViewState(next);
    navigate({ pathname: location.pathname, search: location.search, hash: viewHash(next) });
  }, [navigate, location.pathname, location.search, walkedKey, emptyTo]);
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
  useRailBranches(known, view.open.map((b) => b.id), toggle, !brand);
  const folded = React.useContext(BrandFoldedContext) && Boolean(brand);
  useBrandBranches(brand ?? [], folded ? [] : view.open.map((b) => b.id), toggle, Boolean(brand));
  // the address shows the whole view (compact), in the rail's order — clicking moves the focus, never the text under the
  // pointer (the fragment, canonical, puts the focus first; the address does not need to)
  // …and inside a branch, in the order things were opened (kept across renders), so a fork's children stay put too
  const seenRef = React.useRef<string[]>([]);
  const keyOf = (id: string, w: readonly string[]) => [id, ...w].join('\u0001');
  for (const b of view.open) for (const w of walksOf(b)) if (!seenRef.current.includes(keyOf(b.id, w))) seenRef.current.push(keyOf(b.id, w));
  const rank = (id: string, w: readonly string[]) => { const i = seenRef.current.indexOf(keyOf(id, w)); return i < 0 ? Infinity : i; };
  const shown = view.open.map((b) => ({ id: b.id, path: b.path, walks: [...walksOf(b)].sort((x, y) => rank(b.id, x) - rank(b.id, y)) }));
  useAddressBranches(shown, React.useCallback((id: string, path: string[]) => {
    commit({ open: focusBranchNode(viewRef.current.open, id, path), focus: id });
  }, [commit]), tones, view.focus, brand ? 'brand' : 'identity');

  const expr = viewHash(view);
  const kept = JSON.stringify(view);
  React.useEffect(() => {
    walksRef.current = rememberWalks(walksRef.current, viewRef.current.open);
    writeStored(walkedKey, { view: viewRef.current, walks: walksRef.current, collapsed });
    // what the fragment opened becomes the kept view (for a later visit with no fragment)
    setViewState((v) => (JSON.stringify(v) === kept ? v : viewRef.current));
    // no fragment, or an older form (slash, comma, '#twitch', keys.add): the address shows the view in its canonical form
    if (expr && location.hash !== expr) navigate({ pathname: location.pathname, search: location.search, hash: expr }, { replace: true });
  }, [walkedKey, expr, kept, collapsed, location.hash, location.pathname, location.search, navigate]);

  return { branches: folded ? [] : view.open, focus: view.focus, setPath, toggleNode, close, collapsed, toggleCollapsed };
}

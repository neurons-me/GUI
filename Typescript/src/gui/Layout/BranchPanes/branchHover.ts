// branchHover.ts — what the shell shares with a branch page: which open branch the pointer is on (lit at once in its
// rail icon, its address segments and its pane), and the open branches the address writes as .me paths.
// The hover is a tiny external store (the address lives in the shell, the panes in the page).
import * as React from 'react';
import type { OpenBranch } from './branchPath';
import type { BranchTone } from './branchTone';

let hovered: string | null = null;
const listeners = new Set<() => void>();

export function setBranchHover(id: string | null) {
  if (hovered === id) return;
  hovered = id;
  listeners.forEach((l) => l());
}

export function getBranchHover(): string | null { return hovered; }

export function subscribeBranchHover(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useBranchHover(): string | null {
  return React.useSyncExternalStore(subscribeBranchHover, getBranchHover, () => null);
}

/** What a branch page tells the shell: every open branch with its walks (the focused one first, its address walk
 *  leading), each branch's colour, and how to go to a node of one (the address's steps are clickable). */
export interface AddressBranchesHost {
  branches: readonly OpenBranch[];
  tones?: Readonly<Record<string, BranchTone>>;
  /** The focused branch: its address walk's last step is where you are. */
  focus?: string | null;
  /** Go to the node at `path` of branch `id` (focus it; what was open below it closes). */
  go: (id: string, path: string[]) => void;
}

export const AddressBranchesContext = React.createContext<((host: AddressBranchesHost | null) => void) | null>(null);
/** The brand's address (the site's place beside its mark): a site's open branches are written there, not in the namespace's. */
export const BrandAddressBranchesContext = React.createContext<((host: AddressBranchesHost | null) => void) | null>(null);

export function useAddressBranches(branches: readonly OpenBranch[], go: (id: string, path: string[]) => void, tones?: Readonly<Record<string, BranchTone>>, focus: string | null = null,
  side: 'identity' | 'brand' = 'identity') {
  const identity = React.useContext(AddressBranchesContext);
  const brand = React.useContext(BrandAddressBranchesContext);
  const set = side === 'brand' ? brand : identity;
  const goRef = React.useRef(go);
  goRef.current = go;
  // a stable key: the host is re-sent only when what the address shows changes
  const expr = JSON.stringify([branches, tones ?? null, focus]);
  React.useLayoutEffect(() => {
    const [b, t, f] = JSON.parse(expr) as [OpenBranch[], Record<string, BranchTone> | null, string | null];
    set?.({ branches: b, tones: t ?? undefined, focus: f, go: (id, p) => goRef.current(id, p) });
  }, [set, expr]);
  React.useLayoutEffect(() => () => set?.(null), [set]);
}

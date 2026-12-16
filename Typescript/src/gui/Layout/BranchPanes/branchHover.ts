// branchHover.ts — what the shell shares with a branch page: which open branch the pointer is on (lit at once in its
// rail icon, its address segments and its pane), and the open branches the address writes as .me paths.
// The hover is a tiny external store (the address lives in the shell, the panes in the page).
import * as React from 'react';
import type { OpenBranch } from './branchPath';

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

/** What a branch page tells the shell: its open branches (written in the address) and how to walk one back up. */
export interface AddressBranchesHost {
  branches: readonly OpenBranch[];
  /** Walk branch `id` back up to `depth` steps (0: the branch itself). */
  walk: (id: string, depth: number) => void;
}

export const AddressBranchesContext = React.createContext<((host: AddressBranchesHost | null) => void) | null>(null);

export function useAddressBranches(branches: readonly OpenBranch[], walk: (id: string, depth: number) => void) {
  const set = React.useContext(AddressBranchesContext);
  const walkRef = React.useRef(walk);
  walkRef.current = walk;
  const expr = branches.map((b) => [b.id, ...b.path].join('\u0001')).join('\u0002');
  React.useLayoutEffect(() => {
    set?.({ branches: expr ? expr.split('\u0002').map((x) => { const [id, ...path] = x.split('\u0001'); return { id, path }; }) : [], walk: (id, d) => walkRef.current(id, d) });
  }, [set, expr]);
  React.useLayoutEffect(() => () => set?.(null), [set]);
}

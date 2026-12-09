// The corner's namespace and whether it answers, shared by the corner (CleakerCornerGui) and the bar mark (CleakerMark).
// On arrival it fishes: every candidate (the person's choice, else the author's, then the page's host) is probed, and
// the first in order that answers is taken. Once the person chooses a namespace in the panel, only theirs is probed.
import React from 'react';
import { cornerEndpoint, fishNamespace, namespaceCandidates, type PageAddress, type ResolvedNamespace } from './cleakerCorner';

export type CornerProbeState = 'none' | 'checking' | 'ok' | 'off';

const STORE_NAMESPACE = 'cleaker:namespace';
const read = (s: Storage | null, k: string) => { try { return s ? s.getItem(k) : null; } catch { return null; } };

export function useCornerNamespace({
  storage,
  author,
  page,
  probe,
  skipProbe = false,
}: {
  storage: Storage | null;
  author?: string | null;
  page: PageAddress;
  probe: (namespace: string, endpoint: string) => Promise<boolean>;
  /** The caller pins the status itself (qrStatus): resolve, but ask no one. */
  skipProbe?: boolean;
}): { resolved: ResolvedNamespace; probeState: CornerProbeState; setResolved: (next: ResolvedNamespace) => void } {
  const [candidates] = React.useState(() => namespaceCandidates({ stored: read(storage, STORE_NAMESPACE), author, page }));
  // fish: still looking among the candidates; checked: the current namespace has its answer
  const [state, setState] = React.useState<{ resolved: ResolvedNamespace; fish: boolean; checked: boolean }>(() => ({
    resolved: candidates[0] ?? { namespace: null, source: 'none' },
    fish: candidates.length > 1,
    checked: false,
  }));
  const [probeState, setProbeState] = React.useState<CornerProbeState>('none');
  React.useEffect(() => {
    if (skipProbe || state.checked) return undefined;
    const list = state.fish ? candidates : (state.resolved.namespace ? [state.resolved as ResolvedNamespace & { namespace: string }] : []);
    if (!list.length) { setProbeState('none'); return undefined; }
    let live = true;
    setProbeState('checking');
    fishNamespace(list, (c) => probe(c.namespace, cornerEndpoint(c, page))).then((r) => {
      if (!live) return;
      setProbeState(r.answered ? 'ok' : 'off');
      setState((s) => ({ resolved: (r.answered && r.candidate) ? r.candidate : s.resolved, fish: false, checked: true }));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.resolved.namespace, state.resolved.source, state.fish, state.checked, skipProbe]);
  const setResolved = React.useCallback((next: ResolvedNamespace) => setState({ resolved: next, fish: false, checked: false }), []);
  return { resolved: state.resolved, probeState, setResolved };
}

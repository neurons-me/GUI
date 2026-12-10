// URLExplorer.tsx -- the /url view's graph: the page `open` names, its links, and (with `walk`) the walked path.
//
// Where you are is the address: /url?open=<exact href>[&walk=<expression>]. Clicking a page changes `open` (so back,
// refresh and sharing work); the walk and the trail are read from there, never kept as hidden state that the address
// does not show. Pages are read by the host's UrlReader (urlReader.tsx); without one, nothing is fetched.
import * as React from 'react';
import { Box, Typography } from '@/gui/Atoms';
import URLGraph, { type URLGraphEdge, type URLGraphNode } from './URLGraph';
import { useUrlReader, type UrlPageGraph, type UrlWalkGraph } from './urlReader';

export type URLExplorerProps = {
  /** The exact page to show (`open=`). */
  open: string | null;
  /** A walk expression to run from `open` (`walk=`). */
  walk?: string | null;
  /** Go to another page (the caller writes it into the address). */
  onNavigate: (href: string) => void;
};

type Known = { pages: Map<string, URLGraphNode>; edges: Map<string, URLGraphEdge> };

const pageKey = (href: string) => href.replace(/#.*$/, '');

function merge(into: Known, g: UrlPageGraph): Known {
  const pages = new Map(into.pages), edges = new Map(into.edges);
  for (const n of g.nodes) {
    const prev = pages.get(n.key);
    // a page read now replaces what was only known (pending) before; a pending sighting never hides a read page
    if (!prev || n.status !== 'pending') pages.set(n.key, n);
  }
  for (const e of g.edges) edges.set(`${e.from} ${e.to}`, e);
  return { pages, edges };
}

export default function URLExplorer({ open, walk, onNavigate }: URLExplorerProps) {
  const reader = useUrlReader();
  const [known, setKnown] = React.useState<Known>({ pages: new Map(), edges: new Map() });
  const [trail, setTrail] = React.useState<string[]>([]);
  const [walked, setWalked] = React.useState<UrlWalkGraph | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const current = open ? pageKey(open) : null;

  React.useEffect(() => {
    if (!open || !reader) return;
    const ac = new AbortController();
    setBusy(true); setError(null);
    const run = async () => {
      try {
        if (walk) {
          if (!reader.walk) throw new Error('this reader cannot walk');
          const g = await reader.walk(open, walk, ac.signal);
          if (ac.signal.aborted) return;
          setKnown((k) => merge(k, g)); setWalked(g);
        } else {
          setWalked(null);
          if (known.pages.get(pageKey(open))?.status === 'ok' && [...known.edges.values()].some((e) => e.from === pageKey(open))) return;
          const g = await reader.open(open, ac.signal);
          if (ac.signal.aborted) return;
          setKnown((k) => merge(k, g));
          const start = g.nodes.find((n) => n.key === g.root);
          if (start?.status === 'error') setError(start.error || 'could not read the page');
        }
      } catch (e) {
        if (!ac.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!ac.signal.aborted) setBusy(false);
      }
    };
    void run();
    setTrail((t) => (current && t[t.length - 1] !== current ? [...t, current] : t));
    return () => ac.abort();
    // `known` is read only to skip a page already read; re-reading on every merge would loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, walk, reader]);

  if (!open) {
    return <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="url-explorer-empty">Type a URL (https://…) in Search to open it here.</Typography>;
  }
  if (!reader) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="url-explorer-no-reader">
        No page reader here: reading another site needs a server that fetches public pages for you, and this door has none yet.
      </Typography>
    );
  }
  const go = (key: string) => { const n = known.pages.get(key); onNavigate(n?.place.href || key); };

  return (
    <Box data-testid="url-explorer" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {walked && walk && (
        <Typography variant="caption" sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Menlo, monospace' }} data-testid="url-explorer-walk">
          {walked.steps.map((s) => `${s.text} → ${s.reached}`).join('  ·  ')}{walked.truncated ? '  ·  stopped at the page limit' : ''}
        </Typography>
      )}
      {busy && <Typography variant="caption" sx={{ color: 'text.secondary' }}>Reading…</Typography>}
      {error && <Typography variant="body2" sx={{ color: 'error.main' }} data-testid="url-explorer-error">{error}</Typography>}
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, overflow: 'hidden' }}>
        <URLGraph pages={known.pages} edges={known.edges.values()} current={current} trail={trail}
          path={walk && walked ? walked : null} onOpen={go} />
      </Box>
    </Box>
  );
}

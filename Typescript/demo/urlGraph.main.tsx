// urlGraph.main.tsx -- the feel of navigating URLs as a graph: this.url's crawl() reads a page and its links (each a
// declared place), .GUI draws them with the same graph as the .me state (LLMS.Graph). Click a node or a link: that
// page is read and its links join the graph. Demo only: pages are read through the dev server's guarded /__page
// (server/pageFetch.mjs), because a browser cannot read other sites.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import Theme from '@/gui/Theme/Theme';
import { Box, Button, TextField, Typography } from '@/gui/Atoms';
import LLMS from '@/gui/LLMS/LLMS';
import type { LLMSGraphModel } from '@/gui/LLMS/LLMS.types';
import { crawl, type FetchPage, type PageGraph, type PageNode } from '../../../url/npm/src/crawl.ts';
import { decodePart } from '../../../url/npm/src/place.ts';

const fetchPage: FetchPage = async (href, signal) => {
  const res = await fetch(`/__page?url=${encodeURIComponent(href)}`, { signal });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

/** A readable .me-style key for drawing (web.host.path…). The node's identity stays its exact href (its value). */
const word = (s: string) => s.normalize('NFC').replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '') || '_';
function drawPath(n: PageNode): string {
  const host = word(n.place.host.replace(/^www\./, ''));
  const segs = n.place.path.map(decodePart).filter(Boolean).map(word);
  const q = n.place.query?.length ? [`q_${word(n.place.query.map((p) => p.value ?? p.name).join('_')).slice(0, 24)}`] : [];
  return ['web', host, ...segs, ...q].join('.');
}

type Merged = { pages: Map<string, PageNode>; edges: Map<string, { from: string; to: string; text?: string }> };

function merge(into: Merged, g: PageGraph): Merged {
  const pages = new Map(into.pages), edges = new Map(into.edges);
  for (const n of g.nodes) {
    const prev = pages.get(n.key);
    // a page read now replaces what was only known (pending) before
    if (!prev || prev.status === 'pending' || n.status !== 'pending') pages.set(n.key, prev && n.status === 'pending' ? prev : n);
  }
  for (const e of g.edges) edges.set(`${e.from} ${e.to}`, e);
  return { pages, edges };
}

const NEIGHBOURS = 30;

/** What is drawn: the trail walked so far, plus the current page's first NEIGHBOURS links (a page can have hundreds). */
function toModel(m: Merged, current: string | null, trail: string[]): { model: LLMSGraphModel; keyOfPath: Map<string, string>; hidden: number } {
  const keyOfPath = new Map<string, string>(), pathOfKey = new Map<string, string>();
  const out = current ? [...m.edges.values()].filter((e) => e.from === current).map((e) => e.to) : [];
  const shown = new Set<string>([...trail, ...(current ? [current] : []), ...out.slice(0, NEIGHBOURS)]);
  const visible = [...m.pages.values()].filter((n) => shown.has(n.key));
  for (const n of visible) {
    let p = drawPath(n), i = 2;
    while (keyOfPath.has(p) && keyOfPath.get(p) !== n.key) p = `${drawPath(n)}_${i++}`;
    keyOfPath.set(p, n.key); pathOfKey.set(n.key, p);
  }
  const nodes = visible.map((n) => ({
    path: pathOfKey.get(n.key)!,
    value: n.status === 'ok' ? (n.title || n.place.href) : n.status === 'pending' ? '…' : n.status === 'skipped' ? '(not a page)' : `(${n.error || 'error'})`,
  }));
  const edges = [...m.edges.values()].map((e) => ({ from: pathOfKey.get(e.from)!, to: pathOfKey.get(e.to)! })).filter((e) => e.from && e.to);
  return { model: { nodes, edges }, keyOfPath, hidden: Math.max(0, out.length - NEIGHBOURS) };
}

function App() {
  const [input, setInput] = React.useState('https://es.wikipedia.org/wiki/Pastor_alem%C3%A1n');
  const [merged, setMerged] = React.useState<Merged>({ pages: new Map(), edges: new Map() });
  const [current, setCurrent] = React.useState<string | null>(null);
  const [trail, setTrail] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const open = React.useCallback(async (href: string) => {
    setBusy(true); setError(null);
    try {
      const g = await crawl(href, { fetchPage, depth: 0 });
      setMerged((m) => merge(m, g));
      setCurrent(g.root);
      setTrail((t) => (t[t.length - 1] === g.root ? t : [...t, g.root]));
      if (g.nodes[0]?.status === 'error') setError(g.nodes[0].error || 'could not read the page');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }, []);

  const { model, keyOfPath, hidden } = React.useMemo(() => toModel(merged, current, trail), [merged, current, trail]);
  const page = current ? merged.pages.get(current) : undefined;
  const links = current ? [...merged.edges.values()].filter((e) => e.from === current) : [];

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary', p: 2, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box component="form" onSubmit={(e: React.FormEvent) => { e.preventDefault(); void open(input); }} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField size="small" fullWidth value={input} onChange={(e: any) => setInput(e.target.value)} placeholder="https://…" inputProps={{ 'data-testid': 'url-input', spellCheck: false }} />
        <Button type="submit" variant="contained" disabled={busy} data-testid="url-go">{busy ? 'Reading…' : 'Open'}</Button>
      </Box>
      {trail.length > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Menlo, monospace', wordBreak: 'break-all' }} data-testid="trail">
          {trail.map((k, i) => (
            <React.Fragment key={k + i}>{i ? ' → ' : ''}<Box component="a" href="#" onClick={(e: any) => { e.preventDefault(); setCurrent(k); }} sx={{ color: k === current ? 'primary.main' : 'inherit' }}>{merged.pages.get(k)?.title || new URL(k).host}</Box></React.Fragment>
          ))}
        </Typography>
      )}
      {error && <Typography variant="body2" sx={{ color: 'error.main' }} data-testid="error">{error}</Typography>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 340px' }, gap: 1.5, flex: 1, minHeight: 0 }}>
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden', minHeight: 420 }} data-testid="graph">
          {model.nodes.length ? (
            <LLMS graph={model} parts={['graph']} graphHeight={520}
              onNodeClick={(p) => { const k = keyOfPath.get(p); if (!k) return; const n = merged.pages.get(k); if (n?.status === 'pending') void open(n.place.href); else setCurrent(k); }} />
          ) : (
            <Typography variant="body2" sx={{ p: 2, color: 'text.secondary' }}>Open a URL: its links appear as a graph. Click one to go there.</Typography>
          )}
        </Box>
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5, overflow: 'auto', maxHeight: 560 }} data-testid="page">
          {page ? (
            <>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{page.title || page.place.href}</Typography>
              <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Menlo, monospace', wordBreak: 'break-all', mb: 1 }}>{page.place.href}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{links.length} links{hidden ? ` · the graph shows the first ${links.length - hidden}` : ''}</Typography>
              <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: 0.5 }}>
                {links.map((l) => (
                  <Box component="li" key={l.to} sx={{ py: 0.25 }}>
                    <Box component="a" href={l.to} data-testid="link" onClick={(e: any) => { e.preventDefault(); void open(l.to); }}
                      sx={{ color: 'primary.main', textDecoration: 'none', fontSize: '0.85rem', '&:hover': { textDecoration: 'underline' } }}>
                      {l.text || decodeURIComponent(new URL(l.to).pathname)}
                    </Box>
                    <Typography component="span" variant="caption" sx={{ color: 'text.disabled', ml: 0.75 }}>{new URL(l.to).host !== page.place.host ? new URL(l.to).host : ''}</Typography>
                  </Box>
                ))}
              </Box>
            </>
          ) : <Typography variant="body2" sx={{ color: 'text.secondary' }}>No page yet.</Typography>}
        </Box>
      </Box>
    </Box>
  );
}

createRoot(document.getElementById('root')!).render(<Theme><App /></Theme>);

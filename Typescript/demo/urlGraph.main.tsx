// urlGraph.main.tsx -- the feel of navigating URLs as a graph: this.url's crawl() reads a page and its links (each a
// declared place), walk() follows only the links an expression in .me's selector grammar picks, .GUI draws them with this.url's own view (All.This/URL/URLGraph; LLMS is untouched). Click a node or a link: that
// page is read and its links join the graph. Demo only: pages are read through the dev server's guarded /__page
// (server/pageFetch.mjs), because a browser cannot read other sites.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import Theme from '@/gui/Theme/Theme';
import { Box, Button, TextField, Typography } from '@/gui/Atoms';
import URLGraph from '@/gui/All.This/URL/URLGraph';
import { crawl, type FetchPage, type PageGraph, type PageNode } from '../../../url/npm/src/crawl.ts';
import { walk, type WalkResult } from '../../../url/npm/src/walk.ts';

const fetchPage: FetchPage = async (href, signal) => {
  const res = await fetch(`/__page?url=${encodeURIComponent(href)}`, { signal });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

type Merged = { pages: Map<string, PageNode>; edges: Map<string, { from: string; to: string; href?: string; text?: string }> };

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

function App() {
  const [input, setInput] = React.useState('https://es.wikipedia.org/wiki/Pastor_alem%C3%A1n');
  const [merged, setMerged] = React.useState<Merged>({ pages: new Map(), edges: new Map() });
  const [current, setCurrent] = React.useState<string | null>(null);
  const [trail, setTrail] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [expr, setExpr] = React.useState('links[path == "/wiki/Alemania" || path == "/wiki/Perro_policía"].links[path == "/wiki/Berlín"]');
  const [walked, setWalked] = React.useState<WalkResult | null>(null);
  const [view, setView] = React.useState<'page' | 'path'>('page');

  const open = React.useCallback(async (href: string) => {
    setBusy(true); setError(null);
    try {
      const g = await crawl(href, { fetchPage, depth: 0 });
      setMerged((m) => merge(m, g));
      setCurrent(g.root);
      setView('page');
      setTrail((t) => (t[t.length - 1] === g.root ? t : [...t, g.root]));
      if (g.nodes[0]?.status === 'error') setError(g.nodes[0].error || 'could not read the page');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }, []);

  // walk: from the current page (or the URL above), follow only the links the expression selects
  const go = React.useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const from = current ? merged.pages.get(current)!.place.href : input;
      const g = await walk(from, expr, { fetchPage, maxPages: 25 });
      setMerged((m) => merge(m, g));
      setWalked(g);
      setView('path');
      setCurrent(g.root);
      setTrail((t) => (t[t.length - 1] === g.root ? t : [...t, g.root]));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }, [current, merged, input, expr]);

  const page = current ? merged.pages.get(current) : undefined;
  const links = current ? [...merged.edges.values()].filter((e) => e.from === current) : [];

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary', p: 2, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box component="form" onSubmit={(e: React.FormEvent) => { e.preventDefault(); void open(input); }} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField size="small" fullWidth value={input} onChange={(e: any) => setInput(e.target.value)} placeholder="https://…" inputProps={{ 'data-testid': 'url-input', spellCheck: false }} />
        <Button type="submit" variant="contained" disabled={busy} data-testid="url-go">{busy ? 'Reading…' : 'Open'}</Button>
      </Box>
      <Box component="form" onSubmit={(e: React.FormEvent) => { e.preventDefault(); void go(); }} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField size="small" fullWidth value={expr} onChange={(e: any) => setExpr(e.target.value)} placeholder='links[host == "…"].links[1..3]'
          inputProps={{ 'data-testid': 'walk-input', spellCheck: false, style: { fontFamily: 'ui-monospace, Menlo, monospace' } }} />
        <Button type="submit" variant="outlined" disabled={busy} data-testid="walk-go">Walk</Button>
        {walked && (
          <Button variant="text" onClick={() => setView(view === 'path' ? 'page' : 'path')} data-testid="view-toggle">
            {view === 'path' ? 'Page' : 'Path'}
          </Button>
        )}
      </Box>
      {walked && (
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Menlo, monospace' }} data-testid="walk-result">
          {walked.steps.map((s) => `${s.text} → ${s.reached}`).join('  ·  ')}{walked.truncated ? '  ·  stopped at 25 pages' : ''}
          {walked.reached.length > 0 && ' · reached: '}
          {walked.reached.map((k, i) => (
            <React.Fragment key={k}>{i ? ', ' : ''}<Box component="a" href="#" onClick={(e: any) => { e.preventDefault(); setCurrent(k); setTrail((t) => [...t, k]); }} sx={{ color: 'primary.main' }}>{merged.pages.get(k)?.title?.replace(/ - Wikipedia.*$/, '') || k}</Box></React.Fragment>
          ))}
        </Typography>
      )}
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
          {current ? (
            <URLGraph pages={merged.pages} edges={merged.edges.values()} current={current} trail={trail}
              path={view === 'path' && walked ? walked : null}
              onOpen={(k) => { setView('page'); const n = merged.pages.get(k); if (n && n.status !== 'pending') setCurrent(k); else void open(n?.place.href || k); }} />
          ) : (
            <Typography variant="body2" sx={{ p: 2, color: 'text.secondary' }}>Open a URL: its links appear as a graph. Click one to go there.</Typography>
          )}
        </Box>
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5, overflow: 'auto', maxHeight: 560 }} data-testid="page">
          {page ? (
            <>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{page.title || page.place.href}</Typography>
              <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Menlo, monospace', wordBreak: 'break-all', mb: 1 }}>{page.place.href}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{links.length} links</Typography>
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

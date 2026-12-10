// URLGraph.tsx -- this.url's own view of a page and its links (not the .me state graph: LLMS stays as it is).
//
//   trail (pages walked)  ->  current page  ->  its links (one arrow each, same host first)
//
// Every arrow means one thing: "this page links to that one". Nothing else is drawn. The data is this.url's crawl()
// output (PageNode / LinkEdge), typed here structurally so .GUI does not depend on this.url to render it.
import * as React from 'react';
import { useTheme, alpha } from '@mui/material/styles';
import { Box, TextField, Typography } from '@/gui/Atoms';

export type URLGraphNode = {
  key: string;
  place: { href: string; host: string };
  status: 'ok' | 'pending' | 'skipped' | 'error';
  title?: string | null;
  error?: string;
};
export type URLGraphEdge = { from: string; to: string; href?: string; text?: string };

export type URLGraphProps = {
  pages: Map<string, URLGraphNode> | URLGraphNode[];
  edges: Iterable<URLGraphEdge>;
  /** The page whose links are drawn. */
  current: string | null;
  /** Pages walked so far, in order (current is usually last). */
  trail?: string[];
  /** Clicked a link or a trail page. */
  onOpen?: (key: string) => void;
  /** Path view: at most this many pages per step drawn. (The page view lists every link, scrolling on its own.) Default 30. */
  maxLinks?: number;
  /** A walk to draw instead of one page: this.url's walk() result (levels + the links each step followed). */
  path?: URLGraphPath | null;
};

export type URLGraphPath = {
  /** levels[0] = [start], levels[i] = the pages step i arrived at. */
  levels: string[][];
  /** The links each step followed (step is 1-based). */
  followed: Array<URLGraphEdge & { step: number }>;
  /** The expression of each step, shown over its column. */
  steps?: Array<{ text: string }>;
};

const ROW = 26;
const W = 960;

function label(n: URLGraphNode | undefined, key: string, text?: string): string {
  if (text) return text;
  if (n?.title) return n.title;
  try {
    const u = new URL(key);
    const p = decodeURIComponent(u.pathname).replace(/\/$/, '');
    return p ? p.split('/').filter(Boolean).pop()!.replace(/_/g, ' ') : u.host;
  } catch { return key; }
}

/** The href line over the graph: ONE line, fixed height, cut with an ellipsis. If it wrapped, a long href on hover
 * pushed the graph down under the pointer, the hover moved to another link, the line shrank: a flicker loop. */
const HREF_LINE = {
  px: 1.5, height: 28, lineHeight: '28px', boxSizing: 'border-box', color: 'text.secondary',
  fontFamily: 'ui-monospace, Menlo, monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
} as const;

const safeDecode = (s: string) => { try { return decodeURI(s); } catch { return s; } };

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** One page and its links, or (with `path`) a whole walk: each level a column, each arrow a link a step followed. */
export default function URLGraph(props: URLGraphProps) {
  return props.path ? <PathView {...props} path={props.path} /> : <PageView {...props} />;
}

function useNodeStyle() {
  const theme = useTheme();
  const statusColor = (n?: URLGraphNode) =>
    !n ? theme.palette.text.disabled
      : n.status === 'ok' ? theme.palette.success.main
        : n.status === 'error' ? theme.palette.error.main
          : n.status === 'skipped' ? theme.palette.text.disabled
            : theme.palette.text.secondary;
  return { theme, statusColor, fg: theme.palette.text.primary, line: alpha(theme.palette.text.primary, 0.28), accent: theme.palette.primary.main, font: theme.typography.fontFamily as string };
}

function Arrowheads({ line, accent }: { line: string; accent: string }) {
  return (
    <defs>
      <marker id="urlgraph-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={line} />
      </marker>
      <marker id="urlgraph-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={accent} />
      </marker>
    </defs>
  );
}

function PathView({ pages, path, onOpen, maxLinks = 30 }: URLGraphProps & { path: URLGraphPath }) {
  const { theme, statusColor, fg, line, accent, font } = useNodeStyle();
  const [hover, setHover] = React.useState<string | null>(null);
  const byKey = React.useMemo(() => (pages instanceof Map ? pages : new Map(pages.map((p) => [p.key, p]))), [pages]);
  const levels = path.levels.map((l) => l.slice(0, maxLinks));
  const cols = levels.length;
  const colW = (W - 32) / Math.max(cols, 1);
  const boxW = Math.min(colW - 56, 260);
  const tallest = Math.max(1, ...levels.map((l) => l.length));
  const top = 40;
  const H = top + tallest * (ROW + 8) + 16;
  // a page shown in an earlier column is not repeated: an arrow back to it is still drawn
  const at = new Map<string, { x: number; y: number }>();
  levels.forEach((level, i) => level.forEach((k, j) => {
    if (at.has(k)) return;
    const y = top + (tallest - level.length) * (ROW + 8) / 2 + j * (ROW + 8) + ROW / 2;
    at.set(k, { x: 16 + i * colW, y });
  }));
  const arrows = path.followed.filter((e) => at.has(e.from) && at.has(e.to));
  const hot = (e: URLGraphEdge) => hover !== null && (e.from === hover || e.to === hover);
  const hoverHref = hover ? (byKey.get(hover)?.place.href || hover) : null;
  const steps = path.steps ?? [];

  return (
    <Box data-testid="url-graph" sx={{ width: '100%', overflowX: 'auto' }}>
      <Typography variant="caption" component="div" data-testid="url-graph-href"
        sx={HREF_LINE}>
        {hoverHref || `${cols - 1} step${cols === 2 ? '' : 's'} · ${arrows.length} link${arrows.length === 1 ? '' : 's'} followed`}
      </Typography>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: Math.max(720, cols * 220), display: 'block' }} role="img" aria-label="The walked path">
        <Arrowheads line={line} accent={accent} />
        {levels.map((_, i) => (
          <text key={`h${i}`} x={16 + i * colW} y={20} fontSize={11} fill={theme.palette.text.secondary} fontFamily="ui-monospace, Menlo, monospace">
            {i === 0 ? 'start' : clip(steps[i - 1]?.text ?? `step ${i}`, Math.floor(boxW / 6.5))}
          </text>
        ))}
        {arrows.map((e, i) => {
          const a = at.get(e.from)!, b = at.get(e.to)!, h = hot(e);
          const x0 = a.x + boxW, x1 = b.x;
          const d = x1 > x0
            ? `M ${x0} ${a.y} C ${x0 + 40} ${a.y}, ${x1 - 40} ${b.y}, ${x1 - 2} ${b.y}`
            : `M ${a.x + boxW / 2} ${a.y + 11} C ${a.x + boxW / 2} ${a.y + 60}, ${b.x + boxW / 2} ${b.y + 60}, ${b.x + boxW / 2} ${b.y + 13}`; // back to an earlier column
          return <path key={`e${i}`} data-testid="url-graph-followed" d={d} fill="none" stroke={h ? accent : line} strokeWidth={h ? 2 : 1.25}
            markerEnd={h ? 'url(#urlgraph-arrow-hot)' : 'url(#urlgraph-arrow)'}><title>{e.text || e.to}</title></path>;
        })}
        {[...at.entries()].map(([k, p]) => {
          const n = byKey.get(k), h = hover === k, start = k === path.levels[0]?.[0];
          return (
            <g key={k} data-testid="url-graph-step-page" style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover((x) => (x === k ? null : x))} onClick={() => onOpen?.(k)}>
              <rect x={p.x} y={p.y - 11} width={boxW} height={22} rx={6} fill={start || h ? alpha(accent, 0.14) : alpha(fg, 0.04)} stroke={start || h ? accent : alpha(fg, 0.18)} />
              <circle cx={p.x + 10} cy={p.y} r={3.5} fill={statusColor(n)} />
              <text x={p.x + 20} y={p.y + 4} fontSize={12} fill={fg} fontFamily={font}>{clip(label(n, k), Math.floor((boxW - 26) / 6.6))}</text>
            </g>
          );
        })}
      </svg>
    </Box>
  );
}

// Page view geometry: the left part (trail + page + arrows) is a fixed SVG; the links are an HTML list that scrolls
// on its own, rendered only where visible. Arrows are drawn to the visible rows only, so hundreds of links never turn
// into one solid bundle, and the page never scrolls away from its links.
const PV = { viewH: 520, minH: 220, pad: 8, listMin: 220, arrows: 110 };

/** The left part's layout for the width there is: the list keeps at least listMin; the trail is stacked above the
 * page, as wide as it, so it never gets squeezed into a column of its own. */
function pageLayout(width: number) {
  const svgW = Math.round(Math.max(300, Math.min(560, width - PV.listMin)));
  const curW = Math.min(240, svgW - PV.arrows - 24);
  const curX = svgW - curW - PV.arrows;
  return { svgW, curW, curX, trailX: curX, trailW: curW };
}

function PageView({ pages, edges, current, trail = [], onOpen }: URLGraphProps) {
  const { theme, statusColor, fg, line, accent, font } = useNodeStyle();
  const [hover, setHover] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState('');
  const [scrollTop, setScrollTop] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement | null>(null);
  // measured when the box is actually mounted (a callback ref: the first render may be "No page yet", with no box)
  const [width, setWidth] = React.useState(0);
  const observer = React.useRef<ResizeObserver | null>(null);
  const boxRef = React.useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.current.observe(el);
  }, []);
  const L = pageLayout(width || 820);
  // wheel over the left part scrolls the list, not the page around it (a React onWheel is passive: it cannot stop that)
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  React.useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (ev: WheelEvent) => {
      const list = listRef.current;
      if (!list || list.scrollHeight <= list.clientHeight) return;
      const before = list.scrollTop;
      list.scrollTop += ev.deltaY;
      if (list.scrollTop !== before) ev.preventDefault(); // at either end, the page scrolls as usual
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });
  React.useEffect(() => { setFilter(''); setHover(null); setScrollTop(0); if (listRef.current) listRef.current.scrollTop = 0; }, [current]);
  const byKey = React.useMemo(() => (pages instanceof Map ? pages : new Map(pages.map((p) => [p.key, p]))), [pages]);

  const cur = current ? byKey.get(current) : undefined;
  const host = cur?.place.host;
  const out = React.useMemo(() => {
    if (!current) return [];
    const all = [...edges].filter((e) => e.from === current);
    // same host first, then other hosts grouped by host; document order inside each group
    const same = all.filter((e) => byKey.get(e.to)?.place.host === host);
    const other = all.filter((e) => byKey.get(e.to)?.place.host !== host)
      .sort((a, b) => (byKey.get(a.to)?.place.host || '').localeCompare(byKey.get(b.to)?.place.host || ''));
    return [...same, ...other];
  }, [edges, current, byKey, host]);
  const q = filter.trim().toLowerCase();
  const matching = React.useMemo(
    () => (q ? out.filter((e) => `${e.text ?? ''}\n${label(byKey.get(e.to), e.to)}\n${safeDecode(e.to)}`.toLowerCase().includes(q)) : out),
    [out, q, byKey],
  );

  const H = Math.max(PV.minH, Math.min(PV.viewH, matching.length * ROW + 2 * PV.pad));
  const midY = Math.round(H * 0.4);
  const maxTrail = Math.max(0, Math.floor((midY - 36) / (ROW + 10)));
  const before = trail.filter((k) => k !== current).slice(-maxTrail);
  const trailY = (i: number) => midY - 26 - (before.length - i) * (ROW + 10) + 4;
  // visible rows of the list (plus one either side, so an arrow does not pop at the edge)
  const first = Math.max(0, Math.floor((scrollTop - PV.pad) / ROW) - 1);
  const last = Math.min(matching.length - 1, Math.ceil((scrollTop + H) / ROW) + 1);
  const visible = matching.slice(first, last + 1).map((e, j) => ({ e, i: first + j }));
  const rowY = (i: number) => PV.pad + i * ROW + ROW / 2 - scrollTop; // in the SVG's coordinates

  const hovered = hover ? (matching.find((e) => e.to === hover) || null) : null;
  const hoverHref = hover ? (hovered?.href || byKey.get(hover)?.place.href || hover) : null;

  if (!current || !cur) {
    return <Typography variant="body2" sx={{ p: 2, color: 'text.secondary' }}>No page yet.</Typography>;
  }
  const x0 = L.curX + L.curW, x1 = L.svgW;
  const nameChars = Math.floor((L.curW - 34) / 7.4);

  return (
    <Box data-testid="url-graph" ref={boxRef} sx={{ width: '100%', minWidth: 0 }}>
      <Typography variant="caption" component="div" data-testid="url-graph-href" sx={HREF_LINE}>
        {hoverHref || cur.place.href}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pb: 0.5, minWidth: 0 }}>
        <TextField size="small" value={filter} onChange={(e: any) => { setFilter(e.target.value); setHover(null); setScrollTop(0); if (listRef.current) listRef.current.scrollTop = 0; }}
          placeholder={`Filter ${out.length} links`} inputProps={{ 'data-testid': 'url-graph-filter', spellCheck: false }}
          sx={{ flex: '0 1 280px', '& input': { py: 0.5, fontSize: '0.8125rem' } }} />
        <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }} data-testid="url-graph-count">
          {q ? `${matching.length} of ${out.length}` : `${out.length} links`}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', height: H, borderTop: 1, borderColor: 'divider' }}>
        <svg ref={svgRef} width={L.svgW} height={H} style={{ flex: `0 0 ${L.svgW}px`, display: 'block' }} role="img" aria-label={`Links of ${label(cur, current)}`}>
          <Arrowheads line={line} accent={accent} />
          {before.map((k, i) => {
            const y = trailY(i), last = i + 1 === before.length;
            const nextY = last ? midY : trailY(i + 1);
            const n = byKey.get(k);
            return (
              <g key={`t${k}${i}`} style={{ cursor: 'pointer' }} onClick={() => onOpen?.(k)} data-testid="url-graph-trail">
                <path d={`M ${L.trailX + 24} ${y + 11} L ${L.trailX + 24} ${last ? midY - 27 : nextY - 12}`}
                  fill="none" stroke={line} strokeWidth={1.25} markerEnd="url(#urlgraph-arrow)" />
                <rect x={L.trailX} y={y - 11} width={L.trailW} height={22} rx={6} fill={alpha(fg, 0.04)} stroke={alpha(fg, 0.18)} />
                <text x={L.trailX + 10} y={y + 4} fontSize={12} fill={theme.palette.text.secondary} fontFamily={font}>{clip(label(n, k), Math.floor((L.trailW - 16) / 6.6))}</text>
              </g>
            );
          })}
          {visible.map(({ e, i }) => {
            const y = rowY(i), hot = hover === e.to;
            return <path key={e.to} data-testid="url-graph-arrow" d={`M ${x0} ${midY} C ${x0 + 60} ${midY}, ${x1 - 60} ${y}, ${x1 - 1} ${y}`} fill="none"
              stroke={hot ? accent : line} strokeWidth={hot ? 2 : 1} markerEnd={hot ? 'url(#urlgraph-arrow-hot)' : 'url(#urlgraph-arrow)'} />;
          })}
          <g data-testid="url-graph-current">
            <rect x={L.curX} y={midY - 26} width={L.curW} height={52} rx={10} fill={alpha(accent, 0.14)} stroke={accent} strokeWidth={1.5} />
            <circle cx={L.curX + 14} cy={midY - 8} r={4} fill={statusColor(cur)} />
            <text x={L.curX + 26} y={midY - 4} fontSize={13} fontWeight={700} fill={fg} fontFamily={font}>{clip(label(cur, current), nameChars)}</text>
            <text x={L.curX + 14} y={midY + 15} fontSize={11} fill={theme.palette.text.secondary} fontFamily={font}>{`${cur.place.host} · ${out.length} links`}</text>
          </g>
        </svg>
        <Box ref={listRef} data-testid="url-graph-list" onScroll={(ev: React.UIEvent<HTMLDivElement>) => setScrollTop(ev.currentTarget.scrollTop)}
          sx={{ flex: 1, minWidth: 0, height: H, overflowY: 'auto', position: 'relative', overflowAnchor: 'none' }}>
          <Box sx={{ height: matching.length * ROW + 2 * PV.pad, position: 'relative' }}>
            {visible.map(({ e, i }) => {
              const n = byKey.get(e.to), hot = hover === e.to, otherHost = n && n.place.host !== host;
              return (
                <Box key={e.to} data-testid="url-graph-link" role="link" tabIndex={0}
                  onMouseEnter={() => setHover(e.to)} onMouseLeave={() => setHover((h) => (h === e.to ? null : h))}
                  onClick={() => onOpen?.(e.to)} onKeyDown={(ev: React.KeyboardEvent) => { if (ev.key === 'Enter') onOpen?.(e.to); }}
                  sx={{
                    position: 'absolute', top: PV.pad + i * ROW + 3, left: 0, right: 8, height: ROW - 6,
                    display: 'flex', alignItems: 'center', gap: 1, px: 1, borderRadius: 1, cursor: 'pointer', boxSizing: 'border-box',
                    bgcolor: hot ? alpha(accent, 0.12) : 'transparent', outline: hot ? `1px solid ${accent}` : 'none',
                    fontSize: '0.8125rem', fontFamily: font, color: 'text.primary', whiteSpace: 'nowrap', overflow: 'hidden',
                  }}>
                  <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', flex: '0 0 7px', bgcolor: statusColor(n) }} />
                  <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label(n, e.to, e.text)}</Box>
                  {otherHost && <Box component="span" sx={{ color: 'text.secondary', flex: '0 0 auto' }}>{n!.place.host}</Box>}
                </Box>
              );
            })}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

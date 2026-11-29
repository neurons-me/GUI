// URLGraph.tsx -- this.url's own view of a page and its links (not the .me state graph: LLMS stays as it is).
//
//   trail (pages walked)  ->  current page  ->  its links (one arrow each, same host first)
//
// Every arrow means one thing: "this page links to that one". Nothing else is drawn. The data is this.url's crawl()
// output (PageNode / LinkEdge), typed here structurally so .GUI does not depend on this.url to render it.
import * as React from 'react';
import { useTheme, alpha } from '@mui/material/styles';
import { Box, Button, TextField, Typography } from '@/gui/Atoms';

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
  /** At most this many links drawn (a page can have hundreds). Default 30. */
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
const COL = { trail: 16, current: 330, links: 600 };
const BOX = { trail: 220, current: 230, links: 344 };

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

function PageView({ pages, edges, current, trail = [], onOpen, maxLinks = 30 }: URLGraphProps) {
  const theme = useTheme();
  const [hover, setHover] = React.useState<string | null>(null);
  // a page has hundreds of links: a filter over their text and address, and more of them on demand
  const [filter, setFilter] = React.useState('');
  const [limit, setLimit] = React.useState(maxLinks);
  React.useEffect(() => { setFilter(''); setLimit(maxLinks); }, [current, maxLinks]);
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
  const matching = q ? out.filter((e) => `${e.text ?? ''}\n${label(byKey.get(e.to), e.to)}\n${safeDecode(e.to)}`.toLowerCase().includes(q)) : out;
  const shown = matching.slice(0, limit);
  const before = trail.filter((k) => k !== current).slice(-8);

  const statusColor = (n?: URLGraphNode) =>
    !n ? theme.palette.text.disabled
      : n.status === 'ok' ? theme.palette.success.main
        : n.status === 'error' ? theme.palette.error.main
          : n.status === 'skipped' ? theme.palette.text.disabled
            : theme.palette.text.secondary;

  const rows = Math.max(shown.length, before.length + 1, 3);
  const H = rows * ROW + 24;
  // the page stays near the top however many links are shown (the trail above it still fits)
  const midY = Math.min(H / 2, Math.max(240, before.length * (ROW + 10) + 40));
  const linkY = (i: number) => 12 + i * ROW + ROW / 2 + (rows - shown.length) * ROW / 2;
  const trailY = (i: number) => midY - (before.length - i) * (ROW + 10);

  const fg = theme.palette.text.primary;
  const line = alpha(theme.palette.text.primary, 0.28);
  const accent = theme.palette.primary.main;
  const font = theme.typography.fontFamily as string;

  const hovered = hover ? (shown.find((e) => e.to === hover) || null) : null;
  const hoverHref = hover ? (hovered?.href || byKey.get(hover)?.place.href || hover) : null;

  if (!current || !cur) {
    return <Typography variant="body2" sx={{ p: 2, color: 'text.secondary' }}>No page yet.</Typography>;
  }

  return (
    <Box data-testid="url-graph" sx={{ width: '100%', overflowX: 'auto' }}>
      <Typography variant="caption" component="div" data-testid="url-graph-href"
        sx={HREF_LINE}>
        {hoverHref || cur.place.href}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pb: 0.5, minWidth: 0 }}>
        <TextField size="small" value={filter} onChange={(e: any) => { setFilter(e.target.value); setLimit(maxLinks); setHover(null); }}
          placeholder={`Filter ${out.length} links`} inputProps={{ 'data-testid': 'url-graph-filter', spellCheck: false }}
          sx={{ flex: '0 1 280px', '& input': { py: 0.5, fontSize: '0.85rem' } }} />
        <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }} data-testid="url-graph-count">
          {`${shown.length} of ${matching.length}`}
        </Typography>
      </Box>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: 720, display: 'block' }} role="img" aria-label={`Links of ${label(cur, current)}`}>
        <defs>
          <marker id="urlgraph-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={line} />
          </marker>
          <marker id="urlgraph-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={accent} />
          </marker>
        </defs>

        {/* trail: each walked page -> the next one -> the current page */}
        {before.map((k, i) => {
          const y = trailY(i), nextY = i + 1 < before.length ? trailY(i + 1) : midY;
          const nextX = i + 1 < before.length ? COL.trail + 30 : COL.current;
          const n = byKey.get(k);
          return (
            <g key={`t${k}${i}`} style={{ cursor: 'pointer' }} onClick={() => onOpen?.(k)} data-testid="url-graph-trail">
              <path d={i + 1 < before.length
                ? `M ${COL.trail + 30} ${y + 11} L ${nextX} ${nextY - 11}`
                : `M ${COL.trail + BOX.trail} ${y} C ${COL.trail + BOX.trail + 50} ${y}, ${COL.current - 50} ${nextY}, ${COL.current - 2} ${nextY}`}
                fill="none" stroke={line} strokeWidth={1.25} markerEnd="url(#urlgraph-arrow)" />
              <rect x={COL.trail} y={y - 11} width={BOX.trail} height={22} rx={6} fill={alpha(fg, 0.04)} stroke={alpha(fg, 0.18)} />
              <text x={COL.trail + 10} y={y + 4} fontSize={12} fill={theme.palette.text.secondary} fontFamily={font}>{clip(label(n, k), 30)}</text>
            </g>
          );
        })}

        {/* links: one arrow from the current page to each */}
        {shown.map((e, i) => {
          const y = linkY(i), n = byKey.get(e.to), hot = hover === e.to;
          const otherHost = n && n.place.host !== host;
          const x0 = COL.current + BOX.current, x1 = COL.links;
          return (
            <g key={e.to} data-testid="url-graph-link" style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover(e.to)} onMouseLeave={() => setHover((h) => (h === e.to ? null : h))} onClick={() => onOpen?.(e.to)}>
              <path d={`M ${x0} ${midY} C ${x0 + 70} ${midY}, ${x1 - 70} ${y}, ${x1 - 2} ${y}`} fill="none"
                stroke={hot ? accent : line} strokeWidth={hot ? 2 : 1} markerEnd={hot ? 'url(#urlgraph-arrow-hot)' : 'url(#urlgraph-arrow)'} />
              <rect x={x1} y={y - 10} width={BOX.links} height={20} rx={5}
                fill={hot ? alpha(accent, 0.12) : 'transparent'} stroke={hot ? accent : 'transparent'} />
              <circle cx={x1 + 9} cy={y} r={3.5} fill={statusColor(n)} />
              <text x={x1 + 19} y={y + 4} fontSize={12} fill={fg} fontFamily={font}>
                {clip(label(n, e.to, e.text), otherHost ? 30 : 46)}
                {otherHost && <tspan fill={theme.palette.text.secondary}>{`  ${clip(n!.place.host, 18)}`}</tspan>}
              </text>
            </g>
          );
        })}

        {/* the current page */}
        <g data-testid="url-graph-current">
          <rect x={COL.current} y={midY - 26} width={BOX.current} height={52} rx={10} fill={alpha(accent, 0.14)} stroke={accent} strokeWidth={1.5} />
          <circle cx={COL.current + 14} cy={midY - 8} r={4} fill={statusColor(cur)} />
          <text x={COL.current + 26} y={midY - 4} fontSize={13} fontWeight={700} fill={fg} fontFamily={font}>{clip(label(cur, current), 26)}</text>
          <text x={COL.current + 14} y={midY + 15} fontSize={11} fill={theme.palette.text.secondary} fontFamily={font}>
            {`${cur.place.host} · ${out.length} links${q ? ` · ${matching.length} match` : ''}`}
          </text>
        </g>
      </svg>
      {matching.length > shown.length && (
        <Box sx={{ display: 'flex', gap: 1, px: 1.5, pb: 1.5, justifyContent: 'flex-end' }}>
          <Button size="small" onClick={() => setLimit((l) => l + maxLinks)} data-testid="url-graph-more">{`${Math.min(maxLinks, matching.length - shown.length)} more`}</Button>
          <Button size="small" onClick={() => setLimit(matching.length)} data-testid="url-graph-all">{`All ${matching.length}`}</Button>
        </Box>
      )}
    </Box>
  );
}

// BranchPanes.tsx — the rail as the root of a tree opened branch by branch: each open rail branch (Keys, Wallet, …) is
// a pane beside the others (stacked when narrow), joined to its rail icon by one shared trunk line. The open branches
// and their walks live with the caller (useBranchFragment). Generic: no knowledge of keys or wallets.
import * as React from 'react';
import { alpha } from '@mui/material/styles';
import { Box, Typography } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';
import { setBranchHover, useBranchHover } from './branchHover';
import { trunkRoutes, type TrunkIcon, type TrunkPane } from './trunk';

/** Lets a page ask the shell's focus box for the whole width (and to drop the margin index). */
export const FocusWideContext = React.createContext<((wide: boolean) => void) | null>(null);

function useFocusWide(active = true) {
  const setWide = React.useContext(FocusWideContext);
  React.useLayoutEffect(() => {
    if (!setWide || !active) return undefined;
    setWide(true);
    return () => setWide(false);
  }, [setWide, active]);
}

/** True while the shell's rail (the QR railview) is collapsed: branch pages then show only their walked leaves. */
export const RailCollapsedContext = React.createContext(false);

/** What a page that draws rail branches tells the shell: which rail entries it answers for, which are open. */
export interface RailBranchHost {
  ids: readonly string[];
  open: readonly string[];
  toggle: (id: string) => void;
}

/** The shell's side: while a page registers a host, those rail entries toggle branches instead of leaving the page. */
export const RailBranchContext = React.createContext<((host: RailBranchHost | null) => void) | null>(null);

export function useRailBranches(ids: readonly string[], open: readonly string[], toggle: (id: string) => void) {
  const set = React.useContext(RailBranchContext);
  const toggleRef = React.useRef(toggle);
  toggleRef.current = toggle;
  const idsKey = ids.join(','); const openKey = open.join(',');
  React.useLayoutEffect(() => {
    set?.({ ids: idsKey.split(',').filter(Boolean), open: openKey.split(',').filter(Boolean), toggle: (id) => toggleRef.current(id) });
  }, [set, idsKey, openKey]);
  React.useLayoutEffect(() => () => set?.(null), [set]);
}

export interface BranchPane {
  id: string;
  title: string;
  icon?: string;
  /** CSS selector of this branch's rail item. */
  anchor?: string;
  /** The branch's walked .me path (keys.facebook): the only label a pane keeps when the rail is collapsed. */
  expression?: string;
  content: React.ReactNode;
}

interface BranchPanesProps {
  panes: BranchPane[];
  collapsed?: readonly string[];
  onToggleCollapse?: (id: string) => void;
  onClose?: (id: string) => void;
  nodeId?: string;
  empty?: React.ReactNode;
  /**
   * The rail is collapsed: no pane chrome (header, trail, buttons) and no connector lines (their rail icons are gone) —
   * each branch shows only what it was walked to, under its .me path. Nothing is forgotten: expanding restores it all.
   */
  leafOnly?: boolean;
}

type Line = { id: string; d: string; end: { x: number; y: number } };

/**
 * The panes, with no header of their own: the address above is the trail (only the path), the level menu bar right
 * under it holds one slot per branch (LevelMenu), and ONE shared trunk (trunk.ts) joins the rail icons to the panes.
 * Fold ˅ and close ✕ are two quiet icons in each pane's corner.
 */
export default function BranchPanes({ panes, collapsed = [], onToggleCollapse, onClose, nodeId = 'GUI.branches', empty, leafOnly = false }: BranchPanesProps) {
  // under this width (of the panes' area, px) the panes stack
  const stackBelow = leafOnly ? 720 : 980;
  useFocusWide(true);
  const hover = useBranchHover();
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(0);
  const [lines, setLines] = React.useState<Line[]>([]);
  const stacked = panes.length > 1 && width > 0 && width < stackBelow;
  const key = panes.map((p) => p.id).join(',') + '|' + collapsed.join(',') + '|' + stacked + '|' + leafOnly;
  // the menu bar and the panes share one column grid, so each branch's level menu sits right over its pane
  const columns = stacked ? '1fr' : 'repeat(' + panes.length + ', minmax(0, 1fr))';

  const measure = React.useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof window === 'undefined') return;
    const w = wrap.getBoundingClientRect();
    setWidth((prev) => (Math.abs(prev - w.width) < 1 ? prev : Math.round(w.width)));
    const icons: TrunkIcon[] = []; const boxes: TrunkPane[] = [];
    for (const p of panes) {
      const el = p.anchor ? document.querySelector(p.anchor) : null;
      const pane = wrap.querySelector('[data-branch="' + p.id + '"]') as HTMLElement | null;
      if (!el || !pane) continue;
      const a = el.getBoundingClientRect(); const h = pane.getBoundingClientRect();
      if (!a.width || a.right > w.left) continue;
      icons.push({ id: p.id, x: a.right - w.left + 3, y: a.top + a.height / 2 - w.top });
      boxes.push({ id: p.id, left: h.left - w.left, top: h.top - w.top, bottom: h.bottom - w.top });
    }
    const next = trunkRoutes(icons, boxes, stacked).routes;
    setLines((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [panes, stacked]);

  React.useLayoutEffect(() => { measure(); }, [measure, key]);
  React.useEffect(() => {
    let raf = 0; const started = performance.now();
    const tick = () => { measure(); if (performance.now() - started < 1200) raf = window.requestAnimationFrame(tick); };
    raf = window.requestAnimationFrame(tick);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [measure, key]);

  // the rail icons take part in the shared hover: pointing at one lights its pane and address segments, and back
  const anchorsKey = panes.map((p) => p.id + '=' + (p.anchor ?? '')).join('|');
  React.useEffect(() => {
    const offs: (() => void)[] = [];
    for (const p of panes) {
      const el = p.anchor ? document.querySelector<HTMLElement>(p.anchor) : null;
      if (!el) continue;
      const on = () => setBranchHover(p.id); const off = () => setBranchHover(null);
      el.addEventListener('mouseenter', on); el.addEventListener('mouseleave', off);
      offs.push(() => { el.removeEventListener('mouseenter', on); el.removeEventListener('mouseleave', off); });
    }
    return () => offs.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorsKey, leafOnly]);
  React.useEffect(() => {
    const p = hover ? panes.find((x) => x.id === hover) : null;
    const el = p?.anchor ? document.querySelector<HTMLElement>(p.anchor) : null;
    if (!el) return undefined;
    el.setAttribute('data-branch-hover', '');
    const prev = el.style.boxShadow;
    el.style.boxShadow = '0 0 0 3px var(--branch-hover-ring, rgba(231,169,164,0.45))';
    return () => { el.removeAttribute('data-branch-hover'); el.style.boxShadow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover, anchorsKey]);

  return (
    <Box ref={wrapRef} data-gui-node-id={nodeId} data-gui-component="BranchPanes" data-branches={panes.map((p) => p.id).join(',')} data-branch-layout={stacked ? 'stacked' : 'side'} data-branch-leaf-only={leafOnly ? '' : undefined}
      sx={{ position: 'relative', width: '100%', boxSizing: 'border-box', pt: 1, pb: 6 }}>
      <Box component="svg" aria-hidden data-branch-lines="" data-branch-trunk={leafOnly ? undefined : String(lines.length)} sx={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', color: 'primary.main', zIndex: 1 }}>
        {/* the trunk: every route drawn in one group, so shared segments merge into one line (no doubled alpha) */}
        <g opacity={hover ? 0.45 : 0.8} style={{ transition: 'opacity 150ms' }}>
          {(leafOnly ? [] : lines).map((l) => (
            <g key={l.id} data-branch-line={l.id}>
              <path d={l.d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
              <circle cx={l.end.x} cy={l.end.y} r={3} fill="currentColor" />
            </g>
          ))}
        </g>
        {/* the hovered branch: its stub and its way along the trunk back to its rail icon */}
        {(leafOnly ? [] : lines).filter((l) => l.id === hover).map((l) => (
          <path key={'lit:' + l.id} data-branch-line-lit={l.id} d={l.d} fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinejoin="round" />
        ))}
      </Box>
      {/* the level menu: right under the address, one slot per open branch (over its pane when side by side, one row each
          when stacked). Each branch page writes its level's controls there (LevelMenu); the path above never changes for them. */}
      {!leafOnly && panes.length ? (
        <Box data-level-menu-bar="" sx={{ display: 'grid', columnGap: 2.5, rowGap: 0.5, mb: 2.25, minHeight: 22, alignItems: 'center',
          gridTemplateColumns: columns }}>
          {panes.map((p) => (
            <Box key={p.id} data-level-menu={p.id} onMouseEnter={() => setBranchHover(p.id)} onMouseLeave={() => setBranchHover(null)}
              sx={(t) => ({ display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: '4px', minWidth: 0, minHeight: 22, borderRadius: '11px', pr: '4px',
                bgcolor: hover === p.id ? alpha(t.palette.primary.main, 0.06) : 'transparent', transition: 'background-color 150ms',
                '& > :first-of-type': { ml: 0 } })}>
              {stacked ? <Box component="span" sx={{ fontFamily: 'monospace', fontSize: '0.68rem', color: 'text.disabled', mr: '4px', minWidth: 44 }}>{p.id}</Box> : null}
            </Box>
          ))}
        </Box>
      ) : null}
      {!panes.length ? (empty ?? null) : (
        <Box sx={{ display: 'grid', gap: stacked ? 3 : 2.5, alignItems: 'start', gridTemplateColumns: columns }}>
          {panes.map((p) => {
            const isCollapsed = !leafOnly && collapsed.includes(p.id);
            const lit = hover === p.id;
            return (
              <Box key={p.id} data-gui-node-id={nodeId + '.' + p.id} data-branch={p.id} data-branch-lit={lit ? '' : undefined} aria-label={p.title}
                onMouseEnter={() => setBranchHover(p.id)} onMouseLeave={() => setBranchHover(null)}
                sx={(t) => ({ position: 'relative', minWidth: 0, containerType: 'inline-size', borderRadius: 2, boxSizing: 'border-box',
                  p: leafOnly ? 0 : 1.25, pt: leafOnly ? 0 : 1.25,
                  borderLeft: leafOnly ? 'none' : '1.5px solid ' + alpha(t.palette.primary.main, lit ? 0.9 : 0.35),
                  bgcolor: lit && !leafOnly ? alpha(t.palette.primary.main, 0.035) : 'transparent',
                  transition: 'border-color 150ms, background-color 150ms',
                  animation: 'branchIn 180ms ease-out',
                  '@keyframes branchIn': { from: { opacity: 0, transform: 'translateY(-4px)' }, to: { opacity: 1, transform: 'none' } },
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none', transition: 'none' },
                  '&:hover [data-branch-corner], &:focus-within [data-branch-corner]': { opacity: 1 } })}>
                {leafOnly ? (
                  <Typography data-branch-expression={p.id} variant="caption" sx={{ display: 'block', mb: 0.75, fontFamily: 'monospace', color: 'primary.main', fontSize: '0.72rem' }}>
                    {p.expression ?? p.id}
                  </Typography>
                ) : (
                  <Box data-branch-corner={p.id} sx={{ position: 'absolute', top: 2, right: 2, zIndex: 2, display: 'flex', gap: 0.25, opacity: isCollapsed ? 1 : 0.35, transition: 'opacity 150ms' }}>
                    {onToggleCollapse ? <HeaderButton icon={isCollapsed ? 'expand_more' : 'expand_less'} label={(isCollapsed ? 'Unfold ' : 'Fold ') + p.title} onClick={() => onToggleCollapse(p.id)} /> : null}
                    {onClose ? <HeaderButton icon="close" label={'Close ' + p.title} onClick={() => onClose(p.id)} /> : null}
                  </Box>
                )}
                {isCollapsed ? (
                  // folded: one quiet line keeps its place (the walk is kept; unfold brings it back)
                  <Box component="button" type="button" onClick={() => onToggleCollapse?.(p.id)} data-branch-folded={p.id}
                    sx={{ display: 'flex', alignItems: 'center', gap: 0.75, border: 'none', bgcolor: 'transparent', color: 'text.secondary', font: 'inherit', fontSize: '0.78rem', cursor: 'pointer', p: 0, pr: 6, minHeight: 24 }}>
                    {p.icon ? <Icon name={p.icon} fontSize="1rem" /> : null}{p.title} · folded
                  </Box>
                ) : <Box sx={{ pt: leafOnly ? 0 : 2.25 }}>{p.content}</Box>}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

function HeaderButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <Box component="button" type="button" aria-label={label} title={label} onClick={onClick}
      sx={{ border: 'none', bgcolor: 'transparent', color: 'text.secondary', cursor: 'pointer', p: 0.25, display: 'flex', borderRadius: 1, '&:hover': { color: 'text.primary', bgcolor: 'action.hover' } }}>
      <Icon name={icon} fontSize="1.05rem" />
    </Box>
  );
}

/** set = green, not set = a muted ring. */

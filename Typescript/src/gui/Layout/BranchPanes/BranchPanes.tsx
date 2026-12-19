// BranchPanes.tsx — the rail as the root of a tree opened branch by branch: each open rail branch (Keys, Wallet, …) is
// a pane beside the others (stacked when narrow), joined to its rail icon by one shared trunk line. The open branches
// and their walks live with the caller (useBranchFragment). Generic: no knowledge of keys or wallets.
import * as React from 'react';
import { alpha, useTheme } from '@mui/material/styles';
import { branchColor, type BranchTone } from './branchTone';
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

export function useRailBranches(ids: readonly string[], open: readonly string[], toggle: (id: string) => void, enabled = true) {
  const set = useEnabled(React.useContext(RailBranchContext), enabled);
  const toggleRef = React.useRef(toggle);
  toggleRef.current = toggle;
  const idsKey = ids.join(','); const openKey = open.join(',');
  React.useLayoutEffect(() => {
    set?.({ ids: idsKey.split(',').filter(Boolean), open: openKey.split(',').filter(Boolean), toggle: (id) => toggleRef.current(id) });
  }, [set, idsKey, openKey]);
  React.useLayoutEffect(() => () => set?.(null), [set]);
}

/** A hook's context only when the hook is enabled (hooks are always called; a disabled one registers nothing). */
function useEnabled<T>(set: T | null, enabled: boolean): T | null { return enabled ? set : null; }

// ── The brand's side: the same tree, unfolded out of the SITE's mark ─────────────────────────────────────────────────
// The QR's icons are the person's branches (Keys, Wallet…); a site's own tree (netget: Gateway, Monad mesh, Namespaces)
// unfolds out of its BRAND the same way: the page registers its branches, the shell makes them the brand capsule's
// icons, and each open branch is a pane joined to its icon by a line (BranchPanes). Unlike the rail's entries, the
// brand's icons come from the page itself (a site's tree is the site's, the shell has no list of it).
export interface BrandBranchHost extends RailBranchHost {
  items: readonly { id: string; label: string; icon?: string }[];
}
export const BrandBranchContext = React.createContext<((host: BrandBranchHost | null) => void) | null>(null);
/** True while the brand's capsule is folded: the site's branches then show only their walked leaves (as the QR's). */
export const BrandCollapsedContext = React.createContext(false);
/**
 * The page is under the namespace's overlay (namespace @ url): the brand's branches fold away -- no panes, no icon lit --
 * without touching the page's fragment, so closing the overlay brings them back exactly as they were.
 */
export const BrandFoldedContext = React.createContext(false);
/** The selector of a brand capsule icon: a pane's line starts there. */
export const brandItemAnchor = (id: string) => '[data-gui-node-id="GUI.window.layout.marks.brand.capsule"] [data-qr-capsule-item="' + id + '"]';

export function useBrandBranches(items: BrandBranchHost['items'], open: readonly string[], toggle: (id: string) => void, enabled = true) {
  const set = useEnabled(React.useContext(BrandBranchContext), enabled);
  const toggleRef = React.useRef(toggle);
  toggleRef.current = toggle;
  const itemsKey = JSON.stringify(items); const openKey = open.join(',');
  React.useLayoutEffect(() => {
    const it = JSON.parse(itemsKey) as BrandBranchHost['items'];
    set?.({ ids: it.map((i) => i.id), items: it, open: openKey.split(',').filter(Boolean), toggle: (id) => toggleRef.current(id) });
  }, [set, itemsKey, openKey]);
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
  /** The branch's colour, a theme palette name: its rail line, its pane's edge and the accent lines inside it all take it,
   *  so the eye follows icon → line → pane by colour. Keep it per branch (stable), not per position. Default: primary. */
  tone?: BranchTone;
  content: React.ReactNode;
}

export { branchColor, type BranchTone } from './branchTone';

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
  /** The branch the address shows (acted on last): drawn at full strength; the others a step quieter until pointed at. */
  focus?: string | null;
}

/** Room left between an icon over the panes' box and the panes (the line's way out of it). */
const ICON_CLEARANCE = 20;

type Line = { id: string; d: string; end: { x: number; y: number } };

/**
 * The panes: the address above is the trail (the whole view, compact); each pane keeps one header (its title in the
 * branch's colour, its level menu — LevelMenu portals into the slot — fold ˅ and close ✕), open or folded; and ONE
 * shared trunk (trunk.ts) joins the rail icons to the panes, drawn as each pane's left edge.
 */
export default function BranchPanes({ panes, collapsed = [], onToggleCollapse, onClose, nodeId = 'GUI.branches', empty, leafOnly = false, focus = null }: BranchPanesProps) {
  // under this width (of the panes' area, px) the panes stack
  const stackBelow = leafOnly ? 720 : 980;
  useFocusWide(true);
  const hover = useBranchHover();
  const theme = useTheme();
  const toneOf = (id: string) => branchColor(theme, panes.find((p) => p.id === id)?.tone);
  // quiet: another branch is focused (or pointed at) and this one is not
  const quiet = (id: string) => (hover ? hover !== id : Boolean(focus) && panes.length > 1 && focus !== id);
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(0);
  const [lines, setLines] = React.useState<Line[]>([]);
  // the rail's side: 'right' when the QR (and its rail) is docked on the right; the trunk is then routed in mirrored
  // coordinates by the same trunkRoutes and drawn mirrored, so both sides are one geometry
  const [railSide, setRailSide] = React.useState<'left' | 'right'>('left');
  // the icons the panes come from may sit OVER this box (the brand's capsule floats in the page's corner, where the
  // QR's rail has the shell's own room): the panes then leave that side free, so every line runs out of its icon
  const [inset, setInset] = React.useState({ left: 0, right: 0 });
  const stacked = panes.length > 1 && width > 0 && width < stackBelow;
  const key = panes.map((p) => p.id).join(',') + '|' + collapsed.join(',') + '|' + stacked + '|' + leafOnly;
  // the menu bar and the panes share one column grid, so each branch's level menu sits right over its pane
  const columns = stacked ? '1fr' : 'repeat(' + panes.length + ', minmax(0, 1fr))';

  const measure = React.useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof window === 'undefined') return;
    const w = wrap.getBoundingClientRect();
    setWidth((prev) => (Math.abs(prev - w.width) < 1 ? prev : Math.round(w.width)));
    // each side measured as if it were the left one: on the right, x is taken from the wrap's right edge inward
    const sides = { left: { icons: [] as TrunkIcon[], boxes: [] as TrunkPane[] }, right: { icons: [] as TrunkIcon[], boxes: [] as TrunkPane[] } };
    const need = { left: 0, right: 0 };
    for (const p of panes) {
      const el = p.anchor ? document.querySelector(p.anchor) : null;
      if (!el) continue;
      const a = el.getBoundingClientRect();
      if (!a.width || a.right <= w.left || a.left >= w.right) continue;
      if (a.left + a.width / 2 > w.left + w.width / 2) need.right = Math.max(need.right, Math.ceil(w.right - a.left + ICON_CLEARANCE));
      else need.left = Math.max(need.left, Math.ceil(a.right - w.left + ICON_CLEARANCE));
    }
    setInset((prev) => (prev.left === need.left && prev.right === need.right ? prev : need));
    const innerLeft = w.left + need.left, innerRight = w.right - need.right;
    for (const p of panes) {
      const el = p.anchor ? document.querySelector(p.anchor) : null;
      const pane = wrap.querySelector('[data-branch="' + p.id + '"]') as HTMLElement | null;
      if (!el || !pane) continue;
      const a = el.getBoundingClientRect(); const h = pane.getBoundingClientRect();
      if (!a.width) continue;
      const y = a.top + a.height / 2 - w.top;
      if (a.right <= innerLeft + 1) {
        sides.left.icons.push({ id: p.id, x: a.right - w.left + 3, y });
        sides.left.boxes.push({ id: p.id, left: h.left - w.left, top: h.top - w.top, bottom: h.bottom - w.top });
      } else if (a.left >= innerRight - 1) {
        sides.right.icons.push({ id: p.id, x: w.right - a.left + 3, y });
        sides.right.boxes.push({ id: p.id, left: w.right - h.right, top: h.top - w.top, bottom: h.bottom - w.top });
      }
    }
    const side: 'left' | 'right' = sides.left.icons.length || !sides.right.icons.length ? 'left' : 'right';
    const next = trunkRoutes(sides[side].icons, sides[side].boxes, stacked, { offset: 3 }).routes;
    setRailSide((prev) => (prev === side ? prev : side));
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
    el.style.boxShadow = '0 0 0 3px ' + alpha(branchColor(theme, p?.tone), 0.45);
    return () => { el.removeAttribute('data-branch-hover'); el.style.boxShadow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover, anchorsKey]);

  return (
    <Box ref={wrapRef} data-gui-node-id={nodeId} data-gui-component="BranchPanes" data-branches={panes.map((p) => p.id).join(',')} data-branch-layout={stacked ? 'stacked' : 'side'} data-branch-leaf-only={leafOnly ? '' : undefined}
      sx={{ position: 'relative', width: '100%', boxSizing: 'border-box', pt: 1, pb: 6, pl: inset.left + 'px', pr: inset.right + 'px' }}>
      <Box component="svg" aria-hidden data-branch-lines="" data-branch-trunk={leafOnly ? undefined : String(lines.length)} sx={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', color: 'primary.main', zIndex: 1 }}>
        {/* the trunk: one line per branch in its colour; where they share the way they run side by side (trunk offset) */}
        <g transform={railSide === 'right' ? 'translate(' + width + ' 0) scale(-1 1)' : undefined}>
        {(leafOnly ? [] : lines).map((l) => (
          <g key={l.id} data-branch-line={l.id} style={{ color: toneOf(l.id), transition: 'opacity 150ms' }} opacity={quiet(l.id) ? 0.5 : 0.9}>
            <path d={l.d} fill="none" stroke="currentColor" strokeWidth={hover === l.id ? 2.25 : 1.5} strokeLinejoin="round" strokeLinecap="round" />
          </g>
        ))}
        </g>
      </Box>
      {!panes.length ? (empty ?? null) : (
        <Box sx={{ display: 'grid', gap: stacked ? 3 : 2.5, alignItems: 'start', gridTemplateColumns: columns }}>
          {panes.map((p) => {
            const isCollapsed = !leafOnly && collapsed.includes(p.id);
            const lit = hover === p.id;
            const color = branchColor(theme, p.tone);
            return (
              <Box key={p.id} data-gui-node-id={nodeId + '.' + p.id} data-branch={p.id} data-branch-lit={lit ? '' : undefined} aria-label={p.title}
                onMouseEnter={() => setBranchHover(p.id)} onMouseLeave={() => setBranchHover(null)}
                sx={() => ({ position: 'relative', minWidth: 0, containerType: 'inline-size', borderRadius: railSide === 'right' ? '8px 0 0 8px' : '0 8px 8px 0', boxSizing: 'border-box',
                  // the branch's colour for everything inside it (BranchLevel's accent lines read it)
                  '--branch-color': color,
                  p: leafOnly ? 0 : 1.25, pt: leafOnly ? 0 : 1.25,
                  // no border of its own: its left edge is the branch's line itself (trunk.ts draws it from the rail icon)
                  bgcolor: lit && !leafOnly ? alpha(color, 0.035) : 'transparent',
                  transition: 'border-color 150ms, background-color 150ms',
                  animation: 'branchIn 180ms ease-out',
                  '@keyframes branchIn': { from: { opacity: 0, transform: 'translateY(-4px)' }, to: { opacity: 1, transform: 'none' } },
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none', transition: 'none' },
                  '&:hover [data-branch-corner], &:focus-within [data-branch-corner]': { opacity: 1 } })}>
                {leafOnly ? (
                  <Typography data-branch-expression={p.id} variant="caption" sx={{ display: 'block', mb: 0.75, fontFamily: 'monospace', color: color, fontSize: '0.72rem' }}>
                    {p.expression ?? p.id}
                  </Typography>
                ) : (
                  // the pane's header, always there (open or folded): which branch this is, its level's menu (LevelMenu
                  // portals into the slot), fold and close. The address above says where you are; this says what it is.
                  <Box data-branch-header={p.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minHeight: 28, minWidth: 0 }}>
                    <Box component={onToggleCollapse ? 'button' : 'span'} type={onToggleCollapse ? 'button' : undefined}
                      onClick={onToggleCollapse ? () => onToggleCollapse(p.id) : undefined} title={onToggleCollapse ? (isCollapsed ? 'Unfold ' : 'Fold ') + p.title : undefined}
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.75, border: 'none', bgcolor: 'transparent', p: 0, font: 'inherit', cursor: onToggleCollapse ? 'pointer' : 'default',
                        color: color, fontWeight: 700, fontSize: '0.82rem', flexShrink: 0, opacity: isCollapsed ? 0.7 : 1 }}>
                      {p.icon ? <Icon name={p.icon} fontSize="1.05rem" /> : null}{p.title}
                    </Box>
                    <Box data-level-menu={p.id} sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: '4px', minWidth: 0, flex: 1 }} />
                    <Box data-branch-corner={p.id} sx={{ display: 'flex', gap: 0.25, flexShrink: 0, opacity: isCollapsed ? 1 : 0.45, transition: 'opacity 150ms' }}>
                      {onToggleCollapse ? <HeaderButton icon={isCollapsed ? 'expand_more' : 'expand_less'} label={(isCollapsed ? 'Unfold ' : 'Fold ') + p.title} onClick={() => onToggleCollapse(p.id)} /> : null}
                      {onClose ? <HeaderButton icon="close" label={'Close ' + p.title} onClick={() => onClose(p.id)} /> : null}
                    </Box>
                  </Box>
                )}
                {isCollapsed ? null : <Box sx={{ pt: leafOnly ? 0 : 1.25 }}>{p.content}</Box>}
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

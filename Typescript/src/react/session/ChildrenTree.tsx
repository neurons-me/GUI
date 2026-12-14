// ChildrenTree.tsx — the leaf's children, in the margin OPPOSITE the QR's rail (GRO-43, t187u/t188u): "where this content
// navigates to", names only, one level deep (grandchildren folded). Outside the focus box (it never moves the leaf);
// hidden where the margin is too narrow (the children stay in GUI.Address's ▾).
//
// An internal navigator: hovering an entry FOCUSES the content (the matching card/section scrolls into view inside the
// focus box and is highlighted, smooth unless prefers-reduced-motion); clicking navigates (the child becomes the leaf).
// Two kinds of entries: the leaf's declared child routes (their hover is the shared hover route, so GUI.Address's ▾ and
// the content's child nodes light together) and the content's own sections (elements marked data-content-section, e.g.
// one card per service key; clicking one goes to <leaf>#<id>). Hovering a card or a ▾ entry lights the tree back.
import * as React from 'react';
import GlobalStyles from '@mui/material/GlobalStyles';
import { useTheme } from '@mui/material/styles';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import { normalizeRoute, useHoverRoute } from '@/gui-internals/Contexts/LeftSidebarContext';
import type { LeafChild } from './namespaceRoutes';

/** Below this viewport width the margin cannot hold the tree beside the 34rem focus column. */
export const CHILDREN_TREE_MIN_WIDTH = 960;
const FOCUS_BOX = '[data-gui-focus-stage]';

type Section = { id: string; label: string };

function readSections(root: Element | null): Section[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>('[data-content-section]')).map((el) => ({
    id: el.dataset.contentSection || '',
    label: el.dataset.contentLabel || el.dataset.contentSection || '',
  })).filter((s) => s.id);
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function bringIntoView(el: Element | null) {
  el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
}

export interface ChildrenTreeProps {
  routes: readonly LeafChild[];
  /** the margin it sits in: opposite the QR's rail */
  side: 'left' | 'right';
  /** the leaf's path (a section's click goes to <leaf>#<id>; a change re-reads the sections) */
  leaf: string;
  onNavigate: (href: string) => void;
}

export default function ChildrenTree({ routes, side, leaf, onNavigate }: ChildrenTreeProps) {
  const theme = useTheme();
  const { hoveredRoute, setHoveredRoute } = useHoverRoute();
  const [sections, setSections] = React.useState<Section[]>([]);
  const [focused, setFocused] = React.useState<string | null>(null);

  // the content's sections, re-read as the leaf's content renders (async lists)
  React.useEffect(() => {
    const box = document.querySelector(FOCUS_BOX);
    const update = () => setSections((prev) => { const next = readSections(box); return JSON.stringify(prev) === JSON.stringify(next) ? prev : next; });
    update();
    if (!box || typeof MutationObserver === 'undefined') return undefined;
    const mo = new MutationObserver(update);
    mo.observe(box, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [leaf]);

  // the content lights the tree back: hovering a section focuses its entry
  React.useEffect(() => {
    const box = document.querySelector(FOCUS_BOX);
    if (!box) return undefined;
    const over = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-content-section]') as HTMLElement | null;
      setFocused(el?.dataset.contentSection ?? null);
    };
    const leave = () => setFocused(null);
    box.addEventListener('pointerover', over);
    box.addEventListener('pointerleave', leave);
    return () => { box.removeEventListener('pointerover', over); box.removeEventListener('pointerleave', leave); };
  }, [leaf]);

  // a focused section: highlighted (an outline: no layout shift) and brought into view
  const focusSection = React.useCallback((id: string | null, scroll: boolean) => {
    const box = document.querySelector(FOCUS_BOX);
    box?.querySelectorAll('[data-content-focused]').forEach((el) => el.removeAttribute('data-content-focused'));
    setFocused(id);
    if (!id || !box) return;
    const el = box.querySelector('[data-content-section="' + CSS.escape(id) + '"]');
    el?.setAttribute('data-content-focused', 'true');
    if (scroll) bringIntoView(el);
  }, []);

  // a hovered child route (from this tree or from GUI.Address's ▾): its node in the content comes into view
  React.useEffect(() => {
    if (!hoveredRoute) return;
    const box = document.querySelector(FOCUS_BOX);
    const el = Array.from(box?.querySelectorAll<HTMLElement>('[data-child-href]') ?? []).find((n) => normalizeRoute(n.dataset.childHref) === hoveredRoute);
    if (el) bringIntoView(el);
  }, [hoveredRoute]);

  if (!routes.length && !sections.length) return null;
  const entrySx = (lit: boolean) => ({
    display: 'flex', alignItems: 'center', gap: 0.75, width: '100%', boxSizing: 'border-box', textAlign: side === 'right' ? 'left' : 'right',
    flexDirection: side === 'right' ? 'row' : 'row-reverse',
    border: 'none', background: 'transparent', color: lit ? 'primary.main' : 'text.secondary', font: 'inherit', cursor: 'pointer',
    py: 0.375, px: 1, borderRadius: 1, bgcolor: lit ? 'action.hover' : 'transparent',
    '&:hover': { color: 'primary.main', bgcolor: 'action.hover' },
    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
  } as const);
  return (
    <>
      <GlobalStyles styles={{ '[data-content-focused="true"]': { outline: '2px solid ' + theme.palette.primary.main, outlineOffset: 2, transition: 'outline-color 120ms' } }} />
      <Box
        component="nav"
        aria-label="Children"
        data-gui-node-id="GUI.window.layout.children"
        data-gui-component="ChildrenTree"
        data-children-side={side}
        sx={{
          position: 'fixed', zIndex: 3, top: 96, [side]: 16, width: 176, maxHeight: 'calc(100vh - 192px)', overflowY: 'auto',
          display: 'none', ['@media (min-width: ' + CHILDREN_TREE_MIN_WIDTH + 'px)']: { display: 'block' },
          borderLeft: side === 'right' ? '1px solid' : 'none', borderRight: side === 'left' ? '1px solid' : 'none', borderColor: 'divider',
        }}
      >
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {routes.map((c) => {
            const name = c.route.split('/').pop() || c.text;
            const lit = hoveredRoute === normalizeRoute(c.href) || hoveredRoute === normalizeRoute(c.route);
            return (
              <li key={'r:' + c.route}>
                <Box
                  component="button" type="button"
                  data-gui-node-id={'GUI.window.layout.children.' + name.replace(/^\./, '')}
                  data-hover-synced={lit ? 'true' : undefined}
                  onPointerEnter={() => setHoveredRoute(c.href)}
                  onPointerLeave={() => setHoveredRoute(null)}
                  onFocus={() => setHoveredRoute(c.href)}
                  onBlur={() => setHoveredRoute(null)}
                  onClick={() => onNavigate(c.href)}
                  sx={entrySx(lit)}
                >
                  <Typography variant="caption" component="span" sx={{ flex: 1, fontWeight: 600 }}>{c.text}</Typography>
                  {c.folded ? <Typography variant="caption" component="span" aria-label={c.folded + ' more'} sx={{ opacity: 0.6 }}>{side === 'right' ? '▸' : '◂'}</Typography> : null}
                </Box>
              </li>
            );
          })}
          {sections.map((s) => {
            const lit = focused === s.id;
            return (
              <li key={'s:' + s.id}>
                <Box
                  component="button" type="button"
                  data-gui-node-id={'GUI.window.layout.children.' + s.id}
                  data-hover-synced={lit ? 'true' : undefined}
                  onPointerEnter={() => focusSection(s.id, true)}
                  onPointerLeave={() => focusSection(null, false)}
                  onFocus={() => focusSection(s.id, true)}
                  onBlur={() => focusSection(null, false)}
                  onClick={() => onNavigate(leaf + '#' + s.id)}
                  sx={entrySx(lit)}
                >
                  <Typography variant="caption" component="span" sx={{ flex: 1 }}>{s.label}</Typography>
                </Box>
              </li>
            );
          })}
        </Box>
      </Box>
    </>
  );
}

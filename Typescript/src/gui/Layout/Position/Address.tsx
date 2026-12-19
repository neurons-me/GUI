// Address — where you are, drawn once: a root (the namespace, or a site's host) and the path under it, every level
// with its own ▾ when that level is declared. One component for every bar that draws a place (Address-Design.md):
// the namespace's own page (Storybook Getting Started/Namespace, case 1) and a site with .GUI (case 2). A page without
// .GUI owns its bar (case 3) and draws no address of .GUI's.
//
// The measures were taken on the ink, in a real browser (/.me/docs/Syntax.html, 2026-12-10), and are kept here so no
// page draws them differently:
//   - ONE separator between pages: "/" ("#" before a place inside the page) in the address's own monospace, text.disabled, aria-hidden. A second glyph (the body font's
//     "/", taller than the letters) read as a second meaning.
//   - ≈ 4px of ink air on both sides of every "/" and ▾: the glyph's own bearing (~2px in a 13px mono) + ADDRESS.sepMx.
//   - A name that starts with "." (.me): the mono dot sits mid-cell, ~1.5px further than a letter's ink; pulled back.
//   - The root and the path are ONE address (`host / .me / Docs`), the same rhythm from the first letter to the last.
//   - The ▾ is cropped to its own ink (6 × 3.75, under the x-height), so its box IS its ink and no negative margin is
//     needed. Its hit area reaches back over its own part only: a hit area or a margin past the address's end makes
//     the address "overflow" by a few pixels and collapses its middle parts at any width.
//   - Current part: text.primary, 600. Links: primary.main. When the address does not fit, the middle parts collapse to
//     "…" (a link to the parent) and the last one stays whole.
// tests/integration/address.browser.test.mjs measures those gaps and fails when they drift.
import React from 'react';
import { alpha } from '@mui/material/styles';
import { compactExpression, compactWalks, type CompactNode, type OpenBranch } from '@/gui/Layout/BranchPanes/branchPath';
import { branchColor, type BranchTone } from '@/gui/Layout/BranchPanes/branchTone';
import ButtonBase from '@mui/material/ButtonBase';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { Box } from '@/gui/Atoms';
import { normalizeRoute, useHoverRoute } from '@/gui-internals/Contexts/LeftSidebarContext';

/** One part of the address as drawn. `href` absent or null: this page (the current part). */
/**
 * One part of the address as drawn. `href` absent or null: this page (the current part). `fragment`: a place INSIDE the
 * page before it (the URL's `#…`), drawn after a "#" instead of a "/": the same page, not another one.
 */
export type AddressPart = { text: string; href?: string | null; title?: string; fragment?: boolean };
/** One entry of a level's ▾. `onSelect` (instead of navigating) for entries that are not pages, e.g. a link to switch to. */
export type AddressLevelItem = { text: string; href?: string; current?: boolean; onSelect?: () => void; title?: string };
export type AddressLevel = readonly AddressLevelItem[];

export type AddressProps = {
  /** Where the address starts: the namespace (the page IS it) or the site's host. */
  root: AddressPart & { kind: 'namespace' | 'host' };
  /** The path under the root, in order. The last one without `href` is this page. */
  parts?: readonly AddressPart[];
  /**
   * The pages beside a part: what its ▾ lists. `index` -1 is the root, 0.. the parts. Return null when the level is not
   * declared: no ▾ there (the rule is the same for every part). Declared by whoever owns the level, never guessed.
   */
  levelOf?: (index: number, part: AddressPart) => AddressLevel | null | undefined;
  /** In-app navigation (a router): called instead of following `href`. Return false to let the browser follow it. */
  onNavigate?: (href: string, event: React.MouseEvent) => boolean | void;
  /** Leave the root out below this width (the path then starts at "/"), as a site's host is on phones. */
  hideRootBelow?: 'sm' | 'md';
  /** The full, unambiguous position (copied, read out): the address's title. */
  title?: string;
  /**
   * What follows the parts, written as is (` @ localhost:6006/netget`): the site's place when the address is the
   * namespace's and the page is a site over it (Case 2). The namespace's parts come first, then where it is seen.
   */
  after?: string;
  'data-gui-node-id'?: string;
  /**
   * Out of focus: two addresses on screen (the namespace's beside the QR, the site's beside its brand), the one the
   * person is not acting on reads in gray; the pointer on it brings its colours back. Default: in focus.
   */
  muted?: boolean;
  /**
   * A page drawing rail branches: right after the root, the address writes the whole open view in its COMPACT form
   * (branchPath compactExpression) — `ns / keys.facebook + wallet.ethereum.{mainnet, sepolia}` — in the rail's order
   * (a click never moves the text under the pointer), the focus in bold, each branch in its own colour. Every step is a place: clicking it goes there (what was open below closes).
   * The page's fragment keeps the canonical union; this is only how it reads. The panes carry no trail of their own.
   */
  branches?: readonly OpenBranch[];
  /** Each branch's colour (a theme palette name, as its pane and lines use). */
  branchTones?: Readonly<Record<string, BranchTone>>;
  /** The focused branch (its address walk's last step is bold). Default: the first. */
  branchFocus?: string | null;
  onGoBranch?: (id: string, path: string[]) => void;
  /** The branch the pointer is on (rail icon, pane or here): its steps are lit. */
  hoveredBranch?: string | null;
  onHoverBranch?: (id: string | null) => void;
};

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
/** The address's measures (CSS px), as measured on the ink. */
export const ADDRESS = {
  fontSize: { xs: 12, sm: 13 },
  /** Margin on each side of the "/" glyph: with its ~2px bearing, ≈ 4px of ink air. */
  sepMxPx: 2,
  /** "#" fills its cell (≈ 1px of bearing, "/" has ≈ 2): its own margins give it the same ≈ 4px of ink air. */
  hashMlPx: 2.5,
  hashMrPx: 3.5,
  /** A name starting with "." is pulled back by this much (the mono dot's own air). */
  dotPullPx: -1.5,
  /** The ▾, cropped to its ink. */
  chevron: { width: 6, height: 3.75, mlPx: 3, mrPx: 1.5 },
} as const;

const textSx = { fontFamily: MONO, fontSize: ADDRESS.fontSize, letterSpacing: 0, lineHeight: 1.6 } as const;
const linkSx = { ...textSx, color: 'primary.main', fontWeight: 400, textDecoration: 'none', '&:hover': { textDecoration: 'underline' }, flexShrink: 0 } as const;
const currentSx = { ...textSx, color: 'text.primary', fontWeight: 600, flexShrink: 0 } as const;
const SEP_SX = { ...textSx, color: 'text.disabled', mx: `${ADDRESS.sepMxPx}px`, flexShrink: 0, fontWeight: 400 } as const;
const HASH_SX = { ...SEP_SX, mx: 0, ml: `${ADDRESS.hashMlPx}px`, mr: `${ADDRESS.hashMrPx}px` } as const;
const dotPull = (text: string) => (text.startsWith('.') ? { ml: `${ADDRESS.dotPullPx}px` } : null);

const CHEVRON = (
  <svg viewBox="6 8.5 12 7.5" width={ADDRESS.chevron.width} height={ADDRESS.chevron.height} fill="currentColor" aria-hidden="true" style={{ display: 'block' }}>
    <path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z" />
  </svg>
);

let menuSeq = 0;
// Every ▾ and every entry of its menu is a .GUI node (GRO-39): <address>.level.<part>, <address>.level.<part>.<entry>.
const entrySlug = (text: string) => String(text || '').trim().toLowerCase().replace(/^\.+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'entry';
function LevelMenu({ label, items, onNavigate, links = false, nodeId }: { label: string; items: AddressLevel; onNavigate?: AddressProps['onNavigate']; links?: boolean; nodeId?: string }) {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  // Inside a strip of its own (the docked QR's GUI.Address pill, GRO-39) the menu drops clear of the strip's edge -- below it,
  // or above it when the strip sits in the lower half -- never over the pill. Elsewhere: just under the ▾.
  const [drop, setDrop] = React.useState<{ gap: number; up: boolean }>({ gap: 4, up: false });
  const openAt = (el: HTMLElement) => {
    const host = el.closest('[data-qr-capsule-address]');
    if (host && typeof window !== 'undefined') {
      const h = host.getBoundingClientRect();
      const c = el.getBoundingClientRect();
      const up = h.top + h.height / 2 > window.innerHeight / 2;
      setDrop({ gap: Math.max(4, Math.round((up ? c.top - h.top : h.bottom - c.bottom) + 6)), up });
    } else setDrop({ gap: 4, up: false });
    setAnchor(el);
  };
  const id = React.useMemo(() => `gui-address-level-${++menuSeq}`, []);
  // cross-highlight with the sidebar: hovering/focusing an entry lights the sidebar entry that leads to the same route
  const { hoveredRoute, setHoveredRoute } = useHoverRoute();
  // what THIS menu set (an entry hovered or focused): leaving the list clears only that, never a hover a capsule icon has
  // just set (the pointer enters the icon before the list's mouseleave fires)
  const mine = React.useRef<string | null>(null);
  const latest = React.useRef<string | null>(null);
  latest.current = hoveredRoute;
  const setMine = (href: string) => { mine.current = normalizeRoute(href); setHoveredRoute(href); };
  const clearHover = () => {
    const was = mine.current;
    mine.current = null;
    if (!was) return;
    // after the pointer's other events ran: a capsule icon entered a moment ago owns the hover now
    setTimeout(() => { if (latest.current === was) setHoveredRoute(null); }, 0);
  };
  // Inside the docked QR's address strip (GRO-39) the menu lets the pointer through to the capsule beside it, so pointing
  // at a capsule icon lights the matching row (and the reverse); a press outside the menu still closes it.
  const inCapsule = !!anchor?.closest('[data-qr-capsule-address]');
  const paperRef = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    if (!anchor || !inCapsule) return undefined;
    const onDown = (e: PointerEvent) => {
      const path = e.composedPath();
      if (paperRef.current && path.includes(paperRef.current)) return;
      if (path.includes(anchor)) return; // the ▾ toggles itself
      setAnchor(null); setHoveredRoute(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [anchor, inCapsule, setHoveredRoute]);
  const close = () => { setAnchor(null); clearHover(); };
  React.useEffect(() => () => setHoveredRoute(null), [setHoveredRoute]);
  // the namespace's level is the person's open links, not pages
  const name = links ? `Your links (${label})` : `Pages at the same level as ${label}`;
  return (
    <>
      <ButtonBase
        aria-label={name}
        title={links ? 'Your links' : 'Same level'}
        aria-haspopup="menu"
        aria-expanded={anchor ? 'true' : 'false'}
        aria-controls={anchor ? id : undefined}
        data-address-level={label}
        data-gui-node-id={nodeId}
        data-gui-component="address-level"
        onClick={(e) => { if (anchor) setAnchor(null); else openAt(e.currentTarget); }}
        sx={{
          color: 'text.secondary', p: 0, ml: `${ADDRESS.chevron.mlPx}px`, mr: `${ADDRESS.chevron.mrPx}px`,
          width: ADDRESS.chevron.width, minWidth: ADDRESS.chevron.width, height: 12, borderRadius: 1, flexShrink: 0, overflow: 'visible',
          // the hit area reaches back over its own part only, never past the address's end
          '&::before': { content: '""', position: 'absolute', inset: { xs: '-10px 0 -10px -12px', sm: '-6px 0 -6px -6px' } },
          '&:hover': { color: 'text.primary' },
        }}
      >
        {CHEVRON}
      </ButtonBase>
      <Menu
        id={id}
        anchorEl={anchor}
        open={!!anchor}
        onClose={close}
        marginThreshold={8}
        {...(inCapsule ? { disableEnforceFocus: true, disableScrollLock: true } : null)}
        anchorOrigin={{ vertical: drop.up ? 'top' : 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: drop.up ? 'bottom' : 'top', horizontal: 'left' }}
        slotProps={{ list: { 'aria-label': name, dense: true, 'data-address-level-menu': label, ...(nodeId ? { 'data-gui-node-id': nodeId + '.menu' } : null), onMouseLeave: clearHover, onBlur: (e: React.FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) clearHover(); } }, root: inCapsule ? { style: { pointerEvents: 'none' } } : undefined, backdrop: inCapsule ? { style: { pointerEvents: 'none' } } : undefined, paper: { ref: paperRef, sx: { ...(inCapsule ? { pointerEvents: 'auto' } : null), ...(drop.up ? { mt: (-drop.gap) + 'px' } : { mt: drop.gap + 'px' }), minWidth: 200, maxWidth: 'calc(100vw - 16px)' } } } as any}
      >
        {items.map((it) => (
          <MenuItem
            key={`${it.text}|${it.href ?? ''}`}
            {...(it.href && !it.onSelect ? { component: 'a', href: it.href } : {})}
            selected={!!it.current}
            aria-current={it.current ? 'page' : undefined}
            data-address-level-item={it.text}
            data-hover-synced={it.href && hoveredRoute && normalizeRoute(it.href) === hoveredRoute ? 'true' : undefined}
            {...(nodeId ? { 'data-gui-node-id': nodeId + '.' + entrySlug(it.text) } : null)}
            title={it.title}
            onMouseEnter={it.href ? () => setMine(it.href!) : undefined}
            onFocus={it.href ? () => setMine(it.href!) : undefined}
            onClick={(e: React.MouseEvent) => {
              close();
              if (it.onSelect) { e.preventDefault(); it.onSelect(); return; }
              if (it.href && onNavigate && onNavigate(it.href, e) !== false) e.preventDefault();
            }}
            sx={{ '&[data-hover-synced="true"]': { bgcolor: 'action.hover' }, fontFamily: MONO, fontSize: 13, minHeight: 36, gap: 1, color: it.current ? 'text.primary' : 'text.secondary', fontWeight: it.current ? 700 : 400, whiteSpace: 'normal' }}
          >
            <Box component="span" aria-hidden="true" sx={{ width: 8, flexShrink: 0, color: 'primary.main' }}>{it.current ? '•' : ''}</Box>
            {it.text}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export default function Address({ root, parts: partsProp = [], levelOf, onNavigate, hideRootBelow, title, after, 'data-gui-node-id': nodeId = 'GUI.window.layout.address', muted = false,
  branches, branchTones, branchFocus = null, onGoBranch, hoveredBranch = null, onHoverBranch }: AddressProps) {
  const drawBranches = Boolean(branches && branches.length);
  // with branches, the page and its fragment are not repeated: the branches' own paths follow the root
  const parts = drawBranches ? [] : partsProp;
  const all: AddressPart[] = [root, ...parts];
  const last = all.length - 1;
  // when the address does not fit, its middle parts collapse to "…": measured once per change, as drawn in full
  const boxRef = React.useRef<HTMLElement>(null);
  const [mode, setMode] = React.useState<'measure' | 'full' | 'col'>('measure');
  const key = all.map((p) => `${p.text}|${p.href ?? ''}`).join('/') + '|' + (branches ?? []).map((b) => compactExpression(b.id, b.walks ?? [b.path])).join('+');
  React.useLayoutEffect(() => { setMode('measure'); }, [key]);
  React.useEffect(() => {
    const re = () => setMode('measure');
    window.addEventListener('resize', re);
    const fonts = (document as any).fonts;
    if (fonts && fonts.ready) fonts.ready.then(re);
    return () => window.removeEventListener('resize', re);
  }, []);
  React.useLayoutEffect(() => {
    const b = boxRef.current;
    if (mode === 'measure' && b) setMode(b.scrollWidth > b.clientWidth + 1 ? 'col' : 'full');
  }, [mode]);
  // what stays whole when the address collapses: the last part, and the page before it when the last is a fragment
  const tailStart = last > 0 && all[last].fragment ? last - 1 : last;
  const col = mode === 'col' && tailStart > 1;
  // nothing in the middle to collapse (root / page): the root gives way instead, its whole text kept as the title
  const colRoot = mode === 'col' && tailStart === 1;

  const follow = (href: string) => (e: React.MouseEvent) => { if (onNavigate && onNavigate(href, e) !== false) e.preventDefault(); };
  // "/" between pages; "#" before a place inside the page (the same glyph face, size and air)
  const sep = (k: string, glyph = '/') => <Box component="span" key={k} aria-hidden="true" data-address-sep={glyph} sx={glyph === '#' ? HASH_SX : SEP_SX}>{glyph}</Box>;
  const rootHide = hideRootBelow ? { display: { xs: 'none', [hideRootBelow]: 'inline-flex' } } : null;

  const nodes: React.ReactNode[] = [];
  all.forEach((p, i) => {
    const hidden = col && i > 0 && i < tailStart;
    if (hidden) {
      if (i === 1) {
        const parent = all[tailStart - 1];
        nodes.push(sep(`sep${i}`));
        nodes.push(parent.href
          ? <Box key="ell" component="a" href={parent.href} onClick={follow(parent.href)} title={all.slice(1, tailStart).map((x) => x.text).join(' / ')} sx={linkSx}>…</Box>
          : <Box key="ell" component="span" sx={currentSx}>…</Box>);
      }
      return;
    }
    // the root may be hidden on narrow screens: the path then starts at "/", which stays
    const isRoot = i === 0;
    if (i > 0) nodes.push(sep(`sep${i}`, p.fragment ? '#' : '/'));
    const own = { ...dotPull(p.text) };
    const level = levelOf ? levelOf(i - 1, p) : null;
    if (isRoot && colRoot) {
      nodes.push(<Box key="part0" component={p.href ? 'a' : 'span'} href={p.href ?? undefined} onClick={p.href ? follow(p.href) : undefined} title={p.text} data-address-part="root" sx={p.href ? linkSx : currentSx}>…</Box>);
      return;
    }
    const body = p.href
      ? <Box component="a" href={p.href} onClick={follow(p.href)} title={p.title} sx={{ ...linkSx, ...own }}>{p.text}</Box>
      : <Box component="span" aria-current={p.fragment ? 'location' : 'page'} title={p.title} sx={{ ...currentSx, ...own }}>{p.text}</Box>;
    nodes.push(
      <Box key={`part${i}`} component="span" data-address-part={isRoot ? 'root' : String(i - 1)} data-address-fragment={p.fragment ? '' : undefined} sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, ...(isRoot && rootHide ? rootHide : null) }}>
        {body}
        {level && level.length ? <LevelMenu label={p.text} items={level} onNavigate={onNavigate} links={isRoot && root.kind === 'namespace'} nodeId={nodeId + '.level.' + (isRoot ? 'root' : String(i - 1))} /> : null}
      </Box>,
    );
  });

  if (drawBranches && branches) {
    nodes.push(sep('sep-branches'));
    const focusId = branchFocus ?? branches[0]?.id;
    branches.forEach((b, bi) => {
      const lit = hoveredBranch === b.id;
      const focused = b.id === focusId;
      const color = (t: any) => branchColor(t, branchTones?.[b.id]);
      // the address walk of this branch: its last step is where you are (bold); every other step is a link
      const here = b.path.join('\u0001');
      const step = (key: string, text: string, path: string[]) => {
        const current = focused && path.join('\u0001') === here;
        return current ? (
          <Box key={key} component="span" aria-current="location" data-address-step={b.id + ':' + path.join('.')} sx={(t: any) => ({ ...currentSx, color: color(t) })}>{text}</Box>
        ) : (
          <Box key={key} component="button" type="button" data-address-step={b.id + ':' + path.join('.')} title={'Go to ' + [b.id, ...path].join('.')}
            onClick={() => onGoBranch?.(b.id, path)}
            sx={(t: any) => ({ ...linkSx, border: 'none', bgcolor: 'transparent', p: 0, cursor: 'pointer', color: alpha(color(t), 0.85), '&:hover': { color: color(t), textDecoration: 'underline' } })}>{text}</Box>
        );
      };
      const dot = (key: string) => <Box key={key} component="span" aria-hidden="true" data-address-sep="." sx={{ ...SEP_SX, mx: '1px' }}>.</Box>;
      const punct = (key: string, text: string) => <Box key={key} component="span" aria-hidden="true" sx={{ ...SEP_SX, mx: text === ', ' ? 0 : '1px', whiteSpace: 'pre' }}>{text}</Box>;
      // the compact tree: one child goes on with a dot, a fork opens braces
      const write = (list: readonly CompactNode[], k: string): React.ReactNode[] => {
        if (!list.length) return [];
        if (list.length === 1) { const n = list[0]; return [dot(k + 'd'), step(k + 's', n.step, n.path), ...write(n.children, k + '.0')]; }
        return [dot(k + 'd'), punct(k + 'o', '{'), ...list.flatMap((n, i) => [...(i ? [punct(k + 'c' + i, ', ')] : []), step(k + 's' + i, n.step, n.path), ...write(n.children, k + '.' + i)]), punct(k + 'e', '}')];
      };
      if (bi > 0) nodes.push(<Box key={'union:' + b.id} component="span" aria-hidden="true" data-address-sep="+" sx={{ ...SEP_SX, mx: '6px' }}>+</Box>);
      nodes.push(
        <Box key={'branch:' + b.id} component="span" data-address-branch={b.id} data-address-branch-lit={lit ? '' : undefined}
          title={compactExpression(b.id, b.walks ?? [b.path])}
          onMouseEnter={() => onHoverBranch?.(b.id)} onMouseLeave={() => onHoverBranch?.(null)}
          sx={(t: any) => ({ display: 'inline-flex', alignItems: 'center', flexShrink: 0, borderRadius: '4px', px: '2px',
            opacity: focused || lit ? 1 : 0.75, bgcolor: lit ? alpha(color(t), 0.16) : 'transparent', transition: 'background-color 150ms, opacity 150ms' })}>
          {step('root', b.id, [])}
          {write(compactWalks(b.walks ?? [b.path]), 'n')}
        </Box>,
      );
    });
  }

  return (
    <Box
      ref={boxRef}
      component="span"
      data-gui-node-id={nodeId}
      data-address-root={root.kind}
      data-address-focus={muted ? 'muted' : 'focus'}
      title={title}
      sx={{ transition: 'filter 150ms, opacity 150ms', ...(muted ? { filter: 'grayscale(1)', opacity: 0.6, '&:hover, &:focus-within': { filter: 'none', opacity: 1 } } : null),
        display: 'inline-flex', alignItems: 'center', minWidth: 0, maxWidth: '100%', overflowX: 'auto', whiteSpace: 'nowrap', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' }, verticalAlign: 'middle' }}
    >
      {nodes}
      {after ? <Box component="span" data-address-after="" sx={{ ...SEP_SX, ml: '6px', whiteSpace: 'pre', flexShrink: 0 }}>{after.trim()}</Box> : null}
    </Box>
  );
}

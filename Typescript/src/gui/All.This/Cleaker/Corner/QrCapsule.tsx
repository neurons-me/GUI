// QrCapsule.tsx — the docked QR's railview (GRO-35, GRO-37): its icons and its address, unfolded out of the QR itself.
//
// GRO-37: the vertical side is ONE track with every icon (Search, Keys, Wallet, Profile, Contacts | Expand, Settings,
// .me, Sign out); the horizontal side is GUI.Address (the me:// URI) in a strip flush with the QR.
//
// GRO-41, the surface rule (framed): inside .GUI -- the page IS the namespace (Case 1) -- nothing is boxed: the address is
// bare typography + its ▾ beside the QR and the icons deploy free (framed=false, the default). Over a host site that is
// not the namespace's own page, framed=true gives the address strip its glass pill + contour and the icon track a glass
// box, so the namespace reads apart from whatever page is underneath.
//
// The visual language is the Theme launcher's rail (ThemeLauncher.tsx): one element that grows out of its trigger, 44px
// rings for each icon (the rail's RAIL_RING) with the same accent ring + outline on hover / focus, and the same motion --
// the track goes 0fr -> 1fr with opacity, with the theme's entering / leaving durations and its easeInOut
// (prefers-reduced-motion: none).
// GRO-40: the track itself has NO box (no background, border or contour): only the icons deploy, each one a small glass
// disc (useGlassSurface) so it reads over whatever page is under it, and each with the rail's zoom-focus on hover / focus
// (the Theme collection's Dock magnification, see DOCK_PEAK below).
//
// Where it goes is qrCapsulePlan.ts: along the sides of the QR that point into the page from its corner (down / up for the
// identity's entries, right / left for the QR's own actions), never over GUI.Address and never past the viewport.
// GRO-38: the capsule is a TREE walked from the QR. Level 'root' is the identity's capsule; ⚙ advances it one level into
// the .GUI Settings tree ('gui': ← Back, Position, Themes), the QR staying where it is as the one anchor. The first item
// is always the one nearest the QR (a capsule going up lists from its far end back toward the QR), so ← sits beside the
// QR in every corner. When the QR hops to another corner (QR.Position) the capsule and the address strip re-plan along
// the new corner's sides on the next frames, following the QR wherever it lands.
// Everything is a .GUI node: the capsule, each of its two tracks and every icon carry data-gui-node-id and register with
// the selection runtime, so the inspector and the .GUI Grid see them.
import * as React from 'react';
import { alpha } from '@mui/material/styles';
import Box from '@/gui/Atoms/Box/Box';
import IconButton from '@/gui/Atoms/IconButton/IconButton';
import Icon from '@/gui/Atoms/Icon/Icon';
import { useRegisterGuiNode } from '@/runtime/selection';
import { normalizeRoute, useHoverRoute } from '@/gui-internals/Contexts/LeftSidebarContext';
import { useGlassSurface } from '@/gui/Theme/useGlassSurface';
import { DOCK_LEAVE_MS, DOCK_TRACK_MS, useDockMagnify } from '@/gui/Theme/dockMagnify';
import type { GlassSurface } from '@/gui/Theme/glassSurface';
import type { MarkCorner } from '@/gui/Layout/Position/placeMarks';
import {
  CAPSULE_DIVIDER, CAPSULE_GAP, CAPSULE_ITEM, CAPSULE_PAD, capsuleThickness, planQrCapsule,
  type CapsulePlacement, type CapsuleRect, type QrCapsulePlan,
} from './qrCapsulePlan';

export type QrCapsuleItem = {
  id: string;
  label: string;
  icon: string;
  onSelect: () => void;
  active?: boolean;
  /** data-gui-component of the icon (link, settings, action). */
  component?: string;
  /** The bare arrow (← Back): an aria-label only, no word and no tooltip (Sui's bare-arrow rule). */
  bare?: boolean;
  /**
   * The place this entry leads to (GRO-39). Hover is linked with GUI.Address's ▾ through it: hovering or focusing the
   * ▾'s entry for the same place lights this icon, and hovering this icon lights that entry (useHoverRoute).
   */
  href?: string;
  /** A keyboard shortcut for the same action (aria-keyshortcuts; shown in the tooltip, never in the name). */
  shortcut?: string;
};

export interface QrCapsuleProps {
  open: boolean;
  onClose: () => void;
  /** The docked QR (its box is where the capsules grow from; a press on it is the QR's own, never "outside"). */
  anchorRef: React.RefObject<HTMLElement | null>;
  /** The entries' accessible name (default: `.me entries`, or the .GUI level). A site brand's capsule names its site. */
  label?: string;
  corner: MarkCorner;
  /** The identity's entries (the vertical capsule). */
  entries: QrCapsuleItem[];
  /** The QR's own actions (the horizontal capsule, or the end of the vertical one when there is no room). */
  actions: QrCapsuleItem[];
  /** Where the actions sit along the line: the far edge (default) or right past the entries (qrCapsulePlan footAt). */
  footAt?: 'far' | 'near';
  /** GUI.Address (the me:// URI), unfolded along the QR's horizontal side. */
  address?: React.ReactNode;
  /** Room left between the QR and its address, for what sits beside the QR in its row (its root tools: 🔍 ⚙). */
  addressInset?: number;
  nodeId?: string;
  /** The tree level the capsule shows (GRO-38): 'root' (the identity's) or a deeper one such as 'gui' (Settings). */
  level?: string;
  /**
   * A press outside folds the capsule (railview). Inside a deeper level (Settings) the page under it is that level's
   * own view, so a press there must never fold the tree: only ← (onClose) or Escape climb back.
   */
  dismissOnOutside?: boolean;
  /**
   * GRO-41: the surface. false (default, inside .GUI / Case 1): no pill, border, shadow or blur around GUI.Address or the
   * icon track. true (embedded over a host site): glass pill + contour on the address and a glass box on the track.
   */
  framed?: boolean;
}

/**
 * GRO-40: the zoom-focus of the Theme collection's rail (ThemeLauncher.tsx useThemeDock): the same Dock magnification
 * (useDockMagnify, cosine falloff, transform-only), capped at the rail's own peak of 1.3 -- the icon under the pointer
 * grows to 1.3x, its neighbours swell a little less, the grown one rises above the rest (z-index = scale * 100), over
 * DOCK_TRACK_MS (100ms) while tracking and DOCK_LEAVE_MS (150ms) when the pointer leaves, ease-out. prefers-reduced-motion:
 * no scale. Keyboard focus and the ▾'s synced hover show the same peak (CSS, below), so every way of "pointing at" an icon
 * looks alike.
 */
export const DOCK_PEAK = 1.3;
/** Room kept around the icons so a grown one (and its accent ring + glow) is never clipped by the fold's overflow. */
export const CAPSULE_HALO = 12;

const toRect = (r: DOMRect): CapsuleRect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

function useReducedMotion() {
  const [reduced, setReduced] = React.useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  React.useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    if (!mq) return undefined;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

function CapsuleButton({ item, nodeId, glass }: { item: QrCapsuleItem; nodeId: string; glass: GlassSurface }) {
  useRegisterGuiNode(nodeId, item.component ?? 'action');
  const { hoveredRoute, setHoveredRoute } = useHoverRoute();
  const own = normalizeRoute(item.href);
  const synced = !!own && hoveredRoute === own;
  return (
    <IconButton
      type="button"
      role="menuitem"
      aria-label={item.label}
      aria-keyshortcuts={item.shortcut ? item.shortcut.replace('⌘', 'Meta+') : undefined}
      title={item.bare ? undefined : item.label + (item.shortcut ? ' (' + item.shortcut + ')' : '')}
      aria-current={item.active ? 'page' : undefined}
      data-gui-node-id={nodeId}
      data-gui-component={item.component ?? 'action'}
      data-qr-capsule-item={item.id}
      data-hover-synced={synced ? 'true' : undefined}
      onPointerEnter={own ? () => setHoveredRoute(own) : undefined}
      onPointerLeave={own ? () => setHoveredRoute(null) : undefined}
      onFocus={own ? () => setHoveredRoute(own) : undefined}
      onBlur={own ? () => setHoveredRoute(null) : undefined}
      onClick={() => { if (own) setHoveredRoute(null); item.onSelect(); }}
      sx={(t: any) => {
        const zoom = 'scale(max(var(--qr-dock, 1), ' + DOCK_PEAK + '))';
        return {
          width: CAPSULE_ITEM, height: CAPSULE_ITEM, minWidth: CAPSULE_ITEM, flex: 'none', p: 0,
          position: 'relative',
          // no box around the icons: each one is its own small glass disc (so it reads over any page), and only that
          bgcolor: glass.glass.bgcolor,
          backdropFilter: glass.glass.backdropFilter, WebkitBackdropFilter: glass.glass.WebkitBackdropFilter,
          border: '1px solid', borderColor: item.active ? 'primary.main' : 'divider', borderRadius: '999px',
          boxShadow: item.active ? 'inset 0 0 0 1px ' + t.palette.primary.main : 'none',
          color: item.active ? glass.accent : glass.mutedInk,
          outline: '1.5px solid transparent', outlineOffset: '1.5px',
          // the Dock: --qr-dock (set by the track's pointer tracking) is the scale; transform only, nothing reflows
          transform: 'scale(var(--qr-dock, 1))', transformOrigin: 'center',
          transition: 'border-color 160ms ease-out, outline-color 160ms ease-out, color 160ms ease-out, box-shadow 160ms ease-out, transform var(--qr-dock-ms, ' + DOCK_TRACK_MS + 'ms) ease-out',
          '&:hover': { bgcolor: glass.glass.bgcolor },
          // pointing at it (hover), tabbing to it, or hovering the ▾ entry that leads here (data-hover-synced): one look
          '&:hover, &:focus-visible, &[data-hover-synced="true"]': {
            borderColor: 'primary.main', outlineColor: 'primary.main', color: glass.ink, transform: zoom, zIndex: 150,
            boxShadow: '0 4px 14px ' + alpha(t.palette.primary.main, 0.38) + (item.active ? ', inset 0 0 0 1px ' + t.palette.primary.main : ''),
          },
          '@media (prefers-reduced-motion: reduce)': { transition: 'none', transform: 'none', '&:hover, &:focus-visible, &[data-hover-synced="true"]': { transform: 'none' } },
        };
      }}
    >
      <Icon name={item.icon} fontSize="1.25rem" />
    </IconButton>
  );
}

function Track({
  placement, items, tail, open, nodeId, reduced, label, level, framed = false,
}: {
  level: string;
  framed?: boolean;
  placement: CapsulePlacement;
  items: QrCapsuleItem[];
  tail?: QrCapsuleItem[];
  open: boolean;
  nodeId: string;
  reduced: boolean;
  label: string;
}) {
  useRegisterGuiNode(nodeId, 'capsule');
  const glass = useGlassSurface();
  const vertical = placement.side === 'down' || placement.side === 'up';
  const dockApply = React.useCallback((els: Array<HTMLElement | null>, scales: number[], leaving: boolean) => {
    const ms = leaving ? DOCK_LEAVE_MS : DOCK_TRACK_MS;
    els.forEach((el, i) => {
      if (!el) return;
      const s = 1 + ((scales[i] ?? 1) - 1) * ((DOCK_PEAK - 1) / 0.48);
      el.style.setProperty('--qr-dock-ms', ms + 'ms');
      if (s > 1.001) { el.style.setProperty('--qr-dock', s.toFixed(3)); el.style.zIndex = String(Math.round(s * 100)); }
      else { el.style.removeProperty('--qr-dock'); el.style.zIndex = ''; }
    });
  }, []);
  const dock = useDockMagnify({ axis: vertical ? 'y' : 'x', itemSize: CAPSULE_ITEM, centers: 'measured', apply: dockApply });
  const collect = () => {
    const root = dock.listRef.current;
    dock.itemRefs.current = root ? Array.from(root.querySelectorAll<HTMLElement>('[data-qr-capsule-item]')) : [];
  };
  // The edge nearest the QR leads: a capsule going up or left lists its items from its far end back toward the QR.
  const reverse = placement.side === 'up' || placement.side === 'left';
  const scroll = placement.length < placement.room ? false : true;
  return (
    <Box
      role="menu"
      aria-label={label}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-hidden={!open}
      data-gui-node-id={nodeId}
      data-gui-component="capsule"
      data-qr-capsule-track={placement.side}
      sx={(t: any) => {
        const ms = open ? t.transitions.duration.enteringScreen : t.transitions.duration.leavingScreen;
        const ease = t.transitions.easing.easeInOut;
        return {
          position: 'fixed',
          zIndex: (t.zIndex?.modal ?? 1300) + 1,
          // the box is the icons plus CAPSULE_HALO on every side (room for the zoom), so it sits HALO outside the plan's
          ...(placement.top !== undefined ? { top: placement.top - CAPSULE_HALO } : null),
          ...(placement.bottom !== undefined ? { bottom: placement.bottom - CAPSULE_HALO } : null),
          ...(placement.left !== undefined ? { left: placement.left - CAPSULE_HALO } : null),
          ...(placement.right !== undefined ? { right: placement.right - CAPSULE_HALO } : null),
          display: 'grid',
          ...(vertical
            ? { width: capsuleThickness + 2 * CAPSULE_HALO, gridTemplateColumns: '1fr', gridTemplateRows: open ? '1fr' : '0fr' }
            : { height: capsuleThickness + 2 * CAPSULE_HALO, gridTemplateRows: '1fr', gridTemplateColumns: open ? '1fr' : '0fr' }),
          opacity: open ? 1 : 0,
          visibility: open ? 'visible' : 'hidden',
          pointerEvents: open ? 'auto' : 'none',
          transition: reduced ? 'none' : (vertical
            ? 'grid-template-rows ' + ms + 'ms ' + ease + ', opacity ' + ms + 'ms ' + ease + ', visibility 0ms linear ' + (open ? 0 : ms) + 'ms'
            : 'grid-template-columns ' + ms + 'ms ' + ease + ', opacity ' + ms + 'ms ' + ease + ', visibility 0ms linear ' + (open ? 0 : ms) + 'ms'),
          boxSizing: 'border-box',
          // GRO-40/41: inside .GUI no glass box, border or contour around the deployed icons -- only the icons (each its own
          // disc). Framed (over a host site) the track gets a glass box so it reads apart from the page under it.
          ...(framed
            ? { ...glass.glass, border: '1px solid', borderColor: 'divider', borderRadius: (capsuleThickness / 2 + CAPSULE_HALO) + 'px' }
            : { background: 'transparent', border: 'none', boxShadow: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none' }),
          color: 'text.primary',
          // clips only the fold (0fr -> 1fr); CAPSULE_HALO inside keeps a grown icon and its ring + glow from being cut
          overflow: open ? 'visible' : 'hidden',
        };
      }}
    >
      <Box
        sx={{
          minHeight: 0, minWidth: 0, overflow: 'hidden',
          ...(vertical ? { maxHeight: placement.room + 2 * CAPSULE_HALO } : { maxWidth: placement.room + 2 * CAPSULE_HALO }),
        }}
      >
        <Box
          key={level}
          ref={dock.listRef}
          onPointerMove={(e: React.PointerEvent) => { collect(); dock.onPointerMove(e); }}
          onPointerLeave={() => { collect(); dock.onPointerLeave(); }}
          data-qr-capsule-scroll=""
          data-qr-capsule-level={level}
          sx={{
            // a level swap (⚙ in, ← out) grows the new level's items out of the QR side, as the capsule itself does
            ...(reduced ? null : {
              '@keyframes qrCapsuleLevelIn': {
                from: { opacity: 0, transform: placement.side === 'up' ? 'translateY(8px)' : placement.side === 'down' ? 'translateY(-8px)' : 'none' },
                to: { opacity: 1, transform: 'none' },
              },
              animation: 'qrCapsuleLevelIn 180ms ease-out',
            }),
            display: 'flex',
            flexDirection: vertical ? (reverse ? 'column-reverse' : 'column') : (reverse ? 'row-reverse' : 'row'),
            alignItems: 'center',
            gap: CAPSULE_GAP + 'px',
            p: (CAPSULE_PAD + CAPSULE_HALO) + 'px',
            boxSizing: 'border-box',
            ...(vertical
              ? { maxHeight: placement.room + 2 * CAPSULE_HALO, overflowY: scroll ? 'auto' : 'hidden', overflowX: 'hidden' }
              : { maxWidth: placement.room + 2 * CAPSULE_HALO, overflowX: scroll ? 'auto' : 'hidden', overflowY: 'hidden' }),
            overscrollBehavior: 'contain',
            scrollbarWidth: 'none',
          }}
        >
          {items.map((item) => <CapsuleButton key={item.id} item={item} nodeId={nodeId + '.' + item.id} glass={glass} />)}
          {tail && tail.length > 0 && (
            <>
              <Box aria-hidden data-qr-capsule-divider="" sx={vertical
                ? { width: CAPSULE_ITEM - 16, height: CAPSULE_DIVIDER, flex: 'none', display: 'flex', alignItems: 'center', '&::after': { content: '""', width: '100%', borderTop: '1px solid', borderColor: 'divider' } }
                : { height: CAPSULE_ITEM - 16, width: CAPSULE_DIVIDER, flex: 'none', display: 'flex', justifyContent: 'center', '&::after': { content: '""', height: '100%', borderLeft: '1px solid', borderColor: 'divider' } }}
              />
              {tail.map((item) => <CapsuleButton key={item.id} item={item} nodeId={nodeId + '.' + item.id} glass={glass} />)}
            </>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function AddressStrip({ placement, open, nodeId, reduced, children, tailFirst = false, framed = false, inset = 0 }: { placement: CapsulePlacement; open: boolean; nodeId: string; reduced: boolean; children: React.ReactNode; tailFirst?: boolean; framed?: boolean; inset?: number }) {
  useRegisterGuiNode(nodeId, 'address');
  // Inside a deeper level the path's tail (the open node) is what matters: a strip shorter than its path shows its end.
  const uriRef = React.useRef<HTMLDivElement | null>(null);
  React.useLayoutEffect(() => {
    const el = uriRef.current;
    if (tailFirst && el) el.scrollLeft = el.scrollWidth;
  });
  const glass = useGlassSurface();
  const reverse = placement.side === 'left';
  return (
    <Box
      aria-hidden={!open}
      data-gui-node-id={nodeId}
      data-gui-component="address"
      data-qr-capsule-address={placement.side}
      data-qr-capsule-surface={framed ? 'framed' : 'bare'}
      sx={(t: any) => {
        const ms = open ? t.transitions.duration.enteringScreen : t.transitions.duration.leavingScreen;
        const ease = t.transitions.easing.easeInOut;
        return {
          position: 'fixed',
          zIndex: (t.zIndex?.modal ?? 1300) + 1,
          top: placement.top,
          ...(placement.left !== undefined ? { left: placement.left + inset } : null),
          ...(placement.right !== undefined ? { right: placement.right + inset } : null),
          height: capsuleThickness,
          maxWidth: Math.max(0, placement.room - inset),
          display: 'grid',
          gridTemplateRows: '1fr',
          gridTemplateColumns: open ? '1fr' : '0fr',
          justifyItems: reverse ? 'end' : 'start',
          opacity: open ? 1 : 0,
          visibility: open ? 'visible' : 'hidden',
          pointerEvents: open ? 'auto' : 'none',
          transition: reduced ? 'none' : 'grid-template-columns ' + ms + 'ms ' + ease + ', opacity ' + ms + 'ms ' + ease + ', visibility 0ms linear ' + (open ? 0 : ms) + 'ms',
          boxSizing: 'border-box',
          // GRO-41: inside .GUI the address is bare typography + ▾ beside the QR (no pill, contour, shadow or blur);
          // framed (over a host site) it keeps the glass pill + contour.
          ...(framed
            ? { borderRadius: '999px', ...glass.glass, border: '1px solid', borderColor: 'divider' }
            : { background: 'transparent', border: 'none', boxShadow: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none' }),
          color: 'text.primary',
          overflow: 'hidden',
        };
      }}
    >
      <Box sx={{ minWidth: 0, overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
        <Box
          ref={uriRef}
          data-gui-node-id={nodeId + '.uri'}
          data-gui-component="namespace"
          sx={{
            display: 'flex', alignItems: 'center', height: '100%', boxSizing: 'border-box',
            // bare (inside .GUI) the text sits right beside the QR; framed it keeps the pill's inner padding
            px: framed ? 2 : 1, whiteSpace: 'nowrap', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none',
            maxWidth: Math.max(0, placement.room - inset - 2),
            fontFamily: 'monospace', fontSize: '0.8125rem',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}

/** The docked QR's capsules. Mounted while the QR is docked, so they can fold away with the same motion they unfold with. */
export default function QrCapsule({
  open, onClose, anchorRef, corner, entries, actions, address, addressInset = 0, nodeId = 'GUI.window.layout.marks.identity.capsule',
  level = 'root', dismissOnOutside = true, framed = false, label, footAt = 'far',
}: QrCapsuleProps) {
  const reduced = useReducedMotion();
  const { setHoveredRoute } = useHoverRoute();
  // a folded capsule links nothing: no hover is left behind
  React.useEffect(() => { if (!open) setHoveredRoute(null); }, [open, setHoveredRoute]);
  const [plan, setPlan] = React.useState<QrCapsulePlan | null>(null);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  useRegisterGuiNode(nodeId, 'capsule');

  const measure = React.useCallback(() => {
    const el = anchorRef.current;
    if (!el || typeof window === 'undefined') return;
    const next = planQrCapsule({
      corner,
      anchor: toRect(el.getBoundingClientRect()),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      entries: entries.length,
      actions: actions.length,
      // the strip sizes itself to its text (max-content); the plan only bounds it by its room
      address: address ? 100000 : 0,
      footAt,
    });
    setPlan((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [anchorRef, corner, Boolean(address), entries.length, actions.length, footAt]);

  React.useLayoutEffect(() => { if (open) measure(); }, [open, measure]);
  // The QR hops (QR.Position) or settles (its FloatingMark places itself after this commit): follow it for a few frames,
  // so the tree re-orients to the new corner's sides without a reload or a second press.
  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    let raf = 0;
    const started = performance.now();
    const tick = () => {
      measure();
      if (performance.now() - started < 900) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, measure, level]);
  React.useEffect(() => {
    if (!open) return undefined;
    const on = () => measure();
    window.addEventListener('resize', on);
    window.addEventListener('scroll', on, true);
    const onKey = (e: KeyboardEvent) => {
      // Escape inside GUI.Address's ▾ (portalled) closes that menu only, never the tree under it
      if (e.key === 'Escape' && e.target instanceof Element && e.target.closest('.MuiPopover-root, .MuiMenu-root')) return;
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); (anchorRef.current as HTMLElement | null)?.focus?.(); } };
    const onDown = (e: PointerEvent) => {
      if (!dismissOnOutside) return;
      const path = e.composedPath();
      if (rootRef.current && path.includes(rootRef.current)) return;
      if (anchorRef.current && path.includes(anchorRef.current)) return; // the QR toggles itself
      // a level menu of the address (GUI.Address's ▾) is portalled out of the strip: still the railview's own
      if (path.some((n) => n instanceof Element && n.matches('.MuiPopover-root, .MuiMenu-root, .MuiModal-root'))) return;
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('scroll', on, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open, measure, onClose, anchorRef, dismissOnOutside]);

  if (!plan) return null;
  return (
    <Box
      ref={rootRef}
      data-gui-node-id={nodeId}
      data-gui-component="capsule"
      data-qr-capsule={open ? 'open' : 'closed'}
      data-qr-capsule-corner={corner}
      data-qr-capsule-level={level}
      data-qr-capsule-merged="true"
      data-qr-capsule-surface={framed ? 'framed' : 'bare'}
      sx={{ display: 'contents' }}
    >
      {plan.foot && actions.length > 0 && (
        // the QR's own actions at the far end of the same line (qrCapsulePlan foot), apart from the level's entries
        <Track placement={plan.foot} items={actions} open={open} nodeId={nodeId + '.' + plan.foot.side + '.actions'} reduced={reduced} label="QR actions" level="actions" framed={framed} />
      )}
      <Track
        placement={plan.vertical}
        items={entries}
        open={open}
        // root: capsule.<side>.<item>; a deeper level is its own branch of the tree: capsule.<level>.<item>
        nodeId={level === 'root' ? nodeId + '.' + plan.vertical.side : nodeId + '.' + level}
        reduced={reduced}
        label={label ?? (level === 'root' ? '.me entries' : '.GUI ' + level)}
        level={level}
        framed={framed}
      />
      {plan.horizontal && address ? (
        <AddressStrip placement={plan.horizontal} open={open} nodeId={nodeId + '.address'} reduced={reduced} tailFirst={level !== 'root'} framed={framed} inset={addressInset}>
          {address}
        </AddressStrip>
      ) : null}
    </Box>
  );
}

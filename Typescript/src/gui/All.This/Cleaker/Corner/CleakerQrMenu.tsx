// The panel that opens from the person's QR: the home view (login status) and
// a separate view for the QR's position. Default props keep the QR's look and
// behaviour. The placement grid also shows where the brand sits (`otherCorner`).
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, Paper, Typography } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';
import { GUI_QR_ID, GUI_QR_POSITION_ID } from '@/runtime/guiIds';
import { useKeysRowMode } from '@/gui/Layout/Position/keysRowMode';

import { cornerOfSlot, placeMarks } from '@/gui/Layout/Position/placeMarks';
import PositionGrid from '@/gui/Layout/Position/PositionGrid';
import { useNarrowBars } from '@/gui/Layout/Position/Position';
import { type CleakerCorner } from './cleakerCorner';
import NodeTip from '../NodeTip';
import { CLEAKER_BAR_STATES, type CleakerBarId, type CleakerBarState } from './cleakerBars';
import {
  barModeFromCleaker,
  barModeToCleaker,
  nextBarMode,
  type BarMode,
} from '@/gui/Layout/Position/barMode';
import { MOTION_CARD, prefersReducedMotion } from '@/gui/Theme/motion';
import { useTheme } from '@mui/material/styles';
import { glassSurface } from '@/gui/Theme/glassSurface';
import { ThemeSettingsSection } from '@/gui/Theme/Launcher/ThemeLauncher';
import { CARD_MARGIN } from '@/gui/Theme/harmony';
import { QrMenuMotionCtx } from './menuMotion';
import {
  MENU_SIDE_GUTTER,
  availableMenuWidth,
  hermiteToRest,
  measureMenuClone,
  MENU_READY_VEL,
  MENU_REVERSE_MS,
  placeMenuCard,
  fitMenuCard,
  clampRectToBounds,
  readMenuBounds,
  sameMenuBounds,
  readVisibleViewport,
  centerPad,
  opticalCenterBox,
  MENU_BAR_SELECTORS,
  springSettled,
  stepCriticalSpring,
} from './menuSize';

export type LayoutPlanIcon = { icon: string; label?: string };
export type LayoutPlanBrand = { label?: string; icon?: string };
export type LayoutPlan = {
  left?: LayoutPlanIcon[];
  top?: LayoutPlanIcon[];
  right?: LayoutPlanIcon[];
  bottom?: LayoutPlanIcon[];
  search?: boolean;
  brand?: LayoutPlanBrand | null;
  address?: string;
  footer?: LayoutPlanIcon[];
};

export function panelPositionFor(identitySlot: string, corner: string): Record<string, string | number> {
  // Sit flush against the QR's bar: no inset, so the panel reads as attached
  // to the mark instead of a floating window over the page.
  if (identitySlot === 'left.brand') return { top: 0, left: 72 };
  if (identitySlot === 'right.brand') return { top: 0, right: 72 };
  if (identitySlot === 'top.start') return { top: 52, left: 0 };
  if (identitySlot === 'top.end') return { top: 52, right: 0 };
  if (identitySlot === 'left.footer') return { bottom: 0, left: 72 };
  if (identitySlot === 'right.footer') return { bottom: 0, right: 72 };
  return { [corner.startsWith('top') ? 'top' : 'bottom']: 52, [corner.endsWith('right') ? 'right' : 'left']: 0 };
}

const iconBtnSx = (active?: boolean) => ({
  display: 'flex',
  p: 0.5,
  border: 'none',
  borderRadius: 1,
  background: 'transparent',
  color: active ? 'primary.main' : 'text.secondary',
  cursor: 'pointer',
  '&:hover': { bgcolor: 'action.hover', color: 'text.primary' },
});

/** A box in viewport pixels the panel morphs from (on open) and back to (on close): the card it grows out of. */
export type QrMenuMorphRect = { left: number; top: number; width: number; height: number; borderRadius?: string };

/** The live rect + computed radius of an element, for `morphFrom`. */
export function morphRectOf(el: HTMLElement | null | undefined): QrMenuMorphRect | null {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  if (!(r.width > 0 && r.height > 0)) return null;
  let borderRadius: string | undefined;
  try { borderRadius = getComputedStyle(el).borderRadius || undefined; } catch { /* keep the panel's */ }
  return { left: r.left, top: r.top, width: r.width, height: r.height, borderRadius };
}

export type CleakerQrMenuProps = {
  fullPosition: string;
  statusText?: string;
  draft?: string;
  onDraftChange?: (value: string) => void;
  /** Choosing the namespace: a field in the settings view (the QR itself has no pencil). */
  onUseNamespace?: (draft: string) => void;
  /** No namespace yet: the panel opens on its settings, where the namespace is chosen. */
  showNamespaceForm?: boolean;
  /** The view the panel opens on. Default: its settings when it has the namespace form, else home. */
  initialView?: 'home' | 'position';
  /**
   * GRO-38: one node of the .GUI Settings tree. Unfolded under the docked QR (Case 1), the QR's capsule lists the
   * nodes and the viewport draws only the open one: 'position' (QR.Position: the grid, bar modes, tree levels) or
   * 'themes' (.themes). Absent: the whole settings view (Case 2's card).
   */
  section?: 'position' | 'themes';
  /**
   * GRO-38: the QR floats free as the anchor of the tree (Case 1, no bars drawn while the tree is open): every corner is
   * honored, also on a narrow screen, so QR.Position moves it to any of the four.
   */
  floatingMark?: boolean;
  corner: CleakerCorner;
  onMoveTo: (corner: CleakerCorner) => void;
  /** Move the brand mark independently of the QR. */
  onMoveBrand?: (corner: CleakerCorner) => void;
  bars?: { id: CleakerBarId; label: string }[];
  states?: Partial<Record<CleakerBarId, CleakerBarState>>;
  onChooseBar?: (id: CleakerBarId, state: CleakerBarState) => void;
  /** Each position square's bar: off, on (rail), or expanded. */
  barModes?: Partial<Record<CleakerBarId, BarMode>>;
  onChooseBarMode?: (id: CleakerBarId, mode: BarMode) => void;
  onClose?: () => void;
  layout?: LayoutPlan;
  children?: React.ReactNode;
  /**
   * The brand's corner, so the placement grid can show both. When omitted, the
   * brand is shown at its coupled default (opposite the QR).
   */
  otherCorner?: CleakerCorner | null;
  /** Settings-view title. Default `QR.Position`. */
  positionTitle?: string;
  /** Settings-button label. Default `QR settings`. */
  settingsLabel?: string;
  /** data-gui-node-id for the panel. Default is the QR's id. */
  nodeId?: string;
  positionNodeId?: string;
  /**
   * Optional cap on the panel width, in px. When omitted, the card sizes to its
   * content (QR, icon row, tree level, settings) with a min of the QR plus the
   * control column, up to the viewport. Prefer omitting this so the card can
   * follow the tree.
   */
  width?: number;
  /** More settings under the QR's position, after the Theme section (which is always shown). */
  settingsExtra?: React.ReactNode;
  /**
   * The open view, when the owner keeps it (controlled). Moving the QR to another corner re-mounts the card in the new
   * bar, so the owner holds the view and the card stays in its settings while the QR moves.
   */
  view?: 'home' | 'position';
  onViewChange?: (view: 'home' | 'position') => void;
  /** Sign out, as a small icon under the settings gear (instead of a button in the card's content). */
  onSignOut?: () => void;
  /** Search (GRO-37): an icon at the top of the card's column, above the settings gear; opens the shell's search. */
  onSearch?: () => void;
  /**
   * `menu` (default): a floating, measured card in a corner.
   * `page`: the same card as page content — same chrome, same spacing —
   * not fixed, not dragged, height hugs its contents.
   * `center`: a floating card held at the optical centre of the visible viewport (visualViewport, safe margins),
   * re-centred whenever its size or the viewport changes, until the person drags it.
   * 'unfolded': the namespace IS the page (Case 1): the view is drawn straight on the page surface, below the owner's top
   * bar (which carries the way back up the tree and the docked QR). No card: no border, no backdrop, no own back row.
   */
  placement?: 'menu' | 'page' | 'center' | 'unfolded';
  /**
   * `solid` (default): the theme's opaque background. `glass`: the theme-reactive glass (glassSurface(theme).glass),
   * so a panel that grows out of a glass card over media keeps the same atmosphere.
   */
  surface?: 'solid' | 'glass';
  /**
   * Where the panel grows from (read live, on open and on close): the card or element it replaces. When given (and
   * motion is allowed), the panel opens as one continuous morph from this box to its own (MOTION_CARD), and closes
   * back into it when `closing` turns true, calling `onExited` once it is there.
   */
  morphFrom?: () => QrMenuMorphRect | null;
  /** The owner asked to close: run the exit (back into `morphFrom`) and then call `onExited`. */
  closing?: boolean;
  /** The exit finished (or there was nothing to animate): the owner may unmount now. */
  onExited?: () => void;
};

export default function CleakerQrMenu({
  fullPosition,
  statusText,
  draft = '',
  onDraftChange,
  onUseNamespace,
  showNamespaceForm = true,
  initialView,
  corner,
  onMoveTo,
  onMoveBrand,
  bars,
  states,
  onChooseBar,
  barModes,
  onChooseBarMode,
  onClose,
  layout,
  children,
  otherCorner,
  positionTitle,
  settingsLabel,
  nodeId,
  positionNodeId,
  width: widthCap,
  settingsExtra,
  view: viewProp,
  onViewChange,
  section,
  floatingMark = false,
  onSignOut,
  onSearch,
  placement = 'menu',
  surface = 'solid',
  morphFrom,
  closing = false,
  onExited,
}: CleakerQrMenuProps) {
  const theme = useTheme();
  const glass = React.useMemo(() => (surface === 'glass' ? glassSurface(theme) : null), [surface, theme]);
  // Origin morph: 'hold' = painted at the origin box (geometry writes wait), 'run' = transitioning to the panel's box
  // (writes retarget the transition), 'exit' = going back into the origin box (writes wait). null = native.
  const morphRef = useRef<null | 'hold' | 'run' | 'exit'>(null);
  const morphTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const morphRafRef = useRef(0);
  const morphFromRef = useRef(morphFrom);
  morphFromRef.current = morphFrom;
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;
  const brand = layout?.brand ?? null;
  const coupled = placeMarks({
    identity: corner,
    bars: { top: true, left: true },
    brand: true,
  });
  const identityAt: CleakerCorner = corner;
  const brandAt: CleakerCorner | null = otherCorner ?? (coupled.brand !== 'none' ? cornerOfSlot(coupled.brand, corner) : null);
  const narrow = useNarrowBars();
  const title = positionTitle ?? 'QR.Position';
  const settings = settingsLabel ?? 'QR settings';
  const unfolded = placement === 'unfolded';
  const showPositionSection = section !== 'themes';
  const showThemesSection = section !== 'position';
  const embedded = placement === 'page' || unfolded;
  const centered = placement === 'center';
  const centeredRef = useRef(centered);
  centeredRef.current = centered;
  // centre placement: once the person drags the panel, it stays where they left it (only kept inside the viewport)
  const userMovedRef = useRef(false);
  const [rowMode, setRowMode] = useKeysRowMode();
  const panelId = nodeId ?? GUI_QR_ID;
  const posId = positionNodeId ?? GUI_QR_POSITION_ID;
  const modeOf = (id: CleakerBarId): BarMode =>
    barModes?.[id] ?? (states?.[id] ? barModeFromCleaker(states[id]) : 'off');
  const canCycleBar = Boolean(onChooseBarMode || onChooseBar);
  const chooseMode = (id: CleakerBarId, mode: BarMode) => {
    if (onChooseBarMode) onChooseBarMode(id, mode);
    else if (onChooseBar) onChooseBar(id, barModeToCleaker(mode));
  };
  const hasForm = Boolean(onUseNamespace && onDraftChange);
  const hasBars = Boolean(bars && bars.length > 0 && onChooseBar);
  const [ownView, setOwnView] = useState<'home' | 'position'>(() => initialView ?? (showNamespaceForm && hasForm ? 'position' : 'home'));
  const view = viewProp ?? ownView;
  const setView = (next: 'home' | 'position') => { setOwnView(next); onViewChange?.(next); };
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef({ active: false, sx: 0, sy: 0, ox: 0, oy: 0, px: 0, py: 0, cx: 0, cy: 0, headerShift: 0 });
  const showAddress = !children;
  const paperRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [maxWidthPx, setMaxWidthPx] = useState<number | undefined>();
  const [box, setBox] = useState<{ w: number; h: number; left: number; top: number } | null>(null);
  const boxRef = useRef(box);
  boxRef.current = box;
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const anchorRef = useRef<{ qrX: number; top: number } | null>(null);
  const centerGlideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef(0);
  const targetRef = useRef<{ w: number; h: number } | null>(null);
  const springWRef = useRef({ x: 0, v: 0 });
  const springHRef = useRef({ x: 0, v: 0 });
  const lastTRef = useRef(0);
  const tweenRef = useRef<{ t0: number; T: number; w0: number; h0: number; w1: number; h1: number } | null>(null);
  const [settled, setSettled] = useState(true);
  const settledRef = useRef(true);

  const applyMenuMax = (el: HTMLElement, max: number) => {
    el.style.setProperty('--qr-menu-max-width', `${max}px`);
    const inner = el.querySelector('[data-cleaker-panel-body]') as HTMLElement | null;
    const cs = inner ? getComputedStyle(inner) : null;
    const pad = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0;
    el.style.setProperty('--qr-menu-content-max', `${Math.max(0, max - pad)}px`);
  };

  const writeShift = (paper: HTMLElement, x: number, y: number, headerShift = 0) => {
    paper.setAttribute('data-qr-shift-x', String(Math.round(x)));
    paper.setAttribute('data-qr-shift-y', String(Math.round(y)));
    // Keeps the QR and the level-1 icon row on the resting axis when the
    // paper itself is pushed or viewport-clamped.
    paper.style.setProperty('--qr-header-shift', `${headerShift}px`);
  };

  const finishPlace = (
    placed: { left: number; top: number; w: number; h: number; qrShiftX?: number; qrShiftY?: number },
    C: number,
    commit: boolean,
  ) => {
    // Bounds already include the live bars, or the viewport when there are none.
    const mid = placed.left + placed.w / 2;
    const paper = paperRef.current;
    // Keep the header on C when C still falls inside the card; otherwise
    // park it as close as the card's own box allows (narrow windows).
    // Margin is half of the QR or the action row, plus air for dock scale
    // and focus rings, so hover/selected contours stay inside the paper.
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const air = 0.5 * rem;
    const qrEl = paper?.querySelector<HTMLElement>('[data-qr-anchor]');
    const rowEl = paper?.querySelector<HTMLElement>('[data-identity-actions]');
    const qrHalf = qrEl ? qrEl.getBoundingClientRect().width / 2 : 0;
    const rowHalf = rowEl ? rowEl.getBoundingClientRect().width / 2 : 0;
    const margin = Math.min(placed.w / 2, Math.max(48, qrHalf, rowHalf) + air);
    const headerShift = Math.max(-placed.w / 2 + margin, Math.min(placed.w / 2 - margin, C - mid));
    const holdGeometry = morphRef.current === 'hold' || morphRef.current === 'exit';
    if (commit && paper && holdGeometry) {
      writeShift(paper, placed.qrShiftX ?? 0, placed.qrShiftY ?? 0, headerShift);
    } else if (commit && paper) {
      // Centred panel, already open and settled: glide to the new optical centre when its size or the viewport
      // changes (no jump). Not during the origin morph, a drag, or the size spring (which moves it frame by frame).
      if (centeredRef.current && boxRef.current && !morphRef.current && !drag.current.active
        && settledRef.current && !rafRef.current && !prefersReducedMotion()) {
        paper.style.transition = 'left 220ms cubic-bezier(0.2, 0, 0, 1), top 220ms cubic-bezier(0.2, 0, 0, 1)';
        if (centerGlideTimerRef.current) clearTimeout(centerGlideTimerRef.current);
        centerGlideTimerRef.current = setTimeout(() => {
          centerGlideTimerRef.current = null;
          const p = paperRef.current;
          if (p && !morphRef.current && !drag.current.active) p.style.transition = '';
        }, 260);
      }
      // Write geometry in the same turn as --qr-header-shift so the header
      // never lags a frame behind the paper (that slip moved Keys mid-open).
      paper.style.position = 'fixed';
      paper.style.left = `${placed.left + offsetRef.current.x}px`;
      paper.style.top = `${placed.top + offsetRef.current.y}px`;
      paper.style.width = `${placed.w}px`;
      paper.style.height = `${placed.h}px`;
      writeShift(paper, placed.qrShiftX ?? 0, placed.qrShiftY ?? 0, headerShift);
    }
    return { w: placed.w, h: placed.h, left: placed.left, top: placed.top };
  };

  const placeSize = (w: number, h: number, commit = true) => {
    if (embedded) return boxRef.current;
    if (centeredRef.current) {
      // Centred in the visible viewport: the size is capped to the visible area minus the safe margins on every side,
      // and the box is placed at the optical centre (never anchored to the top it first opened at, so growing content
      // such as an error message re-centres instead of sinking and clipping at the bottom).
      const vp = readVisibleViewport();
      const pad = centerPad(vp.width);
      const cw = Math.min(w, Math.max(0, vp.width - pad * 2));
      const ch = Math.min(h, Math.max(0, vp.height - pad * 2));
      let left: number;
      let top: number;
      const cur = boxRef.current;
      if (!userMovedRef.current || !cur) {
        ({ left, top } = opticalCenterBox({ w: cw, h: ch }, vp, pad));
      } else {
        // dragged by the person: keep its centre, only push it back inside the safe area if it no longer fits
        left = cur.left + cur.w / 2 - cw / 2;
        top = cur.top + cur.h / 2 - ch / 2;
        const minX = vp.left + pad;
        const maxX = vp.left + vp.width - cw - pad;
        const minY = vp.top + pad;
        const maxY = vp.top + vp.height - ch - pad;
        left = maxX < minX ? minX : Math.max(minX, Math.min(maxX, left));
        top = maxY < minY ? minY : Math.max(minY, Math.min(maxY, top));
        left = Math.round(left);
        top = Math.round(top);
      }
      return finishPlace({ left, top, w: cw, h: ch, qrShiftX: 0, qrShiftY: 0 }, left + cw / 2, commit);
    }
    const bounds = readMenuBounds();
    const availW = Math.max(0, bounds.right - bounds.left);
    const availH = Math.max(0, bounds.bottom - bounds.top);
    const cw = Math.min(w, availW);
    const ch = Math.min(h, availH);
    const a = anchorRef.current;
    const cur = boxRef.current;
    if (!a) {
      const paper = paperRef.current;
      const pr = paper?.getBoundingClientRect();
      const qr = paper?.querySelector<HTMLElement>('[data-gui-node-id$=".qr"], svg[aria-label="QR code"]');
      const qrR = qr?.getBoundingClientRect();
      const qrX = qrR ? qrR.left + qrR.width / 2 : (pr ? pr.left + pr.width / 2 : cw / 2);
      const top = pr?.top ?? 0;
      const placed0 = placeMenuCard({ w: cw, h: ch, qrCenterX: qrX, cardTop0: top, bounds });
      const view0 = finishPlace({ ...placed0, qrShiftX: 0, qrShiftY: 0 }, placed0.left + placed0.w / 2, commit);
      const dLeft = view0.left - placed0.left;
      anchorRef.current = { qrX: placed0.left + placed0.w / 2 + dLeft, top: view0.top };
      return view0;
    }
    const sizeChanged = !cur || Math.abs(cur.w - cw) > 0.5 || Math.abs(cur.h - ch) > 0.5;
    const placed = sizeChanged
      // Size change: expand/shrink around the QR, then fit to the live bars.
      ? placeMenuCard({ w: cw, h: ch, qrCenterX: a.qrX, cardTop0: a.top, bounds })
      // Bounds-only change: keep the current box, push only if it no longer fits.
      : fitMenuCard({ left: cur.left, top: cur.top, w: cw, h: ch, bounds, qrCenterX: a.qrX });
    return finishPlace(placed, a.qrX, commit);
  };

  const markMotion = (nextSettled: boolean) => {
    settledRef.current = nextSettled;
    setSettled((prev) => (prev === nextSettled ? prev : nextSettled));
    const paper = paperRef.current;
    if (paper) paper.setAttribute('data-menu-motion', nextSettled ? 'settled' : 'busy');
  };

  const applyBox = (w: number, h: number, commit = true) => {
    if (embedded) return boxRef.current;
    // A user drag moves the card as a rigid body; do not re-place around the
    // old QR axis (that is what left the header behind the paper).
    if (drag.current.active) {
      clampActiveDragRef.current();
      return boxRef.current;
    }
    const placed = placeSize(w, h, commit);
    boxRef.current = placed;
    setBox(placed);
    return placed;
  };

  const isReady = (w: { x: number; v: number }, h: { x: number; v: number }, tw: { w: number; h: number }) => (
    Math.abs(w.x - tw.w) < 0.5
    && Math.abs(h.x - tw.h) < 0.5
    && Math.hypot(w.v, h.v) < MENU_READY_VEL
  );

  const finishMotion = (tw: { w: number; h: number }) => {
    springWRef.current = { x: tw.w, v: 0 };
    springHRef.current = { x: tw.h, v: 0 };
    tweenRef.current = null;
    applyBox(tw.w, tw.h, true);
    rafRef.current = 0;
    markMotion(true);
  };

  const tickSpring = (now: number) => {
    const tw = targetRef.current;
    if (!tw) { rafRef.current = 0; return; }
    const tween = tweenRef.current;
    if (tween) {
      const T = tween.T / 1000;
      const tau = T > 0 ? (now - tween.t0) / tween.T : 1;
      const nextW = hermiteToRest(tween.w0, 0, tween.w1, tau, T);
      const nextH = hermiteToRest(tween.h0, 0, tween.h1, tau, T);
      springWRef.current = nextW;
      springHRef.current = nextH;
      applyBox(nextW.x, nextH.x, true);
      if (tau >= 1 || isReady(nextW, nextH, tw)) { finishMotion(tw); return; }
      rafRef.current = requestAnimationFrame(tickSpring);
      return;
    }
    const last = lastTRef.current || now;
    lastTRef.current = now;
    let dt = (now - last) / 1000;
    if (dt > 0.064) dt = 0.064;
    if (dt < 0) dt = 0;
    const nextW = stepCriticalSpring(springWRef.current, tw.w, dt);
    const nextH = stepCriticalSpring(springHRef.current, tw.h, dt);
    springWRef.current = nextW;
    springHRef.current = nextH;
    applyBox(nextW.x, nextH.x, true);
    if (isReady(nextW, nextH, tw) || (springSettled(nextW, tw.w) && springSettled(nextH, tw.h))) {
      finishMotion(tw);
      return;
    }
    rafRef.current = requestAnimationFrame(tickSpring);
  };

  const goTo = (target: { w: number; h: number }, instant: boolean) => {
    const bounds = readMenuBounds();
    const vpC = centeredRef.current ? readVisibleViewport() : null;
    const padC = vpC ? centerPad(vpC.width) : 0;
    const tw = vpC ? {
      w: Math.min(target.w, Math.max(0, vpC.width - padC * 2)),
      h: Math.min(target.h, Math.max(0, vpC.height - padC * 2)),
    } : {
      w: Math.min(target.w, Math.max(0, bounds.right - bounds.left)),
      h: Math.min(target.h, Math.max(0, bounds.bottom - bounds.top)),
    };
    targetRef.current = tw;
    const reduced = prefersReducedMotion();
    const from = boxRef.current;
    if (instant || reduced || !from) {
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
      tweenRef.current = null;
      finishMotion(tw);
      return;
    }
    if (Math.abs(springWRef.current.x - from.w) > 1) springWRef.current = { x: from.w, v: springWRef.current.v };
    if (Math.abs(springHRef.current.x - from.h) > 1) springHRef.current = { x: from.h, v: springHRef.current.v };
    if (isReady(springWRef.current, springHRef.current, tw)) {
      finishMotion(tw);
      return;
    }
    const awayW = springWRef.current.v * (tw.w - springWRef.current.x) < 0;
    const awayH = springHRef.current.v * (tw.h - springHRef.current.x) < 0;
    if (awayW || awayH) {
      // Mid-reversal: brake immediately (drop the departing velocity) and
      // run a short tween from the current size to the new target.
      if (awayW) springWRef.current = { x: springWRef.current.x, v: 0 };
      if (awayH) springHRef.current = { x: springHRef.current.x, v: 0 };
      tweenRef.current = {
        t0: performance.now(),
        T: MENU_REVERSE_MS,
        w0: springWRef.current.x,
        h0: springHRef.current.x,
        w1: tw.w,
        h1: tw.h,
      };
    } else {
      tweenRef.current = null;
    }
    markMotion(false);
    if (!rafRef.current) {
      lastTRef.current = performance.now();
      rafRef.current = requestAnimationFrame(tickSpring);
    }
  };

  const requestMeasure = (instant = false) => {
    if (drag.current.active) return;
    const paper = paperRef.current;
    const body = bodyRef.current;
    if (!paper || !body) return;
    const max = availableMenuWidth(paper, widthCap);
    setMaxWidthPx((prev) => (prev === max ? prev : max));
    applyMenuMax(paper, max);
    const next = measureMenuClone(body, paper, max);
    const prev = targetRef.current;
    if (prev && Math.abs(prev.w - next.w) < 0.5 && Math.abs(prev.h - next.h) < 0.5 && (instant || rafRef.current || settledRef.current)) {
      if (instant && boxRef.current) goTo(next, true);
      return;
    }
    goTo(next, instant || !boxRef.current);
  };
  const requestMeasureRef = useRef(requestMeasure);
  requestMeasureRef.current = requestMeasure;
  const applyBoxRef = useRef(applyBox);
  applyBoxRef.current = applyBox;

  const motionApi = React.useMemo(
    () => ({ settled, requestMeasure: () => requestMeasureRef.current(false) }),
    [settled],
  );

  useLayoutEffect(() => {
    setOffset({ x: 0, y: 0 });
    anchorRef.current = null;
    targetRef.current = null;
  }, [corner]);

  useLayoutEffect(() => {
    requestMeasureRef.current(!boxRef.current);
  }, [widthCap, view, corner]);

  // centred: a view change (home <-> settings) starts at the top of the panel's own scroll
  useLayoutEffect(() => {
    if (centeredRef.current && bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [view]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return undefined;
    const mo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => requestMeasureRef.current(false))
      : null;
    mo?.observe(body, { childList: true, subtree: true });
    const onWin = () => {
      requestMeasureRef.current(true);
      const cur = boxRef.current;
      if (cur) applyBoxRef.current(cur.w, cur.h, true);
    };
    window.addEventListener('resize', onWin);
    window.addEventListener('orientationchange', onWin);
    visualViewport?.addEventListener('resize', onWin);
    visualViewport?.addEventListener('scroll', onWin);

    // Follow the bars as they animate: observe their boxes and keep
    // re-fitting on rAF until the bound has settled, so the panel never
    // waits for the end and jumps.
    let boundsRaf = 0;
    let lastBounds = readMenuBounds();
    let quiet = 0;
    const fitToLiveBounds = () => {
      if (drag.current.active) {
        clampActiveDragRef.current();
        return;
      }
      const cur = boxRef.current;
      if (cur) applyBoxRef.current(cur.w, cur.h, true);
    };
    const tickBounds = () => {
      boundsRaf = 0;
      const next = readMenuBounds();
      if (!sameMenuBounds(next, lastBounds)) {
        lastBounds = next;
        quiet = 0;
        fitToLiveBounds();
      } else {
        quiet += 1;
      }
      if (quiet < 4) boundsRaf = requestAnimationFrame(tickBounds);
    };
    const kickBounds = () => {
      quiet = 0;
      // ResizeObserver runs after layout and before paint: fit now so the
      // panel moves with the bar in the same frame instead of trailing by one.
      const next = readMenuBounds();
      if (!sameMenuBounds(next, lastBounds)) {
        lastBounds = next;
        fitToLiveBounds();
      }
      if (!boundsRaf) boundsRaf = requestAnimationFrame(tickBounds);
    };
    const barRo = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(kickBounds) : null;
    const watchBars = () => {
      barRo?.disconnect();
      Object.values(MENU_BAR_SELECTORS).forEach((sel) => {
        document.querySelectorAll(sel).forEach((el) => barRo?.observe(el));
      });
      kickBounds();
    };
    watchBars();
    const barMo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(watchBars)
      : null;
    barMo?.observe(document.body, { childList: true, subtree: true });

    // Content growth that adds no node (an error line wrapping, a font loading, the keyboard squeezing the panel):
    // watch the body's children for size changes and re-measure, so a centred panel re-centres on its new height.
    const contentRo = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => { if (!drag.current.active) requestMeasureRef.current(false); })
      : null;
    const watchContent = () => {
      if (!contentRo) return;
      contentRo.disconnect();
      contentRo.observe(body);
      Array.from(body.children).forEach((child) => contentRo.observe(child));
    };
    watchContent();
    const contentMo = typeof MutationObserver !== 'undefined' ? new MutationObserver(watchContent) : null;
    contentMo?.observe(body, { childList: true, subtree: true, characterData: true });

    return () => {
      mo?.disconnect();
      contentRo?.disconnect();
      contentMo?.disconnect();
      barMo?.disconnect();
      barRo?.disconnect();
      if (boundsRaf) cancelAnimationFrame(boundsRaf);
      window.removeEventListener('resize', onWin);
      window.removeEventListener('orientationchange', onWin);
      visualViewport?.removeEventListener('resize', onWin);
      visualViewport?.removeEventListener('scroll', onWin);
    };
  }, []);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  // ── Origin morph (open): from the card's box to the panel's, one continuous motion (MOTION_CARD) ──
  // Runs after the first measure (above), still before the first paint: the panel is first painted AT the origin box,
  // then transitions to the box CleakerQrMenu measured. No transform anywhere (the wrapper's `fixed` stays the
  // window's); only the Paper's own left/top/width/height/radius move, then are handed back to the native placement.
  const clearMorphTimers = () => {
    if (morphTimerRef.current) { clearTimeout(morphTimerRef.current); morphTimerRef.current = null; }
    if (morphRafRef.current) { cancelAnimationFrame(morphRafRef.current); morphRafRef.current = 0; }
  };
  const writeRect = (paper: HTMLElement, r: { left: number; top: number; width: number; height: number }, radius?: string) => {
    paper.style.position = 'fixed';
    paper.style.left = `${r.left}px`;
    paper.style.top = `${r.top}px`;
    paper.style.width = `${r.width}px`;
    paper.style.height = `${r.height}px`;
    if (radius !== undefined) paper.style.borderRadius = radius;
  };
  useLayoutEffect(() => {
    if (embedded || !morphFromRef.current || prefersReducedMotion()) return undefined;
    const paper = paperRef.current;
    const target = boxRef.current;
    const from = morphFromRef.current();
    if (!paper || !target || !from) return undefined;
    const restRadius = getComputedStyle(paper).borderRadius || '12px';
    morphRef.current = 'hold';
    markMotion(false);
    paper.style.transition = 'none';
    paper.setAttribute('data-qr-morph', 'enter-from');
    writeRect(paper, from, from.borderRadius ?? restRadius);
    void paper.offsetWidth; // commit the origin box so the next change transitions from it
    morphRafRef.current = requestAnimationFrame(() => {
      morphRafRef.current = 0;
      if (morphRef.current !== 'hold') return;
      const cur = boxRef.current ?? target;
      morphRef.current = 'run';
      const t = `${MOTION_CARD.enter}ms ${MOTION_CARD.ease}`;
      paper.style.transition = ['left', 'top', 'width', 'height', 'border-radius'].map((p) => `${p} ${t}`).join(', ');
      paper.setAttribute('data-qr-morph', 'enter');
      writeRect(paper, { left: cur.left + offsetRef.current.x, top: cur.top + offsetRef.current.y, width: cur.w, height: cur.h }, restRadius);
      morphTimerRef.current = setTimeout(() => {
        morphTimerRef.current = null;
        if (morphRef.current !== 'run') return;
        // settled: hand the geometry back to the native placement (resize/expand, drag) with no trace of the morph
        morphRef.current = null;
        paper.style.transition = '';
        paper.style.borderRadius = '';
        paper.removeAttribute('data-qr-morph');
        const now = boxRef.current;
        if (now) applyBoxRef.current(now.w, now.h, true);
        if (!rafRef.current) markMotion(true);
        requestMeasureRef.current(false);
      }, MOTION_CARD.contentDelay + MOTION_CARD.contentIn > MOTION_CARD.enter ? MOTION_CARD.contentDelay + MOTION_CARD.contentIn + 20 : MOTION_CARD.enter + 20);
    });
    return clearMorphTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Origin morph (close): content fades out while the Paper goes back into the origin box, then onExited ──
  useEffect(() => {
    if (!closing) return undefined;
    const paper = paperRef.current;
    const to = morphFromRef.current?.() ?? null;
    if (embedded || !paper || !to || prefersReducedMotion()) {
      clearMorphTimers();
      morphRef.current = null;
      onExitedRef.current?.();
      return undefined;
    }
    clearMorphTimers();
    if (drag.current.active) { drag.current.active = false; setDragging(false); }
    morphRef.current = 'exit';
    markMotion(false);
    const t = `${MOTION_CARD.exit}ms ${MOTION_CARD.exitEase}`;
    paper.style.transition = ['left', 'top', 'width', 'height', 'border-radius'].map((p) => `${p} ${t}`).join(', ');
    paper.setAttribute('data-qr-morph', 'exit');
    writeRect(paper, to, to.borderRadius ?? getComputedStyle(paper).borderRadius);
    const timer = setTimeout(() => onExitedRef.current?.(), MOTION_CARD.exit + 20);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const clampActiveDrag = () => {
    if (!drag.current.active) return;
    const cur = boxRef.current;
    const paper = paperRef.current;
    if (!cur || !paper) return;
    const desired = {
      left: cur.left + drag.current.px,
      top: cur.top + drag.current.py,
      w: cur.w,
      h: cur.h,
    };
    const frozen = drag.current.headerShift;
    // Fit against the live bounds, then rebase C onto this dragged box so the
    // header is not pinned to the pre-drag axis (that lag is what Sui saw).
    const mid0 = desired.left + desired.w / 2;
    let placed: ReturnType<typeof fitMenuCard>;
    if (centeredRef.current) {
      const vp = readVisibleViewport();
      const pad = centerPad(vp.width);
      placed = fitMenuCard({ ...desired, bounds: { left: vp.left + pad, top: vp.top + pad, right: vp.left + vp.width - pad, bottom: vp.top + vp.height - pad, hasBars: false }, qrCenterX: mid0 + frozen });
    } else {
      placed = fitMenuCard({
        ...desired,
        bounds: readMenuBounds(),
        qrCenterX: mid0 + frozen,
      });
    }
    const mid = placed.left + placed.w / 2;
    if (anchorRef.current) {
      anchorRef.current = { qrX: mid + frozen, top: placed.top };
    } else {
      anchorRef.current = { qrX: mid + frozen, top: placed.top };
    }
    const nextOff = { x: placed.left - cur.left, y: placed.top - cur.top };
    offsetRef.current = nextOff;
    setOffset(nextOff);
    paper.style.position = 'fixed';
    paper.style.left = `${placed.left}px`;
    paper.style.top = `${placed.top}px`;
    paper.style.width = `${placed.w}px`;
    paper.style.height = `${placed.h}px`;
    paper.style.transition = 'none';
    paper.setAttribute('data-cleaker-dragging', '');
    // Same turn as left/top: keep the in-card header offset constant (rigid body).
    writeShift(paper, 0, 0, frozen);
    // If the pointer went past a bound, rebase so a reverse moves the card
    // immediately (no invisible accumulated distance, no jump).
    if (Math.abs(placed.left - desired.left) > 0.5 || Math.abs(placed.top - desired.top) > 0.5) {
      drag.current.ox = placed.left - cur.left;
      drag.current.oy = placed.top - cur.top;
      drag.current.px = drag.current.ox;
      drag.current.py = drag.current.oy;
      drag.current.sx = drag.current.cx;
      drag.current.sy = drag.current.cy;
    }
    if (Math.abs(placed.w - cur.w) > 0.5 || Math.abs(placed.h - cur.h) > 0.5) {
      const nextBox = { left: cur.left, top: cur.top, w: placed.w, h: placed.h };
      boxRef.current = nextBox;
      setBox(nextBox);
    }
  };
  const clampActiveDragRef = useRef(clampActiveDrag);
  clampActiveDragRef.current = clampActiveDrag;

  const onDragStart = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    if (morphRef.current) return; // mid-morph: the panel is not a rigid body yet
    const target = event.target as HTMLElement;
    if (target.closest('button, input, a, textarea, label, [data-no-drag], [data-cleaker-full], [role="button"], [data-dock-avatar], [data-dock-item], [contenteditable="true"]')) return;
    let node: HTMLElement | null = target;
    while (node && node !== event.currentTarget) {
      const us = getComputedStyle(node).userSelect;
      if (us === 'all' || us === 'text') return;
      node = node.parentElement;
    }
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    const paper = paperRef.current;
    const hs = paper ? (parseFloat(getComputedStyle(paper).getPropertyValue('--qr-header-shift')) || 0) : 0;
    drag.current = {
      active: true,
      sx: event.clientX,
      sy: event.clientY,
      ox: offset.x,
      oy: offset.y,
      px: offset.x,
      py: offset.y,
      cx: event.clientX,
      cy: event.clientY,
      headerShift: hs,
    };
    setDragging(true);
    // Rebase C onto the current box immediately, before the first move.
    const cur = boxRef.current;
    if (cur && paper) {
      const mid = cur.left + offset.x + cur.w / 2;
      anchorRef.current = { qrX: mid + hs, top: cur.top + offset.y };
      paper.style.transition = 'none';
      paper.setAttribute('data-cleaker-dragging', '');
      writeShift(paper, 0, 0, hs);
    }
  };

  const onDragMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!drag.current.active) return;
    drag.current.cx = event.clientX;
    drag.current.cy = event.clientY;
    drag.current.px = drag.current.ox + (event.clientX - drag.current.sx);
    drag.current.py = drag.current.oy + (event.clientY - drag.current.sy);
    clampActiveDrag();
  };

  const onDragEnd = (event: React.PointerEvent<HTMLElement>) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    const dx = offsetRef.current.x;
    const dy = offsetRef.current.y;
    if (dx || dy) {
      if (centeredRef.current) userMovedRef.current = true;
      const cur = boxRef.current;
      if (cur) {
        const parked = { ...cur, left: cur.left + dx, top: cur.top + dy };
        let next: ReturnType<typeof clampRectToBounds>;
        if (centeredRef.current) {
          const vp = readVisibleViewport();
          const pad = centerPad(vp.width);
          next = clampRectToBounds(parked, { left: vp.left + pad, top: vp.top + pad, right: vp.left + vp.width - pad, bottom: vp.top + vp.height - pad, hasBars: false });
        } else {
          next = clampRectToBounds(parked, readMenuBounds());
        }
        boxRef.current = next;
        setBox(next);
        const paper = paperRef.current;
        if (paper) {
          paper.style.left = `${next.left}px`;
          paper.style.top = `${next.top}px`;
          paper.style.transition = 'none';
          writeShift(paper, 0, 0, drag.current.headerShift);
          paper.removeAttribute('data-cleaker-dragging');
        }
        const frozen = drag.current.headerShift;
        anchorRef.current = { qrX: next.left + next.w / 2 + frozen, top: next.top };
      } else if (anchorRef.current) {
        anchorRef.current = { qrX: anchorRef.current.qrX + dx, top: anchorRef.current.top + dy };
      }
      setOffset({ x: 0, y: 0 });
    }
    paperRef.current?.removeAttribute('data-cleaker-dragging');
  };

  return (
    <QrMenuMotionCtx.Provider value={motionApi}>
    <Paper
      ref={paperRef}
      elevation={0}
      role={embedded ? "region" : "dialog"}
      aria-label=".me"
      onPointerDown={embedded ? undefined : onDragStart}
      onPointerMove={embedded ? undefined : onDragMove}
      onPointerUp={embedded ? undefined : onDragEnd}
      onPointerCancel={embedded ? undefined : onDragEnd}
      sx={{
        position: box && !embedded ? 'fixed' : 'relative',
        p: 0,
        left: box && !embedded ? box.left + offset.x : undefined,
        top: box && !embedded ? box.top + offset.y : undefined,
        width: embedded ? undefined : box?.w,
        height: embedded ? 'auto' : box?.h,
        minWidth: box && !embedded ? 0 : '17rem',
        maxWidth: box && !embedded ? undefined : (maxWidthPx ?? 'calc(100vw - 1.5rem)'),
        maxHeight: embedded ? 'none' : (box ? undefined : 'calc(100vh - 1.5rem)'),
        overflow: 'hidden',
        overflowX: 'hidden',
        overflowY: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        boxSizing: 'border-box',
        ...(glass ? {
          bgcolor: glass.glass.bgcolor,
          backgroundImage: 'none',
          backdropFilter: glass.glass.backdropFilter,
          WebkitBackdropFilter: glass.glass.WebkitBackdropFilter,
          border: glass.glass.border,
          boxShadow: glass.glass.boxShadow,
          color: glass.glass.color,
        } : {
          bgcolor: 'background.default',
          backgroundImage: 'none',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: 'none',
        }),
        borderRadius: '12px',
        cursor: embedded ? 'default' : (dragging ? 'grabbing' : 'grab'),
        userSelect: embedded ? 'auto' : 'none',
        // centred on phones: vertical pans scroll the panel's own content instead of being swallowed by the drag
        touchAction: embedded ? 'auto' : (centered ? 'pan-y' : 'none'),
        ...(centered && !embedded ? {
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: 'calc(100dvh - 24px)',
        } : {}),
        transition: dragging ? 'none' : undefined,
        ...(unfolded ? {
          // the page surface itself: no card around the view
          width: '100%',
          minWidth: 0,
          maxWidth: '100%',
          overflow: 'visible',
          bgcolor: 'transparent',
          border: 'none',
          borderRadius: 0,
        } : {}),
        '& [data-qr-anchor], & [data-identity-row]': { transition: 'none' },
        // origin morph: the content waits for the container (in), and leaves first (out)
        '&[data-qr-morph="enter-from"] > *': { opacity: 0, transition: 'none' },
        '&[data-qr-morph="enter"] > *': { opacity: 1, transition: `opacity ${MOTION_CARD.contentIn}ms ${MOTION_CARD.ease} ${MOTION_CARD.contentDelay}ms` },
        '&[data-qr-morph="exit"]': { pointerEvents: 'none' },
        '&[data-qr-morph="exit"] > *': { opacity: 0, transition: `opacity ${MOTION_CARD.contentOut}ms ${MOTION_CARD.exitEase}` },
      }}
      data-cleaker-surface={surface}
      data-cleaker-panel={unfolded ? undefined : ''}
      data-cleaker-unfolded={unfolded ? '' : undefined}
      data-cleaker-placement={placement}
      data-cleaker-drag={embedded ? undefined : ''}
      data-menu-motion={settled ? 'settled' : 'busy'}
      data-gui-node-id={panelId}
    >
      <Box
        sx={{
          position: 'absolute',
          top: 4,
          right: 4,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.25,
          zIndex: 1,
        }}
      >
        {onClose ? (
          <Box
            component="button"
            type="button"
            aria-label="Close"
            title="Close"
            onClick={onClose}
            data-cleaker-close=""
            data-no-drag=""
            sx={iconBtnSx()}
          >
            <Icon name="close" fontSize="1.25rem" />
          </Box>
        ) : null}
        {view === 'home' && onSearch ? (
          <Box
            component="button"
            type="button"
            aria-label="Search"
            title="Search (⌘K)"
            onClick={onSearch}
            data-cleaker-search=""
            data-no-drag=""
            data-gui-node-id={panelId + '.search'}
            data-gui-component="search"
            sx={iconBtnSx()}
          >
            <Icon name="search" fontSize="1.25rem" />
          </Box>
        ) : null}
        {view === 'home' ? (
          <Box
            component="button"
            type="button"
            aria-label={settings}
            title={settings}
            onClick={() => setView('position')}
            data-corner-toggle=""
            data-no-drag=""
            sx={iconBtnSx()}
          >
            <Icon name="settings" fontSize="1.25rem" />
          </Box>
        ) : null}
        {view === 'home' && onSignOut ? (
          <NodeTip name="Sign out" placement="left">
            <Box
              component="button"
              type="button"
              aria-label="Sign out"
              onClick={onSignOut}
              data-cleaker-signout=""
              data-no-drag=""
              data-gui-node-id={`${panelId}.logout`}
              sx={iconBtnSx()}
            >
              <Icon name="logout" fontSize="1.25rem" />
            </Box>
          </NodeTip>
        ) : null}
      </Box>
      <Box
        ref={bodyRef}
        data-cleaker-panel-body=""
        sx={{
          p: 1.25,
          pt: view === 'home' ? 0.75 : 1.25,
          px: MENU_SIDE_GUTTER,
          // Same air under the last keys row as on the sides, in rem.
          pb: MENU_SIDE_GUTTER,
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          width: '100%',
          minWidth: box ? 0 : '17rem',
          maxWidth: '100%',
          boxSizing: 'border-box',
          // Fill the paper so only the tree (not the QR) scrolls when the
          // card is at its max height.
          flex: '1 1 auto',
          minHeight: 0,
          alignItems: 'center',
          overflow: 'hidden',
          // centred: when the content is taller than the visible viewport allows, the body scrolls inside the glass
          // (the rounded border stays), so error messages, the sign-in fields and .themes are never clipped.
          ...(centered ? {
            overflowY: 'auto',
            overflowX: 'hidden',
            overscrollBehavior: 'contain',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'thin',
            scrollbarColor: 'rgba(128,128,128,0.4) transparent',
            '&::-webkit-scrollbar': { width: 6 },
            '&::-webkit-scrollbar-thumb': { backgroundColor: 'rgba(128,128,128,0.4)', borderRadius: 3 },
            '&::-webkit-scrollbar-track': { background: 'transparent' },
          } : {}),
          ...(view === 'home' ? {
            // Collapsed: no reserved tree slot. Bottom air is a rem token
            // slightly larger than pt (0.75 spacing = 6px; 0.75rem = 12px).
            // Expanded keys keep MENU_SIDE_GUTTER via the default pb above.
            '&:not(:has([data-keys-phase="open"]))': {
              // CARD_MARGIN below the last row, the paper's 1px border included: the same air as at the top.
              pb: `${CARD_MARGIN - 1}px`,
            },
            '& > *': {
              flex: centered ? '0 0 auto' : '1 1 auto',
              minHeight: centered ? 'min-content' : 0,
              maxHeight: centered ? 'none' : '100%',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'visible',
            },
          } : {}),
        }}
      >
      {view === 'position' && !unfolded ? (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 28 }}>
          {/* Back mirrors the close button: the same corner inset, on the left edge; the title stays centred. Only the
              arrow: going back is going up the tree, it needs no word (and no tooltip). */}
          <Box
            component="button"
            type="button"
            aria-label="Back"
            onClick={() => setView('home')}
            data-cleaker-back=""
            data-no-drag=""
            sx={{ ...iconBtnSx(), position: 'absolute', top: 4, left: 4, zIndex: 1 }}
          >
            <Icon name="arrow_back" fontSize="1.25rem" />
          </Box>
          <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.8125rem', lineHeight: 1, userSelect: 'none' }}>
            {title}
          </Typography>
        </Box>
      ) : null}
      {view === 'home' ? (
        <>
          {children}
          {showAddress && fullPosition ? (
            <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 600, userSelect: 'all', wordBreak: 'break-all' }} data-cleaker-full="">
              {fullPosition}
            </Typography>
          ) : null}
          {showAddress && statusText ? (
            <Typography variant="caption" color="text.secondary" data-cleaker-status="">{statusText}</Typography>
          ) : null}
          {hasBars && (
            <Box role="group" aria-label="Bars" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, pt: 1, borderTop: 1, borderColor: 'divider' }}>
              {bars!.map((bar) => (
                <Box key={bar.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }} data-bar-choice={bar.id}>
                  <Typography variant="caption" sx={{ flex: 1 }}>{bar.label}</Typography>
                  {CLEAKER_BAR_STATES.map((st) => (
                    <Button
                      key={st}
                      size="small"
                      sx={{ minWidth: 0, px: 1 }}
                      variant={states?.[bar.id] === st ? 'contained' : 'text'}
                      onClick={() => onChooseBar!(bar.id, st)}
                      data-bar-state={st}
                    >
                      {st}
                    </Button>
                  ))}
                </Box>
              ))}
            </Box>
          )}
        </>
      ) : showPositionSection ? (
        <Box data-gui-node-id={posId} data-gui-value={corner}>
          <PositionGrid
            identity={identityAt}
            brand={brand ? brandAt : null}
            bars={floatingMark ? { top: false, left: false, right: false } : { top: modeOf('top') !== 'off', left: modeOf('left') !== 'off', right: modeOf('right') !== 'off' }}
            narrow={narrow}
            barModes={{ top: modeOf('top'), left: modeOf('left'), right: modeOf('right'), bottom: modeOf('bottom') }}
            brandLabel={brand?.label}
            brandIcon={brand?.icon}
            title={title}
            onMoveIdentity={onMoveTo}
            onMoveBrand={brand ? onMoveBrand : undefined}
            canCycleBar={canCycleBar}
            onCycleBar={(bar, mode) => chooseMode(bar, mode)}
            nextBarMode={nextBarMode}
          />
        </Box>
      ) : null}
      {view === 'position' && showPositionSection ? (
        <Box
          data-no-drag=""
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: 1,
            pt: 0.75,
            width: '100%',
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
        <Box
          role="group"
          aria-label="Tree levels"
          data-keys-row-mode-setting=""
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flex: '0 0 auto' }}
        >
          <NodeTip name="Tree levels" placement="top">
            <Box
              component="span"
              tabIndex={0}
              aria-label="Tree levels"
              sx={{ display: 'inline-flex', alignItems: 'center', color: 'text.secondary', lineHeight: 0, flex: '0 0 auto' }}
            >
              <Icon name="account_tree" fontSize="1rem" />
            </Box>
          </NodeTip>
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              p: '0.125rem',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '999px',
              bgcolor: 'action.hover',
            }}
          >
            {([
              ['rows', 'Levels wrap into rows', 'grid_view'],
              ['scroll', 'Each level in one scrolling line', 'view_column'],
            ] as const).map(([value, tip, icon]) => (
              <NodeTip key={value} name={tip} placement="top">
                <Box
                  component="button"
                  type="button"
                  aria-label={tip}
                  aria-pressed={rowMode === value}
                  data-keys-row-mode={value}
                  onClick={() => setRowMode(value)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '1.5rem',
                    height: '1.5rem',
                    p: 0,
                    border: 'none',
                    borderRadius: '999px',
                    cursor: 'pointer',
                    color: rowMode === value ? 'text.primary' : 'text.secondary',
                    bgcolor: rowMode === value ? 'action.selected' : 'transparent',
                    '&:hover': {
                      bgcolor: rowMode === value ? 'action.selected' : 'action.hover',
                      color: 'text.primary',
                    },
                  }}
                >
                  <Icon name={icon} fontSize="1rem" />
                </Box>
              </NodeTip>
            ))}
          </Box>
        </Box>
        {hasForm && (
          // The namespace, in the same row and the same pill as the tree levels: Enter uses it, nothing else to press.
          <Box
            component="form"
            data-cleaker-namespace-setting=""
            onSubmit={(e: React.FormEvent) => { e.preventDefault(); onUseNamespace!(draft); if (draft.trim()) setView('home'); }}
            sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: '1 1 8rem', minWidth: 0 }}
          >
            <NodeTip name="Namespace" placement="top">
              <Box component="span" tabIndex={0} aria-label="Namespace" sx={{ display: 'inline-flex', alignItems: 'center', color: 'text.secondary', lineHeight: 0, flex: '0 0 auto' }}>
                <Icon name="alternate_email" fontSize="1rem" />
              </Box>
            </NodeTip>
            <Box
              component="input"
              value={draft}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onDraftChange!(e.target.value)}
              placeholder="cleaker.me"
              aria-label="Namespace"
              spellCheck={false}
              autoCapitalize="off"
              sx={{
                flex: '1 1 auto',
                minWidth: 0,
                height: '1.75rem',
                px: 1,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '999px',
                bgcolor: 'action.hover',
                color: 'text.primary',
                font: 'inherit',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: '0.8125rem',
                outline: 'none',
                '&:focus': { borderColor: 'primary.main' },
              }}
            />
          </Box>
        )}
        </Box>
      ) : null}
      {view === 'position' && showThemesSection ? (
        <>
          <ThemeSettingsSection />
          {settingsExtra}
        </>
      ) : null}
      </Box>
    </Paper>
    </QrMenuMotionCtx.Provider>
  );
}

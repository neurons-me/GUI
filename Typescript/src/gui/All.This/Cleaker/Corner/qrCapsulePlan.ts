// qrCapsulePlan.ts — where the docked QR unfolds (pure geometry, no React).
//
// Signed in on the namespace's own page the shell has three stages (GRO-37): collapsed (the docked QR alone in its
// corner), railview (the QR unfolds along its two AVAILABLE sides) and expanded (the full bars). In railview the QR
// grows out of itself the way the Theme launcher's ring grows its rail (ThemeLauncher.tsx), along the sides that point
// into the page from the corner it is docked in:
//
//   top-left     → down  (the capsule of icons)  and right (GUI.Address, the me:// URI)
//   top-right    → down                           and left
//   bottom-left  → up                             and right
//   bottom-right → up                             and left
//
// The vertical side carries every icon (Search and the identity's entries, a divider, then Expand, Settings, .me and
// Sign out); the horizontal side carries the address strip. Neither ever passes the viewport: a capsule longer than its
// room scrolls inside itself, and the address strip is capped by its room (its text scrolls / truncates inside).
import type { MarkCorner } from '@/gui/Layout/Position/placeMarks';

export type CapsuleRect = { left: number; top: number; right: number; bottom: number };
export type VerticalSide = 'down' | 'up';
export type HorizontalSide = 'right' | 'left';
export type CapsuleSides = { vertical: VerticalSide; horizontal: HorizontalSide };

/** The sides of a QR docked at `corner` that point into the page. */
export function capsuleSides(corner: MarkCorner): CapsuleSides {
  return {
    vertical: corner.startsWith('top') ? 'down' : 'up',
    horizontal: corner.endsWith('left') ? 'right' : 'left',
  };
}

/** The capsule's metrics: the Theme launcher's rail ring (44px), its gaps, and the pill's inner padding. */
export const CAPSULE_ITEM = 44;
export const CAPSULE_GAP = 4;
export const CAPSULE_PAD = 4;
/** The room between the QR and what it unfolds. */
export const CAPSULE_OFFSET = 6;
/** The room kept from the viewport's edges. */
export const CAPSULE_INSET = 8;
/** The divider between the entries and the actions. */
export const CAPSULE_DIVIDER = 9;

/** The capsule's thickness (one ring and its padding) and its length for `count` rings. */
export const capsuleThickness = CAPSULE_ITEM + 2 * CAPSULE_PAD;
export function capsuleLength(count: number, dividers = 0): number {
  if (count <= 0) return 0;
  return count * CAPSULE_ITEM + (count - 1) * CAPSULE_GAP + 2 * CAPSULE_PAD + dividers * (CAPSULE_DIVIDER + CAPSULE_GAP);
}

/** CSS anchoring of a fixed strip: the edge it grows FROM is the one nearest the QR. */
export type CapsulePlacement = {
  side: VerticalSide | HorizontalSide;
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  /** Its length once open (capped by the room it has; more than that scrolls inside). */
  length: number;
  /** The room it has along its side. */
  room: number;
  /** Its box once open, in viewport coordinates (for the address strip: the most it may take). */
  rect: CapsuleRect;
};

export type QrCapsulePlan = {
  sides: CapsuleSides;
  /** The capsule of icons (entries, divider, actions). */
  vertical: CapsulePlacement;
  /** The address strip (GUI.Address); null when there is no address to unfold. */
  horizontal: CapsulePlacement | null;
};

export type QrCapsuleInput = {
  corner: MarkCorner;
  /** The docked QR's box. */
  anchor: CapsuleRect;
  viewport: { width: number; height: number };
  entries: number;
  actions: number;
  /** The address strip's natural width (px); 0 or absent: no strip. Capped by its room. */
  address?: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
export const rectsTouch = (a: CapsuleRect, b: CapsuleRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function vertical(side: VerticalSide, anchor: CapsuleRect, vw: number, vh: number, want: number): CapsulePlacement {
  const cx = (anchor.left + anchor.right) / 2;
  const left = clamp(Math.round(cx - capsuleThickness / 2), CAPSULE_INSET, vw - capsuleThickness - CAPSULE_INSET);
  if (side === 'down') {
    const top = Math.round(anchor.bottom + CAPSULE_OFFSET);
    const room = Math.max(0, vh - CAPSULE_INSET - top);
    const length = Math.min(want, room);
    return { side, top, left, length, room, rect: { left, top, right: left + capsuleThickness, bottom: top + length } };
  }
  const edge = Math.round(anchor.top - CAPSULE_OFFSET);
  const room = Math.max(0, edge - CAPSULE_INSET);
  const length = Math.min(want, room);
  return { side, bottom: vh - edge, left, length, room, rect: { left, top: edge - length, right: left + capsuleThickness, bottom: edge } };
}

function horizontal(side: HorizontalSide, anchor: CapsuleRect, vw: number, vh: number, want: number): CapsulePlacement {
  const cy = (anchor.top + anchor.bottom) / 2;
  const top = clamp(Math.round(cy - capsuleThickness / 2), CAPSULE_INSET, vh - capsuleThickness - CAPSULE_INSET);
  if (side === 'right') {
    const left = Math.round(anchor.right + CAPSULE_OFFSET);
    const room = Math.max(0, vw - CAPSULE_INSET - left);
    const length = Math.min(want, room);
    return { side, top, left, length, room, rect: { left, top, right: left + length, bottom: top + capsuleThickness } };
  }
  const edge = Math.round(anchor.left - CAPSULE_OFFSET);
  const room = Math.max(0, edge - CAPSULE_INSET);
  const length = Math.min(want, room);
  return { side, top, right: vw - edge, length, room, rect: { left: edge - length, top, right: edge, bottom: top + capsuleThickness } };
}

/** Where the docked QR unfolds in railview, for the corner it is docked in and the room around it. */
export function planQrCapsule({ corner, anchor, viewport, entries, actions, address = 0 }: QrCapsuleInput): QrCapsulePlan {
  const sides = capsuleSides(corner);
  const { width: vw, height: vh } = viewport;
  const v = vertical(sides.vertical, anchor, vw, vh, capsuleLength(entries + actions, entries > 0 && actions > 0 ? 1 : 0));
  const h = address > 0 ? horizontal(sides.horizontal, anchor, vw, vh, Math.ceil(address)) : null;
  return { sides, vertical: v, horizontal: h };
}

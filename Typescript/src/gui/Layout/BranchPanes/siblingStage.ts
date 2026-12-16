// siblingStage.ts — how far a branch's siblings step back once one of them is chosen, decided by the ROOM the pane
// has, never by the click itself (so clicking around does not make the layout jump):
//
//   0  enough room   siblings keep their size, only dimmed; the chosen leaf is lit and open
//   1  room needed   siblings become compact rows (icon, name, status dot) — e.g. another branch opened beside it
//   2  very tight    siblings become icon-only chips (name in the tooltip)
//
// Hysteresis: a stage is entered at one width and left only a margin past it, so a pane hovering around a threshold
// does not flicker. The caller also waits for the width to settle (debounce) before applying a change.
// Pure: no React.

export type SiblingStage = 0 | 1 | 2;

export interface StageThresholds {
  /** Width (px) at or above which stage 0 is entered from stage 1. */
  roomy: number;
  /** Width (px) below which stage 2 is entered from stage 1. */
  tight: number;
  /** How far past a threshold the width must go to leave a stage. */
  margin: number;
}

export const DEFAULT_STAGE_THRESHOLDS: StageThresholds = { roomy: 760, tight: 420, margin: 40 };

/** The stage for a pane of `width` px that was at `prev` (null: first measure, no hysteresis). */
export function nextSiblingStage(prev: SiblingStage | null, width: number, t: StageThresholds = DEFAULT_STAGE_THRESHOLDS): SiblingStage {
  if (!(width > 0)) return prev ?? 0;
  if (prev === null) return width >= t.roomy ? 0 : width < t.tight ? 2 : 1;
  if (prev === 0) return width < t.roomy - t.margin ? (width < t.tight ? 2 : 1) : 0;
  if (prev === 2) return width > t.tight + t.margin ? (width >= t.roomy ? 0 : 1) : 2;
  return width >= t.roomy ? 0 : width < t.tight ? 2 : 1;
}

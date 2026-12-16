// useSiblingStage.ts — the React side of siblingStage.ts: measures the pane, applies the stage after the width settles.
import * as React from 'react';
import { nextSiblingStage, type SiblingStage } from './siblingStage';

const STAGE_SETTLE_MS = 250;
/** Stage changes this soon after the pane opens are layout settling, not something the reader saw move. */
const SETTLE_AFTER_MOUNT_MS = 1200;

/**
 * The siblings' stage from the pane's width (ResizeObserver), with hysteresis (siblingStage.ts) and a settle delay, so
 * opening / closing / reopening branches quickly does not make the cards flicker. When the stage changes the open
 * leaf stays where the eye left it: the scroller is moved by however far the leaf would have jumped.
 */
export function useSiblingStage(rootRef: React.RefObject<HTMLElement | null>, active: boolean, anchorSelector: string | null): SiblingStage {
  const [stage, setStage] = React.useState<SiblingStage>(() => {
    const w = rootRef.current?.getBoundingClientRect().width ?? 0;
    return nextSiblingStage(null, w);
  });
  const stageRef = React.useRef(stage);
  stageRef.current = stage;
  const anchorTopRef = React.useRef<number | null>(null);
  const firstRef = React.useRef(true);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let timer = 0;
    const mountedAt = performance.now();
    const apply = (immediate: boolean) => {
      const w = root.getBoundingClientRect().width;
      const next = nextSiblingStage(firstRef.current ? null : stageRef.current, w);
      firstRef.current = false;
      if (next === stageRef.current) return;
      const go = () => {
        // the first measure sets the stage before anything was seen: nothing to keep in place then
        // (nor while the page is still settling right after it opens: the layout, not the reader, moved it)
        const settled = performance.now() - mountedAt > SETTLE_AFTER_MOUNT_MS;
        const a = anchorSelector && !immediate && settled ? root.querySelector(anchorSelector) : null;
        anchorTopRef.current = a ? a.getBoundingClientRect().top : null;
        setStage(nextSiblingStage(stageRef.current, root.getBoundingClientRect().width));
      };
      window.clearTimeout(timer);
      if (immediate) go(); else timer = window.setTimeout(go, STAGE_SETTLE_MS);
    };
    apply(true);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => apply(false)) : null;
    ro?.observe(root);
    return () => { window.clearTimeout(timer); ro?.disconnect(); };
  }, [rootRef, anchorSelector]);

  // keep the open leaf anchored across a stage change (no scroll jump)
  React.useLayoutEffect(() => {
    const before = anchorTopRef.current;
    anchorTopRef.current = null;
    const root = rootRef.current;
    if (before === null || !root || !anchorSelector) return;
    const a = root.querySelector(anchorSelector);
    if (!a) return;
    const delta = a.getBoundingClientRect().top - before;
    if (Math.abs(delta) < 1) return;
    let sc: HTMLElement | null = root.parentElement;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    if (sc) sc.scrollTop += delta; else window.scrollBy(0, delta);
  }, [stage, rootRef, anchorSelector]);

  return active ? stage : 0;
}


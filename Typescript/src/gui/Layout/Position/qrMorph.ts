// qrMorph.ts — the QR is ONE object on screen (Tree-Projections.md §7, object constancy). The centred QR.me and the docked
// QR are two elements, so when one replaces the other the new one starts where the old one was (same centre, same size)
// and slides to its own place (FLIP: first, last, invert, play). Every QR that can stand for the namespace's root calls
// useQrMorph; the last one seen is remembered here, the next one to appear moves out of it.
import * as React from 'react';

type Seen = { el: Element; rect: DOMRect };
let last: Seen | null = null;

export const QR_MORPH_MS = 460;
export const QR_MORPH_EASE = 'cubic-bezier(.2,.8,.2,1)';

/** The transform that takes `to` onto `from` (same centre, scaled by width): the morph's first frame. */
export function morphFrom(from: { left: number; top: number; width: number; height: number }, to: { left: number; top: number; width: number; height: number }): { dx: number; dy: number; s: number } | null {
  if (!from.width || !to.width) return null;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = from.width / to.width;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(s - 1) < 0.01) return null;
  return { dx, dy, s };
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * `ref`: the element that moves. `match`: a selector inside it for the QR itself (what is matched to the other QR: the
 * code, without its label); absent, the element itself. `active`: this QR stands for the root now.
 */
export function useQrMorph(ref: React.RefObject<HTMLElement | null>, active: boolean, match?: string) {
  const box = React.useCallback(() => {
    const el = ref.current;
    if (!el) return null;
    const inner = match ? el.querySelector(match) : null;
    return (inner ?? el).getBoundingClientRect();
  }, [ref, match]);

  // appear: move out of the QR seen last (when that one is gone, i.e. this one replaced it)
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el || !last || last.el === el || last.el.isConnected || reducedMotion() || typeof el.animate !== 'function') return;
    const from = last.rect;
    // the new QR may still be placing itself (FloatingMark starts at its 8,8 default and moves to its corner a few
    // frames later): keep it hidden until its box holds still for two frames (at most ~10), then play from where the
    // old QR was
    el.style.opacity = '0';
    let raf = 0, prev: DOMRect | null = null, tries = 0;
    const settle = () => {
      const to = box();
      const still = !!(to && prev && Math.abs(to.left - prev.left) < 0.5 && Math.abs(to.top - prev.top) < 0.5 && Math.abs(to.width - prev.width) < 0.5);
      if (!still && tries++ < 10) { prev = to; raf = window.requestAnimationFrame(settle); return; }
      el.style.opacity = '';
      const elRect = el.getBoundingClientRect();
      const m = to ? morphFrom(from, to) : null;
      if (!m || !to) return;
      // scale around the QR's own centre, wherever it sits inside the moving element
      const ox = to.left + to.width / 2 - elRect.left, oy = to.top + to.height / 2 - elRect.top;
      el.animate(
        [{ transformOrigin: `${ox}px ${oy}px`, transform: `translate(${m.dx}px, ${m.dy}px) scale(${m.s})` }, { transformOrigin: `${ox}px ${oy}px`, transform: 'none' }],
        { duration: QR_MORPH_MS, easing: QR_MORPH_EASE },
      );
    };
    raf = window.requestAnimationFrame(settle);
    return () => { window.cancelAnimationFrame(raf); el.style.opacity = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // remember where this QR is while it stands for the root (every commit, and on resize / scroll)
  React.useLayoutEffect(() => {
    if (!active) return;
    const el = ref.current;
    const r = box();
    if (el && r && r.width) last = { el, rect: r };
  });
  React.useEffect(() => {
    if (!active) return undefined;
    const rec = () => { const el = ref.current; const r = box(); if (el && r && r.width) last = { el, rect: r }; };
    window.addEventListener('resize', rec);
    window.addEventListener('scroll', rec, true);
    const id = window.setInterval(rec, 500);
    return () => { window.removeEventListener('resize', rec); window.removeEventListener('scroll', rec, true); window.clearInterval(id); };
  }, [active, box, ref]);
}

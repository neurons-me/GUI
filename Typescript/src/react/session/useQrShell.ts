// useQrShell.ts — the QR shell's state (qrShell.ts) in React, and the ONE place its global listeners live.
//
// Escape (window; QrCapsule's own capture-phase Escape dispatches the same climb through its onClose, so both say the
// same thing), ⌘K / Ctrl+K, the route change that folds the railview, and the session reset when the shell stops being
// the signed-in one. Escape inside GUI.Address's ▾ (a portalled MUI menu) never reaches the tree under it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { QR_SHELL_INITIAL, qrShellNext, qrShellView, type QrShellContext, type QrShellEvent, type QrShellStage, type QrShellState } from './qrShell';

export type UseQrShellInput = QrShellContext & {
  /** the router's path (a change folds the railview) */
  pathname: string;
  /** the namespace's own landing ('/' or '/.me'): arriving there closes the card */
  landing: boolean;
  /** QR tree search ticks (the card opens to show the tree) */
  openCardTick?: number;
  /** the signed-in identity's saved stage (its .GUI state's device cache), read when the session starts */
  savedStage?: QrShellStage | null;
};

export function useQrShell({ entriesInRail, bareLanding, pathname, landing, openCardTick, savedStage }: UseQrShellInput) {
  // Signed in already at the first render (a reload): start where the session starts, no collapsed frame first.
  const [state, setState] = useState<QrShellState>(() => qrShellNext(QR_SHELL_INITIAL, { type: 'sessionStart', stage: savedStage }, { entriesInRail, bareLanding }));
  const savedStageRef = useRef(savedStage);
  savedStageRef.current = savedStage;
  const ctxRef = useRef<QrShellContext>({ entriesInRail, bareLanding });
  ctxRef.current = { entriesInRail, bareLanding };
  const dispatch = useCallback((event: QrShellEvent) => setState((s) => qrShellNext(s, event, ctxRef.current)), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        dispatch({ type: 'openSearch' });
        return;
      }
      if (event.key === 'Escape') {
        const inMenu = event.target instanceof Element && !!event.target.closest('.MuiPopover-root, .MuiMenu-root');
        dispatch({ type: 'escape', inMenu });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);
  useEffect(() => { dispatch({ type: 'routeChange', landing }); }, [pathname, landing, dispatch]);
  useEffect(() => { dispatch(entriesInRail ? { type: 'sessionStart', stage: savedStageRef.current } : { type: 'sessionReset' }); }, [entriesInRail, dispatch]);
  useEffect(() => { if (openCardTick && openCardTick > 0) dispatch({ type: 'openCard' }); }, [openCardTick, dispatch]);

  return { state, dispatch, view: qrShellView(state, { entriesInRail, bareLanding }) };
}


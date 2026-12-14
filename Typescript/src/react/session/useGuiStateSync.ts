// useGuiStateSync.ts — the signed-in identity's .GUI state (guiState.ts) kept in its .me session.
//
// One reconciliation per sign-in: the sealed blob at `gui` is read (readConfirmed) and opened; when it holds something
// it wins over this device (applied, and the identity-scoped cache updated); when it is empty it is SEEDED from what the
// device shows now (a theme picked before the first sign-in is not lost). A legacy `profile.theme.*` fills the theme
// when the blob has none. After that every change is cached at once and written ~800 ms later as ONE signed write of the
// whole sealed blob, only when it differs from the last one saved or applied (the loop guard); pagehide flushes.
// Signed out: nothing is read or written here (localStorage alone, as before).
import { useCallback, useEffect, useRef } from 'react';
import type { SeedSession } from '@/core/session/createSeedSession';
import {
  GUI_STATE_PATH, guiStateKey, isSelfSealed, mergeGuiState, parseGuiState, writeGuiCache, type GuiStateV1,
} from '@/core/session/guiState';

export type UseGuiStateSyncInput = {
  session: SeedSession | null;
  authenticated: boolean;
  /** the signed-in identity (the cache's scope) */
  identityHash: string | null;
  /** what the GUI shows now */
  current: GuiStateV1;
  /** make the GUI show a state read from the session */
  apply: (state: GuiStateV1) => void;
  debounceMs?: number;
};

export type GuiStateSyncStatus = 'off' | 'hydrating' | 'ready' | 'local-only';

export function useGuiStateSync({ session, authenticated, identityHash, current, apply, debounceMs = 800 }: UseGuiStateSyncInput) {
  const statusRef = useRef<GuiStateSyncStatus>('off');
  const hydratedForRef = useRef<string | null>(null);
  const savedKeyRef = useRef<string | null>(null);
  const blockedRef = useRef(false); // a higher version is stored: never overwrite it
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentRef = useRef(current);
  currentRef.current = current;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const scope = authenticated && session?.semanticNamespace ? String(session.semanticNamespace) + '|' + String(identityHash ?? '') : null;
  const canSync = Boolean(session?.signAndWrite && session?.readConfirmed && session?.sealForSelf && session?.openForSelf);

  const flush = useCallback(async () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const s = session;
    if (!s || statusRef.current !== 'ready' || blockedRef.current || !s.sealForSelf || !s.signAndWrite) return;
    const state = currentRef.current;
    const key = guiStateKey(state);
    if (key === savedKeyRef.current) return;
    savedKeyRef.current = key;
    try {
      await s.signAndWrite(GUI_STATE_PATH, await s.sealForSelf(state));
    } catch {
      savedKeyRef.current = null; // the next change retries
    }
  }, [session]);

  // the one reconciliation per sign-in
  useEffect(() => {
    if (!scope || !session) {
      hydratedForRef.current = null;
      statusRef.current = 'off';
      savedKeyRef.current = null;
      blockedRef.current = false;
      return;
    }
    if (hydratedForRef.current === scope) return;
    hydratedForRef.current = scope;
    if (!canSync) { statusRef.current = 'local-only'; return; }
    statusRef.current = 'hydrating';
    let cancelled = false;
    (async () => {
      let stored: GuiStateV1 | null = null;
      try {
        const raw = await session.readConfirmed!(GUI_STATE_PATH);
        if (isSelfSealed(raw)) {
          const parsed = parseGuiState(await session.openForSelf!(raw));
          stored = parsed.state;
          blockedRef.current = parsed.unknownVersion;
        }
      } catch { /* unreadable: treated as empty */ }
      if (!stored?.theme.id) {
        try {
          const id = await session.readConfirmed!<string>('profile.theme.id');
          const mode = await session.readConfirmed!<string>('profile.theme.mode');
          if (typeof id === 'string' && id) {
            const base = stored ?? { ...currentRef.current };
            stored = { ...base, theme: { id, mode: mode === 'dark' || mode === 'light' ? mode : base.theme.mode } };
          }
        } catch { /* no legacy theme */ }
      }
      if (cancelled || hydratedForRef.current !== scope) return;
      if (stored) {
        const next = mergeGuiState(currentRef.current, stored);
        savedKeyRef.current = guiStateKey(next);
        writeGuiCache(identityHash, next);
        applyRef.current(next);
        statusRef.current = 'ready';
      } else {
        statusRef.current = 'ready';
        savedKeyRef.current = null; // empty: seed it with what the device shows
        void flush();
      }
    })();
    return () => { cancelled = true; };
  }, [scope, session, canSync, identityHash, flush]);

  // every change: cached now, written debounced
  const key = guiStateKey(current);
  useEffect(() => {
    if (!scope) return;
    if (statusRef.current === 'ready' || statusRef.current === 'local-only') writeGuiCache(identityHash, current);
    if (statusRef.current !== 'ready' || key === savedKeyRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { void flush(); }, debounceMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scope, debounceMs, flush]);

  useEffect(() => {
    const onHide = () => { if (timerRef.current) void flush(); };
    window.addEventListener('pagehide', onHide);
    return () => { window.removeEventListener('pagehide', onHide); if (timerRef.current) clearTimeout(timerRef.current); };
  }, [flush]);

  return { flush, status: () => statusRef.current };
}

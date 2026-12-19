// useGuiStateSync.ts — the signed-in identity's .GUI state (guiState.ts) kept in its .me session.
//
// One reconciliation per sign-in: the sealed blob at `gui` is read (readConfirmed) and opened; when it holds something
// it wins over this device (applied, and the identity-scoped cache updated). Only a CONFIRMED absence (404) lets the
// device SEED it from what it shows now (a theme picked before the first sign-in is not lost); a legacy
// `profile.theme.*` fills the theme then. Not knowing is not knowing it is absent (guiState.ts readGuiRecord): a failed
// read is retried, and a closed answer, a record this session cannot open, a malformed one or a newer version leave the
// stored record untouched — nothing is written for the rest of that sign-in. After that every change is cached at once and written ~800 ms later as ONE signed write of the
// whole sealed blob, only when it differs from the last one saved or applied (the loop guard); pagehide flushes.
// Signed out: nothing is read or written here (localStorage alone, as before).
import { useCallback, useEffect, useRef } from 'react';
import type { SeedSession } from '@/core/session/createSeedSession';
import {
  guiStateKey, reconcileGuiRecord, writeGuiCache, GUI_STATE_PATH, type GuiReadOutcome, type GuiStateV1,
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
  /** waits between repeated reads after a failed one (then it stays unconfirmed: no writes for this sign-in) */
  retryDelaysMs?: number[];
  /** what the last read established (for a status line, and for tests) */
  onOutcome?: (outcome: GuiReadOutcome) => void;
};

/** `unconfirmed`: the stored record could not be read or must be kept as it is — this device writes nothing. */
export type GuiStateSyncStatus = 'off' | 'hydrating' | 'ready' | 'unconfirmed' | 'local-only';
const RETRY_DELAYS_MS = [2000, 5000, 15000];

export function useGuiStateSync({ session, authenticated, identityHash, current, apply, debounceMs = 800, retryDelaysMs = RETRY_DELAYS_MS, onOutcome }: UseGuiStateSyncInput) {
  const statusRef = useRef<GuiStateSyncStatus>('off');
  const hydratedForRef = useRef<string | null>(null);
  const savedKeyRef = useRef<string | null>(null);
  const blockedRef = useRef(false); // a higher version is stored: never overwrite it
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentRef = useRef(current);
  currentRef.current = current;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const onOutcomeRef = useRef(onOutcome);
  onOutcomeRef.current = onOutcome;
  const retryDelaysRef = useRef(retryDelaysMs);
  retryDelaysRef.current = retryDelaysMs;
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
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const io = { readConfirmed: (p: string) => session.readConfirmed!(p), openForSelf: (x: any) => session.openForSelf!(x) };
    const attempt = async (n: number): Promise<void> => {
      const r = await reconcileGuiRecord(io, currentRef.current);
      if (cancelled || hydratedForRef.current !== scope) return;
      onOutcomeRef.current?.(r.outcome);
      if (r.action === 'hold') {
        // keep the stored record: nothing is written while it is not known
        statusRef.current = 'unconfirmed';
        blockedRef.current = true;
        const delay = retryDelaysRef.current[n];
        if (r.retry && delay !== undefined) retryTimer = setTimeout(() => { void attempt(n + 1); }, delay);
        return;
      }
      blockedRef.current = false;
      if (r.action === 'apply') {
        savedKeyRef.current = guiStateKey(r.state);
        writeGuiCache(identityHash, r.state);
        applyRef.current(r.state);
        statusRef.current = 'ready';
      } else {
        statusRef.current = 'ready';
        savedKeyRef.current = null; // confirmed absent: seed it with what the device shows
        void flush();
      }
    };
    void attempt(0);
    return () => { cancelled = true; if (retryTimer) clearTimeout(retryTimer); };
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

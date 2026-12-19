// guiState.ts — the .GUI state an identity carries across devices (theme, layout, the QR shell's stage), as ONE
// versioned blob at the path `gui` of the signed-in namespace (Address-Design.md §14).
//
// Pure: schema, parse (defaults, an unknown higher version ignored), merge, equality, the identity-scoped device cache.
// Private by sealing: the monad refuses every secret-scope ("_") write (SECRET_SCOPE_LOCAL_ONLY, memoryStore.ts), so the
// blob is sealed to the identity itself (AES-GCM under a key derived from its own seed, see createCleakerSession's
// sealForSelf) and the ledger holds ciphertext only. Readable by anyone as a ciphertext; openable by the owner alone.
import type { MarkCorner } from '@/gui/Layout/Position/placeMarks';

export const GUI_STATE_PATH = 'gui';
export const GUI_STATE_VERSION = 1 as const;
export type GuiStoredStage = 'collapsed' | 'railview';
export type GuiThemeMode = 'light' | 'dark';

export type GuiStateV1 = {
  v: 1;
  theme: { id: string | null; mode: GuiThemeMode | null };
  layout: { corner: MarkCorner | null; brand: MarkCorner | null; bars: Record<string, string> };
  shell: { stage: GuiStoredStage };
};

const CORNERS: readonly string[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const BAR_MODES: readonly string[] = ['off', 'on', 'expanded'];

/** Nothing stored: today's defaults (the signed-in tree opens as railview). */
export function defaultGuiState(): GuiStateV1 {
  return { v: 1, theme: { id: null, mode: null }, layout: { corner: null, brand: null, bars: {} }, shell: { stage: 'railview' } };
}

/** expanded is an excursion, never a resting state: it is stored (and restored) as railview. */
export function storedStage(stage: unknown): GuiStoredStage {
  return stage === 'collapsed' ? 'collapsed' : 'railview';
}

const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
const corner = (x: unknown) => (typeof x === 'string' && CORNERS.includes(x) ? (x as MarkCorner) : null);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

export type ParsedGuiState = { state: GuiStateV1 | null; unknownVersion: boolean };

/** A stored value -> a v1 state with defaults filled. A higher version than this code knows is ignored (and never overwritten). */
export function parseGuiState(raw: unknown): ParsedGuiState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { state: null, unknownVersion: false };
  const r = raw as Record<string, unknown>;
  const v = Number(r.v ?? 1);
  if (!Number.isFinite(v) || v > GUI_STATE_VERSION) return { state: null, unknownVersion: true };
  const theme = obj(r.theme), layout = obj(r.layout), shell = obj(r.shell), barsIn = obj(layout.bars);
  const bars: Record<string, string> = {};
  for (const [k, m] of Object.entries(barsIn)) if (typeof m === 'string' && BAR_MODES.includes(m)) bars[k] = m;
  const mode = theme.mode === 'dark' || theme.mode === 'light' ? theme.mode : null;
  return {
    state: { v: 1, theme: { id: str(theme.id), mode }, layout: { corner: corner(layout.corner), brand: corner(layout.brand), bars }, shell: { stage: storedStage(shell.stage) } },
    unknownVersion: false,
  };
}

/**
 * What one read of the stored `gui` record established. Not knowing is not knowing it is absent: only `absent` (the
 * monad answered 404, so `readConfirmed` resolved `undefined`) may let this device initialize the record. Everything
 * else that is not a usable value leaves the stored record exactly as it is.
 *   value           a v1 state was read and opened
 *   absent          confirmed: nothing stored at `gui`
 *   transport       the read itself failed (network, 5xx, a non-JSON answer...): try again later
 *   closed          the monad answered but did not disclose the value (`null`)
 *   undecryptable   a sealed record that this session cannot open
 *   malformed       something is stored, but it is not a sealed gui record
 *   unknown-version a newer schema than this code knows
 */
export type GuiReadOutcome =
  | { kind: 'value'; state: GuiStateV1 }
  | { kind: 'absent' }
  | { kind: 'transport' }
  | { kind: 'closed' }
  | { kind: 'undecryptable' }
  | { kind: 'malformed' }
  | { kind: 'unknown-version' };

/** Read `gui` once and say what that established (never throws). */
export async function readGuiRecord(io: {
  readConfirmed: (path: string) => Promise<unknown>;
  openForSelf: (sealed: SelfSealed) => Promise<unknown>;
}): Promise<GuiReadOutcome> {
  let raw: unknown;
  try { raw = await io.readConfirmed(GUI_STATE_PATH); } catch { return { kind: 'transport' }; }
  if (raw === undefined) return { kind: 'absent' };
  if (raw === null) return { kind: 'closed' };
  if (!isSelfSealed(raw)) return { kind: 'malformed' };
  let opened: unknown;
  try { opened = await io.openForSelf(raw); } catch { return { kind: 'undecryptable' }; }
  const parsed = parseGuiState(opened);
  if (parsed.unknownVersion) return { kind: 'unknown-version' };
  if (!parsed.state) return { kind: 'malformed' };
  return { kind: 'value', state: parsed.state };
}

/** Only a confirmed absence lets this device write the first record. */
export const guiReadMayInitialize = (o: GuiReadOutcome) => o.kind === 'absent';
/** A failed read is worth repeating; the others are answers, and repeating them changes nothing. */
export const guiReadRetryable = (o: GuiReadOutcome) => o.kind === 'transport';

/**
 * The one decision per sign-in, apart from React:
 *   apply  a stored state (or, with the record confirmed absent, a legacy `profile.theme.*`) — no write
 *   seed   confirmed absent and nothing legacy: the device's state becomes the first record (the only write path)
 *   hold   anything else: the stored record is kept, nothing is written; `retry` when the read itself failed
 */
export type GuiReconcile =
  | { action: 'apply'; state: GuiStateV1; outcome: GuiReadOutcome }
  | { action: 'seed'; outcome: GuiReadOutcome }
  | { action: 'hold'; retry: boolean; outcome: GuiReadOutcome };

export async function reconcileGuiRecord(io: {
  readConfirmed: (path: string) => Promise<unknown>;
  openForSelf: (sealed: SelfSealed) => Promise<unknown>;
}, current: GuiStateV1): Promise<GuiReconcile> {
  const outcome = await readGuiRecord(io);
  if (outcome.kind !== 'value' && !guiReadMayInitialize(outcome)) return { action: 'hold', retry: guiReadRetryable(outcome), outcome };
  let stored: GuiStateV1 | null = outcome.kind === 'value' ? outcome.state : null;
  if (!stored?.theme.id) {
    try {
      const id = await io.readConfirmed('profile.theme.id');
      const mode = await io.readConfirmed('profile.theme.mode');
      if (typeof id === 'string' && id) {
        const base = stored ?? { ...current };
        stored = { ...base, theme: { id, mode: mode === 'dark' || mode === 'light' ? mode : base.theme.mode } };
      }
    } catch { /* no legacy theme */ }
  }
  return stored ? { action: 'apply', state: mergeGuiState(current, stored), outcome } : { action: 'seed', outcome };
}

/** `over` wins wherever it says something (a null leaves `base`'s value); bars merge per bar. */
export function mergeGuiState(base: GuiStateV1, over: GuiStateV1 | null): GuiStateV1 {
  if (!over) return base;
  return {
    v: 1,
    theme: { id: over.theme.id ?? base.theme.id, mode: over.theme.mode ?? base.theme.mode },
    layout: { corner: over.layout.corner ?? base.layout.corner, brand: over.layout.brand ?? base.layout.brand, bars: { ...base.layout.bars, ...over.layout.bars } },
    shell: { stage: over.shell.stage },
  };
}

/** Stable serialization (sorted bars), the loop guard's and the debounce's equality. */
export function guiStateKey(s: GuiStateV1): string {
  const bars = Object.keys(s.layout.bars).sort().map((k) => [k, s.layout.bars[k]]);
  return JSON.stringify([s.v, s.theme.id, s.theme.mode, s.layout.corner, s.layout.brand, bars, s.shell.stage]);
}
export const sameGuiState = (a: GuiStateV1, b: GuiStateV1) => guiStateKey(a) === guiStateKey(b);

// ── the device cache, scoped by identity (another account on this device never inherits it) ─────────────────────

export const guiCacheKey = (identityHash: string) => 'this.gui:state:' + identityHash;

function storage(s?: Storage | null): Storage | null {
  if (s !== undefined) return s;
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

export function readGuiCache(identityHash: string | null | undefined, s?: Storage | null): GuiStateV1 | null {
  const st = storage(s);
  if (!st || !identityHash) return null;
  try { return parseGuiState(JSON.parse(st.getItem(guiCacheKey(identityHash)) || 'null')).state; } catch { return null; }
}

export function writeGuiCache(identityHash: string | null | undefined, state: GuiStateV1, s?: Storage | null): void {
  const st = storage(s);
  if (!st || !identityHash) return;
  try { st.setItem(guiCacheKey(identityHash), JSON.stringify(state)); } catch { /* quota / private mode */ }
}

// ── sealing to oneself (AES-GCM; the key comes from the session, derived from the identity's own seed) ──────────

export type SelfSealed = { sealed: 'A256GCM'; v: 1; iv: string; ct: string };

const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function isSelfSealed(x: unknown): x is SelfSealed {
  const o = obj(x);
  return o.sealed === 'A256GCM' && typeof o.iv === 'string' && typeof o.ct === 'string';
}

export async function sealWithKey(key: CryptoKey, value: unknown): Promise<SelfSealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value))));
  return { sealed: 'A256GCM', v: 1, iv: b64(iv), ct: b64(ct) };
}

export async function openWithKey(key: CryptoKey, env: SelfSealed): Promise<unknown> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

/** 32 key bytes from whatever the seed derivation returns (bytes or hex). */
export async function importSelfKey(seed: Uint8Array | ArrayBuffer | string): Promise<CryptoKey> {
  let bytes: Uint8Array;
  if (typeof seed === 'string') bytes = Uint8Array.from((seed.replace(/^0x/, '').match(/../g) || []).map((h) => parseInt(h, 16)));
  else bytes = seed instanceof Uint8Array ? seed : new Uint8Array(seed);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

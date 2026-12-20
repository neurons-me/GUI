// siteIntersection.ts -- what the QR unfolds on someone else's site: the intersection of you and that site, never your
// whole namespace (Site-Intersection.md). Pure: the entries, the asks a site makes and your answers.

export const INTERSECTION_ENTRIES = [
  { id: 'here', label: 'You here', icon: 'badge' },
  { id: 'asks', label: 'Asks', icon: 'notifications' },
  { id: 'given', label: 'Given', icon: 'verified_user' },
  { id: 'home', label: 'My namespace', icon: 'home' },
] as const;
export type IntersectionEntryId = (typeof INTERSECTION_ENTRIES)[number]['id'];

export type SiteAsk = {
  id: string;
  /** the .me path asked for, e.g. `profile.name` */
  path: string;
  /** the site's reason, shown as is */
  why: string;
  status: 'pending' | 'granted' | 'denied' | 'taken-back';
  /** set once granted: the value handed to the site */
  value?: unknown;
};
export type IntersectionState = { asks: SiteAsk[]; seq: number };
export const INTERSECTION_INITIAL: IntersectionState = { asks: [], seq: 0 };

export type IntersectionEvent =
  | { type: 'ask'; path: string; why: string }
  | { type: 'grant'; id: string; value: unknown }
  | { type: 'deny'; id: string }
  | { type: 'takeBack'; id: string }
  /** signed out, or another namespace signed in: nothing of the last one stays */
  | { type: 'reset' };

/** A value that can be shared: something, not blank. The reducer and the answer to the site use this one test. */
export function isGrantableValue(v: unknown): v is string | number | boolean {
  if (typeof v === 'string') return v.trim().length > 0;
  return typeof v === 'number' || typeof v === 'boolean';
}

const SECRET_WORDS = /(^|[._-])(secret|seed|password|passphrase|private|privatekey|mnemonic|token)([._-]|$)/i;

/** Why a path can never be asked by a site (null: it can be asked). Secrets never leave the namespace. */
export function neverAskable(path: string): string | null {
  const p = String(path ?? '').trim();
  if (!p || !/^[A-Za-z0-9_.~-]+$/.test(p)) return 'not a .me path';
  const parts = p.split('.');
  if (parts.some((s) => s === '_' || s.startsWith('_') || s === '~' || s.startsWith('~'))) return 'a secret scope';
  if (parts[0] === 'keys' || parts[0] === 'keychain') return 'your keys';
  if (parts[0] === 'wallet') return 'your wallet';
  if (SECRET_WORDS.test(p)) return 'a secret';
  return null;
}

export function intersectionNext(s: IntersectionState, e: IntersectionEvent): IntersectionState {
  switch (e.type) {
    case 'ask': {
      // the same pending ask is not asked twice
      if (s.asks.some((a) => a.path === e.path && a.status === 'pending')) return s;
      const id = 'ask-' + (s.seq + 1);
      return { seq: s.seq + 1, asks: [...s.asks, { id, path: e.path, why: e.why, status: 'pending' }] };
    }
    case 'grant':
      // a grant always carries the value the person chose; nothing is granted "empty"
      if (!isGrantableValue(e.value)) return s;
      return update(s, e.id, (a) => (a.status === 'pending' ? { ...a, status: 'granted', value: e.value } : a));
    case 'deny':
      return update(s, e.id, (a) => (a.status === 'pending' ? { ...a, status: 'denied' } : a));
    case 'takeBack':
      return update(s, e.id, (a) => (a.status === 'granted' ? { ...a, status: 'taken-back', value: undefined } : a));
    case 'reset':
      return s.asks.length ? INTERSECTION_INITIAL : s;
    default:
      return s;
  }
}

function update(s: IntersectionState, id: string, f: (a: SiteAsk) => SiteAsk): IntersectionState {
  let changed = false;
  const asks = s.asks.map((a) => {
    if (a.id !== id) return a;
    const next = f(a);
    if (next !== a) changed = true;
    return next;
  });
  return changed ? { ...s, asks } : s;
}

export const pendingAsks = (s: IntersectionState) => s.asks.filter((a) => a.status === 'pending');
export const givenAsks = (s: IntersectionState) => s.asks.filter((a) => a.status === 'granted');

// ── Which value to share ─────────────────────────────────────────────────────────────────────────────────────────────
// "The site asks for profile.name — do you allow it? Which one?" The person picks the value: what their namespace holds
// at that path, or another one they type (an alias, anything). A failed or closed read is never a grant.

export type OwnRead =
  | { kind: 'value'; value: string }
  | { kind: 'missing' }
  | { kind: 'closed' }
  | { kind: 'failed'; reason: string };

/**
 * Read one path of your own namespace for sharing. Never throws: a failure is said as one.
 * The reader answers like the session's reads: `undefined` = the path does not exist (404); `null` = the ledger did not
 * disclose it (readConfirmed's convention); or a `{ disclosure, value }` answer (readDisclosed) whose disclosure is kept,
 * so a closed path is never reported as absent.
 */
export async function readForShare(readOwn: ((path: string) => Promise<unknown>) | null, path: string): Promise<OwnRead> {
  if (!readOwn) return { kind: 'failed', reason: 'this page cannot read your namespace' };
  let raw: unknown;
  try { raw = await readOwn(path); } catch (err) { return { kind: 'failed', reason: err instanceof Error && err.message ? err.message : 'the read failed' }; }
  if (raw === undefined) return { kind: 'missing' };
  if (raw === null) return { kind: 'closed' };
  if (typeof raw === 'object' && 'disclosure' in (raw as object)) {
    const env = raw as { disclosure?: unknown; value?: unknown };
    if (env.disclosure === 'closed') return { kind: 'closed' };
    if (env.disclosure !== 'public') return { kind: 'failed', reason: 'the answer did not say whether it is disclosed' };
    return readValue(env.value);
  }
  return readValue(raw);
}
function readValue(v: unknown): OwnRead {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return { kind: 'missing' };
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return { kind: 'value', value: String(v) };
  return { kind: 'failed', reason: 'not a single value' };
}

export type ShareChoice = 'own' | 'other';

/** The value a choice shares, or why it cannot be shared. */
export function chosenValue(choice: ShareChoice | null, read: OwnRead | null, typed: string): { ok: true; value: string } | { ok: false; reason: string } {
  if (choice === 'own') {
    if (!read) return { ok: false, reason: 'still reading your namespace' };
    if (read.kind === 'value') return { ok: true, value: read.value };
    if (read.kind === 'missing') return { ok: false, reason: 'not set in your namespace' };
    if (read.kind === 'closed') return { ok: false, reason: 'closed in your namespace' };
    return { ok: false, reason: 'could not read it: ' + read.reason };
  }
  if (choice === 'other') {
    const v = String(typed ?? '').trim();
    return v ? { ok: true, value: v } : { ok: false, reason: 'type the value to share' };
  }
  return { ok: false, reason: 'choose which value to share' };
}

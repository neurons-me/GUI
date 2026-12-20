import ME from 'this.me';
import { parseNamespaceExpression } from 'cleaker';
import type { RuntimeAdapter } from '@/runtime/adapter';
import { createMeRuntime, readMeValue, writeMeValue } from '@/runtime/run-me';
import type { MeLike } from '@/react/types';
import {
  claimNamespace,
  createMonadClient,
  DEFAULT_MONAD_TRANSPORT_ORIGIN,
  MonadClientError,
  type MonadClaimProof,
  type MonadClaimResult,
  type MonadClient,
  type MonadClientOptions,
  type MonadOpenResult,
  type MonadReplayMemory,
  type MonadWriteInput,
  type MonadWriteResult,
  normalizeMonadSemanticNamespace,
  normalizeMonadTransportOrigin,
} from './monadClient';

// Well-known, globally-interned symbol (Symbol.for, not an export any
// package needs to ship) -- this.me's own mechanism for setting a kernel's
// active expression AFTER construction, for kernels built via the 1-arg
// raw-seed form (new ME(seed)), which never sets one at construction time
// the way the 2-arg (who, secret) form does. Needed here because prove()
// throws ACTIVE_EXPRESSION_REQUIRED without it, and this session backend
// is deliberately "already-derived seed, no username at construction" --
// see SeedSessionProviderProps.sessionBackend's own doc comment.
//
// TODO (flagged in review, not fixed here): this reaches into a symbol
// named `me.internal.*` -- an internal hook, not part of this.me's public
// API surface -- from the GUI side of the package boundary. It works, and
// nothing about the claim/open redesign depends on this specific
// mechanism (buildProof() only needs SOME working active expression by
// the time it calls prove()), but the cleaner fix is architectural, not
// this call site: give createSeedSession() the username at construction
// time (the same way createCleakerSession.ts's 2-arg ME(username, secret)
// constructor already gets one for free) so this backend never needs to
// reach past the public constructor at all.
const ME_SET_ACTIVE_EXPRESSION = Symbol.for('me.internal.setActiveExpression');

// "open:" prefixed on purpose, matching cleaker's own generateOpenNonce()
// (binder.ts) -- monad's openNamespace() requires this exact prefix on a
// proof's `challenge` before treating it as an open nonce at all, since a
// claim proof's own challenge is not reliably null for every caller (see
// that function's own comment for the replay this closes).
function openNonce(): string {
  const random = (() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
  })();
  return `open:${random}`;
}

// Builds a real this.me ClaimProof for `namespace`, reusing cleaker's own
// namespace grammar (parseNamespaceExpression) to split it into the handle
// (`prefix`, this kernel's active expression) and root (`constant`,
// prove()'s own rootNamespace) -- never hand-split, per the same reasoning
// SpaceStructure/cleaker's parser already encodes (a 2-label-or-fewer
// namespace is a root with no handle, not a name to slice at the first dot).
// `challenge: null` builds a CLAIM proof; a nonce string builds an OPEN
// proof -- same shape, verified through the identical server-side pipeline
// (see modules/monad's claim/records.ts openNamespace() for why).
async function buildProof(me: MeLike, namespace: string, challenge: string | null): Promise<MonadClaimProof> {
  const parsed = parseNamespaceExpression(namespace);
  if (!parsed.prefix) {
    throw new SeedSessionError('NAMESPACE_REQUIRED', `"${namespace}" has no handle to prove as -- it names a root, not a claimable identity.`);
  }
  (me as any)[ME_SET_ACTIVE_EXPRESSION](parsed.prefix);
  const proof = await (me as any).prove({ rootNamespace: parsed.constant, challenge });
  return proof as MonadClaimProof;
}

const THIS_ME_SEED_STORAGE_KEY = 'this.me.seed:v1';

/**
 * "This tab started here" -- a plain instance fact, written once at
 * construction, the same way any other value would be (me.whatever(what) --
 * the kernel never learns what "window" is, it just holds a string at this
 * path). GUI is already the layer that legitimately reads window.location
 * everywhere; this hands that same read to the kernel instance too, instead
 * of only living in a local variable. Origin only, never the full href: a
 * query string can carry a one-time setup/claim token (Namespace.tsx's
 * own returnTo/setupToken handling) that has no business landing in a value
 * this kernel might later disclose.
 *
 * Lives under GUI.* (not bare `window`) -- same branch this.gui's own
 * theme facts live under (see writeKernelThemeFacts) -- because this is
 * specifically "what the GUI engine observes about its own runtime," a
 * subsystem-scoped branch the same way `profile.*`/`apps.*` already are,
 * not an unstructured pile of top-level facts each layer invents its own
 * root branch for. `me` itself still never learns what "GUI" means either
 * -- same generic path-string mechanism, just a chosen convention.
 *
 * Called from every site that actually constructs a fresh `me` -- both
 * session factories below, AND SeedSessionProvider.tsx's own loginWithSeed
 * (its createRuntime branch constructs `me` itself, before either factory
 * ever sees it, so that construction needs the exact same call). Never
 * called when a caller supplies an already-built `me` -- its own
 * construction site already had this chance, or deliberately skipped it.
 */
export function writeKernelWindowLocation(me: MeLike): void {
  if (typeof window === 'undefined') return;
  (me as any).GUI.window.location(window.location.origin);
}

/**
 * Same GUI.* branch as writeKernelWindowLocation, for the OTHER GUI-engine
 * fact this session's own doctrine now covers: the active theme. Two
 * scalar leaves (GUI.theme.id / GUI.theme.mode), matching the existing
 * profile.name/profile.email/profile.phone shape, not one compound object.
 *
 * Unlike writeKernelWindowLocation (written once, at kernel construction),
 * this is called every time the theme actually changes -- there IS no
 * single "construction" moment for a theme choice, it can change any time
 * during a session. localStorage (this.gui's own Theme.tsx/persistence.ts)
 * stays the real, fast, always-available store; this is a local mirror
 * only -- see Namespace.tsx's own ThemeKernelMirror for the one place
 * that actually calls this, gated on a session existing at all.
 *
 * This is deliberately NOT the cross-device fix -- see
 * writeSyncedThemePreference below for that. Kept as-is because the
 * Inspector's Explain panel still reads GUI.theme.* for this tab's own
 * instance facts, independent of whether a real namespace is signed in.
 */
export function writeKernelThemeFacts(me: MeLike, themeId: string, mode: 'light' | 'dark'): void {
  (me as any).GUI.theme.id(themeId);
  (me as any).GUI.theme.mode(mode);
}

/**
 * The real, cross-device counterpart to writeKernelThemeFacts's local-only
 * GUI.theme.* mirror. profile.theme.id/profile.theme.mode -- a preference
 * belongs under the profile branch, not loose at the kernel root -- written
 * through the same real, signed self:write path writeMeValue already uses
 * for every other namespace-scoped fact. That means it hash-chains into
 * this identity's own memory log and hydrates back out on the NEXT
 * open() (replayKernelMemories below), on any device/origin -- unlike
 * localStorage, which is stuck per browser-origin by construction and can
 * never be the same across cleaker.me/netget.site/local.cleaker.
 *
 * Only call this once a namespace is actually claimed/authenticated --
 * writing it against an anonymous, unclaimed kernel has no namespace to
 * sync against, so it would just be local noise (matching claim.ts's own
 * profile-write timing).
 */
export function writeSyncedThemePreference(me: MeLike, themeId: string, mode: 'light' | 'dark'): void {
  writeMeValue(me, 'profile.theme.id', themeId, { allowBarePath: true });
  writeMeValue(me, 'profile.theme.mode', mode, { allowBarePath: true });
}

/**
 * The read-side counterpart to writeSyncedThemePreference -- what a caller
 * asks right after a session opens/authenticates to find out whether THIS
 * identity already has a synced theme preference from a prior session (on
 * any device/origin). Returns null fields when nothing has been synced
 * yet, so the caller can fall back to localStorage's existing value
 * instead of stomping it with an empty choice.
 */
export function readSyncedThemePreference(me: MeLike): { themeId: string | null; mode: 'light' | 'dark' | null } {
  const themeId = String(readMeValue(me, 'profile.theme.id', { allowBarePath: true }) || '').trim() || null;
  const rawMode = readMeValue(me, 'profile.theme.mode', { allowBarePath: true });
  const mode = rawMode === 'dark' ? 'dark' : rawMode === 'light' ? 'light' : null;
  return { themeId, mode };
}

export type SeedSessionErrorCode =
  | 'SEED_REQUIRED'
  | 'IDENTITY_HASH_UNAVAILABLE'
  | 'REPLAY_UNAVAILABLE'
  | 'NAMESPACE_REQUIRED'
  | 'IDENTITY_NOT_HELD';

export class SeedSessionError<Code extends SeedSessionErrorCode = SeedSessionErrorCode> extends Error {
  readonly code: Code;

  constructor(code: Code, message?: string) {
    super(message || code);
    this.name = 'SeedSessionError';
    this.code = code;
  }
}

export type SeedSessionOptions = MonadClientOptions & {
  seed: string;
  me?: MeLike;
  runtime?: RuntimeAdapter | null;
  semanticNamespace?: string | null;
};

/**
 * A runtime FACTORY, not a pre-built RuntimeAdapter -- both session
 * backends (this file's createSeedSession, and createCleakerSession.ts)
 * construct their own `me` internally, so a caller can never hand over a
 * ready-made runtime bound to it in advance. Pass e.g.
 * `(me, ctx) => createWsMeRuntime(me, ctx)` for a session whose declarative
 * reads (useMeValue) stay live against the real namespace tree over the
 * monad's own /nrp WebSocket channel, instead of the default
 * createMeRuntime(me) — local-only, reflects nothing this session didn't
 * itself write or read. SeedSessionProvider.tsx re-exports this under the
 * same name it originally defined it under (CreateSeedSessionRuntime) --
 * this is the one definition, not two independently-typed copies.
 */
export type CreateSessionRuntime = (
  me: MeLike,
  context: { semanticNamespace: string | null; transportOrigin: string },
) => RuntimeAdapter;

export type SeedSessionWriteOptions<TValue = unknown> = Omit<
  MonadWriteInput<TValue>,
  'semanticNamespace' | 'identityHash' | 'transportOrigin' | 'fetchImpl' | 'headers' | 'expression' | 'value'
>;

/** One confirmed read with its disclosure kept (SeedSession.readDisclosed). */
export type DisclosedRead =
  | { found: false }
  | { found: true; disclosure: 'public' | 'closed' | null; value: unknown };

export interface SeedSession {
  readonly me: MeLike;
  readonly runtime: RuntimeAdapter;
  readonly monad: MonadClient;
  readonly identityHash: string;
  readonly transportOrigin: string;
  readonly semanticNamespace: string | null;
  claim(namespace: string): Promise<MonadClaimResult>;
  claimAndOpen(namespace: string): Promise<MonadOpenResult>;
  open(namespace?: string | null): Promise<MonadOpenResult>;
  sync(): Promise<MonadOpenResult>;
  read<TValue = unknown>(path: string): TValue;
  write<TValue = unknown>(
    expression: string,
    value: TValue,
    options?: SeedSessionWriteOptions<TValue>,
  ): Promise<MonadWriteResult>;
  /**
   * Sign an arbitrary message with this session's own claim-identity key —
   * the same Ed25519 key derived at claim time (this.me's
   * deriveBranchProofSeed/importEd25519SigningKey/signEd25519Proof
   * pipeline), not a new parallel credential. For write paths that need to
   * prove authorship of specific content (e.g. monad's /api/v1/commit,
   * which verifies via isNamespaceWriteAuthorized against the caller's own
   * claim), sign the canonical JSON of that content and attach the result
   * as `signature`. Optional because not every session backend can produce
   * one (the plain REST createSeedSession.ts backend holds only a derived
   * seed string, not necessarily one bound to an active expression).
   */
  signPayload?(message: string): Promise<string>;
  /**
   * The one signed-write entry point GUI code should use: "save this value
   * at this path" — nothing about signatures, canonical JSON, or which
   * namespace this targets is the caller's concern. Composes this same
   * session's own write()+signPayload() internally, using ITS OWN bound
   * identityHash/namespace, so a caller can never sign a payload for one
   * namespace and have it land against another. Optional for the same
   * reason signPayload is: a session backend that can't sign (no
   * signPayload) can't offer this either.
   */
  signAndWrite?<TValue = unknown>(expression: string, value: TValue, options?: { namespace?: string }): Promise<MonadWriteResult>;
  /**
   * The read-side counterpart to signAndWrite — a genuine, disclosure-
   * checked read against this session's own monad/namespace (never the
   * local-only read() above, which only ever answers from whatever this
   * tab already has in memory). Resolves the SAME namespace write()/
   * signAndWrite() do, so a caller can't accidentally read one namespace's
   * copy of a path while having written another's. Returns `undefined` for
   * a path that genuinely doesn't exist yet, rather than throwing.
   */
  readConfirmed?<TValue = unknown>(expression: string): Promise<TValue | undefined>;
  /**
   * readConfirmed with the ledger's answer kept whole: `found: false` for a path that does not exist (404), otherwise
   * the value WITH its disclosure (`public`, `closed`, or null when the answer said none), so a closed path is never
   * mistaken for an absent or empty one. Throws on a transport failure like readConfirmed.
   */
  readDisclosed?(expression: string): Promise<DisclosedRead>;
  /**
   * Seal a value to this identity alone (AES-GCM, key derived from its own seed): what it writes where only it may read
   * (the .GUI state, guiState.ts). The monad refuses secret-scope writes, so privacy on the ledger is ciphertext.
   * Optional: a backend without the seed cannot offer it (the .GUI state then stays on the device).
   */
  sealForSelf?(value: unknown): Promise<import('./guiState').SelfSealed>;
  openForSelf?(envelope: import('./guiState').SelfSealed): Promise<unknown>;
  /**
   * Live read of ANOTHER identity's (or this same one's, addressed by its
   * own username) namespace value, over cleaker's own `<owner>.cleaker.
   * <path>` remote convention (modules/cleaker's binder.ts -- see
   * BindKernelOptions.live's own doc comment). Only createCleakerSession()
   * can offer this (it's the only backend that constructs a real
   * cleaker(me, ...) node) -- optional so a caller can feature-detect
   * rather than assume. Returns undefined for a path that doesn't resolve,
   * same convention as readConfirmed.
   */
  readOwnerPath?<TValue = unknown>(owner: string, path: string): Promise<TValue | undefined>;
  /**
   * Fires whenever a path previously read via readOwnerPath changes on the
   * server, pushed live (requires the session's own `live: true`) --
   * `key` is `"<owner>.cleaker.<path>"`, matching what readOwnerPath was
   * called with (joined by '.'). Returns an unsubscribe function. Optional
   * for the same reason readOwnerPath is.
   */
  onOwnerPathChange?(handler: (key: string, value: unknown) => void): () => void;
  clear(): void;
  logout(): void;
}

function scrubSeedStorage() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(THIS_ME_SEED_STORAGE_KEY);
  } catch {
    // Best-effort. .me up to 4.5.0 wrote a random anonymous seed here; after 4.5.0 (90832cb) it writes nothing,
    // so this only clears a value an older kernel left behind.
  }
}

function resolveRuntimeSurface(me: MeLike): any {
  return (me as any)?.['!'] || null;
}

function resolveIdentityHash(me: MeLike): string {
  const runtimeSurface = resolveRuntimeSurface(me);
  const identity = typeof runtimeSurface?.identity === 'function'
    ? runtimeSurface.identity()
    : null;
  const hash = String(identity?.hash || '').trim();

  if (!hash) {
    throw new SeedSessionError(
      'IDENTITY_HASH_UNAVAILABLE',
      '.me did not expose an identity hash for this seed session.',
    );
  }

  return hash;
}

/**
 * The public fingerprint of the identity a root holds, computed locally and without any session: nothing is bound,
 * nothing is sent. For showing a person WHICH identity is which (e.g. two stored vaults that disagree) without
 * contacting a monad on behalf of identities they have not chosen yet.
 */
export function identityHashOfRoot(rootHex: string): string {
  const me = new (ME as any)(String(rootHex || '').trim()) as MeLike;
  return resolveIdentityHash(me);
}

function replayKernelMemories(me: MeLike, memories: MonadReplayMemory[]) {
  if (typeof (me as any)?.replayMemories === 'function') {
    (me as any).replayMemories(memories);
    return;
  }

  const runtimeSurface = resolveRuntimeSurface(me);
  if (typeof runtimeSurface?.memories?.replay === 'function') {
    runtimeSurface.memories.replay(memories);
    return;
  }

  throw new SeedSessionError(
    'REPLAY_UNAVAILABLE',
    '.me does not expose replayMemories() on this runtime.',
  );
}

// Exported so createCleakerSession.ts (the cleaker(me,...)-backed session
// alternative — see SeedSessionProvider.tsx's pluggable backend) can write
// the exact same local session-state paths after its own claim/open, rather
// than re-deriving this convention. SeedSessionProvider.tsx's own
// snapshotSession() reads `identity.session.authenticated`/`.openedAt`
// straight off the session's kernel via session.read(...) — any session
// implementation that skips this write silently reports "not authenticated"
// even after a real, successful claim/open.
export function writeLocalSessionState(
  me: MeLike,
  runtime: RuntimeAdapter,
  namespace: string | null,
  authenticated: boolean,
  identityHash: string | null,
  openedAt: number | null,
) {
  const safeNamespace = String(namespace || '').trim();

  writeMeValue(me, 'identity.session.namespace', safeNamespace, { allowBarePath: true });
  writeMeValue(me, 'identity.session.authenticated', authenticated, { allowBarePath: true });
  writeMeValue(
    me,
    'identity.session.identityHash',
    authenticated ? String(identityHash || '').trim() : '',
    { allowBarePath: true },
  );
  writeMeValue(
    me,
    'identity.session.openedAt',
    authenticated && Number.isFinite(openedAt) ? Number(openedAt) : null,
    { allowBarePath: true },
  );
  runtime.notify?.('identity.session');
}

function normalizeRequiredNamespace(namespace: string | null | undefined): string {
  return normalizeMonadSemanticNamespace(String(namespace || '').trim());
}

export function createSeedSession(options: SeedSessionOptions): SeedSession {
  const seed = String(options.seed || '').trim();
  if (!seed) {
    throw new SeedSessionError('SEED_REQUIRED', 'Seed is required to create a seed session.');
  }

  const me = (options.me || (new ME(seed) as unknown as MeLike));
  scrubSeedStorage();

  // Only when THIS call actually constructed `me` -- see
  // writeKernelWindowLocation's own doc comment for why an options.me
  // caller is skipped.
  if (!options.me) writeKernelWindowLocation(me);

  const runtime = options.runtime || createMeRuntime(me);
  const monad = createMonadClient(options);
  const identityHash = resolveIdentityHash(me);
  const transportOrigin = normalizeMonadTransportOrigin(
    options.transportOrigin || DEFAULT_MONAD_TRANSPORT_ORIGIN,
  );
  let activeNamespace = normalizeRequiredNamespace(options.semanticNamespace) || null;

  const claim = async (namespace: string) => {
    const semanticNamespace = normalizeRequiredNamespace(namespace);
    if (!semanticNamespace) {
      throw new SeedSessionError('NAMESPACE_REQUIRED', 'Namespace is required for claim.');
    }

    const proof = await buildProof(me, semanticNamespace, null);
    const result = await claimNamespace({
      semanticNamespace,
      proof,
      transportOrigin,
      fetchImpl: options.fetchImpl,
      headers: options.headers,
    });

    activeNamespace = result.namespace;
    writeLocalSessionState(me, runtime, activeNamespace, true, identityHash, null);
    return result;
  };

  const open = async (namespace?: string | null) => {
    const semanticNamespace = normalizeRequiredNamespace(namespace || activeNamespace);
    if (!semanticNamespace) {
      throw new SeedSessionError('NAMESPACE_REQUIRED', 'Namespace is required for open.');
    }

    // A fresh nonce every call -- this IS open's own anti-replay challenge
    // (monad's openNamespace() rejects a repeated one). Never cached.
    const proof = await buildProof(me, semanticNamespace, openNonce());
    const result = await monad.openNamespace({
      semanticNamespace,
      proof,
    });

    replayKernelMemories(me, result.memories);
    activeNamespace = result.namespace;
    writeLocalSessionState(
      me,
      runtime,
      activeNamespace,
      true,
      result.identityHash || identityHash,
      result.openedAt,
    );
    return result;
  };

  const clear = () => {
    replayKernelMemories(me, []);
    activeNamespace = null;
    writeLocalSessionState(me, runtime, null, false, null, null);
  };

  return {
    me,
    runtime,
    monad,
    identityHash,
    transportOrigin,
    get semanticNamespace() {
      return activeNamespace;
    },
    claim,
    async claimAndOpen(namespace: string) {
      await claim(namespace);
      return open(namespace);
    },
    open,
    async sync() {
      return open(activeNamespace);
    },
    read(path) {
      return readMeValue(me, path, { allowBarePath: true });
    },
    // Mirrors createCleakerSession.ts's own readConfirmed exactly (same
    // contract, same doc comment on the SeedSession interface above) — this
    // backend was missing it entirely, which meant every caller reading
    // profile-shaped values (name/email/phone/...) through a plain
    // createSeedSession() session had no way to ask for anything but the
    // local mirror, no matter how stale. A genuine GET against this
    // session's own monad/namespace, resolved from the SAME activeNamespace
    // closure variable read()/write() already share.
    async readConfirmed<TValue = unknown>(expression: string): Promise<TValue | undefined> {
      const semanticNamespace = normalizeRequiredNamespace(activeNamespace);
      if (!semanticNamespace) {
        throw new SeedSessionError('NAMESPACE_REQUIRED', 'An active namespace is required for readConfirmed.');
      }
      try {
        const result = await monad.readNamespacePath<TValue>({
          semanticNamespace,
          transportOrigin,
          path: expression,
        });
        try { writeMeValue(me, expression, result.value as any, { allowBarePath: true }); } catch { /* local mirror is best-effort */ }
        return result.value;
      } catch (cause) {
        if (cause instanceof MonadClientError && (cause.code === 'NOT_FOUND' || cause.code === 'PATH_NOT_FOUND')) {
          return undefined;
        }
        throw cause;
      }
    },
    async readDisclosed(expression: string): Promise<DisclosedRead> {
      const semanticNamespace = normalizeRequiredNamespace(activeNamespace);
      if (!semanticNamespace) {
        throw new SeedSessionError('NAMESPACE_REQUIRED', 'An active namespace is required for readDisclosed.');
      }
      try {
        const result = await monad.readNamespacePath({ semanticNamespace, transportOrigin, path: expression });
        return { found: true, disclosure: result.disclosure, value: result.value };
      } catch (cause) {
        if (cause instanceof MonadClientError && (cause.code === 'NOT_FOUND' || cause.code === 'PATH_NOT_FOUND')) return { found: false };
        throw cause;
      }
    },
    async write(expression, value, writeOptions = {}) {
      const semanticNamespace = normalizeRequiredNamespace(activeNamespace);
      if (!semanticNamespace) {
        throw new SeedSessionError('NAMESPACE_REQUIRED', 'An active namespace is required for write.');
      }

      const result = await monad.writeNamespace({
        semanticNamespace,
        expression,
        value,
        identityHash,
        signature: writeOptions.signature,
        signedPayload: writeOptions.signedPayload,
        signatureEncoding: writeOptions.signatureEncoding,
        signatureFormat: writeOptions.signatureFormat,
        body: writeOptions.body,
        signal: writeOptions.signal,
      });

      writeMeValue(me, expression, value, { allowBarePath: true });
      runtime.notify?.();
      return result;
    },
    clear,
    logout() {
      clear();
      scrubSeedStorage();
    },
  };
}

export default createSeedSession;

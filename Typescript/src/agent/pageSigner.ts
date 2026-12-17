// The page signs for its own namespace (no agent window). Host side, for ONE case only: the identity belongs to the root
// this page is the door of (`suign.localhost` on https://localhost). An identity from elsewhere (`suign.cleaker.me` used
// on localhost) still goes through the identity agent's window (requestOperation.ts): its secret lives in another
// namespace, and this page is not its door.
//
// What it does, after the person signed in on this page with their username and secret (a SeedSession), with the
// namespace's keychain on its monad as the one record of which keys are this identity's:
//   1. A key this browser already holds for the namespace (registered in that keychain, its private half sealed in this
//      browser's local keychain vault, unlocked with its passphrase: `localKeys`) is used as it is. That is the case of a
//      gateway claimed earlier with a keychain key: the gateway anchored THAT key.
//   2. Otherwise, while the keychain is empty, it derives a key that is the same every time for this identity and
//      namespace, from a signature of the identity's root (Ed25519 is deterministic; nothing is stored), and registers
//      it once, authorized by the root (the keychain's bootstrap path). A later sign-in finds it again.
//   3. Signs each operation exactly as the agent does: the same checks (validateOperation, validateCall for a call), the
//      same v2 fields (buildReadFields / buildCallFields), the same proof codec (this.me signV2). The answer has the
//      agent's AgentGrant shape, so the code that sends it does not change.
//
// The resource server verifies these proofs as it verifies the agent's: against the key in the identity's keychain.
// Refusals, in words for the caller: KEY_LOCKED (a key this browser holds, waiting for its passphrase: `unlock`),
// KEYCHAIN_HAS_OTHER_KEYS (the keychain holds keys and none is in this browser: the root may not add another, the monad
// refuses the bootstrap path once a key exists), KEY_REVOKED.
import { buildV2Bytes, importEd25519SigningKey, sha256Hex as codecSha256Hex, signProofBytes } from 'this.me';
import { validateCall } from './admittedOperations';
import { base64url, buildCallFields, buildReadFields, newRequestId, validateOperation, type AgentOperation } from './protocol';
import type { AgentGrant } from './requestOperation';
import type { PageSession } from '@/react/session/identityConnect';

/** What the page needs from a signed-in session: identityConnect.ts PageSession (QRConnect hands it to the caller). */
export type { PageSession };

export class PageSignerError extends Error {
  constructor(public readonly reason: string, public readonly status?: number, public readonly key?: { keyId: string; label: string }) { super(`page signer: ${reason}`); }
}

/**
 * The keys this browser holds for a namespace (the keychain page's local vault, keychainClient.ts / localKeychainKeyVault.ts):
 * found by the keyId the keychain gave them, unlocked with their passphrase (held in memory until the page reloads),
 * signing the exact bytes given. Injected (pageSignerLocalKeys.ts in the browser) so this file needs no storage.
 */
export type LocalKeys = {
  find(namespace: string, keyId: string): { publicKeyRaw: string } | null;
  isUnlocked(namespace: string, publicKeyRaw: string): boolean;
  unlock(namespace: string, publicKeyRaw: string, passphrase: string): Promise<boolean>;
  sign(namespace: string, publicKeyRaw: string, bytes: string): Promise<string>;
};

type Signing = { keyId: string; sign(bytes: string): Promise<string> };

const KEY_LABEL = 'page';
const DERIVATION_TAG = 'me-page-key/1\n';

function bytesFromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function base64urlFromBytes(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The raw Ed25519 public key as the keychain stores it (SPKI PEM), to find our record in its listing. */
function rawToPem(raw: Uint8Array): string {
  const spki = new Uint8Array(12 + raw.length);
  spki.set([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00]);
  spki.set(raw, 12);
  const b64 = base64urlFromBytes(spki).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return `-----BEGIN PUBLIC KEY-----\n${padded.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----\n`;
}

/** The same key every time for this root and namespace: seed = sha256(tag + namespace + root's signature of both). */
export async function derivePageKey(session: Pick<PageSession, 'semanticNamespace' | 'signPayload'>): Promise<{ privateKey: CryptoKey; publicKeyRaw: string; publicKeyPem: string }> {
  const label = DERIVATION_TAG + session.semanticNamespace;
  const signature = await session.signPayload(label);
  const seed = bytesFromHex(codecSha256Hex(label + '\n' + signature));
  const pair = await importEd25519SigningKey(seed);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { privateKey: pair.privateKey, publicKeyRaw: base64urlFromBytes(raw), publicKeyPem: rawToPem(raw) };
}

type KeychainRecord = { keyId: string; publicKey: string; label?: string; authorization?: string; revokedAt?: number | null };
const active = (r: KeychainRecord) => r.authorization !== 'revoked' && !r.revokedAt;

async function listKeychain(fetchImpl: typeof fetch, monad: string, namespace: string): Promise<KeychainRecord[]> {
  const res = await fetchImpl(`${monad}/api/v1/keychain/keys?namespace=${encodeURIComponent(namespace)}`, { headers: { Accept: 'application/json' }, credentials: 'omit', cache: 'no-store' });
  if (!res.ok) throw new PageSignerError('KEYCHAIN_UNREADABLE', res.status);
  const body = await res.json().catch(() => null) as { keys?: KeychainRecord[] } | null;
  return Array.isArray(body?.keys) ? body!.keys! : [];
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function randomNonce(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * The page's signer for one signed-in identity. `ready()` derives the key and puts it in the keychain (once);
 * `agent(operation)` answers like the identity agent, without a window.
 */
export function createPageSigner(input: { session: PageSession; origin: string; fetchImpl?: typeof fetch; localKeys?: LocalKeys | null }) {
  const fetchImpl = input.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const { session } = input;
  const monad = String(session.transportOrigin || '').replace(/\/+$/, '');
  const namespace = String(session.semanticNamespace || '').trim().toLowerCase();
  const requestingOrigin = new URL(input.origin).origin;
  const localKeys = input.localKeys ?? null;
  let readying: Promise<Signing> | null = null;

  async function register(publicKeyRaw: string): Promise<void> {
    const newKey = { publicKey: publicKeyRaw, label: KEY_LABEL, admin: true };
    const nonce = randomNonce();
    const timestamp = Date.now();
    // The keychain's bootstrap path (monad claim/keychain.ts registerKeychainKey): signed by the root, as the keychain
    // page does it (keychainClient.ts submitRegistration, root branch). normalizeProofMessage == sorted canonical JSON.
    const signedFields = { op: 'keychain-register', namespace, newKey, nonce, timestamp, identityHash: session.identityHash };
    const signature = await session.signPayload(canonical(signedFields));
    const res = await fetchImpl(`${monad}/api/v1/keychain/keys`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, credentials: 'omit',
      body: JSON.stringify({ namespace, identityHash: session.identityHash, newKey, nonce, timestamp, signature }),
    });
    if (res.status === 201) return;
    const body = await res.json().catch(() => null) as { error?: string } | null;
    const error = String(body?.error || `HTTP_${res.status}`);
    // The monad allows the root to add a key only while the keychain is empty.
    throw new PageSignerError(error === 'PROOF_REQUIRED' || error === 'ACTING_KEY_REQUIRED' ? 'KEYCHAIN_HAS_OTHER_KEYS' : error, res.status);
  }

  // A key this browser holds, among the keychain's active ones: the first unlocked one, else the first held.
  function heldKey(records: KeychainRecord[]): { record: KeychainRecord; publicKeyRaw: string; unlocked: boolean } | null {
    if (!localKeys) return null;
    let locked: { record: KeychainRecord; publicKeyRaw: string; unlocked: boolean } | null = null;
    for (const record of records.filter(active)) {
      const entry = localKeys.find(namespace, record.keyId);
      if (!entry) continue;
      if (localKeys.isUnlocked(namespace, entry.publicKeyRaw)) return { record, publicKeyRaw: entry.publicKeyRaw, unlocked: true };
      locked = locked ?? { record, publicKeyRaw: entry.publicKeyRaw, unlocked: false };
    }
    return locked;
  }

  function localSigning(keyId: string, publicKeyRaw: string): Signing {
    return {
      keyId,
      sign: (bytes) => {
        // The local vault signs ASCII text (this.me signEd25519Proof); the v2 bytes are canonical JSON of ASCII fields
        // (names, paths, origins, hex). Anything else is refused rather than signed differently than it is verified.
        if (!/^[\x00-\x7f]*$/.test(bytes)) throw new PageSignerError('NON_ASCII_BYTES');
        return localKeys!.sign(namespace, publicKeyRaw, bytes);
      },
    };
  }

  async function prepare(): Promise<Signing> {
    if (!monad || !namespace || !session.identityHash) throw new PageSignerError('NOT_SIGNED_IN');
    const records = await listKeychain(fetchImpl, monad, namespace);
    const held = heldKey(records);
    if (held) {
      if (!held.unlocked) throw new PageSignerError('KEY_LOCKED', undefined, { keyId: held.record.keyId, label: String(held.record.label || '') });
      return localSigning(held.record.keyId, held.publicKeyRaw);
    }
    const key = await derivePageKey({ semanticNamespace: namespace, signPayload: (m) => session.signPayload(m) });
    let record = records.find((r) => r.publicKey === key.publicKeyPem);
    if (!record) {
      if (records.filter(active).length > 0) throw new PageSignerError('KEYCHAIN_HAS_OTHER_KEYS');
      await register(key.publicKeyRaw);
      record = (await listKeychain(fetchImpl, monad, namespace)).find((r) => r.publicKey === key.publicKeyPem);
    }
    if (!record) throw new PageSignerError('KEY_NOT_REGISTERED');
    if (!active(record)) throw new PageSignerError('KEY_REVOKED');
    return { keyId: record.keyId, sign: (bytes) => signProofBytes(key.privateKey, bytes) };
  }

  /** Finds or makes the key and makes sure it is in the keychain. Safe to call again: the work is done once per signer. */
  function ready(): Promise<{ keyId: string }> {
    if (!readying) readying = prepare().catch((e) => { readying = null; throw e; });
    return readying.then(({ keyId }) => ({ keyId }));
  }

  /** KEY_LOCKED: unlocks the held key with its passphrase (in memory until the page reloads). False: wrong passphrase. */
  async function unlock(passphrase: string): Promise<boolean> {
    if (!localKeys) return false;
    const held = heldKey(await listKeychain(fetchImpl, monad, namespace));
    if (!held) return false;
    if (held.unlocked) return true;
    // The vault throws on a passphrase that does not open the envelope: that is a plain "no" here.
    const ok = await localKeys.unlock(namespace, held.publicKeyRaw, passphrase).catch(() => false);
    if (ok) readying = null;
    return ok;
  }

  /** Signs ONE operation like the identity agent would, with the same checks; resolves to an AgentGrant. */
  async function agent(operation: AgentOperation): Promise<AgentGrant> {
    const problem = validateOperation(operation);
    if (problem) throw new PageSignerError('INVALID_OPERATION:' + problem);
    if (operation.action === 'keys.list') throw new PageSignerError('UNSUPPORTED_OPERATION');
    if (operation.action === 'call') {
      const checked = await validateCall(operation);
      if (!checked.ok) throw new PageSignerError('CALL_REFUSED:' + checked.reason);
    }
    await ready();
    const signing = await readying!;
    const { keyId } = signing;
    const identity = { namespace, identityHash: session.identityHash, keyId };
    const fields = operation.action === 'read'
      ? buildReadFields({ operation, requestingOrigin, identityHash: session.identityHash, keyId, nonce: newRequestId(), issuedAt: Date.now() })
      : buildCallFields({ operation, requestingOrigin, identityHash: session.identityHash, keyId, identityNamespace: namespace, nonce: newRequestId(), issuedAt: Date.now() });
    const bytes = buildV2Bytes(fields);
    const proof = { bytes, signature: await signing.sign(bytes) };
    return { proof: base64url(JSON.stringify(proof)), identity } as AgentGrant;
  }

  return Object.freeze({ namespace, ready, unlock, agent });
}

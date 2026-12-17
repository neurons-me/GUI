// The page signs for its own namespace (no agent window). Host side, for ONE case only: the identity belongs to the root
// this page is the door of (`suign.localhost` on https://localhost). An identity from elsewhere (`suign.cleaker.me` used
// on localhost) still goes through the identity agent's window (requestOperation.ts): its secret lives in another
// namespace, and this page is not its door.
//
// What it does, after the person signed in on this page with their username and secret (a SeedSession):
//   1. Derives a signing key that is the same every time for this identity and namespace, from a signature of the
//      identity's root (Ed25519 is deterministic). Nothing is stored: the key exists while the session does.
//   2. Makes sure that key is in the namespace's keychain on its monad. The first time, it registers it, authorized by
//      the root (the keychain's bootstrap path: allowed only while the keychain has no key). The keychain's own record
//      gives the keyId.
//   3. Signs each operation exactly as the agent does: the same checks (validateOperation, validateCall for a call), the
//      same v2 fields (buildReadFields / buildCallFields), the same proof codec (this.me signV2). The answer has the
//      agent's AgentGrant shape, so the code that sends it does not change.
//
// The resource server verifies these proofs as it verifies the agent's: against the key in the identity's keychain.
// Limit, stated: if the keychain already holds a key, the root can no longer add one (the monad refuses the bootstrap
// path), so this returns KEYCHAIN_HAS_OTHER_KEYS and the person must use the key they already have (the agent).
import { importEd25519SigningKey, sha256Hex as codecSha256Hex, signV2 } from 'this.me';
import { validateCall } from './admittedOperations';
import { base64url, buildCallFields, buildReadFields, newRequestId, validateOperation, type AgentOperation } from './protocol';
import type { AgentGrant } from './requestOperation';
import type { PageSession } from '@/react/session/identityConnect';

/** What the page needs from a signed-in session: identityConnect.ts PageSession (QRConnect hands it to the caller). */
export type { PageSession };

export class PageSignerError extends Error {
  constructor(public readonly reason: string, public readonly status?: number) { super(`page signer: ${reason}`); }
}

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

type KeychainRecord = { keyId: string; publicKey: string; authorization?: string; revokedAt?: number | null };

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
export function createPageSigner(input: { session: PageSession; origin: string; fetchImpl?: typeof fetch }) {
  const fetchImpl = input.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const { session } = input;
  const monad = String(session.transportOrigin || '').replace(/\/+$/, '');
  const namespace = String(session.semanticNamespace || '').trim().toLowerCase();
  const requestingOrigin = new URL(input.origin).origin;
  let readying: Promise<{ privateKey: CryptoKey; keyId: string }> | null = null;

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

  async function prepare(): Promise<{ privateKey: CryptoKey; keyId: string }> {
    if (!monad || !namespace || !session.identityHash) throw new PageSignerError('NOT_SIGNED_IN');
    const key = await derivePageKey({ semanticNamespace: namespace, signPayload: (m) => session.signPayload(m) });
    const find = async () => (await listKeychain(fetchImpl, monad, namespace)).find((r) => r.publicKey === key.publicKeyPem);
    let record = await find();
    if (!record) {
      const others = (await listKeychain(fetchImpl, monad, namespace)).filter((r) => r.authorization !== 'revoked' && !r.revokedAt);
      if (others.length > 0) throw new PageSignerError('KEYCHAIN_HAS_OTHER_KEYS');
      await register(key.publicKeyRaw);
      record = await find();
    }
    if (!record) throw new PageSignerError('KEY_NOT_REGISTERED');
    if (record.authorization === 'revoked' || record.revokedAt) throw new PageSignerError('KEY_REVOKED');
    return { privateKey: key.privateKey, keyId: record.keyId };
  }

  /** Derives the key and makes sure it is in the keychain. Safe to call again: the work is done once per signer. */
  function ready(): Promise<{ keyId: string }> {
    if (!readying) readying = prepare().catch((e) => { readying = null; throw e; });
    return readying.then(({ keyId }) => ({ keyId }));
  }

  /** Signs ONE operation like the identity agent would, with the same checks; resolves to an AgentGrant. */
  async function agent(operation: AgentOperation): Promise<AgentGrant> {
    const problem = validateOperation(operation);
    if (problem) throw new PageSignerError('INVALID_OPERATION:' + problem);
    if (operation.action === 'keys.list') throw new PageSignerError('UNSUPPORTED_OPERATION');
    const { privateKey, keyId } = await (readying ?? (ready(), readying!));
    const identity = { namespace, identityHash: session.identityHash, keyId };
    if (operation.action === 'read') {
      const fields = buildReadFields({ operation, requestingOrigin, identityHash: session.identityHash, keyId, nonce: newRequestId(), issuedAt: Date.now() });
      const proof = await signV2(privateKey, fields);
      return { proof: base64url(JSON.stringify(proof)), identity } as AgentGrant;
    }
    const checked = await validateCall(operation);
    if (!checked.ok) throw new PageSignerError('CALL_REFUSED:' + checked.reason);
    const fields = buildCallFields({ operation, requestingOrigin, identityHash: session.identityHash, keyId, identityNamespace: namespace, nonce: newRequestId(), issuedAt: Date.now() });
    const proof = await signV2(privateKey, fields);
    return { proof: base64url(JSON.stringify(proof)), identity } as AgentGrant;
  }

  return Object.freeze({ namespace, ready, agent });
}

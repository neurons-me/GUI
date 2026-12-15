// chainsRead.ts — what the chains view reads (GRO-46): per root, GET / (the root's directory) and GET /blocks (the
// ledger rows this reader is answered). GET only, with no header but Accept (a CORS-simple request): nothing here can
// write, and nothing is read that the monad would not answer any anonymous reader of that transport.
//
// A transport that does not answer becomes an 'unreachable' root (the reader has a link to it, it is down); a root the
// reader has no link to is never asked and never appears (chainsModel.ts drops 'no_link').
import type { DirectoryUser, LedgerBlock, RootSnapshot } from './chainsModel';

export type ChainsReadOptions = { fetchImpl?: typeof fetch; signal?: AbortSignal; limit?: number };

type Got = { ok: true; json: any } | { ok: false; code: string };

async function getJson(url: string, options: ChainsReadOptions): Promise<Got> {
  const f = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
  if (!f) return { ok: false, code: 'NO_FETCH' };
  try {
    const res = await f(url, { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' }, signal: options.signal });
    if (!res.ok) return { ok: false, code: 'HTTP_' + res.status };
    const text = await res.text();
    try { return { ok: true, json: JSON.parse(text) }; } catch { return { ok: false, code: 'NOT_JSON' }; }
  } catch (error) {
    return { ok: false, code: (error as any)?.name === 'AbortError' ? 'ABORTED' : 'NETWORK' };
  }
}

export function transportOrigin(transport: string): string {
  const raw = String(transport || '').trim();
  try { return new URL(raw).origin; } catch { return raw.replace(/\/+$/, ''); }
}

function hostOf(origin: string): string {
  try { return new URL(origin).hostname; } catch { return origin; }
}

const asUsers = (v: unknown): DirectoryUser[] => (Array.isArray(v) ? v : [])
  .filter((u: any) => u && typeof u === 'object' && typeof u.username === 'string')
  .map((u: any) => ({ username: u.username, identityHash: typeof u.identityHash === 'string' ? u.identityHash : undefined, publicKey: typeof u.publicKey === 'string' ? u.publicKey : undefined, createdAt: Number(u.createdAt) || undefined }));

const asBlocks = (v: unknown): LedgerBlock[] => (Array.isArray(v) ? v : [])
  .filter((b: any) => b && typeof b === 'object' && typeof b.namespace === 'string' && typeof b.path === 'string')
  .map((b: any) => ({
    memoryHash: String(b.memoryHash ?? ''),
    prevMemoryHash: String(b.prevMemoryHash ?? ''),
    timestamp: Number(b.timestamp) || 0,
    namespace: b.namespace,
    path: b.path,
    operator: b.operator ?? null,
    value: b.value,
    ...(typeof b.authorIdentityHash === 'string' ? { authorIdentityHash: b.authorIdentityHash } : {}),
    ...(typeof b.authorPublicKey === 'string' ? { authorPublicKey: b.authorPublicKey } : {}),
    ...(typeof b.attribution === 'string' ? { attribution: b.attribution } : {}),
    ...(b.signedBy && typeof b.signedBy === 'object' && typeof b.signedBy.identityHash === 'string'
      ? { signedBy: { identityHash: b.signedBy.identityHash, publicKey: b.signedBy.publicKey, route: b.signedBy.route, grant: b.signedBy.grant ?? null, verified: b.signedBy.verified === true, ...(b.signedBy.reason ? { reason: String(b.signedBy.reason) } : {}) } }
      : {}),
    ...(typeof b.disclosure === 'string' ? { disclosure: b.disclosure } : {}),
  }));

/** One root, read through one transport: its directory and the rows it answers this reader. */
export async function readRootSnapshot(transport: string, options: ChainsReadOptions = {}): Promise<RootSnapshot> {
  const base = transportOrigin(transport);
  const limit = Math.max(1, Math.min(5000, Number(options.limit ?? 5000)));
  const [dir, blocks] = await Promise.all([getJson(base + '/', options), getJson(base + '/blocks?limit=' + limit, options)]);
  const root = String((dir.ok && (dir.json?.rootNamespace || dir.json?.target?.namespace?.me)) || (blocks.ok && blocks.json?.target?.namespace?.me) || hostOf(base)).trim().toLowerCase();
  if (!dir.ok || !blocks.ok) return { status: 'unreachable', root, transport: base, code: !dir.ok ? dir.code : (blocks as any).code };
  return { status: 'read', root, transport: base, users: asUsers(dir.json?.users), blocks: asBlocks(blocks.json?.blocks) };
}

/** Every transport the reader has (deduplicated by origin), read in parallel. */
export async function readChainsSnapshots(transports: readonly string[], options: ChainsReadOptions = {}): Promise<RootSnapshot[]> {
  const seen = new Set<string>();
  const list = transports.map(transportOrigin).filter((t) => t && !seen.has(t) && (seen.add(t), true));
  const snaps = await Promise.all(list.map((t) => readRootSnapshot(t, options)));
  // two transports of the same root (two doors) are one tree: the first one read wins
  const roots = new Set<string>();
  return snaps.filter((s) => { if (roots.has(s.root)) return false; roots.add(s.root); return true; });
}

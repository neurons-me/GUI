// chainsModel.ts — the chains view's model (GRO-46): trees, keys as threads, audiences and per-node chains of writes,
// built from what the reader's own GET reads of each root returned. Pure: no React, no fetch, no window.
//
// Sources (chainsRead.ts): per root, GET / (the root's directory: username, identityHash, publicKey) and GET /blocks
// (the ledger rows this reader is answered; the monad already removes secret-scope and gateway rows for it).
//
// Privacy rules, enforced HERE so no view can draw past them:
//   * A root the reader has no link to ('no_link') leaves no trace: no node, no count.
//   * A row the reader is not answered, or answered as closed (disclosure other than public), or any secret-scope row
//     (operator "_" or a "_" path segment) is dropped before anything is built: no node, no write, no count.
//   * A sealed value (an audience envelope, or a value sealed to its owner) is a lock and nothing more for a reader who is
//     not a member: no kind, no formula, no member count, no audience id. Members see the formula.
//   * No gap is ever claimed: prevMemoryHash is carried, never compared. The reader's view is filtered, so a "missing"
//     predecessor may be a row this reader is not entitled to see.
//   * System rows (surface telemetry, daemon, session, the root's registrations) are hidden unless asked for; the
//     number hidden is the only thing said about them (they are public rows, hidden for noise, not for privacy).
//   * Keys are shown as fingerprints; the full public key is carried for the reader who asks to see it (it is in the
//     public directory already).
//
// Threads (decided 2026-12-13, Sui): ALL visible threads. Any two claims this reader can read (in any root) that share a
// public key or an identityHash are one thread. The key derivation does not include the root, so the same username and
// secret claim with the same key under every root.
import sha3 from 'js-sha3';
import { formatCoalitions, isEnvelopeValue, isMemberOf, isSelfSealedValue, readEnvelopeAudience, canOpenWith } from './envelopeAudience';

const { keccak256 } = sha3;

export type DirectoryUser = { username: string; identityHash?: string; publicKey?: string; createdAt?: number };
export type LedgerBlock = {
  memoryHash: string;
  prevMemoryHash?: string;
  timestamp: number;
  namespace: string;
  path: string;
  operator?: string | null;
  value?: unknown;
  authorIdentityHash?: string;
  authorPublicKey?: string;
  attribution?: 'signed' | 'current-claim' | string;
  signedBy?: { identityHash: string; publicKey?: string; route?: string; grant?: string | null; verified?: boolean; reason?: string } | null;
  /** When a source says how this row is disclosed to the reader; anything but "public" is dropped. */
  disclosure?: string;
};

export type RootSnapshot =
  | { status: 'read'; root: string; transport: string; users: DirectoryUser[]; blocks: LedgerBlock[] }
  | { status: 'unreachable'; root: string; transport: string; code?: string }
  | { status: 'no_link'; root: string };

export type AttributionState = 'verified' | 'failed' | 'attributed' | 'none';

export type SignerView = { identityHash: string; fingerprint: string; names: string[] };

export type WriteView = {
  memoryHash: string;
  prevMemoryHash: string;
  timestamp: number;
  namespace: string;
  path: string;
  operator: string | null;
  state: AttributionState;
  /** verified/failed: who signed (kept evidence). attributed: whoever holds the claim NOW (says nothing about this write). */
  signer: SignerView | null;
  grant: string | null;
  /** Who acted, as far as evidence says: 'claim' = the namespace's own claim key signed it (verified, no grant);
   *  'executor' = a key acting under a grant from the namespace's owner (verified, grant set); null = not proven. */
  actor: 'claim' | 'executor' | null;
  reason?: string;
  sealed: boolean;
  /** A short text of a public value; never set for a sealed one. */
  preview?: string;
};

export type ClaimView = {
  identityHash: string;
  fingerprint: string;
  publicKey: string;
  keyFingerprint: string;
  /** The reader holds this identity (signed in with it). */
  held: boolean;
  threadId: string | null;
};

export type SealedView =
  | { member: false }
  | { member: true; kind: 'audience' | 'self'; formula: string; canOpen: boolean; coalitions?: string[][]; epoch?: number; audienceId?: string };

export type NodeKind = 'root' | 'namespace' | 'branch' | 'leaf';

/**
 * An agent, in either of the two forms docs/AgentsInTheTree.md §3 allows:
 *   'claim'    — the agent has its own claim (claude.localhost) and describes itself in its own "agent" record;
 *   'executor' — the agent is a branch of its owner (<owner>/agents/<name>) with no claim, writing with an executor key
 *                under a grant from the owner (signedBy.grant set).
 * backing: 'signed' = the claim's own verified signature wrote the agent record; 'grant' = at least one verified write
 * under the branch was accepted under a grant; 'declared' = only what the record or the branch name says (not proven).
 */
export type AgentView = { name: string; form: 'claim' | 'executor'; backing: 'signed' | 'grant' | 'declared' };

export type ChainNode = {
  id: string;
  root: string;
  namespace: string;
  path: string;
  depth: number;
  kind: NodeKind;
  label: string;
  parentId: string | null;
  childIds: string[];
  /** The public address: me://<namespace>[:read/<path>]. */
  address: string;
  status?: 'unreachable';
  claim?: ClaimView;
  sealed?: SealedView;
  agent?: AgentView;
  /** Writes at this node and under it, newest first. */
  writes: WriteView[];
};

export type Thread = {
  id: string;
  color: number;
  via: 'publicKey' | 'identityHash' | 'both';
  fingerprint: string;
  nodeIds: string[];
  namespaces: string[];
};

export type AudienceItem = { nodeId: string; namespace: string; path: string; sealed: SealedView };

export type ChainsModel = {
  roots: { root: string; transport: string; status: 'read' | 'unreachable'; nodeId: string }[];
  /** Depth-first, roots in the order given. */
  nodes: ChainNode[];
  byId: Record<string, ChainNode>;
  threads: Thread[];
  audiences: AudienceItem[];
  hiddenSystem: number;
};

export type ChainsModelOptions = {
  viewer?: { identityHashes?: readonly string[] };
  includeSystem?: boolean;
};

const SYSTEM_BRANCHES = new Set(['', 'surface', 'daemon', 'session']);
const ROOT_SYSTEM_BRANCHES = new Set(['users', 'netget']);

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();
const pem = (s: unknown) => String(s ?? '').replace(/\s+/g, '');
export const fingerprintOf = (hash: string) => String(hash || '').slice(0, 8);
export const keyFingerprintOf = (publicKey: string) => (publicKey ? keccak256(pem(publicKey)).slice(0, 8) : '');

function isSecretScope(b: LedgerBlock): boolean {
  if (String(b.operator ?? '') === '_') return true;
  return String(b.path || '').split('.').some((seg) => seg.startsWith('_'));
}

function isSystemRow(b: LedgerBlock, root: string): boolean {
  const first = String(b.path || '').split('.')[0];
  if (SYSTEM_BRANCHES.has(first)) return true;
  if (String(b.operator ?? '') === '=declare' || String(b.operator ?? '') === '@') return true;
  return norm(b.namespace) === root && ROOT_SYSTEM_BRANCHES.has(first);
}

function previewOf(value: unknown): string {
  let text: string;
  try { text = typeof value === 'string' ? JSON.stringify(value) : JSON.stringify(value) ?? String(value); } catch { text = String(value); }
  return text.length > 80 ? text.slice(0, 79) + '…' : text;
}

function findBlock(snapshots: readonly RootSnapshot[], w: WriteView): LedgerBlock | undefined {
  for (const s of snapshots) {
    if (s.status !== 'read') continue;
    const b = (s.blocks || []).find((x) => x && String(x.memoryHash) === w.memoryHash && Number(x.timestamp) === w.timestamp && norm(x.namespace) === w.namespace);
    if (b) return b;
  }
  return undefined;
}

const nodeId = (root: string, ns: string, path: string) => 'n:' + root + '|' + ns + '|' + path;
const addressOf = (ns: string, path: string) => 'me://' + ns + (path ? ':read/' + path : '');

export function buildChainsModel(snapshots: readonly RootSnapshot[], options: ChainsModelOptions = {}): ChainsModel {
  const viewer = new Set((options.viewer?.identityHashes ?? []).map(String).filter(Boolean));
  const includeSystem = !!options.includeSystem;
  const nodes = new Map<string, ChainNode>();
  const order: string[] = [];
  const roots: ChainsModel['roots'] = [];
  const audiences: AudienceItem[] = [];
  let hiddenSystem = 0;

  // claims of every readable root, for names and threads
  const claimsByHash = new Map<string, string[]>();
  const readable = snapshots.filter((s): s is Extract<RootSnapshot, { status: 'read' }> => s.status === 'read');
  for (const s of readable) {
    const root = norm(s.root);
    for (const u of s.users || []) {
      const h = String(u.identityHash || '');
      if (!h || !u.username) continue;
      const ns = norm(u.username) + '.' + root;
      claimsByHash.set(h, [...(claimsByHash.get(h) || []), ns]);
    }
  }
  const signerOf = (identityHash: string | undefined): SignerView | null => {
    const h = String(identityHash || '');
    if (!h) return null;
    return { identityHash: h, fingerprint: fingerprintOf(h), names: [...new Set(claimsByHash.get(h) || [])].sort() };
  };
  const nameOf = (h: string) => {
    if (viewer.has(h)) return 'you';
    const names = claimsByHash.get(h);
    return names && names.length ? [...new Set(names)].sort()[0] : fingerprintOf(h);
  };

  const make = (n: Omit<ChainNode, 'childIds' | 'writes'>): ChainNode => {
    const existing = nodes.get(n.id);
    if (existing) return existing;
    const node: ChainNode = { ...n, childIds: [], writes: [] };
    nodes.set(n.id, node);
    if (n.parentId) nodes.get(n.parentId)?.childIds.push(n.id);
    return node;
  };

  for (const s of snapshots) {
    if (s.status === 'no_link') continue; // no trace
    const root = norm(s.root);
    const rootNode = make({ id: nodeId(root, root, ''), root, namespace: root, path: '', depth: 0, kind: 'root', label: root, parentId: null, address: addressOf(root, ''), ...(s.status === 'unreachable' ? { status: 'unreachable' as const } : {}) });
    roots.push({ root, transport: s.transport, status: s.status === 'read' ? 'read' : 'unreachable', nodeId: rootNode.id });
    if (s.status !== 'read') continue;

    const nsNode = (ns: string): ChainNode => {
      if (ns === root) return rootNode;
      return make({ id: nodeId(root, ns, ''), root, namespace: ns, path: '', depth: 1, kind: 'namespace', label: ns, parentId: rootNode.id, address: addressOf(ns, '') });
    };

    for (const u of [...(s.users || [])].sort((a, b) => norm(a.username).localeCompare(norm(b.username)))) {
      if (!u.username) continue;
      const n = nsNode(norm(u.username) + '.' + root);
      const h = String(u.identityHash || '');
      const pk = String(u.publicKey || '');
      if (h || pk) n.claim = { identityHash: h, fingerprint: fingerprintOf(h), publicKey: pk, keyFingerprint: keyFingerprintOf(pk), held: !!h && viewer.has(h), threadId: null };
    }

    const visible = (s.blocks || []).filter((b) => {
      if (!b || typeof b !== 'object') return false;
      if (b.disclosure !== undefined && b.disclosure !== 'public') return false; // closed: no trace
      if (isSecretScope(b)) return false; // secret scope: no trace
      const ns = norm(b.namespace);
      if (ns !== root && !ns.endsWith('.' + root)) return false; // not this root's
      if (!includeSystem && isSystemRow(b, root)) { hiddenSystem += 1; return false; }
      return true;
    });

    // newest first, as the ledger answers; ties keep the source order
    const rows = visible.map((b, i) => ({ b, i })).sort((x, y) => (Number(y.b.timestamp) - Number(x.b.timestamp)) || (x.i - y.i)).map((x) => x.b);
    const latestAt = new Map<string, LedgerBlock>();
    for (const b of rows) {
      const key = norm(b.namespace) + '|' + String(b.path || '');
      if (!latestAt.has(key)) latestAt.set(key, b);
    }

    for (const b of rows) {
      const ns = norm(b.namespace);
      const path = String(b.path || '');
      const sealed = isEnvelopeValue(b.value) || isSelfSealedValue(b.value);
      let state: AttributionState = 'none';
      let signer: SignerView | null = null;
      let reason: string | undefined;
      if (b.attribution === 'signed' && b.signedBy) {
        state = b.signedBy.verified === true ? 'verified' : 'failed';
        signer = signerOf(b.signedBy.identityHash);
        if (b.signedBy.reason) reason = String(b.signedBy.reason);
      } else if (b.authorIdentityHash) {
        state = 'attributed';
        signer = signerOf(b.authorIdentityHash);
      }
      const verified = state === 'verified';
      const grant = b.signedBy?.grant ?? null;
      const actor: WriteView['actor'] = verified ? (grant ? 'executor' : 'claim') : null;
      const write: WriteView = {
        memoryHash: String(b.memoryHash || ''),
        prevMemoryHash: String(b.prevMemoryHash || ''),
        timestamp: Number(b.timestamp) || 0,
        namespace: ns,
        path,
        operator: b.operator ?? null,
        state,
        signer,
        grant,
        actor,
        ...(reason ? { reason } : {}),
        sealed,
        ...(sealed ? {} : { preview: previewOf(b.value) }),
      };

      const owner = nsNode(ns);
      owner.writes.push(write);
      if (owner !== rootNode) rootNode.writes.push(write);
      if (!path) continue;
      const segs = path.split('.');
      const branch = make({ id: nodeId(root, ns, segs[0]), root, namespace: ns, path: segs[0], depth: owner.depth + 1, kind: 'branch', label: segs[0], parentId: owner.id, address: addressOf(ns, segs[0]) });
      branch.writes.push(write);
      if (segs.length > 1) {
        // two levels per namespace in the tree; anything deeper is folded into its two-segment node
        const leafPath = segs.slice(0, 2).join('.');
        const leaf = make({ id: nodeId(root, ns, leafPath), root, namespace: ns, path: leafPath, depth: owner.depth + 2, kind: 'leaf', label: segs[1], parentId: branch.id, address: addressOf(ns, leafPath) });
        leaf.writes.push(write);
      }
    }

    // the sealed state of each path: its latest value
    for (const [key, b] of latestAt) {
      const value = b.value;
      if (!isEnvelopeValue(value) && !isSelfSealedValue(value)) continue;
      const ns = key.split('|')[0];
      const path = String(b.path || '');
      const nodePath = path.split('.').slice(0, 2).join('.');
      const node = nodes.get(nodeId(root, ns, nodePath)) || (path ? undefined : nsNode(ns));
      if (!node || node.sealed) continue;
      let view: SealedView = { member: false };
      if (isEnvelopeValue(value)) {
        const a = readEnvelopeAudience(value);
        if (a.ok && isMemberOf(a.coalitions, viewer)) {
          view = { member: true, kind: 'audience', formula: formatCoalitions(a.coalitions, nameOf), canOpen: canOpenWith(a.coalitions, viewer), coalitions: a.coalitions, epoch: a.epoch, audienceId: a.audienceId };
        }
      } else {
        const ownerHash = nodes.get(nodeId(root, ns, ''))?.claim?.identityHash || '';
        if (ownerHash && viewer.has(ownerHash)) view = { member: true, kind: 'self', formula: 'you (sealed to yourself)', canOpen: true };
      }
      node.sealed = view;
      audiences.push({ nodeId: node.id, namespace: ns, path, sealed: view });
    }
  }

  // agents, in both forms (AgentView above)
  for (const n of nodes.values()) {
    if (n.kind === 'namespace' && n.claim) {
      const rec = n.writes.find((w) => w.path === 'agent');
      const recBlock = rec ? findBlock(snapshots, rec) : undefined;
      const v = recBlock?.value as any;
      if (v && typeof v === 'object' && v.kind === 'agent') {
        const signed = rec!.state === 'verified' && rec!.actor === 'claim' && rec!.signer?.identityHash === n.claim.identityHash;
        n.agent = { name: String(v.name || n.namespace.split('.')[0]), form: 'claim', backing: signed ? 'signed' : 'declared' };
      }
    }
    if (n.kind === 'leaf' && n.path.split('.')[0] === 'agents') {
      const name = n.path.split('.')[1] || '';
      const granted = n.writes.some((w) => w.state === 'verified' && w.actor === 'executor');
      if (name) n.agent = { name, form: 'executor', backing: granted ? 'grant' : 'declared' };
    }
  }

  // depth-first order: a root, its own branches, then its namespaces (each with its branches); names sorted
  const sortKids = (n: ChainNode) => n.childIds.slice().sort((a, b) => {
    const x = nodes.get(a)!, y = nodes.get(b)!;
    if (x.kind !== y.kind) return x.kind === 'branch' ? -1 : y.kind === 'branch' ? 1 : 0;
    return x.label.localeCompare(y.label);
  });
  const walk = (id: string) => {
    const n = nodes.get(id)!;
    n.childIds = sortKids(n);
    order.push(id);
    n.childIds.forEach(walk);
  };
  roots.forEach((r) => walk(r.nodeId));

  // threads: claims joined by a shared public key or identityHash (union-find), two or more claims
  const claimNodes = order.map((id) => nodes.get(id)!).filter((n) => n.claim);
  const parent = new Map<string, string>(claimNodes.map((n) => [n.id, n.id]));
  const find = (x: string): string => { const p = parent.get(x)!; if (p === x) return x; const r = find(p); parent.set(x, r); return r; };
  const unite = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(rb, ra); };
  const byKey = new Map<string, string>();
  const byHash = new Map<string, string>();
  for (const n of claimNodes) {
    const k = pem(n.claim!.publicKey);
    if (k) { const o = byKey.get(k); if (o) unite(o, n.id); else byKey.set(k, n.id); }
    const h = n.claim!.identityHash;
    if (h) { const o = byHash.get(h); if (o) unite(o, n.id); else byHash.set(h, n.id); }
  }
  const groups = new Map<string, ChainNode[]>();
  for (const n of claimNodes) { const r = find(n.id); groups.set(r, [...(groups.get(r) || []), n]); }
  const threads: Thread[] = [];
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const keys = new Set(members.map((m) => pem(m.claim!.publicKey)).filter(Boolean));
    const hashes = new Set(members.map((m) => m.claim!.identityHash).filter(Boolean));
    const sameKey = keys.size === 1 && members.every((m) => pem(m.claim!.publicKey));
    const sameHash = hashes.size === 1 && members.every((m) => m.claim!.identityHash);
    const via: Thread['via'] = sameKey && sameHash ? 'both' : sameKey ? 'publicKey' : sameHash ? 'identityHash' : 'both';
    const fp = members[0].claim!.keyFingerprint || members[0].claim!.fingerprint;
    const t: Thread = { id: 't:' + fp + ':' + members[0].id, color: threads.length, via, fingerprint: fp, nodeIds: members.map((m) => m.id), namespaces: members.map((m) => m.namespace) };
    threads.push(t);
    for (const m of members) m.claim!.threadId = t.id;
  }

  const byId: Record<string, ChainNode> = {};
  const list = order.map((id) => nodes.get(id)!);
  for (const n of list) byId[n.id] = n;
  return { roots, nodes: list, byId, threads, audiences: audiences.sort((a, b) => order.indexOf(a.nodeId) - order.indexOf(b.nodeId)), hiddenSystem };
}

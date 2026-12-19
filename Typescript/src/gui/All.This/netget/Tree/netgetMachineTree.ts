// netgetMachineTree.ts -- netget's machine as ONE declarative tree (the dashboard of the machine's own door, 127.0.0.1/).
// Pure: no React, no reads. It takes what the gateway already answered (each read with its provenance) and says what each
// node of the tree is:
//
//   netget
//   ├── gateway                 overview · owners (owner & admins) · keys · permissions
//   ├── monads                  this installation's registry (signed read: owner or runtimes-read grant)
//   └── namespaces              + Namespace
//       └── <namespace>         claim & hosting · webapps
//           └── webapps         + WebApp
//               └── <app>       domains · processes · static folders · routes
//
// Rules (same as machineRead.js): a fact keeps where it came from; a read that failed is "not known", never "none";
// nothing is inferred from an unrelated answer. The four branches of a web app are what netget's tree declares TODAY
// (one entry kind per app: its files or its process, its domains); explicit routes, several processes and several folders
// per app are the next step (docs: plan 2026-12-19), so Routes says it is derived, never declared.
// Read-only: "+ Namespace" and "+ WebApp" preview what would be created and who must sign; nothing here writes.
import { describeNetgetTree, type NetgetAppRow, type NetgetDomainRow, type NetgetEvidenceState, type NetgetNotServed, type NetgetSourceRead, type NetgetWebAppView } from './netgetTreePresentation';

export type NetgetTreeNodeKind = 'branch' | 'leaf' | 'row';
export type NetgetTreeTone = 'ok' | 'muted' | 'in' | 'out';

export interface NetgetTreeNode {
  id: string;
  label: string;
  icon: string;
  kind: NetgetTreeNodeKind;
  status?: string;
  tone?: NetgetTreeTone;
  /** a monad of the mesh: drawn as its orb (true running, false not running, null not known) */
  orb?: boolean | null;
}

/** One line of a leaf: what, its value, and (when it is a fact read from somewhere) where it came from. */
export interface NetgetLeafLine { label: string; value: string; tone?: NetgetTreeTone; source?: string }
export interface NetgetLeaf { title: string; lines: NetgetLeafLine[]; note?: string }

/** What /gateway-identity answered (the public fields), or why it did not. */
export interface NetgetGatewayRead {
  read: NetgetSourceRead;
  bootstrapped?: boolean;
  owner?: string;
  ownerUsername?: string;
  adminCount?: number;
  scopes?: readonly string[];
  scheme?: string;
  port?: number;
  ip?: string;
}

/** The QR.me identity on this door and what the gateway said it is here. */
export interface NetgetYou {
  /** the identity signed in on the QR (`devowner.localhost`); none: not signed in */
  namespace?: string;
  /**
   * What the gateway said this identity is here (check-auth): owner, admin, reader (recognized and holding the
   * runtimes-read grant: it reads the monads, it does NOT own or administer the gateway), recognized (no role), claim (no
   * owner yet: this identity may claim), not-recognized, reading (still asking), unknown.
   */
  standing?: 'owner' | 'admin' | 'reader' | 'recognized' | 'claim' | 'not-recognized' | 'reading' | 'unknown';
}

export interface NetgetMonadRowInput { name: string; root?: string; states: readonly string[]; port?: number | string }
/** The signed registry read: rows + what it covered, or why there are none (not signed in, not the owner, refused…). */
/** skipped: records of the registry that could not be used (the list shown is then not the whole registry) */
export type NetgetMonadsInput = { rows: readonly NetgetMonadRowInput[]; coverage?: string; source?: NetgetSourceRead; skipped?: number } | { unknown: string };

export interface NetgetNamespaceInput {
  name: string;
  source: 'installation' | 'route';
  states?: readonly NetgetEvidenceState[];
  /** what /apps-tree and /domains answered for this namespace */
  branch?: { apps?: readonly NetgetAppRow[]; notServed?: readonly NetgetNotServed[]; domains?: readonly NetgetDomainRow[]; error?: string; domainsUnknown?: string };
  /** names this machine answers for the same namespace (an alias is another entry, never another root) */
  aliases?: readonly string[];
  /** the claim of this root, when it was read (claim-status) */
  claim?: { claimed: boolean; source: string } | { unknown: string };
}

export interface NetgetMachineInput {
  /** how this machine is reached here (`127.0.0.1:7410`) */
  address: string;
  mainServer?: string | null;
  mainServerUnknown?: boolean;
  gateway?: NetgetGatewayRead;
  you?: NetgetYou;
  monads?: NetgetMonadsInput;
  namespaces: readonly NetgetNamespaceInput[];
  namespacesUnknown?: string;
  /** what the namespaces list covers, when it is not the whole machine */
  coverage?: string;
  sources?: readonly NetgetSourceRead[];
}

export const WEBAPP_PARTS = ['domains', 'processes', 'static', 'routes'] as const;
export type WebAppPart = (typeof WEBAPP_PARTS)[number];
const PART_LABEL: Record<WebAppPart, string> = { domains: 'Domains', processes: 'Processes', static: 'Static folders', routes: 'Routes' };
const PART_ICON: Record<WebAppPart, string> = { domains: 'language', processes: 'dns', static: 'folder', routes: 'alt_route' };

export const GATEWAY_LEAVES = ['overview', 'owners', 'keys', 'permissions'] as const;
const GATEWAY_LABEL: Record<(typeof GATEWAY_LEAVES)[number], string> = { overview: 'Overview', owners: 'Owner & admins', keys: 'Keys', permissions: 'Permissions' };
const GATEWAY_ICON: Record<(typeof GATEWAY_LEAVES)[number], string> = { overview: 'dns', owners: 'shield_person', keys: 'key', permissions: 'policy' };

const short = (hash?: string) => (hash && hash.length > 16 ? hash.slice(0, 8) + '…' + hash.slice(-4) : hash ?? '');
const notKnown = (why?: string) => 'not known' + (why ? ': ' + why : '');
const gwSource = (g?: NetgetGatewayRead) => (g ? g.read.source + ' · ' + (g.read.authority ?? 'this gateway') : undefined);

function webAppsOf(ns: NetgetNamespaceInput, mainServer?: string | null): NetgetWebAppView[] | null {
  if (!ns.branch || !ns.branch.apps) return null;
  return describeNetgetTree({ root: ns.name, mainServer: mainServer ?? undefined, apps: ns.branch.apps, notServed: ns.branch.notServed, domains: ns.branch.domains }).webApps;
}

function findNs(input: NetgetMachineInput, name: string) { return input.namespaces.find((n) => n.name === name); }

function webAppStatus(w: NetgetWebAppView): string {
  const parts = [
    w.files ? (w.files.state === 'release-missing' ? 'files · release missing' : 'files' + (w.files.release ? ' · ' + w.files.release : '')) : null,
    w.process ? 'process · ' + w.process.entry : null,
    w.domains.length ? w.domains.length + ' domain' + (w.domains.length === 1 ? '' : 's') : null,
  ].filter(Boolean);
  return parts.join(' · ') || 'nothing served yet';
}

/** The mount every web app has in its namespace, before any domain: `/apps/<name>/` (netget appAddress). */
export const webAppMount = (name: string) => '/apps/' + name + '/';

/** The children of the node at `at` (a path of node ids from the tree's root). */
export function netgetTreeChildren(input: NetgetMachineInput, at: readonly string[]): NetgetTreeNode[] {
  const [top, a, b, c, part] = at;
  if (at.length === 0) {
    const g = input.gateway;
    const owner = g?.ownerUsername || (g?.owner ? short(g.owner) : '');
    const ns = input.namespaces.length;
    return [
      { id: 'gateway', label: 'Gateway', icon: 'router', kind: 'branch',
        status: !g || g.read.readState !== 'ok' ? 'owner not known' : g.bootstrapped === false ? 'no owner yet' : owner ? 'owner ' + owner : 'owner not named',
        tone: g && g.read.readState === 'ok' && g.bootstrapped !== false ? 'ok' : 'muted' },
      { id: 'monads', label: 'Monad mesh', icon: 'memory', kind: 'branch',
        status: !input.monads ? 'not read yet' : 'unknown' in input.monads ? 'not read' : input.monads.rows.length + ' registered' + (input.monads.skipped ? ' · ' + input.monads.skipped + ' not readable' : ''), tone: input.monads && !('unknown' in input.monads) ? 'ok' : 'muted' },
      { id: 'namespaces', label: 'Namespaces', icon: 'account_tree', kind: 'branch',
        status: input.namespacesUnknown && !ns ? 'not known' : ns + ' served here', tone: ns ? 'ok' : 'muted' },
    ];
  }
  if (top === 'gateway' && at.length === 1) {
    return GATEWAY_LEAVES.map((id) => ({ id, label: GATEWAY_LABEL[id], icon: GATEWAY_ICON[id], kind: 'leaf' as const }));
  }
  if (top === 'monads' && at.length === 1) {
    const m = input.monads;
    if (!m || 'unknown' in m) return [];
    return m.rows.map((r) => ({ id: r.name, label: r.name + (r.root ? ' · ' + r.root : ''), icon: 'orb', kind: 'leaf' as const,
      orb: monadHealth(r.states),
      status: [...r.states, r.port ? ':' + r.port : ''].filter(Boolean).join(' · '), tone: r.states.includes('running') ? 'ok' as const : 'muted' as const }));
  }
  if (top === 'namespaces' && at.length === 1) {
    return input.namespaces.map((n) => ({ id: n.name, label: n.name, icon: 'hub', kind: 'branch' as const,
      status: (n.source === 'installation' ? 'installation root' : 'added by the operator') + (n.aliases?.length ? ' · ' + n.aliases.length + ' alias' + (n.aliases.length === 1 ? '' : 'es') : ''),
      tone: 'ok' as const }));
  }
  if (top === 'namespaces' && at.length === 2) {
    const n = findNs(input, a);
    if (!n) return [];
    const apps = webAppsOf(n, input.mainServer);
    return [
      { id: 'webapps', label: 'WebApps', icon: 'apps', kind: 'branch', status: apps ? apps.length + ' declared' : notKnown(n.branch?.error), tone: apps && apps.length ? 'ok' : 'muted' },
      { id: 'claim', label: 'Claim & hosting', icon: 'verified_user', kind: 'leaf',
        status: !n.claim ? 'not read' : 'unknown' in n.claim ? 'not known' : n.claim.claimed ? 'claimed' : 'no claim', tone: n.claim && !('unknown' in n.claim) && n.claim.claimed ? 'ok' : 'muted' },
    ];
  }
  if (top === 'namespaces' && b === 'webapps' && at.length === 3) {
    const n = findNs(input, a);
    const apps = n ? webAppsOf(n, input.mainServer) : null;
    return (apps ?? []).map((w) => ({ id: w.name, label: w.title && w.title !== w.name ? w.name + ' · ' + w.title : w.name, icon: 'web', kind: 'branch' as const,
      status: webAppStatus(w), tone: w.files?.state === 'release-missing' ? 'out' as const : 'ok' as const }));
  }
  if (top === 'namespaces' && b === 'webapps' && at.length === 4) {
    const w = webAppOf(input, a, c);
    if (!w) return [];
    const counts: Record<WebAppPart, number> = { domains: w.domains.length, processes: w.process ? 1 : 0, static: w.files ? 1 : 0, routes: webAppRoutes(w).length };
    // the /domains read failed: what the tree lists is shown, but the count is not the whole answer
    const domainsUnknown = findNs(input, a)?.branch?.domainsUnknown;
    return WEBAPP_PARTS.map((p) => {
      const partial = domainsUnknown && (p === 'domains' || p === 'routes');
      return { id: p, label: PART_LABEL[p], icon: PART_ICON[p], kind: 'branch' as const,
        status: partial ? (counts[p] ? counts[p] + ' known · the domains read failed' : 'not known') : String(counts[p]),
        tone: partial ? 'muted' as const : counts[p] ? 'ok' as const : 'muted' as const };
    });
  }
  if (top === 'namespaces' && b === 'webapps' && at.length === 5) {
    const w = webAppOf(input, a, c);
    if (!w) return [];
    if (part === 'domains') return w.domains.map((d) => ({ id: d, label: d, icon: 'language', kind: 'row' as const, status: 'routed to ' + w.name }));
    if (part === 'processes') return w.process ? [{ id: w.process.entry, label: w.process.entry, icon: 'dns', kind: 'row' as const, status: 'registers itself; its port is not in this read' }] : [];
    if (part === 'static') return w.files ? [{ id: w.files.entry, label: w.files.entry + (w.files.release ? ' · ' + w.files.release : ''), icon: 'folder', kind: 'row' as const,
      status: w.files.state === 'served' ? 'on this machine' : 'release missing on this machine', tone: w.files.state === 'served' ? 'ok' as const : 'out' as const }] : [];
    if (part === 'routes') return webAppRoutes(w).map((r) => ({ id: r.entry + r.path, label: r.entry + r.path, icon: 'alt_route', kind: 'row' as const, status: '→ ' + r.to + ' · derived' }));
  }
  return [];
}

/** A monad's orb: running is alive, a stopped (or dead) record is not, anything else is not known. */
export function monadHealth(states: readonly string[]): boolean | null {
  if (states.includes('running')) return true;
  if (states.some((s) => s === 'stopped' || s === 'paused' || s === 'not running')) return false;
  return null;
}

function webAppOf(input: NetgetMachineInput, ns: string, app: string): NetgetWebAppView | undefined {
  const n = findNs(input, ns);
  return n ? webAppsOf(n, input.mainServer)?.find((w) => w.name === app) : undefined;
}

/**
 * The routes a web app has TODAY, derived from what the tree declares (one entry kind): its mount in the namespace and
 * the root of each domain routed to it, all to the same target. Explicit routes (`/datos` → a process) are not declared
 * anywhere yet.
 */
export function webAppRoutes(w: NetgetWebAppView): { entry: string; path: string; to: string }[] {
  const to = w.files ? 'static folder ' + w.files.entry : w.process ? 'process ' + w.process.entry : null;
  if (!to) return [];
  return [{ entry: webAppMount(w.name).slice(0, -1), path: '/', to }, ...w.domains.map((d) => ({ entry: d, path: '/', to }))];
}

const YOU_TEXT: Record<NonNullable<NetgetYou['standing']>, string> = {
  owner: 'owner of this gateway',
  admin: 'admin of this gateway (not its owner)',
  reader: 'reads this installation\'s monads (runtimes-read grant): not an owner or admin',
  recognized: 'recognized, no role on this gateway',
  claim: 'may claim it (no owner yet)',
  'not-recognized': 'not recognized by this gateway',
  reading: 'asking the gateway…',
  unknown: 'not known',
};

/** A leaf's content: Gateway's four, a monad of the mesh, and a namespace's claim & hosting. */
export function netgetTreeLeaf(input: NetgetMachineInput, at: readonly string[]): NetgetLeaf | null {
  const g = input.gateway;
  const src = gwSource(g);
  const gwOk = Boolean(g && g.read.readState === 'ok');
  const why = g ? g.read.readState : 'not read';
  if (at[0] === 'gateway' && at.length === 2) {
    if (at[1] === 'overview') {
      return { title: 'Overview', lines: [
        { label: 'reached at', value: input.address },
        { label: 'main server name', value: input.mainServer || (input.mainServerUnknown ? 'not known' : 'none set'), source: 'GET /main-server-namespace' },
        { label: 'installation', value: !gwOk ? notKnown(why) : g!.bootstrapped === false ? 'not configured: no owner yet' : 'configured', tone: gwOk && g!.bootstrapped !== false ? 'ok' : 'muted', source: src },
        ...(gwOk && g!.ip ? [{ label: 'LAN address', value: g!.ip + (g!.port ? ':' + g!.port : ''), source: src }] : []),
      ] };
    }
    if (at[1] === 'owners') {
      const you = input.you ?? {};
      const role = !you.namespace ? 'not signed in' : YOU_TEXT[you.standing ?? 'unknown'];
      return { title: 'Owner & admins', lines: [
        { label: 'owner', value: !gwOk ? notKnown(why) : g!.bootstrapped === false ? 'none yet' : (g!.ownerUsername ? g!.ownerUsername + ' · ' : '') + short(g!.owner), tone: gwOk ? 'ok' : 'muted', source: src },
        { label: 'admins', value: !gwOk || g!.adminCount === undefined ? 'not known' : g!.adminCount + ' (a count, the owner included: the list is not read here)', source: src },
        { label: 'you', value: (you.namespace ? you.namespace + ' · ' : '') + role, tone: you.standing === 'owner' ? 'ok' : 'muted', source: you.namespace ? 'your QR.me' : undefined },
      ], note: 'The owner follows the root: when this machine\'s root has a claim, its holder governs the gateway (OWNER_FOLLOWS_ROOT).' };
    }
    if (at[1] === 'keys') {
      return { title: 'Keys', lines: [
        { label: 'owner\'s key', value: !gwOk ? notKnown(why) : g!.bootstrapped === false ? 'none anchored (no owner yet)' : 'anchored by the gateway (public key not exposed by this read)', source: src },
        { label: 'rotation', value: 'not available here yet: keeps the identity, changes the key (planned)' },
      ] };
    }
    if (at[1] === 'permissions') {
      return { title: 'Permissions', lines: [
        { label: 'scopes it knows', value: gwOk && g!.scopes?.length ? g!.scopes.join(', ') : notKnown(why), source: src },
        { label: 'runtimes-read', value: 'a grant this gateway checks; granting and revoking it from here is not built yet' },
      ] };
    }
  }
  if (at[0] === 'monads' && at.length === 2) {
    const m = input.monads;
    const r = m && !('unknown' in m) ? m.rows.find((x) => x.name === at[1]) : undefined;
    if (!r || !m || 'unknown' in m) return null;
    const src = m.source ? m.source.source + ' · ' + (m.source.authority ?? 'this gateway') : undefined;
    return { title: r.name, lines: [
      { label: 'root', value: r.root || 'not in its record', source: src },
      { label: 'state', value: r.states.join(' · '), tone: monadHealth(r.states) ? 'ok' : 'muted', source: src },
      { label: 'port', value: r.port ? String(r.port) : 'not in its record', source: src },
    ], note: 'From this installation\'s registry (a record and its pid), not a health check. Waking or restarting from here is not built.' };
  }
  if (at[0] === 'namespaces' && at[2] === 'claim' && at.length === 3) {
    const n = findNs(input, at[1]);
    if (!n) return null;
    return { title: 'Claim & hosting', lines: [
      { label: 'claim', value: !n.claim ? 'not read' : 'unknown' in n.claim ? notKnown(n.claim.unknown) : n.claim.claimed ? 'claimed' : 'no claim on ' + n.name,
        tone: n.claim && !('unknown' in n.claim) && n.claim.claimed ? 'ok' : 'muted', source: n.claim && !('unknown' in n.claim) ? n.claim.source : undefined },
      { label: 'hosted by', value: n.source === 'installation' ? 'this installation (its own root)' : 'this installation, added by the operator' },
      { label: 'aliases', value: n.aliases?.length ? n.aliases.join(', ') : 'none read' },
    ], note: !n.claim || 'unknown' in n.claim || !n.claim.claimed ? 'Without a claim on the root nothing can be declared under it (no web app, no domain): the root\'s owner signs those.' : undefined };
  }
  return null;
}

/** Why a level is empty, in words (never "none" for what was not read). */
export function netgetTreeEmpty(input: NetgetMachineInput, at: readonly string[]): string {
  const [top, a, b, , part] = at;
  if (top === 'monads') return input.monads && 'unknown' in input.monads ? input.monads.unknown : 'No monads registered.';
  if (top === 'namespaces' && at.length === 1) return input.namespacesUnknown ? notKnown(input.namespacesUnknown) : 'No namespaces served here.';
  if (top === 'namespaces' && b === 'webapps' && at.length === 3) {
    const n = findNs(input, a);
    if (!n || !n.branch?.apps) return notKnown(n?.branch?.error);
    const unclaimed = n.claim && !('unknown' in n.claim) && !n.claim.claimed;
    return 'No web apps declared in ' + a + (unclaimed ? ': its root has no claim yet, so none can be declared.' : '.');
  }
  if (part === 'domains') {
    const unknown = findNs(input, a)?.branch?.domainsUnknown;
    return unknown ? notKnown(unknown) : 'No domain routed to it: it opens at its mount, ' + webAppMount(at[3]) + '.';
  }
  if (part === 'processes') return 'No process: it is served from files.';
  if (part === 'static') return 'No static folder: it is a process.';
  if (part === 'routes') return 'No routes: nothing serves it yet.';
  return 'Nothing here.';
}

// ── + Namespace / + WebApp: a preview of what would be created, never a write ─────────────────────────────────────

const NAMESPACE_NAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
export const WEBAPP_NAME = /^[a-z0-9][a-z0-9._-]{0,62}$/;

export interface NetgetCreatePreview { ok: boolean; problem?: string; steps: string[] }

export function previewNamespace(name: string, existing: readonly string[]): NetgetCreatePreview {
  const n = String(name ?? '').trim().toLowerCase();
  if (!n) return { ok: false, problem: 'Type a name.', steps: [] };
  if (!NAMESPACE_NAME.test(n)) return { ok: false, problem: 'Not a namespace name: lowercase labels (a-z, 0-9, -) separated by dots.', steps: [] };
  if (existing.map((e) => e.toLowerCase()).includes(n)) return { ok: false, problem: n + ' is already served here: open it below.', steps: [] };
  return { ok: true, steps: [
    'A monad for ' + n + ', isolated, not published (this installation\'s owner approves it).',
    'The claim of ' + n + ' by the .me that will own it (that .me signs).',
    'This installation\'s approval to host it (the gateway\'s owner signs).',
    'Nothing is created by this preview: creating a root from here is not built yet.',
  ] };
}

/** existing: the web apps already in the namespace; null = not known (the apps read failed): the mount is not called free. */
export function previewWebApp(name: string, namespace: string, existing: readonly string[] | null, rootClaimed?: boolean): NetgetCreatePreview {
  const n = String(name ?? '').trim().toLowerCase();
  if (!n) return { ok: false, problem: 'Type a name.', steps: [] };
  if (!WEBAPP_NAME.test(n)) return { ok: false, problem: 'Not a web app name: a-z, 0-9, . _ -, starting with a letter or digit.', steps: [] };
  if (existing && existing.includes(n)) return { ok: false, problem: webAppMount(n) + ' is taken: ' + n + ' already exists in ' + namespace + '.', steps: [] };
  return { ok: true, steps: [
    ...(rootClaimed === false ? [namespace + ' has no claim yet: the root must be claimed before anything is declared under it.'] : []),
    'netget.apps.' + n + ' in ' + namespace + ', signed by ' + namespace + '\'s owner.',
    'Its mount: ' + namespace + webAppMount(n) + (existing ? ' (free)' : ' (not known whether it is free: the apps read failed)') + ', before any domain.',
    'Then its parts: static folders, processes, routes, domains, each approved where it runs.',
    'Nothing is written by this preview.',
  ] };
}

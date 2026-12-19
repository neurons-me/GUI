// netgetTreePresentation.ts -- the netget branch of a root (`<root>/netget`: its apps and domains), as a read-only view
// shows it. Pure: it takes what netget's own routes answer (GET /apps-tree, GET /domains; netget
// src/runtime/appTree.ts AppRow, src/gateway/domainsProjection.mjs) and says what each row is, never reading anything.
// The same screen serves every environment: a machine's local root (localhost) and a VM's production roots.

/** One app as GET /apps-tree answers it (netget appTree.ts AppRow). */
export type NetgetAppRow = {
  name: string;
  entry: 'static' | 'dist' | 'vite' | 'server' | string;
  title?: string;
  release?: string;
  owner: string;
  source: 'root' | 'node';
  /** file app: is its live release on this machine; null for a process app */
  releaseOnThisMachine: boolean | null;
  /** the domains whose target is `app:<name>` */
  domains: string[];
  /** a root app whose name a door of this installation answers first on the admin block */
  adminDoorConflict?: boolean;
};

/** A name the tree declares but this gateway does not serve, and why (netget appTree.ts / domainTree.ts). */
export type NetgetNotServed = { name?: string; domain?: string; owner?: string; reason: string; detail?: string };

/** One domain as GET /domains answers it: the public fields, or the full record for a session that may read the config. */
export type NetgetDomainRow = { domain: string; type?: string; subdomain?: string; target?: string; tlsConfigured?: boolean };

export const NOT_SERVED_TEXT: Record<string, string> = {
  NOT_DECLARED: 'approved by the root, not declared by its owner',
  CONFIG_CHANGED: 'its owner changed the entry kind after the root approved it',
  INVALID_RECORD: 'the record is not valid',
  ROOT_DECLARES_IT: 'the root has its own of this name',
  REMOVED: 'removed',
  NEEDS_ROOT_APPROVAL: 'a process app: the root has not approved it',
  COVERED_BY_USER: "the user's own app of this name takes its place",
};

export const FILE_ENTRIES = ['static', 'dist'];

/** The icon of an entry kind: a folder of files, a built app, a process. */
export function entryIcon(entry: string): string {
  if (entry === 'static') return 'web';
  if (entry === 'dist') return 'deployed_code';
  return 'dns';
}

/** A domain of the namespace and where it points: a web app, a static record, or another target (a proxy, a server). */
export type NetgetDomainView = NetgetDomainRow & {
  /** `webapp`: one of the namespace's web apps; `static`: a static record of its own; `other`: a proxy or server
   *  target; `unknown`: the public answer does not say */
  to: 'webapp' | 'static' | 'other' | 'unknown';
  /** the web app's name, when it points at one (also for an app the tree does not serve: `to` is then `unknown`) */
  app?: string;
};

/** One web app of a namespace: what serves it (its static files, its running process, or both) and the domains routed
 *  to it. netget's tree declares one entry kind per app today; rows of the same name are joined, so an app whose front
 *  end is files and whose API is a process (FullTrailer) is one web app with both parts. */
export type NetgetWebAppView = {
  name: string;
  title?: string;
  owner: string;
  source: 'root' | 'node';
  /** static files: the live release, and whether that release is on this machine */
  files?: { entry: string; release?: string; state: 'served' | 'release-missing' };
  /** a running process (vite dev server, a server): the registry says whether it answers */
  process?: { entry: string };
  /** a door of this installation answers this name first on the admin block */
  doorConflict?: boolean;
  /** the domains routed to it, by name */
  domains: string[];
};

export type NetgetTreeView = {
  /** the machine's own name (netget.main.server.name), when set: the server, not a domain of the root */
  mainServer?: string;
  /** the namespace's web apps, by name */
  webApps: NetgetWebAppView[];
  /** the domains routed to no web app (a proxy, a server target, a static record of its own). Never the root's own
   *  name (a namespace this machine serves) nor the main server's name (the machine itself). */
  otherDomains: NetgetDomainView[];
  /** what the tree declares and this gateway does not serve, with the reason in words */
  notServed: (NetgetNotServed & { text: string })[];
};

export function describeNetgetTree(input: { root?: string; mainServer?: string; apps?: readonly NetgetAppRow[]; notServed?: readonly NetgetNotServed[]; domains?: readonly NetgetDomainRow[] }): NetgetTreeView {
  const own = new Set([input.root, input.mainServer].filter(Boolean).map((n) => String(n).toLowerCase()));

  // web apps: rows of the same name joined into one
  const apps = new Map<string, NetgetWebAppView>();
  for (const a of input.apps ?? []) {
    const w = apps.get(a.name) ?? { name: a.name, owner: a.owner, source: a.source, domains: [] };
    if (a.title && !w.title) w.title = a.title;
    if (FILE_ENTRIES.includes(a.entry)) w.files = { entry: a.entry, ...(a.release ? { release: a.release } : {}), state: a.releaseOnThisMachine === false ? 'release-missing' : 'served' };
    else w.process = { entry: a.entry };
    if (a.adminDoorConflict) w.doorConflict = true;
    for (const d of a.domains) if (!own.has(d.toLowerCase()) && !w.domains.includes(d.toLowerCase())) w.domains.push(d.toLowerCase());
    apps.set(a.name, w);
  }

  // a domain whose full record says `app:<name>` is routed to that web app even when the app row did not list it
  for (const d of input.domains ?? []) {
    const key = d.domain?.toLowerCase();
    const target = String(d.target ?? '');
    const w = target.startsWith('app:') ? apps.get(target.slice(4)) : undefined;
    if (key && w && !own.has(key) && !w.domains.includes(key)) w.domains.push(key);
  }
  for (const w of apps.values()) w.domains.sort();

  const routed = new Set([...apps.values()].flatMap((w) => w.domains));
  const otherDomains: NetgetDomainView[] = (input.domains ?? [])
    .filter((d) => d.domain && !own.has(d.domain.toLowerCase()) && !routed.has(d.domain.toLowerCase()))
    .map((d): NetgetDomainView => {
      const target = String(d.target ?? '');
      if (target.startsWith('app:')) return { ...d, to: 'unknown', app: target.slice(4) }; // an app the tree does not serve
      if (d.type === 'static') return { ...d, to: 'static' };
      if (target || d.type) return { ...d, to: 'other' };
      return { ...d, to: 'unknown' };
    })
    .sort((a, b) => a.domain.localeCompare(b.domain));

  const notServed = (input.notServed ?? []).map((n) => ({ ...n, text: NOT_SERVED_TEXT[n.reason] ?? n.reason }));
  const mainServer = input.mainServer?.trim() || undefined;
  return {
    ...(mainServer ? { mainServer } : {}),
    webApps: [...apps.values()].sort((a, b) => a.name.localeCompare(b.name)),
    otherDomains,
    notServed,
  };
}

// ── The machine: one main server, the namespaces it resolves ────────────────────────────────────────────────────────
// netget docs/NamedSpaces.md "Authorized roots": a namespace is served from the installation's own root, or from a route
// the operator declared (`/add-domain`, bound to the identity of the monad it points at). A monad's own announcement
// never adds one. No route lists them in one answer yet (GET /main-server-namespace gives the installation's root and the
// main server name; the operator's roots are in the routes): this shape is the proposal for that answer.

export type NetgetNamespaceRow = {
  /** the namespace (`cleaker.me`, `localhost`, `suis-macbook-air.local`) */
  name: string;
  /** installation: the root this netget was installed with; route: one the operator added */
  source: 'installation' | 'route';
  /** the monad that answers for it, when known */
  monad?: string;
  /** is that monad answering now; undefined when not known */
  live?: boolean;
  /**
   * What the evidence shows about it, several at once (declared AND registered AND running…). When given it replaces
   * `live`: the caller says only what a read established, never what it inferred from an unrelated answer.
   */
  states?: readonly NetgetEvidenceState[];
};

/**
 * The evidence about a namespace, a monad or a list. They coexist: a monad can be registered and not running; a read that
 * failed says `unreachable`, never `empty`.
 */
export type NetgetEvidenceState = 'declared' | 'registered' | 'running' | 'answering' | 'unreachable' | 'unknown' | 'empty';

export const EVIDENCE_STATE_TEXT: Record<NetgetEvidenceState, { text: string; tone: 'ok' | 'warn' | 'muted' }> = {
  declared: { text: 'declared', tone: 'muted' },
  registered: { text: 'registered', tone: 'muted' },
  running: { text: 'running', tone: 'ok' },
  answering: { text: 'answering', tone: 'ok' },
  unreachable: { text: 'unreachable', tone: 'warn' },
  unknown: { text: 'not known', tone: 'muted' },
  empty: { text: 'empty', tone: 'muted' },
};

/** One read a view was built from: where it came from, how it went, when. Shown with the view (its provenance). */
export type NetgetSourceRead = {
  /** what was read (`GET /apps-tree`) */
  source: string;
  /** who answered it (`this gateway`), when known */
  authority?: string;
  readState: 'ok' | 'unreachable' | 'http-error' | 'not-json' | 'invalid';
  /** the HTTP status, when there was one */
  status?: number;
  /** ISO time of the read */
  observedAt: string;
  /** what it established, in a few words */
  established?: string;
};

export const SOURCE_READ_TEXT: Record<NetgetSourceRead['readState'], string> = {
  ok: 'answered',
  unreachable: 'no answer',
  'http-error': 'refused',
  'not-json': 'not data (HTML or text)',
  invalid: 'unexpected shape',
};

export type NetgetMachineView = {
  /** the main server name (netget.main.server.name); undefined when this machine has none set */
  mainServer?: string;
  /** the installation's root first, then the operator's, by name */
  namespaces: NetgetNamespaceRow[];
};

export const NAMESPACE_SOURCE_TEXT: Record<NetgetNamespaceRow['source'], string> = {
  installation: 'installation root',
  route: 'added by the operator',
};

export function describeNetgetMachine(input: { mainServer?: string | null; namespaces?: readonly NetgetNamespaceRow[] }): NetgetMachineView {
  const mainServer = String(input.mainServer ?? '').trim() || undefined;
  const seen = new Set<string>();
  const bySource = (a: NetgetNamespaceRow, b: NetgetNamespaceRow) => (a.source === b.source ? 0 : a.source === 'installation' ? -1 : 1);
  // sorted by source first, so a name listed twice keeps its installation row
  const namespaces = [...(input.namespaces ?? [])]
    .sort(bySource)
    .filter((n) => {
      const key = n.name?.trim().toLowerCase();
      // the main server's name is the machine, never a namespace of it; a name listed twice is shown once
      if (!key || key === mainServer?.toLowerCase() || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => bySource(a, b) || a.name.localeCompare(b.name));
  return { ...(mainServer ? { mainServer } : {}), namespaces };
}

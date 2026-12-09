// Cleaker in a corner: level 1 of bringing .GUI into any page (`cleaker.js`, `this.gui/cleaker`'s mountCleaker).
//
// Level 0 is a page with nothing of .GUI. Level 1 is one line that adds ONLY this: a QR floating in a corner of the
// page, showing `me @ where` -- `where` is the page's own address, `me` the namespace. No namespace is invented: it is
// the one the person chose or the author declared (source `declared`), else the page's own host as an address (source
// `address`, shown as such: an address is not a declaration and grants no authority), else none. Anyone can choose
// another (their own, or a local one) or none. The person can move it to any of the four corners and choose a
// namespace from its panel; both are remembered in this browser, for this site (their local layer, `base @ overlay`):
// the page's author only sets the default corner.
//
// It is drawn inside a Shadow DOM: the page's styles do not reach it and its styles do not leak out, so it looks the
// same on any page and changes nothing of it. That isolates APPEARANCE, not security: the page's script can read it.
// So it shows only public things. Choosing a namespace only reads that namespace's public `/__surface`; signing in
// is not here (that is the identity agent's, in its own origin -- Identity-Custody-Contract.md).
//
// React-free on purpose: `this.gui/cleaker` is the subpath a static page loads before deciding to load React at all.
import qrcodegen from 'qrcode-generator';
import { linkQrValue } from '@/react/linkQr';
import { pagePlaceUrl, unresolvedPosition, withAt } from '@/react/positionExpression';
export { pagePlaceUrl };
import { probeMonadSurface } from '@/runtime/monads/monadDiscovery.fetch';
import { CLEAKER_BAR_STATES, barStates, isBarState, readBars, type CleakerBar, type CleakerBarId, type CleakerBarState } from './cleakerBars';

export type CleakerCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export const CLEAKER_CORNERS: readonly CleakerCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

export type CleakerMountOptions = {
  /** The author's default corner. The person's own choice, once made, wins. Default `bottom-right`. */
  corner?: CleakerCorner;
  /**
   * The author's INITIAL namespace: shown until the person chooses one (source `declared`). Omitted: the page's own
   * host, as an address (source `address`); `null` (or '') starts with none. The person's own choice, kept in their
   * storage -- including "none" -- replaces it on every later load. There is no author-fixed namespace: no option
   * pins one against the person's choice (that would be a separate option with its own name).
   * There is no built-in namespace: a page that wants cleaker.me says `namespace: 'cleaker.me'`.
   */
  namespace?: string | null;
  /** Where the host element is appended. Default `document.body`. */
  container?: HTMLElement;
  /** Where the person's choices are kept. Default `localStorage`; `null` keeps them for this page view only. */
  storage?: Storage | null;
  /** Whether a namespace answers. Default: its public `/__surface`. */
  /** Asks whether a monad answers. `endpoint` is where to ask: the page's own origin (port kept) for an address. */
  probe?: (namespace: string, endpoint: string) => Promise<boolean>;
  /**
   * Level 2: the author's GUI document (or `{ bars }`), whose GUI.window.layout.bars the QR offers to unfold. Each bar
   * starts as the author says ('closed' if not said); the person's choice wins and is kept in their browser.
   */
  document?: unknown;
};

/**
 * Where a namespace came from. `declared`: the person chose it or the author wrote it. `address`: nobody declared one,
 * so it is the page's own host. `none`: neither. This is PROVENANCE, not verification: a declared namespace is not
 * verified either, and a monad answering at an address proves reachability, not authority.
 */
export type NamespaceSource = 'declared' | 'address' | 'none';
export type ResolvedNamespace = { namespace: string | null; source: NamespaceSource };
export type PageAddress = { protocol: string; hostname: string; origin: string };

export type CleakerHandle = {
  host: HTMLElement;
  corner(): CleakerCorner;
  setCorner(corner: CleakerCorner): void;
  namespace(): string | null;
  /** Where the current namespace came from (see NamespaceSource). */
  namespaceSource(): NamespaceSource;
  setNamespace(namespace: string | null): Promise<void>;
  /** Level 2: each declared bar's state, a bar set by the person, and a document that arrives later. */
  bars(): Partial<Record<CleakerBarId, CleakerBarState>>;
  setBar(bar: CleakerBarId, state: CleakerBarState): void;
  setDocument(document: unknown): void;
  unmount(): void;
};

const STORE_CORNER = 'cleaker:corner';
const STORE_NAMESPACE = 'cleaker:namespace';
const STORE_BARS = 'cleaker:bars';
const BAR_THICKNESS: Record<CleakerBarState, number> = { open: 44, icons: 36, closed: 0 };
const NAMESPACE_RE = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const LOCAL_RE = /^(localhost|127\.0\.0\.1|\[::1\])$|\.(localhost|local|test)$/;

export function isNamespaceName(value: string): boolean {
  return NAMESPACE_RE.test(value);
}

const isCorner = (value: unknown): value is CleakerCorner => typeof value === 'string' && (CLEAKER_CORNERS as readonly string[]).includes(value);

function read(storage: Storage | null | undefined, key: string): string | null {
  try { return storage ? storage.getItem(key) : null; } catch { return null; }
}
function write(storage: Storage | null | undefined, key: string, value: string | null): void {
  try {
    if (!storage) return;
    if (value === null) storage.removeItem(key); else storage.setItem(key, value);
  } catch { /* private mode, blocked storage: the choice lasts this page view */ }
}

/** The namespace's own address: https, or http for a local name. */
export function namespaceEndpoint(namespace: string): string {
  return `${LOCAL_RE.test(namespace) ? 'http' : 'https'}://${namespace}`;
}

/**
 * The page's own host as a namespace by address: the hostname only, since the port is transport (NRP §3a). None for a
 * page that is not served over http(s) (a file, an embedded view): there is no address to take.
 */
export function addressNamespace(page: Pick<PageAddress, 'protocol' | 'hostname'> | null | undefined): string | null {
  if (!page || (page.protocol !== 'http:' && page.protocol !== 'https:')) return null;
  const host = String(page.hostname || '').trim().toLowerCase();
  return isNamespaceName(host) ? host : null;
}

/**
 * Which namespace the corner starts with, and where it came from: the person's stored choice ('' = they chose none),
 * else the author's (`null`/'' = none), else the page's host as an address, else none. Resolved when called, never
 * when the module loads, so it is safe without a browser.
 */
export function resolveCornerNamespace(input: {
  stored: string | null;
  author?: string | null;
  page?: Pick<PageAddress, 'protocol' | 'hostname'> | null;
}): ResolvedNamespace {
  if (input.stored !== null) return isNamespaceName(input.stored) ? { namespace: input.stored, source: 'declared' } : { namespace: null, source: 'none' };
  if (input.author !== undefined) {
    const author = String(input.author ?? '').trim().toLowerCase();
    return author && isNamespaceName(author) ? { namespace: author, source: 'declared' } : { namespace: null, source: 'none' };
  }
  const address = addressNamespace(input.page);
  return address ? { namespace: address, source: 'address' } : { namespace: null, source: 'none' };
}

/**
 * Every namespace the corner may start with, in order: the person's stored choice (final: '' means they chose none, and
 * a name they chose is not second-guessed), else the author's (null/'' = the author declared none, final too), then the
 * page's host as an address. The first is what resolveCornerNamespace() starts with; fishNamespace() picks the first that
 * answers. Never a built-in domain.
 */
export function namespaceCandidates(input: {
  stored: string | null;
  author?: string | null;
  page?: Pick<PageAddress, 'protocol' | 'hostname'> | null;
}): Array<ResolvedNamespace & { namespace: string }> {
  if (input.stored !== null) return isNamespaceName(input.stored) ? [{ namespace: input.stored, source: 'declared' }] : [];
  const out: Array<ResolvedNamespace & { namespace: string }> = [];
  if (input.author !== undefined) {
    const author = String(input.author ?? '').trim().toLowerCase();
    if (!author || !isNamespaceName(author)) return [];
    out.push({ namespace: author, source: 'declared' });
  }
  const address = addressNamespace(input.page);
  if (address && !out.some((c) => c.namespace === address)) out.push({ namespace: address, source: 'address' });
  return out;
}

/**
 * Fish for the .me that answers: every candidate is asked at once, and the first IN ORDER that answers wins (order is
 * trust: the person's, then the author's, then the page's address). None answers: the first candidate stays, unanswered.
 */
export async function fishNamespace<T>(candidates: readonly T[], answers: (candidate: T) => Promise<boolean>): Promise<{ candidate: T | null; answered: boolean }> {
  const results = await Promise.all(candidates.map((c) => answers(c).then(Boolean, () => false)));
  const i = results.indexOf(true);
  return i >= 0 ? { candidate: candidates[i], answered: true } : { candidate: candidates[0] ?? null, answered: false };
}

/**
 * Where to reach the namespace. An address keeps the page's own transport -- origin and port (`localhost:6006` gives the
 * namespace `localhost`, but requests still go to `localhost:6006`). A declared namespace uses its own name.
 */
export function cornerEndpoint(resolved: ResolvedNamespace, page?: Pick<PageAddress, 'protocol' | 'origin'> | null): string {
  if (!resolved.namespace) return '';
  if (resolved.source === 'address' && page && (page.protocol === 'http:' || page.protocol === 'https:')) return page.origin;
  return namespaceEndpoint(resolved.namespace);
}

/** `me @ where`, or `where` alone while no namespace is chosen, or the namespace alone when the page IS it. */
export function cornerLabel(namespace: string | null, page: { host: string; protocol: string; hostname: string; pathname?: string; search?: string; hash?: string }, source?: NamespaceSource): string {
  const where = unresolvedPosition(page);
  if (!namespace) return where;
  // an address is shown as one, never as the namespace the page declared
  if (source === 'address') return `${namespace} (address)`;
  // the page's host IS the namespace: name it once, with what the place adds after the host (`cleaker.me/users#keys`)
  if (namespace === page.hostname) {
    const host = unresolvedPosition({ protocol: page.protocol, host: page.host });
    if (where.startsWith(host)) return `${namespace}${where.slice(host.length)}`;
  }
  return `${namespace} @ ${where}`;
}

export function qrSvg(value: string): string {
  const qr = qrcodegen(0, 'M');
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" aria-hidden="true"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${path}" fill="#11181c"/></svg>`;
}

/** The place adds nothing to the namespace's own link: that origin, at its root, with no query or fragment. */
function isOriginRoot(place: string, origin: string): boolean {
  try {
    const p = new URL(place);
    return p.origin === origin && (p.pathname === '' || p.pathname === '/') && !p.search && !p.hash;
  } catch {
    return place === origin;
  }
}

/**
 * What the QR says: the same as the label, `me @ where` -- the namespace's link, plus `at=` the page's exact place
 * (pagePlaceUrl). Nothing is added when the page IS the namespace's own root.
 */
export function positionQrValue(namespace: string, pageAddress: string, endpoint?: string): string {
  const link = linkQrValue({ endpoint: endpoint || namespaceEndpoint(namespace), namespace });
  try {
    const u = new URL(link);
    if (pageAddress && !isOriginRoot(pageAddress, u.origin)) return withAt(u.toString(), pageAddress);
    return u.toString();
  } catch {
    return link;
  }
}

export async function defaultProbe(namespace: string, endpoint?: string): Promise<boolean> {
  const result = await probeMonadSurface({ endpoint: endpoint || namespaceEndpoint(namespace), sources: ['manual'], timeoutMs: 4000 });
  return Boolean(result.monad);
}

const STYLE = `
:host { all: initial; position: fixed; z-index: 2147483000; font: 13px/1.35 -apple-system, system-ui, sans-serif; color: #11181c; }
:host([data-corner^="top"]) { top: 16px; } :host([data-corner^="bottom"]) { bottom: 16px; }
:host([data-corner$="left"]) { left: 16px; } :host([data-corner$="right"]) { right: 16px; }
.wrap { display: flex; flex-direction: column; gap: 6px; }
:host([data-corner$="right"]) .wrap { align-items: flex-end; } :host([data-corner$="left"]) .wrap { align-items: flex-start; }
:host([data-corner^="top"]) .wrap { flex-direction: column; } :host([data-corner^="bottom"]) .wrap { flex-direction: column-reverse; }
.qr { display: block; width: 64px; height: 64px; padding: 0; border: 1px solid #c9d1d6; border-radius: 12px; overflow: hidden; background: #fff; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.12); }
.qr svg { display: block; width: 100%; height: 100%; }
.label { display: flex; align-items: center; gap: 6px; max-width: 280px; padding: 3px 8px; border-radius: 999px; background: rgba(255,255,255,.92); font: 12px ui-monospace, Menlo, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 1px 4px rgba(0,0,0,.1); }
.dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #9aa5ad; }
.dot[data-state="ok"] { background: #2e9d6a; } .dot[data-state="off"] { background: #c0392b; } .dot[data-state="checking"] { background: #d4a72c; }
.panel { width: 260px; padding: 12px; border: 1px solid #c9d1d6; border-radius: 12px; background: #fff; box-shadow: 0 6px 24px rgba(0,0,0,.16); }
.panel[hidden] { display: none; }
.row { display: flex; gap: 6px; margin: 0 0 8px; }
input { flex: 1; min-width: 0; padding: 6px 8px; font: 12px ui-monospace, Menlo, monospace; border: 1px solid #c9d1d6; border-radius: 8px; }
button.small { padding: 6px 10px; font: inherit; border: 1px solid #11181c; border-radius: 8px; background: #11181c; color: #fff; cursor: pointer; }
.status { min-height: 1.35em; margin: 0 0 8px; color: #5b6770; }
.corners { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.corners button { padding: 5px; font: inherit; border: 1px solid #c9d1d6; border-radius: 6px; background: #fff; cursor: pointer; }
.corners button[aria-pressed="true"] { border-color: #11181c; font-weight: 600; }
.wrap { position: relative; z-index: 1; }
.bars nav { position: fixed; z-index: 0; display: flex; gap: 2px; box-sizing: border-box; background: rgba(255,255,255,.97); box-shadow: 0 1px 6px rgba(0,0,0,.12); font: 13px/1.3 -apple-system, system-ui, sans-serif; color: #11181c; }
.bars nav[hidden] { display: none; }
.bars nav[data-bar="top"], .bars nav[data-bar="bottom"] { left: 0; right: 0; height: 44px; align-items: center; padding: 0 12px; }
.bars nav[data-bar="top"] { top: 0; } .bars nav[data-bar="bottom"] { bottom: 0; }
.bars nav[data-bar="top"][data-state="icons"], .bars nav[data-bar="bottom"][data-state="icons"] { height: 36px; }
.bars nav[data-bar="left"], .bars nav[data-bar="right"] { top: var(--cleaker-top, 0px); bottom: var(--cleaker-bottom, 0px); width: 200px; flex-direction: column; padding: 8px; overflow-y: auto; }
.bars nav[data-bar="left"] { left: 0; } .bars nav[data-bar="right"] { right: 0; }
.bars nav[data-bar="left"][data-state="icons"], .bars nav[data-bar="right"][data-state="icons"] { width: 52px; align-items: center; }
.bars .pos { margin-right: auto; padding-right: 12px; font: 12px ui-monospace, Menlo, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bars a { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; color: inherit; text-decoration: none; white-space: nowrap; }
.bars a:hover, .bars a[aria-current="page"] { background: #eef2f4; }
.bars .glyph { display: inline-flex; flex: none; width: 22px; height: 22px; align-items: center; justify-content: center; border-radius: 6px; background: #eef2f4; font-size: 12px; }
.bars nav[data-state="icons"] .text { display: none; }
.barsec[hidden] { display: none; }
.barsec { margin: 10px 0 0; padding: 10px 0 0; border-top: 1px solid #e3e8eb; }
.barrow { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 6px; margin: 0 0 4px; }
.seg { display: flex; gap: 2px; }
.seg button { flex: 1; padding: 4px; font: 11px -apple-system, system-ui, sans-serif; border: 1px solid #c9d1d6; border-radius: 6px; background: #fff; cursor: pointer; }
.seg button[aria-pressed="true"] { border-color: #11181c; font-weight: 600; }
`;

export function mountCleaker(options: CleakerMountOptions = {}): CleakerHandle {
  const storage = options.storage === undefined ? (typeof localStorage !== 'undefined' ? localStorage : null) : options.storage;
  const probe = options.probe ?? defaultProbe;
  const page = window.location;

  // The page's own address: its origin, or for a page opened as a file the file itself (`file:///…/page.html`) -- a
  // file's origin is just `file://`, which names no place. Only this device can open it; it is still where you are.
  // read on every render: the place changes as the person moves (a #section, a route)
  const pageAddress = () => pagePlaceUrl(page);

  const stored = read(storage, STORE_CORNER);
  let corner: CleakerCorner = isCorner(stored) ? stored : isCorner(options.corner) ? options.corner : 'bottom-right';
  // the person's choice first ('' = they chose none), then the author's, then the page's host as an address
  const initial = resolveCornerNamespace({ stored: read(storage, STORE_NAMESPACE), author: options.namespace, page });
  let namespace: string | null = initial.namespace;
  let source: NamespaceSource = initial.source;
  const endpoint = () => cornerEndpoint({ namespace, source }, page);
  let state: 'none' | 'checking' | 'ok' | 'off' = 'none';
  let probeRun = 0;

  const host = document.createElement('div');
  host.setAttribute('data-cleaker', '');
  host.setAttribute('data-corner', corner);
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>${STYLE}</style>
<div class="bars" part="bars"></div>
<div class="wrap">
  <button class="qr" type="button" part="qr" aria-haspopup="dialog" aria-expanded="false" aria-label=".me"></button>
  <div class="label" part="label"><span class="dot"></span><span class="text"></span></div>
  <div class="panel" role="dialog" aria-label=".me" hidden>
    <form class="row"><input name="namespace" placeholder="namespace (e.g. cleaker.me)" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Namespace"><button class="small" type="submit">Use</button></form>
    <p class="status" role="status"></p>
    <div class="corners" role="group" aria-label="Corner">
      ${CLEAKER_CORNERS.map((c) => `<button type="button" data-corner-choice="${c}">${c.replace('-', ' ')}</button>`).join('')}
    </div>
    <div class="barsec" role="group" aria-label="Bars" hidden></div>
  </div>
</div>`;
  const $ = <T extends Element>(sel: string) => shadow.querySelector(sel) as T;
  const qrButton = $<HTMLButtonElement>('.qr');
  const labelText = $<HTMLElement>('.label .text');
  const dot = $<HTMLElement>('.dot');
  const panel = $<HTMLElement>('.panel');
  const form = $<HTMLFormElement>('form');
  const input = $<HTMLInputElement>('input');
  const status = $<HTMLElement>('.status');
  const barsLayer = $<HTMLElement>('.bars');
  const barsSection = $<HTMLElement>('.barsec');

  // Level 2: the bars the author declared, and what the person chose for each (their layer).
  let bars: CleakerBar[] = readBars(options.document, page.href);
  let chosenBars: Partial<Record<CleakerBarId, CleakerBarState>> = {};
  try {
    const raw = JSON.parse(read(storage, STORE_BARS) ?? '{}');
    if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (isBarState(v)) chosenBars[k as CleakerBarId] = v;
  } catch { /* nothing kept, or unreadable: the author's defaults */ }

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = '') => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    return node;
  };

  function renderBars() {
    const states = barStates(bars, chosenBars);
    const here = page.href.split('#')[0];
    barsLayer.replaceChildren(...bars.map((bar) => {
      const nav = el('nav', { 'data-bar': bar.id, 'data-state': states[bar.id], 'aria-label': bar.label });
      nav.hidden = states[bar.id] === 'closed';
      if (bar.id === 'top' || bar.id === 'bottom') nav.append(el('span', { class: 'pos' }, cornerLabel(namespace, page, source)));
      for (const item of bar.items) {
        // a route of the namespace: this plain corner has no modal, so it opens at the namespace's own door, where the
        // route renders in the content area; with no namespace chosen there is nowhere to open it
        const href = item.route ? (namespace ? `https://${namespace}${item.route}` : '') : item.href;
        if (!href) continue;
        const a = el('a', { href, title: item.label, 'data-item': item.id });
        if (href.split('#')[0] === here) a.setAttribute('aria-current', 'page');
        a.append(el('span', { class: 'glyph', 'aria-hidden': 'true' }, item.glyph), el('span', { class: 'text' }, item.label));
        nav.append(a);
      }
      return nav;
    }));
    // a side bar starts below an open top bar and ends above an open bottom one
    barsLayer.style.setProperty('--cleaker-top', `${states.top ? BAR_THICKNESS[states.top] : 0}px`);
    barsLayer.style.setProperty('--cleaker-bottom', `${states.bottom ? BAR_THICKNESS[states.bottom] : 0}px`);
    // the panel offers each declared bar as a collection: open, icons, closed
    barsSection.hidden = bars.length === 0;
    barsSection.replaceChildren(...bars.map((bar) => {
      const row = el('div', { class: 'barrow' });
      const seg = el('div', { class: 'seg', role: 'group', 'aria-label': bar.label });
      for (const s of CLEAKER_BAR_STATES) {
        const b = el('button', { type: 'button', 'data-bar-choice': `${bar.id}:${s}`, 'aria-pressed': String(states[bar.id] === s) }, s);
        b.addEventListener('click', () => setBar(bar.id, s));
        seg.append(b);
      }
      row.append(el('span', {}, bar.id), seg);
      return row;
    }));
  }

  function setBar(id: CleakerBarId, next: CleakerBarState) {
    if (!isBarState(next) || !bars.some((b) => b.id === id)) return;
    chosenBars = { ...chosenBars, [id]: next };
    write(storage, STORE_BARS, JSON.stringify(chosenBars));
    renderBars();
    host.dispatchEvent(new CustomEvent('cleaker:bars', { detail: { bars: barStates(bars, chosenBars) }, bubbles: true, composed: true }));
  }

  function render() {
    host.setAttribute('data-corner', corner);
    const label = cornerLabel(namespace, page, source);
    labelText.textContent = label;
    // a file's label is its name; the whole place is in the tooltip
    labelText.parentElement!.title = page.protocol === 'file:' ? `${label}\n${decodeURI(pageAddress())}` : label;
    dot.setAttribute('data-state', state);
    const value = namespace ? positionQrValue(namespace, pageAddress(), endpoint()) : pageAddress();
    qrButton.innerHTML = qrSvg(value);
    qrButton.setAttribute('data-value', value);
    shadow.querySelectorAll<HTMLButtonElement>('[data-corner-choice]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cornerChoice === corner)));
    renderBars();
  }

  async function check(ns: string) {
    const run = ++probeRun;
    state = 'checking';
    status.textContent = `Asking ${ns}…`;
    render();
    let answered = false;
    try { answered = await probe(ns, endpoint()); } catch { answered = false; }
    if (run !== probeRun) return;   // a newer choice took over
    state = answered ? 'ok' : 'off';
    status.textContent = answered ? `${ns} answered.` : `${ns} did not answer.`;
    render();
    if (answered) host.dispatchEvent(new CustomEvent('cleaker:namespace', { detail: { namespace: ns, source }, bubbles: true, composed: true }));
  }

  async function setNamespace(next: string | null) {
    const ns = next === null ? null : String(next).trim().toLowerCase();
    if (ns !== null && !isNamespaceName(ns)) {
      status.textContent = `"${String(next)}" is not a namespace name.`;
      state = namespace ? state : 'none';
      render();
      return;
    }
    namespace = ns;
    source = ns ? 'declared' : 'none';
    write(storage, STORE_NAMESPACE, ns ?? '');   // '' remembers "none", so the default does not come back
    if (!ns) { probeRun += 1; state = 'none'; status.textContent = ''; render(); return; }
    await check(ns);
  }

  function setCorner(next: CleakerCorner) {
    if (!isCorner(next)) return;
    corner = next;
    write(storage, STORE_CORNER, next);
    render();
  }

  const open = (on: boolean) => {
    panel.hidden = !on;
    qrButton.setAttribute('aria-expanded', String(on));
    if (on) { input.value = namespace ?? ''; input.focus(); }
  };
  qrButton.addEventListener('click', () => open(panel.hidden));
  form.addEventListener('submit', (e) => { e.preventDefault(); void setNamespace(input.value.trim() || null); });
  shadow.querySelectorAll<HTMLButtonElement>('[data-corner-choice]').forEach((b) => b.addEventListener('click', () => setCorner(b.dataset.cornerChoice as CleakerCorner)));
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !panel.hidden) open(false); };
  const onOutside = (e: Event) => { if (!panel.hidden && !e.composedPath().includes(host)) open(false); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onOutside);

  (options.container ?? document.body).append(host);
  render();
  if (namespace) void check(namespace);

  return {
    host,
    corner: () => corner,
    setCorner,
    namespace: () => namespace,
    namespaceSource: () => source,
    setNamespace,
    bars: () => barStates(bars, chosenBars),
    setBar,
    setDocument(doc: unknown) { bars = readBars(doc, page.href); renderBars(); },
    unmount() {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
      host.remove();
    },
  };
}

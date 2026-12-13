/**
 * The .me address a person types into the QR's editor, read back into its parts.
 *
 *   me://namespace[selector]/path @ surface
 *
 *   namespace  which .me (a name, never an address): `cleaker.me`, `ana.cleaker.me`, `localhost`
 *   path       the semantic path inside it ('/' = its root)
 *   selector   `[host:…;port:…]`, which door answers (NRP Rule 2: it constrains execution, not meaning)
 *   surface    after ` @ `: where it is reached. A host or an origin names the transport.
 *
 * Plain roots (`cleaker.me`) are the same address with nothing else said. The namespace grammar itself is
 * parseCleakerNamespaceExpression's; this only adds the scheme, the ` @ surface` operator and the checks an editor needs
 * (a wrong address is refused with a reason, never half applied). Pure: no React, no window.
 */
import { parseCleakerNamespaceExpression } from '../gui/All.This/Cleaker/namespaceExpression';
import { remoteRootFor } from './session/remoteRoot';

export type NrpEditTransportSource = 'selector' | 'port' | 'surface' | 'remote';

export type NrpEditResult =
  | {
      ok: true;
      /** The clean namespace: lowercased, no scheme, no port, no path, no surface. */
      namespace: string;
      /** The semantic path, always starting with '/'; '/' is the namespace's root. */
      path: string;
      /** The selector's inside (`host:localhost`), or null. */
      selector: string | null;
      /** The surface as written after ` @ ` (quotes removed), or null. */
      surface: string | null;
      /** Where reads go (an origin), when the address says so or the name is another host; null = the page's own door. */
      transport: string | null;
      transportFrom: NrpEditTransportSource | null;
      /** The address written back in its canonical form (formatNrpEdit). */
      canonical: string;
    }
  | { ok: false; error: string };

export type NrpEditContext = { localRoot?: string | null; confirmedRoot?: string | null };

const SCHEME = /^(?:me|nrp):\/\//i;
const OTHER_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const LABEL = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?';
const NAME = new RegExp('^' + LABEL + '(?:\\.' + LABEL + ')*$');
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const HOST_PORT = new RegExp('^(' + LABEL + '(?:\\.' + LABEL + ')*|\\d{1,3}(?:\\.\\d{1,3}){3})(?::(\\d{1,5}))?$');

function isLocalish(host: string): boolean {
  return /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|local\.host|local\.cleaker)$/.test(host)
    || host.endsWith('.localhost') || host.endsWith('.local');
}

/** Index of the first ` @ ` (whitespace on both sides) outside quotes and brackets, and its length; null when none. */
function findSurfaceOperator(text: string): { at: number; length: number } | null {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"') { quoted = !quoted; continue; }
    if (quoted) continue;
    if (c === '[') depth += 1;
    else if (c === ']') depth = Math.max(0, depth - 1);
    else if (c === '@' && depth === 0 && i > 0 && /\s/.test(text[i - 1]) && (i + 1 >= text.length || /\s/.test(text[i + 1]))) {
      let start = i;
      while (start > 0 && /\s/.test(text[start - 1])) start -= 1;
      let end = i + 1;
      while (end < text.length && /\s/.test(text[end])) end += 1;
      return { at: start, length: end - start };
    }
  }
  return null;
}

function bracketsBalanced(text: string): boolean {
  let depth = 0;
  for (const c of text) {
    if (c === '[') depth += 1;
    if (c === ']') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

/** The origin a surface names (`localhost:6016`, `"http://a.test/x"`, `cleaker.me/users`), or an error. */
function surfaceOrigin(surface: string): { origin: string | null } | { error: string } {
  if (OTHER_SCHEME.test(surface)) {
    let url: URL;
    try { url = new URL(surface); } catch { return { error: '"' + surface + '" is not an address' }; }
    if (url.protocol === 'http:' || url.protocol === 'https:') return { origin: url.origin.toLowerCase() };
    // a file (or another scheme) is a place, not a door: it names no transport
    return { origin: null };
  }
  const hostToken = surface.split(/[/?#]/)[0].toLowerCase();
  const match = hostToken.match(HOST_PORT);
  if (!match) return { error: '"' + surface + '" is not a host' };
  const protocol = isLocalish(match[1]) ? 'http' : 'https';
  return { origin: protocol + '://' + hostToken };
}

/** `me://namespace[selector]/path @ surface`: the form the editor is prefilled with and that parseNrpEdit reads back. */
export function formatNrpEdit(input: { namespace: string; path?: string | null; selector?: string | null; surface?: string | null }): string {
  const ns = String(input.namespace || '').trim().toLowerCase().replace(SCHEME, '');
  const selector = String(input.selector || '').trim();
  const rawPath = String(input.path || '').trim().replace(/\/+$/, '');
  const path = !rawPath || rawPath === '/' ? '' : rawPath.startsWith('/') ? rawPath : '/' + rawPath;
  const surface = String(input.surface || '').trim().replace(/^"|"$/g, '');
  const surfaceToken = !surface ? '' : OTHER_SCHEME.test(surface) || /\s/.test(surface) ? ' @ "' + surface + '"' : ' @ ' + surface;
  return 'me://' + ns + (selector ? '[' + selector + ']' : '') + path + surfaceToken;
}

export function parseNrpEdit(text: string, context: NrpEditContext = {}): NrpEditResult {
  const raw = String(text ?? '').trim();
  if (!raw) return { ok: false, error: 'Type a .me address' };
  const hadScheme = SCHEME.test(raw);
  const body = raw.replace(SCHEME, '').trim();
  if (!body) return { ok: false, error: (hadScheme ? raw.slice(0, raw.indexOf('//') + 2) : 'me://') + ' needs a namespace' };

  const operator = findSurfaceOperator(body);
  const left = (operator ? body.slice(0, operator.at) : body).trim();
  const surfaceRaw = operator ? body.slice(operator.at + operator.length).trim() : null;
  if (operator && !surfaceRaw) return { ok: false, error: 'Say where after @' };
  if (!left) return { ok: false, error: 'A namespace comes before @' };
  if (OTHER_SCHEME.test(left)) return { ok: false, error: 'Use me:// for the namespace (an http address goes after @)' };
  if (/\s/.test(left.replace(/\[[^\]]*\]/g, ""))) return { ok: false, error: 'A namespace has no spaces' };
  if (!bracketsBalanced(left)) return { ok: false, error: 'Close the [ … ] selector' };

  let parsed: ReturnType<typeof parseCleakerNamespaceExpression>;
  try {
    parsed = parseCleakerNamespaceExpression(left);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  const namespace = String(parsed.fqdn || '').trim().toLowerCase().replace(/\.$/, '');
  if (!namespace || !(NAME.test(namespace) || IPV4.test(namespace))) {
    return { ok: false, error: '"' + (namespace || left) + '" is not a namespace' };
  }
  if (parsed.operation) return { ok: false, error: '":' + parsed.operation + '" is an operation; the editor takes a place' };
  const pathText = String(parsed.path || '').replace(/\/+$/, '');
  const path = pathText ? '/' + pathText.replace(/^\/+/, '') : '/';
  if (/[\s@]/.test(path)) return { ok: false, error: 'A path has no spaces or @' };
  const selector = parsed.contextRaw ? parsed.contextRaw.trim() || null : null;

  let surface: string | null = null;
  let surfaceTransport: string | null = null;
  if (surfaceRaw) {
    const unquoted = surfaceRaw.replace(/^"([\s\S]*)"$/, '$1').trim();
    if (!unquoted) return { ok: false, error: 'Say where after @' };
    if (/\s/.test(unquoted) && !/^"/.test(surfaceRaw)) return { ok: false, error: 'Quote a surface that has spaces' };
    const read = surfaceOrigin(unquoted);
    if ('error' in read) return { ok: false, error: read.error };
    surface = unquoted;
    surfaceTransport = read.origin;
  }

  let transport: string | null = null;
  let transportFrom: NrpEditTransportSource | null = null;
  if (selector && parsed.context.some((clause) => clause.some((atom) => ['host', 'hostname', 'device', 'port', 'protocol'].includes(atom.key)))) {
    transport = parsed.transport.origin; transportFrom = 'selector';
  } else if (parsed.transport.port != null) {
    transport = parsed.transport.origin; transportFrom = 'port';
  } else if (surfaceTransport) {
    transport = surfaceTransport; transportFrom = 'surface';
  } else {
    const remote = remoteRootFor(namespace, context);
    if (remote) { transport = 'https://' + remote; transportFrom = 'remote'; }
  }

  return {
    ok: true,
    namespace,
    path,
    selector,
    surface,
    transport,
    transportFrom,
    canonical: formatNrpEdit({ namespace: parsed.transport.port != null ? namespace + ':' + parsed.transport.port : namespace, path, selector, surface }),
  };
}

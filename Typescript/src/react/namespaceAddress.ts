// Where a namespace is actually reached, with its scheme and port. The namespace itself is a name (`localhost`); the
// address is a place (`http://localhost:6016`). They only look alike when the page happens to be served by the
// namespace's own host, and then the page's own address is the truth about the place: a scheme and a port the name
// cannot carry.
//
//   1. `transport`, when it lives on the namespace's host (netget: the monad is behind /apps/netget on the same host)
//   2. the page's own origin, when the page is served by the namespace's host (Storybook on localhost:6016 for `localhost`)
//   3. the namespace's own address, derived from its name (`cleaker.me` -> https://cleaker.me)
import { isLoopbackOrigin } from './loopback';

// A page on THIS machine (loopback) has its own rule, loopbackDoor: the page's origin (or a monad on another loopback
// port given as the transport) is the door, and the namespace is whatever that monad answers -- not the name declared.
function hostnameOf(address: string): string {
  try {
    return new URL(address).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function originIfOnHost(address: string | null | undefined, host: string): string {
  const raw = String(address || '').trim();
  if (!raw || !host) return '';
  try {
    const url = new URL(raw);
    return url.hostname.toLowerCase() === host ? url.origin : '';
  } catch {
    return '';
  }
}

export function namespaceAddress({
  namespaceOrigin,
  transport,
  pageOrigin,
}: {
  /** The address derived from the namespace's name alone. */
  namespaceOrigin: string;
  transport?: string | null;
  pageOrigin?: string | null;
}): string {
  const host = hostnameOf(namespaceOrigin);
  return originIfOnHost(transport, host) || originIfOnHost(pageOrigin, host) || namespaceOrigin;
}

/**
 * The door of a page served from this machine: '' unless the page is on loopback AND nothing points elsewhere.
 *   - a loopback transport (a local monad on another port, or the page itself): that transport's origin;
 *   - no transport, and the declared namespace is itself loopback (localhost): the page's own origin.
 * A non-loopback transport, or a declared remote namespace with no transport (<Cleaker namespace="cleaker.me" /> in
 * Storybook), is an explicit choice of another place and is left to namespaceAddress. On cleaker.me (or any
 * non-loopback page) this is always '' -- nothing changes there.
 *   - a loopback transport WITH a path (netget's gateway mount, http://localhost/apps/netget) is a monad reached
 *     through a gateway, not a monad's own door: also left to namespaceAddress, so the caller keeps the transport
 *     whole (claims go to /apps/netget/me/kernel:claim/..., not to the page's static root) and the endpoint stays an
 *     origin (verifiedCleakerRoot appends /__surface and /apps/netget to it).
 */
export function loopbackDoor({
  namespaceOrigin,
  transport,
  pageOrigin,
}: {
  namespaceOrigin: string;
  transport?: string | null;
  pageOrigin?: string | null;
}): string {
  if (!isLoopbackOrigin(pageOrigin)) return '';
  const t = String(transport || '').trim();
  if (t) {
    if (!isLoopbackOrigin(t)) return '';
    const url = new URL(t);
    return url.pathname.replace(/\/+$/, '') ? '' : url.origin;
  }
  return isLoopbackOrigin(namespaceOrigin) ? new URL(String(pageOrigin)).origin : '';
}

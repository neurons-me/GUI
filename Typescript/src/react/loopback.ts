// Loopback: the one place this browser's own machine is recognised. Used to let a page served from this machine treat
// its own origin (or a monad on another loopback port) as the namespace's door, and to allow a plain ws:// NRP socket
// there only. Decided from strict parsing of a hostname/origin the browser itself reports (window.location), never from
// a name a server answered: localhost.evil.com, 127.0.0.1.evil.com, 127.1 or 0x7f.0.0.1 are NOT loopback.

const IPV4_LOOPBACK = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** localhost, <labels>.localhost, 127.x.y.z (each octet 0-255, no leading zeros) or ::1 / [::1]. */
export function isLoopbackHostname(hostname: string | null | undefined): boolean {
  const h = String(hostname ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (!h) return false;
  if (h === '::1' || h === '[::1]') return true;
  if (h === 'localhost') return true;
  if (h.endsWith('.localhost')) {
    const labels = h.slice(0, -'.localhost'.length).split('.');
    return labels.length > 0 && labels.every((l) => LABEL.test(l));
  }
  const m = h.match(IPV4_LOOPBACK);
  return !!m && m.slice(1).every((o) => Number(o) <= 255 && String(Number(o)) === o);
}

/** An http(s) origin whose host is loopback. Anything else (other schemes, garbage, credentials in it) is not. */
export function isLoopbackOrigin(url: string | null | undefined): boolean {
  const raw = String(url ?? '').trim();
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    return isLoopbackHostname(u.hostname);
  } catch {
    return false;
  }
}

/** The page's own location, as much of it as the NRP endpoint needs. window.location works as is. */
export type NrpPage = { protocol: string; host: string; hostname: string };

/**
 * Where the NRP channel of the page's OWN door is opened. Everywhere: wss://<hostname>/nrp (secure, no downgrade).
 * Only when the page itself is on loopback: the page's own host and port, ws:// on an http page and wss:// on an
 * https one (a plain socket from an https page is mixed content). A remote name is never local:
 * nrpEndpointFor(page, 'cleaker.me') is always wss://cleaker.me/nrp.
 */
export function nrpEndpointFor(page: NrpPage | null | undefined, remoteName?: string | null): string {
  const remote = String(remoteName ?? '').trim();
  if (remote) return 'wss://' + remote + '/nrp';
  const hostname = String(page?.hostname ?? '').trim() || 'localhost';
  if (page && page.host && isLoopbackHostname(page.hostname)) {
    return (page.protocol === 'https:' ? 'wss' : 'ws') + '://' + page.host + '/nrp';
  }
  return 'wss://' + hostname + '/nrp';
}

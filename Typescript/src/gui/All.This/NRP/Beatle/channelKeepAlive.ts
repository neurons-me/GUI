// Keeping an NRP channel alive while it is idle.
//
// A proxy in front of a monad (nginx's default proxy_read_timeout is 60 s) closes a WebSocket that carries nothing
// for that long, and the page reads the close as "Unable to connect". The monad already answers an application
// `{ type: 'ping' }` with `{ type: 'pong' }` (monad nrpHandler.ts), and that answer is traffic through the proxy.
// So, while the socket is open, the channel sends a ping every NRP_KEEPALIVE_MS. The pong changes nothing.
import type { MsgPing } from './Beatle.types';

/** Below the 60 s default read timeout of nginx, with room for a slow answer. */
export const NRP_KEEPALIVE_MS = 25_000;

/** WebSocket.OPEN, without needing a WebSocket global (tests, SSR). */
const OPEN = 1;

export type KeepAliveSocket = { readonly readyState: number; send(data: string): void };

export type KeepAliveTimers = {
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
  now: () => number;
};

const defaultTimers: KeepAliveTimers = {
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>),
  now: () => Date.now(),
};

/**
 * Starts pinging `socket` every `intervalMs` while it is open. Returns the stop function (idempotent). A tick that
 * finds the socket no longer open stops by itself, so a socket closed without the stop being called leaks nothing.
 */
export function startKeepAlive(
  socket: KeepAliveSocket,
  intervalMs: number = NRP_KEEPALIVE_MS,
  timers: KeepAliveTimers = defaultTimers,
): () => void {
  let id: unknown = null;
  const stop = () => {
    if (id === null) return;
    timers.clearInterval(id);
    id = null;
  };
  id = timers.setInterval(() => {
    if (socket.readyState !== OPEN) { stop(); return; }
    const msg: MsgPing = { type: 'ping', timestamp: timers.now() };
    try { socket.send(JSON.stringify(msg)); } catch { stop(); }
  }, intervalMs);
  return stop;
}

/** The keep-alive's own messages: they say nothing about the channel's state. */
export function isKeepAliveMessage(msg: { type?: unknown } | null | undefined): boolean {
  return msg?.type === 'ping' || msg?.type === 'pong';
}

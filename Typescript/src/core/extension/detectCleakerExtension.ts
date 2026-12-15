// Is the cleaker browser extension here? One question, framework-free, asked the way the extension answers it:
// chrome.runtime.sendMessage(<extension id>, { protocol: 'cleaker-ext/1', type: 'detect' }).
//
// Chrome only lets a page talk to an extension whose manifest lists the page's origin in externally_connectable
// (cleaker.me, neurons.me, localhost, 127.0.0.1 for the dev build). On any other page chrome.runtime is simply not there, and on
// a non-Chromium browser (Firefox, Safari) it never is: both read as "not detected", never as an error.
// The extension answers a listed page with presence only -- { installed, version, protocol } -- and nothing about the person;
// anything more is for sites the person cleaked (see the extension's Agent-Protocol §12).

export const CLEAKER_EXTENSION_PROTOCOL = 'cleaker-ext/1';
/** The dev build's id, pinned by the key in the extension's manifest. The published id replaces it where the page is configured. */
export const CLEAKER_EXTENSION_DEV_ID = 'kpekljmhlpcemeogdonopojgpkcmikfb';
/** Where "install" goes until the Chrome Web Store has a listing: how to load the unpacked extension. Chrome has no inline install. */
export const CLEAKER_EXTENSION_INSTALL_URL = 'https://github.com/neurons-me/Cleaker/tree/main/Extension';
export const CLEAKER_EXTENSION_TIMEOUT_MS = 1500;

export type CleakerExtensionOptions = {
  /** The extension's id. Default: the dev id. */
  extensionId?: string;
  /** Where the install action leads (a Chrome Web Store listing once published). */
  installUrl?: string;
  /** How long to wait for the answer before saying "not detected". */
  timeoutMs?: number;
};

export type CleakerExtensionDetection =
  | { installed: true; version: string; protocol: string }
  | { installed: false; reason: 'unsupported' | 'timeout' | 'no-answer' | 'invalid-answer' | 'error' };

/** The part of chrome.runtime this needs (so a test can hand in a fake). */
export type ChromeRuntimeLike = {
  sendMessage?: (extensionId: string, message: unknown, callback: (response?: unknown) => void) => void;
  lastError?: { message?: string } | null;
};

const ID = /^[a-p]{32}$/;
const defaultRuntime = (): ChromeRuntimeLike | null => {
  const c = (globalThis as { chrome?: { runtime?: ChromeRuntimeLike } }).chrome;
  return c?.runtime ?? null;
};

/** What the page may believe: an answer in exactly the extension's shape, else not installed. */
export function parseDetected(answer: unknown): CleakerExtensionDetection {
  const a = answer as Record<string, unknown> | null | undefined;
  if (!a || typeof a !== 'object') return { installed: false, reason: 'no-answer' };
  if (a.protocol !== CLEAKER_EXTENSION_PROTOCOL || a.type !== 'detected' || a.installed !== true || typeof a.version !== 'string' || !a.version) {
    return { installed: false, reason: 'invalid-answer' };
  }
  return { installed: true, version: a.version, protocol: a.protocol };
}

export function detectCleakerExtension(
  options: CleakerExtensionOptions & { runtime?: ChromeRuntimeLike | null } = {},
): Promise<CleakerExtensionDetection> {
  const id = options.extensionId ?? CLEAKER_EXTENSION_DEV_ID;
  const runtime = options.runtime === undefined ? defaultRuntime() : options.runtime;
  if (!runtime || typeof runtime.sendMessage !== 'function' || !ID.test(id)) return Promise.resolve({ installed: false, reason: 'unsupported' });
  const timeoutMs = options.timeoutMs ?? CLEAKER_EXTENSION_TIMEOUT_MS;
  return new Promise((resolve) => {
    let done = false;
    const finish = (d: CleakerExtensionDetection) => { if (done) return; done = true; clearTimeout(timer); resolve(d); };
    const timer = setTimeout(() => finish({ installed: false, reason: 'timeout' }), timeoutMs);
    try {
      runtime.sendMessage!(id, { protocol: CLEAKER_EXTENSION_PROTOCOL, type: 'detect' }, (response?: unknown) => {
        // "Could not establish connection" / "Extension not found": read lastError so Chrome does not log it as unchecked.
        if (runtime.lastError) { void runtime.lastError.message; finish({ installed: false, reason: 'no-answer' }); return; }
        finish(parseDetected(response));
      });
    } catch {
      finish({ installed: false, reason: 'error' });
    }
  });
}


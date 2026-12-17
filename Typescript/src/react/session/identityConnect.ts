// identityConnect.ts -- the bare landing's QR.me in NAMESPACE mode: the page never signs in, the person's identity agent
// does (its own origin, its own window). The GUI only says WHO is being connected (the namespace the card shows, e.g.
// suign.localhost) and WHEN (the click or Enter that started it); what that click runs is the caller's: connectMe()
// (src/agent/connectMe.ts) for "which .me is yours", or netget's claim / standing flow (gatewayConnect.js
// prepareClaim -> commitClaim -> askStanding). Each agent step opens a window, so each must start inside a user gesture:
// onConnect is called synchronously from that gesture, never after an await.
//
// Pure: no React state, no network. QRConnect.tsx draws it; tests/identityConnect.test.ts proves it.
import type * as React from 'react';

/** Who the card would connect now: the root it shows and the identity typed under it. Public names only. */
export type NamespaceIdentityContext = Readonly<{
  /** The namespace root the card shows (`localhost` on 127.0.0.1). */
  root: string;
  /** What the person typed as their identity (lowercased, the root stripped): `suign`. Empty when nothing is typed. */
  identity: string;
  /** `identity.root` (`suign.localhost`), or the root alone when no identity is typed. */
  namespace: string;
}>;

/**
 * Namespace mode for the QR.me landing (Namespace / Cleaker `identityConnect`). With it, the landing offers no Secret,
 * no Claim and no Recover form: the typed identity is handed to `onConnect`, which opens the agent.
 */
export type NamespaceIdentityConnect = {
  /** Runs synchronously inside the click / Enter that asked for it: open the identity agent's window here. */
  onConnect: (context: NamespaceIdentityContext) => void;
  /** The caller's flow is running (the agent's window is open, the gateway is answering): the action waits. */
  busy?: boolean;
  /** The action's accessible name (default "Connect with your .me"). */
  label?: string;
  /**
   * This page is the door of the root (`suign.localhost` on https://localhost): the person signs in HERE, on the card
   * (Username + Secret, the .me derived in the page, nothing stored), and every later step is signed by the page
   * (agent/pageSigner.ts), no window. Without it the card is in agent mode (no Secret, the agent's window).
   */
  signHere?: boolean;
  /** signHere: told when the card's session opens or closes; the caller builds its page signer from it. */
  onSignedIn?: (session: PageSession | null) => void;
};

/** What a caller needs from the card's signed-in session to sign as it (agent/pageSigner.ts). Never a seed or secret. */
export type PageSession = Readonly<{
  semanticNamespace: string;
  identityHash: string;
  transportOrigin: string;
  signPayload(message: string): Promise<string>;
}>;

/**
 * The signed standing beside the QR (gatewayConnect.js askStanding: `suign.localhost @ 127.0.0.1` and
 * `owner of this gateway`), the flow's progress, and its error in words (gatewayConnect.js explainClaimError). The GUI
 * only draws it; every word comes from the caller.
 */
export type NamespaceStanding = {
  /** The position line: `suign.localhost @ 127.0.0.1`. */
  line?: string | null;
  /** What that identity is here: `owner of this gateway · gateway:control:logs-read`. */
  text?: string | null;
  /** A step in progress: `Approve in the window that opened…`. */
  progress?: string | null;
  /** One sentence for what went wrong. Shown instead of the progress, as an alert. */
  error?: string | null;
  /**
   * The next step, when it needs its own click (each agent window must open inside one): `Sign the claim`,
   * `Check my standing`. Called synchronously from that click.
   */
  action?: { label: string; onClick: () => void; disabled?: boolean } | null;
  /** Anything else the caller's step needs under the QR (the install code netget printed). */
  children?: React.ReactNode;
};

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const clean = (value: unknown) => String(value == null ? '' : value).trim().toLowerCase();

/**
 * The context for what the card shows: `typed` is the .me field (`suign` or `suign.localhost`), `root` the namespace
 * root the card resolved. A typed name that already ends in the root is not doubled. Nothing is validated here beyond
 * that: whether `suign` may be claimed is the gateway's answer (gatewayConnect.js localClaimNamespace), said in its words.
 */
export function identityConnectContext(typed: unknown, root: unknown): NamespaceIdentityContext {
  const r = clean(root).replace(/^\.+|\.+$/g, '');
  let identity = clean(typed);
  if (r && identity === r) identity = '';
  else if (r && identity.endsWith('.' + r)) identity = identity.slice(0, -(r.length + 1));
  const namespace = identity ? (r ? identity + '.' + r : identity) : r;
  return Object.freeze({ root: r, identity, namespace });
}

/** Whether `identity` is one label (`suign`), the only shape a local claim takes. A hint for the action, not a rule. */
export function isIdentityLabel(identity: unknown): boolean {
  return LABEL.test(clean(identity));
}

/** Two contexts name the same identity (so a change callback fires once per real change). */
export function sameIdentityContext(a: NamespaceIdentityContext | null | undefined, b: NamespaceIdentityContext | null | undefined): boolean {
  return Boolean(a && b && a.root === b.root && a.identity === b.identity && a.namespace === b.namespace);
}

/**
 * What a gesture on the landing does in namespace mode. `gesture`: the QR itself, or the .me field's submit (Enter or
 * its arrow). Returns:
 *   'connect'  hand the context to onConnect, now (inside this gesture)
 *   'open'     open the .me field under the QR (nothing typed yet)
 *   'close'    fold the field away (a second press on the QR with nothing typed)
 *   'wait'     the caller's flow is running: nothing
 *   'ignore'   nothing to connect (an empty submit)
 */
export type IdentityGestureOutcome = 'connect' | 'open' | 'close' | 'wait' | 'ignore';
export function identityGesture(input: {
  gesture: 'qr' | 'submit';
  /** The .me field is open under the QR. */
  fieldOpen: boolean;
  /** The landing has a .me field at all (a session provider is above it). */
  hasField: boolean;
  context: NamespaceIdentityContext;
  busy?: boolean;
  /**
   * The service has said which namespace it serves (QRConnect namespaceReady). Until then the root is only the page's
   * address, a draft: nothing is connected under it (the field still opens and closes).
   */
  ready?: boolean;
}): IdentityGestureOutcome {
  if (input.busy) return 'wait';
  const typed = Boolean(input.context.identity);
  const ready = input.ready !== false && Boolean(input.context.root);
  if (input.gesture === 'submit') return typed && ready ? 'connect' : 'ignore';
  // The QR: with no field to type into, the QR itself connects (the agent answers which .me). With a field, the first
  // press always opens it, so the person sees who is about to be connected (a pre-filled name included); a press with
  // the field open connects the typed name, or folds the field away when nothing is typed.
  if (!input.hasField) return ready ? 'connect' : 'ignore';
  if (!input.fieldOpen) return 'open';
  if (!typed) return 'close';
  return ready ? 'connect' : 'ignore';
}

/** The standing as the card draws it: the alert wins over the progress; empty parts are left out; null draws nothing. */
export type StandingView = Readonly<{
  line: string | null;
  text: string | null;
  status: { kind: 'error' | 'progress'; message: string } | null;
  action: { label: string; onClick: () => void; disabled: boolean } | null;
  hasChildren: boolean;
}>;
export function standingView(standing: NamespaceStanding | null | undefined, busy = false): StandingView | null {
  if (!standing) return null;
  const str = (v: unknown) => { const s = String(v == null ? '' : v).trim(); return s || null; };
  const line = str(standing.line);
  const text = str(standing.text);
  const error = str(standing.error);
  const progress = str(standing.progress);
  const status = error ? { kind: 'error' as const, message: error } : progress ? { kind: 'progress' as const, message: progress } : null;
  const a = standing.action;
  const action = a && str(a.label) && typeof a.onClick === 'function'
    ? { label: str(a.label)!, onClick: a.onClick, disabled: Boolean(a.disabled) || busy }
    : null;
  const hasChildren = standing.children !== undefined && standing.children !== null && standing.children !== false;
  if (!line && !text && !status && !action && !hasChildren) return null;
  return Object.freeze({ line, text, status, action, hasChildren });
}

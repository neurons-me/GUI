// QRConnect — the ".me" identity card: QR + namespace label + username/secret sign-in fields + submit, "Claim" /
// "Recover Account" links, and, once authenticated, the same QR.me card as the corner panel. Mounted by Namespace.tsx
// as the document's Landing page (`DOCUMENT_PAGES.Landing`).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { useInsets } from '@/gui-internals/Hooks';
import Box from '@/gui/Atoms/Box/Box';
import Button from '@/gui/Atoms/Button/Button';
import Typography from '@/gui/Atoms/Typography/Typography';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import QRme, { SETTLE as DOOR } from '@/gui/All.This/me/QR/QR.me';
import ConnectFailure from './ConnectFailure';
import IdentityStanding from './IdentityStanding';
import { useQrMorph } from '@/gui/Layout/Position/qrMorph';
import { identityConnectContext, identityGesture, sameIdentityContext, type NamespaceIdentityConnect, type NamespaceIdentityContext, type NamespaceStanding } from '@/react/session/identityConnect';
import { connectTrace } from '@/react/session/connectTrace';
import { positionExpression as composePosition, cardNamespace, unresolvedPosition } from '@/react/positionExpression';
import { useQRConnect } from './useQRConnect';
import { isLoopbackOrigin } from '@/react/loopback';
import { buildCleakerNamespaceUrl } from '@/gui/All.This/Cleaker/namespaceExpression';
import { formatNrpEdit, parseNrpEdit } from '@/react/nrpEdit';
import { setActiveNamespaceRoot, splitTypedNamespace } from '@/gui/All.This/Cleaker/signedRequest';
import { useOptionalSeedSession } from '@/react/session/useSeedSession';
import type { SeedSession } from '@/core/session/createSeedSession';
import { useMeLauncherView } from '@/react/session/MeLauncher';
import { endpointForRoot } from '@/react/session/remoteRoot';
import { linkQrValue } from '@/react/linkQr';
import { hasIdentityVault } from '@/core/identity/localIdentityVault';
import IdentityTree from './IdentityTree';
import IdentityIconRow from './IdentityIconRow';
import { useFacebookConnect } from './Keys/useFacebookConnect';
import MeLoginStatus from './MeLoginStatus';
import CleakerQrMenu, { type CleakerQrMenuProps } from './Corner/CleakerQrMenu';
import { hideKeysInTree, isRootOwnerView } from './Keys/keyVisibility';
import Claim from '@/gui/All.This/Cleaker/Claim/Claim';
import { CARD_COLUMN, CARD_MARGIN, CARD_QR, CARD_QR_EXPANDED, CONTROL_HEIGHT, px } from '@/gui/Theme/harmony';
import LinkIdentity, { linkableIdentities } from '@/gui/All.This/Cleaker/Claim/LinkIdentity';
import RecoverAccount from '@/react/session/RecoverAccount';
import type { CleakerRootStatus } from '@/react/session/verifiedCleakerRoot';
import type { DoorLayers } from '@/react/session/doorLayers';
import {
  requireCleakerEndpoint,
  deriveNamespaceRootLabel,
  LANDING_ID,
  type DocumentPageProps,
} from '@/react/session/documentPages';

// Small by default (a badge, not something meant to be scanned from across a room); click grows it to a size worth
// holding a camera up to.
const QR_DIAMETER_DEFAULT = CARD_QR;
const QR_DIAMETER_EXPANDED = CARD_QR_EXPANDED;
// The visible QR square (its rounded frame), measured in Chromium: 128px at rest. Not the 190px box that also holds the perimeter text.
const QR_OUTER_DEFAULT = 128;
// The bare landing opens as ONE gesture: .me or the QR opens the Username and grows the QR about its centre, 128 -> 161px
// (the QR snaps to whole-pixel modules, so 160 is not reachable).
const QR_DIAMETER_DOOR = 174;
const NO_MOTION = { '@media (prefers-reduced-motion: reduce)': { transition: 'none' } };
// Claim / Recover and "use my identity" read as quiet links; the ::after widens the touch target without widening the look.
const quietLinkSx = (enabled: boolean) => ({
  position: 'relative', background: 'transparent', border: 0, color: 'text.secondary',
  cursor: enabled ? 'pointer' : 'not-allowed', opacity: enabled ? 1 : 0.5,
  fontSize: '0.8125rem', textDecoration: 'underline', px: 0.25, minHeight: '1.5rem', whiteSpace: 'nowrap',
  '&::after': { content: '""', position: 'absolute', inset: '-10px -8px' },
});
/**
 * Mount / unmount with a CSS exit. 'open' is what is wanted, 'shown' is the CSS target (collapsed until the first collapsed
 * style has been committed, so mounting animates in), and 'present' keeps the element mounted until its exit transition
 * has ended. Reversing mid-flight (open again while closing) just flips 'shown' back: CSS reverses from where it is.
 */
function useFold(open: boolean, property: string) {
  const [present, setPresent] = useState(open);
  const [shown, setShownState] = useState(open);
  const shownRef = useRef(open);
  const openRef = useRef(open);
  const ref = useRef<HTMLDivElement | null>(null);
  openRef.current = open;
  const setShown = (value: boolean) => { shownRef.current = value; setShownState(value); };
  useLayoutEffect(() => {
    if (open) { setPresent(true); return; }
    const wasShown = shownRef.current;
    setShown(false);
    if (!wasShown || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setPresent(false);
  }, [open]);
  useLayoutEffect(() => {
    if (!open || !present || shownRef.current || !ref.current) return;
    void ref.current.offsetWidth;
    setShown(true);
  }, [open, present, shown]);
  const onEnd = (event: React.TransitionEvent) => {
    if (event.target === event.currentTarget && event.propertyName === property && !openRef.current) setPresent(false);
  };
  return { present, shown, ref, onEnd };
}
/**
 * The sign-in card inside a panel, on one optical rule: the same 32px margin on every side (it is also the close/gear
 * column: 4px inset + 28px button), one column of 224px (about 1.6x the 140px QR), every control 40px tall.
 * The panel's gutter is 44px (2.75rem), so the card reaches 12px into it on each side.
 */
const COMPACT_CARD_W = px(CARD_COLUMN);
// The panel's gutter is 44px (2.75rem); the card reaches into it so its margin is CARD_MARGIN (paper border included).
const COMPACT_GUTTER_PULL = px(-(44 - (CARD_MARGIN - 1)));
const COMPACT_BOTTOM = '0px';
export const COMPACT_CONTROL_H = px(CONTROL_HEIGHT);

const LIVE_PROFILE_FIELDS = ['name', 'email', 'phone'] as const;
type LiveProfileField = (typeof LIVE_PROFILE_FIELDS)[number];

// Reads this identity's own profile live through the same <owner>.cleaker.<path> convention used to view someone
// else's namespace: another tab or device changing profile.name updates this on 'value:changed', no refresh. Read-only;
// renders nothing when the backend has no readOwnerPath (the plain 'monad' backend has no cleaker node).
export const LiveOwnProfile: React.FC<{ session: SeedSession; username: string }> = ({ session, username }) => {
  const [fields, setFields] = useState<Partial<Record<LiveProfileField, string>>>({});

  useEffect(() => {
    setFields({});
    if (!username || typeof session.readOwnerPath !== 'function') return undefined;
    let cancelled = false;

    LIVE_PROFILE_FIELDS.forEach((field) => {
      session.readOwnerPath!<string>(username, `profile.${field}`)
        .then((value) => {
          if (cancelled || value === undefined) return;
          const trimmed = String(value).trim();
          if (trimmed) setFields((prev) => ({ ...prev, [field]: trimmed }));
        })
        .catch(() => { /* Best-effort — this is a live convenience, not a required read. */ });
    });

    const keyPrefix = `${username}.cleaker.profile.`;
    const unsubscribe = session.onOwnerPathChange?.((key, value) => {
      if (!key.startsWith(keyPrefix)) return;
      const field = key.slice(keyPrefix.length) as LiveProfileField;
      if (!LIVE_PROFILE_FIELDS.includes(field)) return;
      setFields((prev) => ({ ...prev, [field]: String(value ?? '').trim() }));
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [session, username]);

  if (!fields.name && !fields.email && !fields.phone) return null;

  return (
    <Box
      data-gui-node-id={`${LANDING_ID}.profile`}
      sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25 }}
    >
      {fields.name && <Typography variant="body2" sx={{ fontWeight: 600 }}>{fields.name}</Typography>}
      {fields.email && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{fields.email}</Typography>}
      {fields.phone && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{fields.phone}</Typography>}
    </Box>
  );
};

// The signed-in card's tree (keys unfold in place; wallet/profile/contacts go through onNavigate). Exported for the
// corner/mark panel (CleakerIdentityMenu): the same card, so the same tree, not a row that only navigates.
export function LandingSignedInTree({
  nodeId,
  namespace,
  username,
  rootLabel,
  onNavigate,
}: {
  nodeId: string;
  namespace: string;
  username: string;
  rootLabel?: string;
  onNavigate: (to: string) => void;
}) {
  const facebook = useFacebookConnect(namespace);
  const showNamespaceKeys = isRootOwnerView(namespace, rootLabel, Boolean(rootLabel && hasIdentityVault(rootLabel)));
  return (
    <>
    <IdentityTree
      nodeId={nodeId}
      username={username || String(namespace).split('.')[0] || namespace}
      namespace={namespace}
      onNavigate={onNavigate}
      access="edit"
      hide={(rel) => hideKeysInTree(rel, showNamespaceKeys)}
      showNamespaceKeys={showNamespaceKeys}
      rootNamespace={rootLabel}
      facebookConnect={facebook.facebookConnect}
    />
    {facebook.pagesNotice ? (
      <Typography data-facebook-pages-notice="" variant="body2" sx={{ mt: 1.5, px: 0.5, color: 'text.secondary' }}>
        {facebook.pagesNotice}
      </Typography>
    ) : null}
    </>
  );
}

function RoutedLandingSignedInTree(props: Omit<React.ComponentProps<typeof LandingSignedInTree>, 'onNavigate'>) {
  const navigate = useNavigate();
  return <LandingSignedInTree {...props} onNavigate={(to) => navigate(to)} />;
}

// Signed in on the namespace's own page (shellDocked): the identity node itself, as the page under the bars. The QR is the
// top bar's brand (its menu holds the QR, Settings and Sign out) and Keys / Wallet / Profile / Contacts are the left
// bar's, so neither is drawn here: who you are, your live profile, and the keys tree the card used to unfold.
function LandingSignedInNode({
  nodeId,
  namespace,
  username,
  rootLabel,
  inRouter,
  profile,
  standing,
  centered = false,
}: {
  nodeId: string;
  namespace: string;
  username: string;
  rootLabel?: string;
  inRouter: boolean;
  /** Under the centred QR.me: one tight group (no page padding), the children as one joined strip. */
  centered?: boolean;
  profile?: React.ReactNode;
  /** identityConnect signHere: the caller's standing and next step (claim, standing), signed by the page. */
  standing?: React.ReactNode;
}) {
  const showNamespaceKeys = isRootOwnerView(namespace, rootLabel, Boolean(rootLabel && hasIdentityVault(rootLabel)));
  const facebook = useFacebookConnect(namespace);
  const tree = (onNavigate: (to: string) => void) => (
    <IdentityTree
      nodeId={nodeId}
      username={username || String(namespace).split('.')[0] || namespace}
      namespace={namespace}
      onNavigate={onNavigate}
      access="edit"
      hide={(rel) => hideKeysInTree(rel, showNamespaceKeys)}
      showNamespaceKeys={showNamespaceKeys}
      rootNamespace={rootLabel}
      facebookConnect={facebook.facebookConnect}
      initialOpen
      showEntries={false}
    />
  );
  return (
    <Box
      data-gui-node-id={`${nodeId}.node`}
      data-landing-node=""
      sx={{ ...(centered ? { px: 2, py: 0 } : { px: { xs: 3, sm: 6 }, py: { xs: 5, sm: 8 }, pt: { xs: 10, sm: 8 } }), width: '100%', maxWidth: 706, mx: 'auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: centered ? 0 : 1 }}
    >
      {/* The namespace is GUI.Address's root: no ".me" heading and no second title on the page. The node stays (hidden
          visually) for assistive tech and as the node's name. */}
      <Typography variant="h4" component="h1" data-gui-node-id={`${nodeId}.node.namespace`} sx={{ position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>
        {namespace}
      </Typography>
      {profile ? <Box sx={{ alignSelf: 'center', '& > *': { alignItems: 'center !important' } }}>{profile}</Box> : null}
      {standing ? <Box sx={{ alignSelf: 'center', width: '100%', maxWidth: 420 }}>{standing}</Box> : null}
      {/* GRO-42 (t180u): Keys, Wallet, Profile, Contacts are the identity root's CHILDREN: drawn here, in the focus
          centre, as the tree unfolding from the root, above the keys' "+". Each follows its route (Keys -> /keychain). */}
      <Box data-identity-children="" sx={{ mt: centered ? 1 : 2, display: 'flex', justifyContent: 'center' }}>
        {inRouter ? <RoutedChildren joined={centered} /> : <IdentityIconRow nodeId={nodeId} shellNodeIds joined={centered} onNavigate={() => {}} />}
      </Box>
      <Box sx={{ mt: centered ? 0.5 : 3, display: 'flex', justifyContent: 'center' }}>
        {inRouter ? <RoutedTree render={tree} /> : tree(() => {})}
      </Box>
      {facebook.pagesNotice ? (
        <Typography data-facebook-pages-notice="" variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>
          {facebook.pagesNotice}
        </Typography>
      ) : null}
    </Box>
  );
}

function RoutedChildren({ joined = false }: { joined?: boolean }) {
  const navigate = useNavigate();
  return <IdentityIconRow nodeId="" shellNodeIds joined={joined} onNavigate={(to) => navigate(to)} />;
}

function RoutedTree({ render }: { render: (onNavigate: (to: string) => void) => React.ReactNode }) {
  const navigate = useNavigate();
  return <>{render((to) => navigate(to))}</>;
}

function LandingSignedInCard({
  nodeId,
  qr,
  identityHash,
  namespace,
  username,
  onLogout,
  inRouter,
  fullPosition,
  statusText,
  qrMenu,
}: {
  nodeId: string;
  qr: React.ComponentProps<typeof MeLoginStatus>['qr'];
  identityHash?: string | null;
  namespace: string;
  username: string;
  onLogout?: () => void;
  inRouter: boolean;
  fullPosition: string;
  statusText?: string;
  qrMenu?: QRConnectProps['qrMenu'];
}) {
  const rootLabel = typeof qr.perimeterRootLabel === 'string' ? qr.perimeterRootLabel : undefined;
  const tree = namespace
    ? (inRouter
      ? <RoutedLandingSignedInTree nodeId={nodeId} namespace={namespace} username={username} rootLabel={rootLabel} />
      : <LandingSignedInTree nodeId={nodeId} namespace={namespace} username={username} rootLabel={rootLabel} onNavigate={() => {}} />)
    : undefined;
  return (
    <CleakerQrMenu
      placement="page"
      fullPosition={fullPosition || String(qr.perimeterLabel || username || '')}
      statusText={statusText}
      showNamespaceForm={false}
      corner={qrMenu?.corner ?? 'top-left'}
      onMoveTo={qrMenu?.onMoveTo ?? (() => {})}
      onMoveBrand={qrMenu?.onMoveBrand}
      otherCorner={qrMenu?.otherCorner}
      barModes={qrMenu?.barModes}
      onChooseBarMode={qrMenu?.onChooseBarMode}
      onSignOut={onLogout}
      layout={qrMenu?.layout ?? { search: true, address: typeof qr.perimeterLabel === 'string' ? qr.perimeterLabel : undefined }}
    >
      <MeLoginStatus
        nodeId={nodeId}
        authenticated
        qr={qr}
        identityHash={identityHash}
        onNavigate={() => {}}
        onLogout={onLogout}
        tree={tree}
      />
    </CleakerQrMenu>
  );
}

function AfterSignInNext({
  authenticated,
  mode,
  registrationComplete,
  recoveryComplete,
}: {
  authenticated: boolean;
  mode: 'signin' | 'register' | 'recover' | 'link';
  registrationComplete: boolean;
  recoveryComplete: boolean;
}) {
  const navigate = useNavigate();
  useEffect(() => {
    const registrationSettled = mode !== 'register' || registrationComplete;
    const recoverySettled = mode !== 'recover' || recoveryComplete;
    if (!authenticated || !registrationSettled || !recoverySettled) return;
    const next = new URLSearchParams(window.location.search).get('next');
    if (!next) return;
    try {
      const target = new URL(next, window.location.origin);
      if (target.origin !== window.location.origin) return;
      navigate(`${target.pathname}${target.search}${target.hash}`, { replace: true });
    } catch {
      // Malformed `next` -- stay put rather than navigating somewhere unintended.
    }
  }, [authenticated, mode, registrationComplete, recoveryComplete, navigate]);
  return null;
}

export type QRConnectProps = DocumentPageProps & {
  onBeatleNamespaceResolved?: (namespace: string) => void;
  /** Another host answered for the selected namespace: the shell shows it as selected (useQRConnect's onRemoteResolved). */
  onSelectedNamespaceAnswered?: (namespace: string) => void;
  /** The person typed or chose a namespace on the card: the shell names it immediately (not a confirmation). */
  onNamespaceSelected?: (namespace: string) => void;
  /** The person typed a semantic path into the card's address (`me://ns/path`): the shell moves to it, the URL does not. */
  onSemanticPathSelected?: (path: string) => void;
  sharedRootStatus?: CleakerRootStatus;
  /**
   * What the shared verified root confirmed (verifiedRoot.cleakerEndpoint / .answeredNamespace). The label abbreviates
   * `ns/ @ surface` to `ns/` only when this says the page's own origin answered for the namespace; without it nothing
   * is abbreviated.
   */
  sharedRootBinding?: { cleakerEndpoint: string; answeredNamespace: string | null; confirmedLabel?: string | null; lastAttemptFailed?: boolean };
  /** The page is a site over the namespace (Namespace's `site`): its path is the site's place, never the namespace's. */
  site?: boolean;
  /** The semantic path the label shows after the namespace ('/' = its root). Never a GUI route. */
  semanticPath?: string;
  /**
   * Where the namespace came from: `declared` (default) or only the page's `address`. An address-derived namespace is a
   * draft of the transport: until the service answers (or the person selects one) the card is "resolving" and offers
   * nothing that signs, proves or claims.
   */
  namespaceSource?: 'declared' | 'address';
  /**
   * What is behind this door, layer by layer, and whether nothing answers (`doorOff`): then the QR is grey, the
   * sign-in form is not offered (it could not work) and the layers panel takes its place.
   */
  doorLayers?: DoorLayers;
  doorOff?: boolean;
  /** The layers have not been read yet: neither the form nor the panel is shown until they are. */
  doorChecking?: boolean;
  /** Reads the door's layers now (the same reading that decides doorOff), for executing the QR's expression. */
  probeDoor?: () => Promise<DoorLayers>;
  /**
   * The bare signed-out landing of the namespace (Namespace.tsx): the page starts as ONE door, the QR.me alone.
   * Username, Secret, the hint and Claim / Recover Account are not shown until the QR is pushed; then they open below
   * it and the .me button is the ordinary submit. Where no credentials are asked (a saved key is used as is),
   * pushing the QR signs in directly. Other callers leave this out and show the form from the start.
   */
  startCollapsed?: boolean;
  /** Tight layout for the QR panel on a page that is not the namespace. */
  compact?: boolean;
  /**
   * Pin the QR to this status and do not open a second connection just to
   * colour it. Used when this card is the same mark already shown in the
   * bar (AppShell): one QR, one status.
   */
  qrStatus?: 'idle' | 'checking' | 'confirmed' | 'error' | 'off';
  /**
   * Chrome for the signed-in QR.me card (the same panel as the corner menu):
   * corner, bars, brand. Omit in stories; the card still renders with defaults.
   */
  qrMenu?: Pick<CleakerQrMenuProps, 'corner' | 'onMoveTo' | 'onMoveBrand' | 'otherCorner' | 'barModes' | 'onChooseBarMode' | 'layout'>;
  /**
   * The page's location used for the position label. Production omits it (window.location). A story may pass a
   * fixture so the Storybook iframe path is not drawn as the place.
   */
  pageLocation?: { protocol: string; host: string; hostname: string; origin: string; pathname?: string; search?: string; hash?: string; href?: string } | null;
  /**
   * Signed in on the namespace's OWN page (Namespace.tsx, no app brand): the shell has unfolded around the session -- the
   * QR is the top bar's brand and Keys / Wallet / Profile / Contacts are the left bar's -- so the page does not draw the
   * QR.me card again. It shows the identity node itself (who, the live profile, the keys tree).
   */
  shellDocked?: boolean;
  /** Signed in and docked, with nothing open: the landing's own QR.me is drawn in the middle, above the identity node. */
  centeredQr?: boolean;
  /** Centred, the QR.me alone (reduced) until it is pressed; open, its first level under it. */
  homeOpen?: boolean;
  /** Docked with nothing open: the home draws nothing (the small QR in its corner is all there is). */
  homeHidden?: boolean;
  /** The centred QR.me's own press (opens / folds its first level). */
  onCenteredQrPress?: () => void;
  /**
   * With `shellDocked`, the QR's address editor (the pencil) lives on the docked QR's menu, not on this page: the card
   * hands its editor (what it opens with, and what applying an edit does) to the shell, and null when it stops owning it.
   */
  onShellAddressEditor?: (editor: { value: string; onChange: (typed: string) => string | undefined } | null) => void;
  /**
   * Namespace mode (identityConnect.ts): the page never signs in. The QR opens the .me field, and the typed identity
   * (`suign` -> `suign.localhost`) is handed to `onConnect` inside that same click / Enter, where the caller opens its
   * identity agent (connectMe, or netget's claim and standing). No Secret, no Claim, no Recover on this card. Without
   * it, the card is unchanged.
   */
  identityConnect?: NamespaceIdentityConnect;
  /** The identity the card shows changed (typed in the .me field, or another root chosen): `{ root, identity, namespace }`. */
  onNamespaceChange?: (context: NamespaceIdentityContext) => void;
  /** The standing under the QR (namespace mode): the signed position line, what it is here, progress or the error, the next step. */
  standing?: NamespaceStanding | null;
};

const QRConnect: React.FC<QRConnectProps> = ({ sx, cleakerEndpoint, username: declaredUsername, onBeatleNamespaceResolved, onSelectedNamespaceAnswered, onNamespaceSelected, onSemanticPathSelected, sharedRootStatus = 'checking', sharedRootBinding, site = false, semanticPath = '/', namespaceSource = 'declared', doorLayers, doorOff = false, doorChecking = false, probeDoor, compact, startCollapsed = false, qrStatus, qrMenu, pageLocation, shellDocked = false, centeredQr = false, homeOpen = false, homeHidden = false, onCenteredQrPress, onShellAddressEditor, identityConnect, onNamespaceChange, standing, 'data-gui-node-id': nodeId = LANDING_ID, 'data-gui-component': nodeComponent = 'Landing' }) => {
  // No useRegisterGuiNode here: the page is declared by the GUI document
  // (GUI.window.layout.content.landing) -- declared is not the same as mounted.
  const view = useMeLauncherView();
  const username = view?.credentialsForm?.username.trim() || '';
  // A handle the `.me` above declared goes into the sign-in field once, when the form first exists. Not again: if the
  // person clears it, it stays cleared. Typing it makes the page name `ana.<root>` the same way typing it does.
  const declaredSeededRef = useRef(false);
  const setFormUsername = view?.credentialsForm?.setUsername;
  useEffect(() => {
    if (declaredSeededRef.current || !declaredUsername || !setFormUsername) return;
    declaredSeededRef.current = true;
    setFormUsername(declaredUsername);
  }, [declaredUsername, setFormUsername]);
  // This identity's own username (`username` above is the sign-in form's field, empty once authenticated), from the
  // session's confirmed semanticNamespace: its own answer is authoritative, a guess never is.
  const seedSessionCtx = useOptionalSeedSession();
  const activeSession = seedSessionCtx?.session ?? null;
  const ownUsername = String(activeSession?.semanticNamespace || '').split('.')[0] || '';
  // Sign in / Register / Recover / Link are separate, explicit forms; Claim itself calls registerWithCredentials().
  const [mode, setMode] = useState<'signin' | 'register' | 'recover' | 'link'>('signin');
  // A claim commits the session (`authenticated` flips true) before Claim runs its recovery-phrase backup and local vault
  // write: this keeps Claim mounted until it is done.
  const [registrationComplete, setRegistrationComplete] = useState(false);
  // Same for RecoverAccount's post-recovery "set a new local password" step.
  const [recoveryComplete, setRecoveryComplete] = useState(false);
  const resolvedEndpoint = requireCleakerEndpoint(cleakerEndpoint);
  // The person's explicit root, entered through the QR's edit affordance. It replaces the window.location-derived guess,
  // which can diverge from what a server resolves (claiming under "localhost" lands under the monad's real root, e.g.
  // "local.cleaker"). Session-only: after a reload the root is derived again from the page's address, and what persists
  // is the identity vault in localStorage (per full namespace), the theme, and a session the provider keeps.
  const [namespaceOverride, setNamespaceOverride] = useState<string | null>(null);
  // Choosing a namespace on the card selects a LINK: the session view follows it (the previous one's session stays open).
  // What the address said beyond the namespace is kept with the selection: the semantic path typed after it (until the
  // app declares another), the surface after ` @ `, a selector, and the transport any of them named.
  const [pathOverride, setPathOverride] = useState<string | null>(null);
  const [addressExtras, setAddressExtras] = useState<{ selector: string | null; surface: string | null; transport: string | null }>({ selector: null, surface: null, transport: null });
  useEffect(() => { setPathOverride(null); }, [semanticPath]);
  const shownSemanticPath = pathOverride ?? semanticPath;
  const addressContext = { localRoot: deriveNamespaceRootLabel(resolvedEndpoint), confirmedRoot: sharedRootBinding?.confirmedLabel ?? null };
  // The link's transport is the one the address named (a selector, a port, ` @ host`), else this page's own for a root
  // that is this page's, or that host's for another. A port written after the namespace (`a.test:9999`) stays there: it
  // is the door the person named, and the card says so when it disagrees with the link's transport.
  const linkOf = (read: Extract<ReturnType<typeof parseNrpEdit>, { ok: true }>) => {
    if (read.transportFrom !== 'port' || !read.transport) return { namespace: read.namespace, transport: read.transport, named: read.transportFrom === 'remote' ? null : read.transport };
    let port = '';
    try { port = new URL(read.transport).port; } catch { /* no port */ }
    return { namespace: port ? read.namespace + ':' + port : read.namespace, transport: null, named: null };
  };
  const applyLink = useCallback((namespace: string, transport: string | null) => {
    setNamespaceOverride(namespace);
    onNamespaceSelected?.(namespace);
    seedSessionCtx?.selectLink({ namespace, ...(transport ? { transport } : {}) });
  }, [seedSessionCtx, onNamespaceSelected]);
  // A root chosen by a control (the failure card's way forward): only the namespace changes, the path stays. Read through
  // the same parser, so only a clean namespace is ever selected.
  const selectNamespace = useCallback((root: string) => {
    const read = parseNrpEdit(root, addressContext);
    if (!read.ok) return;
    const link = linkOf(read);
    setAddressExtras({ selector: null, surface: null, transport: link.named });
    applyLink(link.namespace, link.transport);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyLink, resolvedEndpoint, sharedRootBinding?.confirmedLabel]);
  // The whole address typed on the QR (`me://namespace/path @ surface`): namespace, path and transport, all or nothing. A
  // refusal goes back to the editor, which stays open with the reason. `editContextRef` holds what the editor opened with
  // and the page's own surface (set below): an address given back unchanged applies nothing, and the page's own surface
  // is where the page IS, not a door asked for.
  const editContextRef = useRef({ editorAddress: '', pageSurface: '', identity: '', root: '' });
  const editAddress = useCallback((typed: string): string | undefined => {
    const ctx = editContextRef.current;
    let text = String(typed ?? '').replace(/\s*\n\s*/g, ' ').trim();
    if (text && text === ctx.editorAddress.trim()) return undefined;
    if (ctx.pageSurface && text.endsWith(' @ ' + ctx.pageSurface)) text = text.slice(0, text.length - (' @ ' + ctx.pageSurface).length).trim();
    // The handle in front of the namespace (jabellae.cleaker.me) is the person, not another namespace: kept as it was.
    if (ctx.identity && ctx.root && ctx.identity !== ctx.root) {
      const scheme = (text.match(/^(?:(?:me|nrp):\/\/)?\s*/i) || [''])[0];
      const rest = text.slice(scheme.length);
      if (rest.toLowerCase().startsWith(ctx.identity.toLowerCase()) && /^(?:$|[[/\s])/.test(rest.slice(ctx.identity.length))) {
        text = scheme + ctx.root + rest.slice(ctx.identity.length);
      }
    }
    const read = parseNrpEdit(text, addressContext);
    if (!read.ok) return read.error;
    const link = linkOf(read);
    setAddressExtras({ selector: read.selector, surface: read.surface, transport: link.named });
    setPathOverride(read.path);
    onSemanticPathSelected?.(read.path);
    applyLink(link.namespace, link.transport);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyLink, onSemanticPathSelected, resolvedEndpoint, sharedRootBinding?.confirmedLabel]);
  // The namespace this card acts on, in order: the one SELECTED (the link), the one the service at this origin ANSWERED
  // for, and only then the address, which counts only when declared (`namespaceSource`). `namespaceReady` is false while it
  // is just the address: the card resolves and never signs, proves or claims with a hostname it guessed.
  const addressGuess = deriveNamespaceRootLabel(resolvedEndpoint);
  const card = cardNamespace({
    selected: namespaceOverride,
    root: sharedRootBinding
      ? { status: sharedRootStatus, cleakerEndpoint: sharedRootBinding.cleakerEndpoint, answeredNamespace: sharedRootBinding.answeredNamespace, confirmedLabel: sharedRootBinding.confirmedLabel, lastAttemptFailed: sharedRootBinding.lastAttemptFailed }
      : null,
    address: addressGuess,
    source: namespaceSource,
  });
  const namespaceReady = card.ready;
  const namespaceRootLabel = card.namespace;


  // Real crypto capability of this page (crypto.subtle in a secure context): the client-side backstop for a missing https redirect.
  const secureContextOk = typeof window !== 'undefined'
    && window.isSecureContext === true
    && typeof window.crypto?.subtle === 'object'
    && window.crypto.subtle !== null;

  // The root the badge shows is the root that gets claimed: sign-in reads it at submit (getActiveNamespaceRoot), so it is synced on every change.
  useEffect(() => {
    // Not while the namespace is only the address: signing code reads this root, and a guess is not to be signed for.
    setActiveNamespaceRoot(namespaceReady ? namespaceRootLabel : null);
    return () => setActiveNamespaceRoot(null);
  }, [namespaceRootLabel, namespaceReady]);

  // The bubble is the QR itself (QRme takes a raw value).
  // A transport the address named explicitly (selector, port, ` @ host`) is the link's; otherwise the root decides.
  const namedTransport = addressExtras.transport;
  const linkEndpoint = namedTransport || endpointForRoot(namespaceRootLabel, {
    resolvedEndpoint,
    localRoot: deriveNamespaceRootLabel(resolvedEndpoint),
    confirmedRoot: sharedRootBinding?.confirmedLabel ?? null,
  });
  const qrValue = useMemo(() => {
    try {
      // The link's own endpoint (the corner badge asks the same function, so both codes name the same link) and its
      // namespace, so a door serving several does not hand them one code (react/linkQr.ts).
      return linkQrValue({ endpoint: linkEndpoint, namespace: namespaceRootLabel, handle: username || undefined });
    } catch {
      return linkEndpoint;
    }
  }, [linkEndpoint, namespaceRootLabel, username]);

  // the centred QR.me and the docked QR are one object: each appears out of the other (qrMorph.ts)
  const qrWrapRef = useRef<HTMLDivElement | null>(null);
  useQrMorph(qrWrapRef, shellDocked && centeredQr, '[data-gui-node-id$=".qr.code"]');

  if (!view) return null;

  const { authenticated, label, pending, error, onEnter, onLogout, credentialsForm, semanticNamespace } = view;

  // Reset on the actual falling edge (authenticated true -> false), not on every unauthenticated render: that would snap
  // `mode` back to 'signin' the instant register / recover was chosen.
  const wasAuthenticatedRef = useRef(false);
  useEffect(() => {
    if (wasAuthenticatedRef.current && !authenticated) {
      setMode('signin');
      setRegistrationComplete(false);
      setRecoveryComplete(false);
    }
    wasAuthenticatedRef.current = authenticated;
  }, [authenticated]);

  const inRouter = useInRouterContext();

  // The handle (semanticNamespace without its root suffix), for beatleExpression while semanticNamespace isn't ready yet.
  const authenticatedHandle = useMemo(() => {
    if (!semanticNamespace) return '';
    const suffix = `.${namespaceRootLabel}`;
    return semanticNamespace.endsWith(suffix) ? semanticNamespace.slice(0, -suffix.length) : semanticNamespace;
  }, [semanticNamespace, namespaceRootLabel]);

  // The expression this QR is positioned at (what the headless connect uses): the bare root pre-auth, the full identity
  // once claimed. Kept stable on purpose: it keys the connect effect, so following every keystroke would reconnect on each character.
  const beatleExpression = authenticated
    ? (semanticNamespace || `${authenticatedHandle || '…'}.${namespaceRootLabel}`)
    : namespaceRootLabel;
  // The label: the namespace, its semantic path and — unless the page's own origin was checked to answer for it — the surface
  // the page is on (`cleaker.me @ localhost`, or just `cleaker.me` when they coincide). Only the text is abbreviated
  // (react/positionExpression.ts); the parts stay separate. Pre-auth it follows the username typed, for display only.
  // No .me has answered: the address alone, as the top bar shows it (unresolvedPosition), not a placeholder.
  const labelBase = !namespaceReady
    ? (sharedRootStatus === 'error' ? unresolvedPosition(pageLocation !== undefined ? pageLocation : (typeof window !== 'undefined' ? window.location : null)) : 'resolviendo…')
    : authenticated
    ? beatleExpression
    : (username ? `${username}.${namespaceRootLabel}` : namespaceRootLabel);
  const labelCut = String(labelBase || '').search(/[/?#]/);
  const positionComposed = composePosition({
    namespace: labelCut < 0 ? String(labelBase || '') : String(labelBase).slice(0, labelCut),
    path: labelCut < 0 ? shownSemanticPath : String(labelBase).slice(labelCut),
    // the page's exact place: path, query and fragment are part of the surface
    page: pageLocation !== undefined ? pageLocation : (typeof window !== 'undefined' ? window.location : null),
    site,
    root: sharedRootBinding
      ? {
          status: sharedRootStatus,
          cleakerEndpoint: sharedRootBinding.cleakerEndpoint,
          answeredNamespace: sharedRootBinding.answeredNamespace,
          confirmedLabel: sharedRootBinding.confirmedLabel,
          lastAttemptFailed: sharedRootBinding.lastAttemptFailed,
        }
      : null,
  });
  const perimeterLabel = namespaceReady ? positionComposed.compact : labelBase;
  // What to copy or execute is the full form (scheme included), never the drawn one.
  const positionExpressionFull = namespaceReady ? positionComposed.full : '';
  // What the QR's editor opens with: the whole expression, as it would be typed (handle, namespace, path and the surface the
  // address chose, else the page's own place).
  const editIdentity = namespaceReady ? (labelCut < 0 ? String(labelBase || '') : String(labelBase).slice(0, labelCut)).trim() : '';
  const pageSurface = (() => { const at = positionExpressionFull.indexOf(' @ '); return at < 0 ? '' : positionExpressionFull.slice(at + 3).trim(); })();
  const editableAddress = addressExtras.surface || addressExtras.selector || !positionExpressionFull
    ? formatNrpEdit({ namespace: editIdentity || namespaceRootLabel, path: shownSemanticPath, selector: addressExtras.selector, surface: addressExtras.surface })
    : 'me://' + positionExpressionFull;
  editContextRef.current = { editorAddress: editableAddress, pageSurface, identity: editIdentity, root: namespaceRootLabel };
  // The handle drawn around your own QR links to that identity's surface (only once there is a handle; pre-auth it is the bare root).
  const perimeterHandleHref = authenticated && authenticatedHandle
    ? buildCleakerNamespaceUrl(resolvedEndpoint, authenticatedHandle)
    : undefined;

  // The process of connecting (what the QR shows, what clicking it does, what is offered when it cannot be reached) is
  // useQRConnect's; this card draws the QR and the way forward, and keeps the form. It is not rendered while
  // registering or recovering, so nothing connects then. Only while that form is what is showing: `mode` stays 'register'
  // after the registration completes (it is reset on sign-out), and a signed-in link must still show its QR.
  const qrActive = !((mode === 'register' && !registrationComplete) || (mode === 'recover' && !recoveryComplete));
  const conn = useQRConnect({
    expression: namespaceRootLabel,
    onExpressionChange: selectNamespace,
    localRoot: deriveNamespaceRootLabel(resolvedEndpoint),
    door: { off: doorOff, checking: doorChecking, layers: doorLayers, probe: probeDoor },
    sharedRootStatus,
    onLocalResolved: onBeatleNamespaceResolved,
    onRemoteResolved: onSelectedNamespaceAnswered,
    channelExpression: beatleExpression,
    channelEnabled: !qrStatus && qrActive && secureContextOk,
    // Once a session is open the namespace is whatever it claimed/opened: no way around to offer.
    failureEnabled: !qrStatus && !authenticated,
    loopbackDoor: typeof window !== 'undefined' && isLoopbackOrigin(window.location.origin) && isLoopbackOrigin(resolvedEndpoint),
  });
  const remoteRoot = conn.remoteRoot;
  const shownStatus = qrStatus ?? conn.status;
  const shownStatusLabel = qrStatus === 'confirmed' ? 'Connected'
    : qrStatus === 'error' ? 'Could not connect'
    : qrStatus === 'off' ? 'No .me here'
    : qrStatus === 'checking' ? 'Checking…'
    : qrStatus === 'idle' ? ''
    : conn.statusLabel;

  // The username takes focus when the form is shown: a stable ref callback (mount only) focusing on the next frame, since
  // `autoFocus` focuses mid-commit and crashed under Storybook's act().
  const focusWhenShown = useCallback((element: HTMLInputElement | null) => {
    if (element) requestAnimationFrame(() => element.focus({ preventScroll: true }));
  }, []);

  const insets = useInsets();
  const topInset = Math.max(0, Number(insets?.top ?? 0)) + Math.max(0, Number(insets?.nav ?? 0));

  // The bare landing's door. 'stage' is the only state: 0 closed (the QR alone), 1 Username with Claim / Recover,
  // 2 Secret and the rest unfolded. Every width, fade and fold below is a CSS transition toward that one value (see
  // useFold), so opening and closing are the same motion either way, and a click in mid-flight simply reverses it.
  // Stage 2 stays open through an error, a mode switch and a return from Claim / Recover; signing out closes the door.
  // The form is docked under the QR, out of the column's flow, so the QR is all the column centres: it grows and shrinks
  // about its own centre and nothing has to be measured or pinned.
  const [stage, setStage] = useState<0 | 1 | 2>(startCollapsed ? 0 : 2);
  const usernameOnly = startCollapsed && stage === 1;
  const field = useFold(stage > 0, 'width');
  const options = useFold(stage === 2, 'grid-template-rows');
  const focusField = (label: string) => requestAnimationFrame(() => {
    document.querySelector<HTMLInputElement>('input[aria-label="' + label + '"]')?.focus({ preventScroll: true });
  });
  const openDoor = () => { setStage(1); focusField('Username'); };
  // Stage 1 -> 2: only with a username typed. Secret takes the focus.
  const advanceToSecret = () => {
    // Namespace mode has no Secret: the typed identity goes to the agent (connectGesture, below).
    if (connectGesture('submit')) return;
    if (!credentialsForm?.username.trim()) return;
    setStage(2);
    focusField('Secret');
  };
  // Escape: stage 1 closes the door; stage 2 goes back to the Username alone.
  const onDoorKeyDown = (event: React.KeyboardEvent) => {
    if (!startCollapsed || event.key !== 'Escape') return;
    if (stage === 1) { event.preventDefault(); setStage(0); }
    else if (stage === 2 && mode === 'signin') { event.preventDefault(); setStage(1); focusField('Username'); }
  };
  // Door open: a press on the empty background (outside the QR, the form and any control such as Settings) closes it.
  // Presses inside the form never do.
  useEffect(() => {
    if (!startCollapsed || stage === 0) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('[data-gui-node-id="' + nodeId + '.qr"]')) return;
      if (target.closest('form, button, a, input, textarea, select, label, [role="button"], [role="dialog"], [role="menu"], [role="alert"]')) return;
      setStage(0);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [startCollapsed, stage]);
  // The landing's one gesture: the QR is grown exactly while the door is open. Anywhere else the QR keeps its own zoom.
  const doorDrivesQr = startCollapsed && !!credentialsForm && !conn.executes;
  const qrGrown = doorDrivesQr ? stage > 0 : conn.expanded;
  const wasSignedInRef = useRef(false);
  useEffect(() => {
    if (wasSignedInRef.current && !authenticated && startCollapsed) setStage(0);
    wasSignedInRef.current = authenticated;
  }, [authenticated, startCollapsed]);
  // Namespace mode: who the card would connect now, and the caller told of every real change (a ref, so a new callback
  // each render does not fire it again).
  // signHere (the page is the door of this root): the card keeps its own Secret sign-in, and the caller's standing shows
  // once signed in. Agent mode otherwise: no Secret, the typed identity goes to the agent's window.
  const signHere = Boolean(identityConnect?.signHere);
  const connectMode = Boolean(identityConnect) && !authenticated && !signHere;
  const showStanding = connectMode || (signHere && authenticated);
  // signHere: the caller signs as the card's session (agent/pageSigner.ts). It gets what signing needs, never a seed.
  const onSignedInRef = useRef(identityConnect?.onSignedIn);
  onSignedInRef.current = identityConnect?.onSignedIn;
  const sessionCtx = seedSessionCtx;
  useEffect(() => {
    if (!signHere) return;
    const s = sessionCtx?.session;
    const ok = Boolean(sessionCtx?.authenticated && s && s.signPayload && sessionCtx.semanticNamespace && sessionCtx.identityHash);
    onSignedInRef.current?.(ok ? Object.freeze({
      semanticNamespace: String(sessionCtx!.semanticNamespace),
      identityHash: String(sessionCtx!.identityHash),
      transportOrigin: String(sessionCtx!.transportOrigin || ''),
      signPayload: (m: string) => s!.signPayload!(m),
    }) : null);
  }, [signHere, sessionCtx?.authenticated, sessionCtx?.session, sessionCtx?.semanticNamespace, sessionCtx?.identityHash, sessionCtx?.transportOrigin]);
  const identityContext = useMemo(() => identityConnectContext(credentialsForm?.username ?? '', namespaceRootLabel), [credentialsForm?.username, namespaceRootLabel]);
  const onNamespaceChangeRef = useRef(onNamespaceChange);
  onNamespaceChangeRef.current = onNamespaceChange;
  const lastContextRef = useRef<NamespaceIdentityContext | null>(null);
  useEffect(() => {
    // Only a root the service answered for: the page's address alone is a draft, not a namespace (namespaceSource).
    if (!namespaceReady || !namespaceRootLabel || sameIdentityContext(lastContextRef.current, identityContext)) return;
    lastContextRef.current = identityContext;
    onNamespaceChangeRef.current?.(identityContext);
  }, [identityContext, namespaceRootLabel, namespaceReady]);
  // Synchronous on purpose: the caller opens the agent's window inside this gesture (popup blockers).
  const connectGesture = (gesture: 'qr' | 'submit'): boolean => {
    if (!connectMode || !identityConnect) return false;
    const outcome = identityGesture({ gesture, fieldOpen: stage > 0, hasField: Boolean(credentialsForm), context: identityContext, busy: identityConnect.busy, ready: namespaceReady });
    if (outcome === 'connect') identityConnect.onConnect(identityContext);
    else if (outcome === 'open') openDoor();
    else if (outcome === 'close') setStage(0);
    return true;
  };
  // Pushing the QR is the door: it opens Username (and grows the QR), a second push closes both. With no credentials to ask
  // (a saved key is used as is) the push on the closed door signs in. In namespace mode the gesture is connectGesture's.
  const onQrActivate = () => {
    if (connectGesture('qr')) return;
    if (doorDrivesQr) { if (stage === 0) openDoor(); else setStage(0); return; }
    if (startCollapsed && !credentialsForm && !conn.executes) { void handleEnter(); return; }
    conn.activate();
  };
  const submitDisabled = pending || !secureContextOk || (!!credentialsForm && (!credentialsForm.username.trim() || !credentialsForm.password));
  const handleEnter = async () => {
    // A namespace that is still only the address is not signed in to.
    if (!namespaceReady) return;
    if (credentialsForm && (!credentialsForm.username.trim() || !credentialsForm.password)) return;
    // A root that is another host is signed in AT that host: the session's own default is this page's gateway.
    // The root is this link's own, said explicitly: not read back from the page-wide active root, which another mounted
    // link may have written last.
    await onEnter({ ...(namedTransport ? { transportOrigin: namedTransport } : remoteRoot ? { transportOrigin: `https://${remoteRoot}` } : {}), namespace: namespaceRootLabel });
  };


  // The .me submit of the unfolded form; Username and Claim / Recover fade on one timing.
  const meButtonSx = {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, alignSelf: 'center',
    p: 0.75, minHeight: COMPACT_CONTROL_H, boxSizing: 'border-box',
    border: '1px solid', borderColor: 'primary.main', borderRadius: 1, background: 'transparent', color: 'primary.main',
    cursor: pending ? 'wait' : 'pointer', fontWeight: 600,
    '&:hover': { bgcolor: 'action.hover' },
    // Not sendable yet: it looks it (no hover, faded), so a press that does nothing is not a surprise.
    '&:disabled': { opacity: pending ? 0.7 : 0.4, cursor: pending ? 'wait' : 'not-allowed', bgcolor: 'transparent' },
  };
  const fade = field.shown ? 'opacity 176ms linear 144ms' : 'opacity 120ms ease-out';

  const signedInCard = Boolean(
    authenticated
    && (mode !== 'register' || registrationComplete)
    && (mode !== 'recover' || recoveryComplete),
  );

  // Signed in on the namespace's own page: the shell holds the QR, so its pencil goes to the shell too.
  const dockedSignedIn = shellDocked && signedInCard;
  const centeredPress = dockedSignedIn && centeredQr && Boolean(onCenteredQrPress);
  // Handed up through a ref so the shell gets ONE stable function: editAddress changes identity with every render (its
  // applyLink does), and re-handing it would re-render the shell forever (starving the router's navigations).
  const editAddressRef = useRef(editAddress);
  editAddressRef.current = editAddress;
  const shellEditAddress = useCallback((typed: string) => editAddressRef.current(typed), []);
  useEffect(() => {
    if (!onShellAddressEditor || !dockedSignedIn) return undefined;
    onShellAddressEditor({ value: editableAddress, onChange: shellEditAddress });
    return () => onShellAddressEditor(null);
  }, [dockedSignedIn, editableAddress, shellEditAddress, onShellAddressEditor]);

  const afterSignInNext = inRouter ? (
    <AfterSignInNext
      authenticated={authenticated}
      mode={mode}
      registrationComplete={registrationComplete}
      recoveryComplete={recoveryComplete}
    />
  ) : null;

  return (
    <>
    {afterSignInNext}
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      sx={{
        // Fill the space Content.tsx left after the TopBar (not `100vh`, which would centre against the raw viewport and sit low).
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        // Breathing room between the QR, the heading and the inputs, between the earlier 4 (too much) and 1.5 (too little).
        gap: 2.5,
        px: 3,
        py: signedInCard ? 3 : 6,
        // The top bar holds nothing but the search icon, so the eye takes the whole window as the page: the room Content
        // reserved for that bar is given back below, which puts the middle of this group on the middle of the window
        // instead of half a bar lower.
        pb: (theme: any) => `calc(${theme.spacing(6)} + ${topInset}px)`,
        boxSizing: 'border-box',
        // In a panel: the card's own measure (the QR card's width), tight like the signed-in card, not a page.
        ...(compact ? { flex: 'none', width: COMPACT_CARD_W, minWidth: COMPACT_CARD_W, maxWidth: COMPACT_CARD_W, mx: COMPACT_GUTTER_PULL, alignSelf: 'center', gap: 1.25, px: 0, py: 0.5, pb: COMPACT_BOTTOM, justifyContent: 'flex-start' } : null),
        ...(startCollapsed ? { position: 'relative' } : null),
        // The identity node as a page under the bars: from the top, not a card in the middle of the window.
        ...(dockedSignedIn ? { justifyContent: 'flex-start', alignItems: 'stretch', p: 0, pb: 0 } : null),
        // under the centred QR.me: the status, the strip and + hang close under it (one group)
        ...(dockedSignedIn && centeredQr ? { gap: 0.5 } : null),
        ...sx,
      }}
    >
      {/* The QR is the one control for "where am I connected": clicking it runs its expression (useQRConnect). Not in
          register / recover mode: Claim draws its own QR previewing the typed username, RecoverAccount has no identity yet. */}
      {qrActive && (!signedInCard || (dockedSignedIn && centeredQr)) && (
        <Box
          role="button"
          tabIndex={0}
          ref={qrWrapRef}
          data-gui-node-id={`${nodeId}.qr`}
          title={positionExpressionFull}
          data-position-expression={positionExpressionFull}
          aria-label={centeredPress ? (homeOpen ? 'Fold .me' : 'Open .me') : conn.executes ? `Connect to ${namespaceRootLabel}` : qrGrown ? 'Shrink .me QR' : 'Expand .me QR to scan'}
          aria-expanded={centeredPress ? homeOpen : undefined}
          onClick={centeredPress ? onCenteredQrPress : onQrActivate}
          onKeyDown={(event: React.KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              if (centeredPress) onCenteredQrPress?.(); else onQrActivate();
            }
          }}
          // A mouse click must not leave a rectangular focus box around the bubble and its label (it read as
          // something outside the QR); keyboard focus keeps a visible ring.
          sx={{ ...(startCollapsed ? { anchorName: '--landing-qr' } : null), ...(dockedSignedIn && centeredQr ? { alignSelf: 'center', mb: 0 } : null), cursor: 'pointer', display: 'inline-flex', '&:focus': { outline: 'none' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 4, borderRadius: 1.5 } }}
        >
          <QRme
            value={qrValue}
            username={username || undefined}
            diameter={qrGrown ? (doorDrivesQr ? QR_DIAMETER_DOOR : QR_DIAMETER_EXPANDED) : QR_DIAMETER_DEFAULT}
            // In a card the QR is drawn at exactly CARD_QR (the same size as the signed-in card); on the page it may grow
            // so every module stays scannable.
            fitDiameter={Boolean(compact) && !qrGrown}
            lockSize={Boolean(compact) && !qrGrown}
            animateResize
            tuckPath={startCollapsed && !qrGrown}
            hoverFlip={false}
            clickFlip={false}
            cursor="pointer"
            status={shownStatus}
            statusLabel={shownStatusLabel}
            perimeterLabel={dockedSignedIn && centeredQr && positionExpressionFull ? positionExpressionFull.replace(/@\s*"?[a-z][a-z0-9+.-]*:\/\/([^"]+)"?/i, '@ $1') : perimeterLabel}
            perimeterRootLabel={namespaceRootLabel}
            perimeterHandleHref={perimeterHandleHref}
            // In a panel (compact) the namespace is chosen in the panel's settings: no pencil on the QR. On the namespace's
            // own page the pencil stays: it is how the card selects another link, even with a session open.
            editableRoot={!compact}
            editableRootValue={editableAddress}
            onEditableRootChange={editAddress}
            data-gui-node-id={`${nodeId}.qr.code`}
          />
        </Box>
      )}

      {qrActive && conn.failureShown && (
        // One sentence and three ways forward. The layers, the trace and the way to start the environment are behind "Diagnosis".
        <ConnectFailure
          expression={namespaceRootLabel}
          layers={conn.layers}
          trace={connectTrace.entries().filter((entry) => entry.expression === namespaceRootLabel)}
          location={typeof window !== 'undefined' ? window.location.origin : undefined}
          onConnectPublic={() => conn.changeExpression('cleaker.me')}
          onDismiss={conn.dismissFailure}
          data-gui-node-id={`${nodeId}.connect-failure`}
        />
      )}

      {/* Only the QR while the door is being read, the failure card is up (ConnectFailure, right under the QR), or the QR is
          grey / still connecting to another host: it is the way in, and clicking it runs its expression. */}
      {(doorChecking && !remoteRoot) || (qrActive && conn.failureShown) || (remoteRoot ? shownStatus !== 'confirmed' : doorOff) ? null : authenticated
      && (mode !== 'register' || registrationComplete)
      && (mode !== 'recover' || recoveryComplete) ? (
        dockedSignedIn ? (homeHidden || (centeredQr && !homeOpen) ? null :
          <LandingSignedInNode
            nodeId={nodeId}
            namespace={semanticNamespace || (authenticatedHandle ? `${authenticatedHandle}.${namespaceRootLabel}` : '')}
            username={authenticatedHandle || ownUsername || ''}
            rootLabel={namespaceRootLabel}
            inRouter={inRouter}
            profile={activeSession && ownUsername ? <LiveOwnProfile session={activeSession} username={ownUsername} /> : null}
            standing={showStanding ? <IdentityStanding standing={standing} busy={Boolean(identityConnect?.busy)} nodeId={`${nodeId}.standing`} hideLine={centeredQr} onlyNextStep /> : null}
            centered={centeredQr}
          />
        ) : (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <LandingSignedInCard
            nodeId={nodeId}
            qr={{
              value: qrValue,
              username: authenticatedHandle || ownUsername || undefined,
              status: shownStatus,
              statusLabel: shownStatusLabel,
              perimeterLabel,
              perimeterRootLabel: namespaceRootLabel,
              perimeterHandleHref,
              editableRoot: !compact,
              editableRootValue: editableAddress,
              onEditableRootChange: editAddress,
            }}
            identityHash={label}
            namespace={semanticNamespace || (authenticatedHandle ? `${authenticatedHandle}.${namespaceRootLabel}` : '')}
            username={authenticatedHandle || ownUsername || ''}
            onLogout={onLogout}
            inRouter={inRouter}
            fullPosition={positionExpressionFull}
            statusText={typeof shownStatusLabel === 'string' ? shownStatusLabel : undefined}
            qrMenu={qrMenu}
          />
          {activeSession && ownUsername && (
            <LiveOwnProfile session={activeSession} username={ownUsername} />
          )}
          {/* signHere: signed in on this page; the caller's standing and next step (claim, standing), signed by the page. */}
          {showStanding && <IdentityStanding standing={standing} busy={Boolean(identityConnect?.busy)} nodeId={`${nodeId}.standing`} />}
        </Box>
        )
      ) : namespaceReady && mode === 'register' ? (
        // Register and Recover bring their own heading and copy.
        <Claim
          compact={compact}
          qrBorder={{ label: perimeterLabel, status: shownStatus, statusLabel: shownStatusLabel }}
          namespace={namespaceRootLabel}
          onSwitchToSignIn={() => setMode('signin')}
          onRegistered={() => setRegistrationComplete(true)}
        />
      ) : namespaceReady && mode === 'link' ? (
        // Its own form, not part of Register: it creates nothing, it presents an identity that is already open in
        // another link of this context and asks for the claim here.
        <LinkIdentity
          namespace={namespaceRootLabel}
          onSwitchToSignIn={() => setMode('signin')}
        />
      ) : namespaceReady && mode === 'recover' ? (
        <RecoverAccount
          namespace={namespaceRootLabel}
          onSwitchToSignIn={() => setMode('signin')}
          onRecovered={() => setRecoveryComplete(true)}
        />
      ) : (
        <>
          {(!namespaceReady || !secureContextOk) && (
          <Box sx={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
            {!namespaceReady && (
              <Typography variant="body2" data-gui-node-id={`${nodeId}.resolving`} sx={{ color: 'text.secondary', fontSize: '0.8125rem' }}>
                {sharedRootStatus === 'error'
                  ? 'This service did not say which namespace it serves. Nothing is signed or claimed until it does.'
                  : 'Resolving which namespace this service serves…'}
              </Typography>
            )}
            {!secureContextOk && (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, mt: 0.5 }}>
                <Typography variant="body2" sx={{ color: 'warning.main', textAlign: 'center', fontSize: '0.8125rem' }}>
                  Signing in requires a secure connection.
                </Typography>
                <Button
                  variant="outlined"
                  color="warning"
                  size="small"
                  onClick={() => {
                    if (typeof window === 'undefined') return;
                    // The configured endpoint's origin is where https for this root is (a dev proxy or non-standard port may differ
                    // from this page's own); keep path / search / hash so the button lands back where you were.
                    try {
                      const httpsOrigin = new URL(resolvedEndpoint).origin;
                      window.location.href = `${httpsOrigin}${window.location.pathname}${window.location.search}${window.location.hash}`;
                    } catch {
                      window.location.href = window.location.href.replace(/^http:/, 'https:');
                    }
                  }}
                  data-gui-node-id={`${nodeId}.https`}
                >
                  Open HTTPS
                </Button>
              </Box>
            )}
          </Box>
          )}

        {/* One form: Enter sends from any field once it can be sent (the submit button below is its submit). */}
        <Box
          component="form"
          noValidate
          onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (connectGesture('submit')) return; if (usernameOnly) { advanceToSecret(); return; } if (!submitDisabled) void handleEnter(); }}
          onKeyDown={onDoorKeyDown}
          sx={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', ...(startCollapsed && mode === 'signin' && qrActive && !signedInCard ? {
            // Docked under the QR and out of the column's flow, so the column centres the QR alone and the form growing or
            // folding below never moves it. Without anchor positioning the form simply stays in the flow under the QR.
            '@supports (top: anchor(bottom))': { position: 'absolute', positionAnchor: '--landing-qr', top: 'anchor(bottom)', left: 0, right: 0, mx: 'auto' },
          } : null) }}
        >
          {/* Open: the Username grows out from under the QR, widening and fading in; closing is the same transition back. */}
          {field.present && (
            <Box
              ref={field.ref}
              onTransitionEnd={field.onEnd}
              sx={{
                position: 'relative', display: 'flex', flexDirection: 'column',
                width: field.shown ? (compact ? '100%' : '66%') : px(QR_OUTER_DEFAULT),
                ...(startCollapsed ? { opacity: field.shown ? 1 : 0, transition: 'width ' + DOOR + ', opacity ' + DOOR, ...NO_MOTION } : null),
              }}
            >
              {credentialsForm && (
                <TextField
                  label={startCollapsed ? '.me' : 'Username'}
                  sx={startCollapsed ? {
                    // The field's text, placeholder and top-border .me fade in during the second half of the widening and out at once.
                    '& .MuiInputBase-input, & .MuiInputLabel-root, & .MuiInputAdornment-root': { opacity: field.shown ? 1 : 0, transition: fade, ...NO_MOTION },
                    // The notch in the top border closes while the .me label is hidden, so the box reads as one clean pill.
                    '& .MuiOutlinedInput-notchedOutline legend': { maxWidth: field.shown ? '100%' : '0.01px', transition: field.shown ? 'max-width 176ms linear 144ms' : 'max-width 120ms ease-out', ...NO_MOTION },
                  } : undefined}
                  InputLabelProps={startCollapsed ? { shrink: true } : undefined}
                  placeholder={startCollapsed ? 'Type a username...' : undefined}
                  inputProps={{ 'aria-label': 'Username' }}
                  data-gui-node-id={`${nodeId}.username`}
                  value={credentialsForm.username}
                  onChange={(e) => credentialsForm.setUsername(e.target.value)}
                  disabled={pending || !secureContextOk}
                  inputRef={focusWhenShown}
                  size={compact ? 'small' : undefined}
                  fullWidth
                  InputProps={usernameOnly && credentialsForm.username.trim() ? {
                    endAdornment: (
                      <InputAdornment position="end">
                        <Box
                          component="button"
                          type="button"
                          aria-label={connectMode ? (identityConnect?.label || 'Connect with your .me') : 'Continue to Secret'}
                          title={connectMode ? `${identityConnect?.label || 'Connect with your .me'} (Enter)` : 'Continue (Enter)'}
                          aria-busy={connectMode && identityConnect?.busy ? true : undefined}
                          data-gui-node-id={`${nodeId}.username.next`}
                          onClick={advanceToSecret}
                          sx={{
                            position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            width: 28, height: 28, p: 0, border: 0, borderRadius: '50%', background: 'transparent',
                            color: 'primary.main', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' },
                            '&::after': { content: '""', position: 'absolute', inset: -8 },
                          }}
                        >
                          <ArrowForwardIcon sx={{ fontSize: 18 }} />
                        </Box>
                      </InputAdornment>
                    ),
                  } : undefined}
                />
              )}
              {options.present && !connectMode && (
                <Box
                  ref={options.ref}
                  onTransitionEnd={options.onEnd}
                  sx={{ display: 'grid', gridTemplateRows: options.shown ? '1fr' : '0fr', ...(startCollapsed ? { opacity: options.shown ? 1 : 0, transition: 'grid-template-rows ' + DOOR + ', opacity ' + DOOR, ...NO_MOTION } : null) }}
                >
                  <Box sx={{ overflow: startCollapsed ? 'hidden' : 'visible', minHeight: 0 }}>
                    <Box sx={{ pt: compact ? 1 : 2, display: 'flex', flexDirection: 'column', gap: compact ? 1 : 2 }}>
                      {credentialsForm && (
                        <TextField
                          label="Secret"
                          inputProps={{ 'aria-label': 'Secret' }}
                          data-gui-node-id={`${nodeId}.secret`}
                          type="password"
                          value={credentialsForm.password}
                          onChange={(e) => credentialsForm.setPassword(e.target.value)}
                          disabled={pending || !secureContextOk}
                          size={compact ? 'small' : undefined}
                          fullWidth
                        />
                      )}
                      {credentialsForm && credentialsForm.username.trim() && namespaceReady && !error && (
                        // Hidden while an error is shown, so the gray hint never stacks with the red error.
                        // BEFORE anything is signed: which key this sign-in will use, and where it comes from. A saved key in this
                        // browser is used if there is one (under any spelling of the name); otherwise the identity derived from the
                        // name and the secret is what is attempted, as an open only. Nothing here changes what is sent.
                        <Typography
                          variant="caption"
                          data-gui-node-id={`${nodeId}.mechanism`}
                          sx={{ color: 'text.secondary', display: 'block', ...(compact ? { fontSize: '0.8125rem', lineHeight: 1.35, textAlign: 'center' } : null) }}
                        >
                          {hasIdentityVault(splitTypedNamespace(credentialsForm.username.trim(), namespaceRootLabel).fullNamespace)
                            ? 'Using your saved key on this device.'
                            : 'No saved key here — signing in with name & secret.'}
                        </Typography>
                      )}
                      {error && (
                        <Typography variant="body2" role="alert" sx={{ color: 'error.main', ...(compact ? { textAlign: 'center', fontSize: '0.8125rem', lineHeight: 1.4 } : null) }}>
                          {/* A server that ANSWERED and refused the credentials says so itself; anything else, against another host,
                              is that host not taking the request from here (a cross-origin sign-in it does not allow), and the raw
                              transport code ("REQUEST_FAILED_405") says nothing to the person. */}
                          {remoteRoot && !['INVALID_CLAIM', 'INVALID_CREDENTIAL_RESULT', 'VAULT_CONFLICT'].includes(String((error as { code?: unknown }).code ?? ''))
                            ? `${remoteRoot} did not accept this sign-in from here.`
                            : /^[A-Z]+ (REQUEST_FAILED_\d+|failed)$/.test(String(error.message ?? '').trim())
                              // A raw transport code ("OPEN REQUEST_FAILED_404": no monad answered this sign-in from here) says
                              // nothing to the person. Display only: the error code and the sign-in logic are unchanged.
                              ? "Couldn't reach the sign-in service. Try again, or use Recover Account."
                              : error.message}
                        </Typography>
                      )}
                      {error && (error as { code?: unknown }).code === 'VAULT_CONFLICT' && (
                        // Two stored vaults of this name hold different identities. Nothing was chosen or changed; the person picks.
                        <Box data-gui-node-id={`${nodeId}.vault-conflict`} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                          {(((error as { details?: unknown }).details as Array<{ key: string; identityHash: string }> | undefined) ?? []).map((c) => (
                            <Button
                              key={c.key}
                              variant="outlined"
                              size="small"
                              onClick={() => onEnter({ ...(namedTransport ? { transportOrigin: namedTransport } : remoteRoot ? { transportOrigin: `https://${remoteRoot}` } : {}), namespace: namespaceRootLabel, vaultChoice: c.key })}
                              sx={{ textTransform: 'none', justifyContent: 'flex-start', fontFamily: 'monospace' }}
                            >
                              {`${c.identityHash ? c.identityHash.slice(0, 12) : 'identity'} — saved as ${c.key}`}
                            </Button>
                          ))}
                        </Box>
                      )}
                      {error && remoteRoot && (
                        // Another host decides who may sign in to it from where: cleaker.me, for one, answers only requests that
                        // come from cleaker.me itself. When that is why this failed, the way through is its own page.
                        <Box
                          component="a"
                          href={`https://${remoteRoot}/`}
                          data-gui-node-id={`${nodeId}.continue-remote`}
                          sx={{ alignSelf: 'center', color: 'text.secondary', fontSize: '0.8125rem', textDecoration: 'underline', textUnderlineOffset: '3px', '&:hover': { color: 'text.primary' } }}
                        >
                          Continue at {remoteRoot}
                        </Box>
                      )}
                      <Box
                        component="button"
                        type="submit"
                        disabled={submitDisabled}
                        aria-expanded={startCollapsed && credentialsForm ? true : undefined}
                        data-gui-node-id={`${nodeId}.submit`}
                        sx={{ ...meButtonSx, width: '100%' }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {pending ? '…' : '.me'}
                        </Typography>
                      </Box>
                      {/* Only when the local context holds an open identity that is not linked under this root yet. */}
                      {!remoteRoot && linkableIdentities(seedSessionCtx?.heldIdentities ?? [], namespaceRootLabel).length > 0 && (
                        <Box
                          component="button"
                          type="button"
                          onClick={() => setMode('link')}
                          disabled={!secureContextOk}
                          data-gui-node-id={`${nodeId}.link`}
                          sx={{ ...quietLinkSx(secureContextOk), alignSelf: 'center' }}
                        >
                          Use my identity from another link
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Box>
              )}
              {/* Registering and recovering are not aimed at another host yet: only signing in is. Shown with the Username. */}
              {!remoteRoot && !connectMode && (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, alignSelf: 'center', mt: compact ? 1 : 1.5, ...(startCollapsed ? { opacity: field.shown ? 1 : 0, pointerEvents: field.shown ? 'auto' : 'none', transition: fade, ...NO_MOTION } : null) }}>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => { setRegistrationComplete(false); setMode('register'); }}
                    disabled={!secureContextOk}
                    data-gui-node-id={`${nodeId}.register`}
                    sx={quietLinkSx(secureContextOk)}
                  >
                    Claim
                  </Box>
                  <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.8125rem' }}>
                    ·
                  </Typography>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => { setRecoveryComplete(false); setMode('recover'); }}
                    disabled={!secureContextOk}
                    data-gui-node-id={`${nodeId}.recover`}
                    sx={quietLinkSx(secureContextOk)}
                  >
                    Recover Account
                  </Box>
                </Box>
              )}
            </Box>
          )}
          {/* Namespace mode: the signed standing, the step in progress or its error, and the next step's own click. */}
          {connectMode && <IdentityStanding standing={standing} busy={Boolean(identityConnect?.busy)} nodeId={`${nodeId}.standing`} />}
        </Box>
        </>
      )}
    </Box>
    </>
  );
};

export default QRConnect;

// Namespace.tsx — full-page ".me" landing, for a host whose entire job
// is identity (e.g. local.cleaker) rather than an app dashboard. Same
// session as MeLauncher.tsx (shares useMeLauncherView() — one source of
// truth for "how do I get a seed"), different chrome: MeLauncher is a
// compact sidebar bubble behind a popover; this is the bubble made the
// centerpiece of its own page, form always visible, no popover to open.
// Design reference: this.gui's own ".me / Default" storybook story
// ("Hello, I am .me" — username in, identity derives out) — that story is
// a demo with a fake local hash; this wires the same shape to the real
// session (useMeLauncherView(), the same claim/open flow MeLauncher uses).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Routes, Route, Link, Navigate, useSearchParams, useNavigate, useLocation, UNSAFE_NavigationContext } from 'react-router-dom';
import { RouterProvider } from '@/Router/Router';
import { normalizeProofMessage } from 'this.me';
import Box from '@/gui/Atoms/Box/Box';
import IconButton from '@/gui/Atoms/IconButton/IconButton';
import Icon from '@/gui/Atoms/Icon/Icon';
import Button from '@/gui/Atoms/Button/Button';
import Typography from '@/gui/Atoms/Typography/Typography';
import TextField from '@mui/material/TextField';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import { alpha } from '@mui/material/styles';
import { namespacePlaceOver, isPrivatePlace, namespaceTabHref } from '@/react/session/namespacePlace';
import { resolveTopbarQrSize } from '@/gui/All.This/me/QR/QR.me';
import SearchField from '@/gui/Molecules/SearchField/SearchField';
import type { SearchFieldResult } from '@/gui/Molecules/SearchField/SearchField.types';
import { forgetSearchRecent, readSearchRecent, rememberSearchRecent } from '@/gui/All.This/Cleaker/searchRecent';
import { effectiveScope, isPlaceQuery, isWalkQuery, querySearchGraph, SEARCH_GRAPH_MAX, SEARCH_SCOPES, SEARCH_USERS_MAX, URL_ROUTE, type SearchScope } from '@/runtime/searchGraph';
import URLExplorer from '@/gui/All.This/URL/URLExplorer';
import IdentityTree from '@/gui/All.This/Cleaker/IdentityTree';
import { hideKeysInTree, isRootOwnerView } from '@/gui/All.This/Cleaker/Keys/keyVisibility';
import { hasIdentityVault } from '@/core/identity/localIdentityVault';
import { useFacebookConnect } from '@/gui/All.This/Cleaker/Keys/useFacebookConnect';
import { QrTreeSearchProvider, useQrTreeSearch } from '@/gui/All.This/Cleaker/qrTreeSearch';
import { SelectionProvider, useOptionalSelection } from '@/runtime/selection';
import { RuntimeInspector } from '@/runtime/inspector';
import UsersTable from '@/gui/All.This/Cleaker/Namespace/Usernames/Usernames';
import BlocksTable from '@/gui/All.This/Cleaker/Namespace/Blocks/BlocksTable';
import { buildCleakerNamespaceUrl } from '@/gui/All.This/Cleaker/namespaceExpression';
import {
  writeKernelThemeFacts,
  type SeedSession,
} from '@/core/session/createSeedSession';
import { readMeValue } from '@/runtime/run-me';
import { setGuiLocalKernel } from '@/runtime/guiLocalKernel';
import { Me } from '@/react/Me';
import { useOptionalMe } from '@/react/useMe';
import { useThemeContext } from '@/gui-internals/Contexts/ThemeContext';
import { useQrMorph } from '@/gui/Layout/Position/qrMorph';
import { BarBrandCell, FloatingMark, IdentityText, LeftBarPosition, QrBadge, SiteBrand, TopBarPosition, collapsedBarHandleProps, marksInBars, opposingCorner, placeMarks, cornerOfSlot, splitPosition, topBarPosition, useNarrowBars, whoLines, type MarkCorner } from '@/gui/Layout/Position/Position';
import { endpointForRoot } from '@/react/session/remoteRoot';
import { linkQrValue } from '@/react/linkQr';
import NamespaceFavicon from './namespaceFavicon';
import type { NamespaceIdentityConnect, NamespaceIdentityContext, NamespaceStanding } from './identityConnect';
import { useRegisterGuiNode, useRegisterGuiNodes } from '@/runtime/selection';
import { flattenGuiDocument, renderGuiDocumentPage, mergeGuiDocument, leftBarSlots, GUI_DOCUMENT, type GuiDocument } from '@/runtime/guiDocument';
import { declaredCapabilities, evaluateRequirement, type CapabilityLink, type CapabilityResolvers } from '@/runtime/capabilities';
import { GuiCapabilitiesContext, useCapabilityStates } from './useCapabilities';
import { targetKey } from '@/react/link';
import { type PendingLocalRegistration } from '@/gui/All.This/Cleaker/Keys/Keys';
import KeysBranch from '@/gui/All.This/Cleaker/Keys/KeysBranch';
import { legacyKeysFragment, normalizeKeysPath } from '@/gui/All.This/Cleaker/Keys/keysPath';
import WalletBranch from '@/gui/All.This/Cleaker/Wallet/WalletBranch';
import MeBranch from '@/gui/Layout/BranchPanes/MeBranch';
import BranchPanes, { BrandBranchContext, BrandCollapsedContext, BrandFoldedContext, FocusWideContext, RailBranchContext, RailCollapsedContext, type BranchPane, type BrandBranchHost, type RailBranchHost } from '@/gui/Layout/BranchPanes/BranchPanes';
import { AddressBranchesContext, BrandAddressBranchesContext, setBranchHover, useBranchHover, type AddressBranchesHost } from '@/gui/Layout/BranchPanes/branchHover';
import { branchExpression, pathOf, walksOf } from '@/gui/Layout/BranchPanes/branchPath';
import { branchPageHref, useBranchFragment } from '@/gui/Layout/BranchPanes/useBranchFragment';
import { createKeychainClient, type KeychainClient } from '@/gui/All.This/Cleaker/Keys/keychainClient';
import type { KeychainKey } from '@/gui/All.This/Cleaker/Keys/keychainState';
import Layout from '@/gui/Layout/Layout';
import type { LeftBarElement } from '@/gui/Layout/Sidebars/LeftBar/LeftBar.types';
import { useCleakerRootSidebar } from './cleakerNavigationComposition';
import { useVerifiedCleakerRoot, pickRootTransport, type CleakerRootSeed, probeNetgetGateway } from './verifiedCleakerRoot';
import { useDoorLayers, probeDoorLayers, type DoorLayers } from './doorLayers';
import { readMonad0 } from './monad0';
import { ConnectionSeamsContext } from '@/gui/All.This/Cleaker/useQRConnect';
import DoorLayersPanel, { doorBlocks, doorPending } from '@/gui/All.This/netget/Door/DoorLayersPanel';
import { useBeatle } from '@/gui/All.This/NRP/Beatle/useBeatle';
import { makeDefaultResolvers } from '@/gui/All.This/NRP/Beatle/Beatle.types';
import { useOptionalSeedSessionContext } from './SeedSessionProvider';
import MainServerView from '@/gui/All.This/netget/MainServer/MainServerView';
import GatewaySetup from '@/gui/All.This/netget/Setup/GatewaySetup';
import { createNetgetSetupClient } from '@/gui/All.This/netget/Setup/netgetSetupClient';
import { isOwnGatewayOrigin } from '@/gui/All.This/netget/Setup/trustedOrigin';
import ThemeLauncher from '@/gui/Theme/Launcher/ThemeLauncher';
import QRConnect from '@/gui/All.This/Cleaker/QRConnect';
import CleakerQrMenu, { panelPositionFor } from '@/gui/All.This/Cleaker/Corner/CleakerQrMenu';
import QrCapsule, { type QrCapsuleItem } from '@/gui/All.This/Cleaker/Corner/QrCapsule';
import { PERSONAL_ENTRIES } from '@/gui/All.This/Cleaker/IdentityIconRow';
import { AskLine, SiteAskContext, SiteGivenContext, SiteIntersectionPanes, useSiteIntersection } from '@/react/session/SiteIntersectionPanes';
import { LiveOwnProfile } from '@/gui/All.This/Cleaker/QRConnect';
import { isMenuBoundsChrome } from '@/gui/All.This/Cleaker/Corner/menuSize';
import { readBrandPosition, readQrMePosition, writeBrandPosition, writeQrMePosition } from '@/gui/Layout/Position/qrMePosition';
import { documentBarModes, readBarModes, readStoredBarModes, writeBarMode, type BarMode, type LayoutBarId } from '@/gui/Layout/Position/barMode';
import MeLoginStatus from '@/gui/All.This/Cleaker/MeLoginStatus';
import { placeAfterHost, surfaceToken, positionExpression as composePosition, shownNamespace, cardNamespace, unresolvedPosition, drawnPosition, isBoundToPage } from '@/react/positionExpression';
import { requireCleakerEndpoint, deriveNamespaceRootLabel, LANDING_ID, type DocumentPageProps } from './documentPages';
import { GuiPage, GUI_THEMES_ROUTE } from '@/gui/All.This/GUI/GuiPages';
import { ThemeSettingsContext, GuiPageContext } from '@/runtime/themeSettings';
import { useAddressAxis, TOP_BAR_TOOLBAR_PL_PX } from '@/runtime/addressAxis';
import Address from '@/gui/Layout/Position/Address';
import { routeParts, routeLevel, linksLevel, activeLevelIndex, routeLeftBarElements, levelSiblings, type LevelSibling } from '@/gui/Layout/Position/addressLevels';
import { LeftBarProvider } from '@/gui-internals/Contexts/LeftSidebarContext';
import { namespaceDeclaredRoutes, identityChildren, leafChildren, qrCapsuleLevel, guiNodeOf, guiNodeRoute } from './namespaceRoutes';
import ChildrenTree from './ChildrenTree';
import ChainsView from './ChainsView';
import { useQrShell } from './useQrShell';
import { useGuiStateSync } from './useGuiStateSync';
import { readGuiCache, storedStage, type GuiStateV1, type GuiStoredStage } from '@/core/session/guiState';
import { focusAreaSx, focusNodeId, qrTreePosition } from './qrShell';
import { capsuleActionItems, expandedSettingsMenu, footerActionProps, guiLevelItems, QR_TOOLS, rootLevelItems, type QrToolId, type ShellActionHandlers } from './qrCapsuleItems';

interface DirectoryUser {
  username: string;
  profileImg?: string | null;
}

export interface NamespaceProps {
  sx?: any;
  /**
   * The real namespace root this component binds to, e.g.
   * "http://local.cleaker". Optional in the type for flexibility, but
   * effectively required: omitting it throws CLEAKER_ENDPOINT_REQUIRED at
   * render time rather than guessing from window.location (see
   * requireCleakerEndpoint's own doc comment) — this component has no
   * reliable way to know it's being self-hosted by the origin it should
   * bind to versus embedded somewhere else entirely.
   */
  cleakerEndpoint?: string;
  /**
   * Overrides getNetgetMonadOrigin()'s default `${window.location.origin}/
   * apps/netget` — that default is only correct when this page is actually
   * being SERVED by netget itself (the real deployment: netget's App.jsx
   * renders this at local.cleaker/cleaker.me, so window.location.origin
   * legitimately IS the gateway). Any other host — a Storybook preview
   * (localhost:6006) chief among them — has no such path at that origin,
   * so the claims directory search, /users, and /blockchain routes below
   * all 404. Pass the real reachable origin (e.g.
   * "http://local.netget/apps/netget") in any context where this page
   * isn't self-hosting the gateway it's describing.
   */
  netgetMonadOrigin?: string;
  /**
   * Case 2 (`site`): the origin of the namespace's own page, where the identity's own pages (`/.me`, `/keychain`,
   * `/wallet`…) open, in their own tab -- never inside the site's page. Default `https://<root>`.
   */
  namespaceOrigin?: string;
  /**
   * A handle the `.me` above this shell declared (`<Me username>`). It pre-fills the sign-in form, once, and that is
   * all: it is context, not proof of who is here.
   */
  username?: string;
  /**
   * Parts an app adds on top of the root GUI's document (pages and left-bar elements). The shell is the one
   * GUI: an app such as netget declares its own pages here instead of being a second application.
   */
  document?: GuiDocument;
  /** Components the added parts name (`component`), by that name. Merged over the shell's own. */
  pages?: Record<string, React.ComponentType<any>>;
  /** Extra LeftBar footer actions this app adds after Theme/Dev Tools (netget's Frontend Mode toggle). */
  footerExtras?: LeftBarElement[];
  /**
   * Ids of left-bar items to leave out of the rail (the element's `props.id`: `users`, `blockchain`, `url`, ...).
   * Only the ICON is left out: the page and its route still exist, so a direct link keeps working. For a door that is
   * an app rather than a namespace -- the main server's own door -- the namespace's directory views (Users,
   * Blockchain, URL) are not that app's navigation.
   */
  hideBarItems?: string[];
  /** The tab's favicon becomes this namespace's QR while mounted (default). `false` keeps the page's own icon. */
  favicon?: boolean;
  /**
   * The site's brand (the author's mark: whose page this is), apart from the person's QR (Roles-and-Territories.md §3).
   * Shown only when this page is not the namespace's own door (the origin has not answered for the shown namespace):
   * then the QR is the person's mark at `identityCorner` and the brand takes the other end, linking to `/`;
   * the position is split between them (who beside the QR, `@where` beside the brand). When the page is the
   * namespace, the brand is not drawn: the QR leads the left bar and the whole position is written in the top bar.
   */
  brand?: { label: string; icon?: string; glyph?: string; logo?: string };
  /**
   * This page is a site over the namespace (Case 2, Address-Design.md §2) even when its own origin answers for that
   * namespace: netget's panel is the /netget site of the namespace it serves, not the namespace's door. The brand is
   * drawn, the namespace sits beside the QR, and the side bars start off: the QR (its Settings: position, themes, bars)
   * and the site's address beside its brand are the chrome. A bar the person turned on stays on (their stored choice).
   */
  site?: boolean;
  /**
   * The namespace's branches this site uses (ids: `keys`, `wallet`, `profile`, `contacts`, `chains`). On a site the QR
   * unfolds only these: the intersection of the person's namespace and what the site asks of it. Omitted: all of them.
   * A declaration grants nothing: the branch still reads and writes as the namespace decides. Declared or not, a personal
   * branch is never drawn over the site: pressing it opens the namespace's own tab (its door), decided 2026-12-18.
   */
  branches?: string[];
  /**
   * A namespace the shell should start by showing (the card's typed root, a story control). Naming it is not a
   * confirmation: until this page answers for it, the position stays `namespace @ surface`.
   */
  initialNamespace?: string;
  /** The person's corner for their QR (default top-left). */
  identityCorner?: MarkCorner;
  /**
   * The semantic path the position label shows after the namespace; '/' (default) is the namespace's root. A GUI route
   * is not a semantic path and is never taken for one: an app whose door points at another node of the namespace says
   * so here (netget's main-server door points at `/netget`).
   */
  semanticPath?: string;
  /** See CleakerProps.namespaceSource. */
  namespaceSource?: 'declared' | 'address';
  /**
   * What the document's `requires: { capability }` parts need, by capability name: one resolver each, called with the SELECTED
   * link and the session through it (runtime/capabilities.ts). The GUI never interprets the names. The server still authorizes.
   */
  capabilities?: CapabilityResolvers;
  /** Opaque to the GUI: a different scope is resolved again (netget: which gateway it has selected). */
  capabilityScope?: string;
  /**
   * Namespace mode for the bare landing's QR.me (identityConnect.ts): this page never signs in; the person's identity
   * agent does. Pressing the QR opens the .me field; the typed identity (under the root the card shows, e.g.
   * suign.localhost on 127.0.0.1) is handed to `onConnect` synchronously inside that click / Enter, where the caller
   * opens its agent (connectMe, or netget's claim and standing, gatewayConnect.js). The Secret, Claim and Recover forms
   * are not offered. Without it, the landing is unchanged.
   */
  identityConnect?: NamespaceIdentityConnect;
  /** The identity the landing shows changed (typed, or another root chosen): { root, identity, namespace }. */
  onNamespaceChange?: (context: NamespaceIdentityContext) => void;
  /** Under the QR in namespace mode: the signed standing line, what it is here, progress or the error, the next step. */
  standing?: NamespaceStanding | null;
}

// netget's own monad, reached the same way any other app reaches its own —
// through netget's generic /apps/:name mesh proxy, not a dedicated port.
// Identical computation to netgetMonadTransportOrigin() in netget's own
// App.jsx/resolveNetgetSeed.js — this is the one monad backing the whole
// gateway, so it's also where the live claims directory (/users below,
// and the search bar's own directory fetch) reads from.
function getNetgetMonadOrigin(override?: string): string {
  const explicit = String(override || '').trim();
  if (explicit) return explicit;
  return typeof window !== 'undefined' ? `${window.location.origin}/apps/netget` : '';
}

// Same mixed-content fix as rootSeed's own derivation below (see
// GUI): when the namespace being resolved IS the host this
// page is already loaded from, trust window.location's own scheme over a
// guessed https -- probing a scheme this page didn't actually load over
// is indistinguishable from the destination being down.
//
// Also matches a SUB-identity of the current host (namespace ends with
// ".<hostname>"), not just an exact match -- this is what beatleExpression
// resolves to once authenticated (the signed-in identity's OWN
// semanticNamespace, e.g. "jabellae.local.cleaker"), and that identity's
// data lives on the exact same origin the page is already on (one monad
// holds every users.<handle>.* branch under its own root -- see CLAUDE.md's
// namespaceToKernelPrefix). The old exact-match-only check sent this case
// down the `https://${namespace}` guess instead, assuming every namespace
// gets its own separately-resolvable DNS subdomain (true for a real
// wildcard-DNS SaaS deployment, false here) -- confirmed live:
// ERR_NAME_NOT_RESOLVED against "jabellae.local.cleaker" the moment Beatle
// auto-connected to the just-signed-in identity, since no such host was
// ever registered, only the bare root.
//
// Same gap, a second shape (found live, 2026-09-22): window.location's own
// host is not the only already-known-good origin -- `knownRoot` (the
// GUI's own rootSeed: the exact namespace/endpoint pair
// useVerifiedCleakerRoot already confirmed once) is checked first, because
// the page's origin and the resolved namespace root can legitimately
// differ (a disposable dev host served from "localhost:5178" whose real
// namespace root is "127.0.0.1:4603" -- no DNS relationship between the
// two at all). Without this, Beatle reconnecting to that SAME root on every
// remount fell through to the `https://${namespace}` guess below, which
// silently drops the real port and forces https -- confirmed live: Beatle
// reconnecting to its own already-confirmed root produced a hung/failing
// `https://127.0.0.1/__surface` probe (ERR_SSL_VERSION_OR_CIPHER_MISMATCH),
// leaving the position badge stuck on "Checking..." after a harmless
// same-root reconnect, not just on a genuine namespace switch.
function cleakerEndpointForNamespace(namespace: string, knownRoot?: CleakerRootSeed): string {
  if (knownRoot?.label) {
    const known = knownRoot.label;
    if (known === namespace || namespace.endsWith(`.${known}`)) {
      return knownRoot.cleakerEndpoint;
    }
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === namespace || namespace.endsWith(`.${host}`)) {
      return window.location.origin;
    }
  }
  return `https://${namespace}`;
}

// The ONE root of this page's Inspector tree. `GUI` is the same branch name
// writeKernelWindowLocation/writeKernelThemeFacts already write into `.me`
// (GUI.window.location, GUI.theme.*) -- the tree the Inspector shows and
// the kernel branch share one name, so "everything hangs under GUI" is
// literally true of both. Only the ROOT carries provenance: children are
// render containers, not values. The provenance itself is real -- the
// monad's own answer (its /__surface identity + signed claim, via
// useVerifiedCleakerRoot), not text we wrote about it. Data-driven nodes
// (BlocksTable rows etc.) hang from GUI in the render tree but their data
// lives in the namespace, not under GUI.
const GUI_ROOT_ID = 'GUI';
// GRO-38: the nodes of the .GUI Settings level, the tree's level under the QR's ⚙ (QR.Position and .themes).
type GuiSettingsNode = 'position' | 'themes';
const GUI_SETTINGS_NODES: { id: GuiSettingsNode; label: string; icon: string }[] = [
  { id: 'position', label: 'Position', icon: 'picture_in_picture_alt' },
  { id: 'themes', label: 'Themes', icon: 'palette' },
];
// 'monad:d8bb83d5e71a…' (64 hex) -> 'monad:d8bb83d5…dab6d0': recognisable, readable.
function shortMonadId(id: string): string {
  const m = /^(monad:)?([0-9a-f]{20,})$/i.exec(String(id || ''));
  return m ? `${m[1] ?? ''}${m[2].slice(0, 8)}…${m[2].slice(-6)}` : String(id || '');
}

// Two jobs:
// 1. Local mirror -- same "GUI.*" branch, same reasoning as
//    writeKernelWindowLocation (createSeedSession.ts): a plain instance
//    fact, not a synced/signed write. localStorage (this.gui's own
//    Theme.tsx) stays the real, always-available store pre-session.
// 2. Real sync -- once a namespace is authenticated, the identity's .GUI
//    state (theme, QR corner, brand corner, bar modes, the shell's stage)
//    lives in its session: ONE sealed blob at `gui` (guiState.ts), read
//    once per sign-in and winning over this origin's localStorage (which can
//    never cross origins), written debounced (useGuiStateSync.ts).
// Renders nothing; pure effect.
type GuiStateMirrorProps = {
  session: SeedSession | null;
  authenticated: boolean;
  identityHash: string | null;
  corner: MarkCorner;
  brand: MarkCorner | undefined;
  bars: Record<string, string>;
  stage: string;
  onCorner: (c: MarkCorner) => void;
  onBrand: (c: MarkCorner) => void;
  onBars: (bars: Record<string, string>) => void;
  onStage: (stage: GuiStoredStage) => void;
};
const ThemeKernelMirror: React.FC<GuiStateMirrorProps> = ({ session, authenticated, identityHash, corner, brand, bars, stage, onCorner, onBrand, onBars, onStage }) => {
  const { themeId, mode, setThemeId, setMode } = useThemeContext();

  // The tab's own kernel, where GUI.window.* and GUI.theme.* are written, is
  // what the Inspector's Explain asks first for GUI paths (read-only).
  useEffect(() => {
    const me = session?.me;
    if (!me) return;
    setGuiLocalKernel(me);
    return () => setGuiLocalKernel(null, me);
  }, [session]);

  useEffect(() => {
    if (!session?.me || !themeId) return;
    writeKernelThemeFacts(session.me, themeId, mode);
  }, [session, themeId, mode]);

  // 2. The identity's .GUI state in its session (useGuiStateSync.ts, guiState.ts): theme + layout + the shell's stage,
  // one sealed blob at `gui`, read once per sign-in (it wins), written debounced. Replaces the old local-only
  // profile.theme.* write, which never reached the monad (verified on a disposable monad, GRO-43).
  const current = useMemo<GuiStateV1>(() => ({
    v: 1,
    theme: { id: themeId || null, mode: mode === 'dark' || mode === 'light' ? mode : null },
    layout: { corner, brand: brand ?? null, bars },
    shell: { stage: storedStage(stage) },
  }), [themeId, mode, corner, brand, bars, stage]);
  const apply = useCallback((s: GuiStateV1) => {
    if (s.theme.id) setThemeId(s.theme.id);
    if (s.theme.mode) setMode(s.theme.mode);
    if (s.layout.corner) onCorner(s.layout.corner);
    if (s.layout.brand) onBrand(s.layout.brand);
    if (Object.keys(s.layout.bars).length) onBars(s.layout.bars);
    onStage(s.shell.stage);
  }, [setThemeId, setMode, onCorner, onBrand, onBars, onStage]);
  useGuiStateSync({ session, authenticated, identityHash, current, apply });

  return null;
};

// The directory search. It belongs to the TOP of the GUI (GUI.window.layout.bars.top.search),
// not to any one page: fixed to the top-right corner, it comes from above
// every route. Filtering is the only piece specific to it -- collapse, expand,
// focus and the results dropdown live in SearchField (a generic Molecule);
// this supplies the live directory (netget's own monad: every claim made
// through here, whichever root it was made under) and where a pick goes.
// Filtered client-side -- the list is small enough that a real search
// endpoint would be overbuilding it.
const CleakerTopSearch: React.FC<{ cleakerEndpoint?: string; netgetMonadOrigin?: string; onExpandedChange?: (expanded: boolean) => void; collapsedSize?: number; defaultExpanded?: boolean; fullWidth?: boolean; nodeId?: string }> = ({ cleakerEndpoint, netgetMonadOrigin, onExpandedChange, collapsedSize, defaultExpanded, fullWidth, nodeId }) => {
  const resolvedEndpoint = requireCleakerEndpoint(cleakerEndpoint);
  const connectionSeams = React.useContext(ConnectionSeamsContext);
  const sessionCtx = useOptionalSeedSessionContext();
  const connectedMe = sessionCtx?.authenticated ? (sessionCtx.session?.me ?? sessionCtx.me ?? null) : null;
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    // The story's simulated door (and any other ConnectionSeams fetch) must
    // answer this read; window.fetch would hit the page itself and get no users.
    const load = connectionSeams.fetchImpl ?? fetch;
    // ?limit=1: a read of / answers the directory AND the newest blocks (up to 5000 by default, ~3 MB on cleaker.me);
    // this reads users only.
    load(`${getNetgetMonadOrigin(netgetMonadOrigin)}/?limit=1`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => { if (!cancelled) setDirectoryUsers(Array.isArray(data?.users) ? data.users : []); })
      .catch(() => { if (!cancelled) setDirectoryUsers([]); });
    return () => { cancelled = true; };
  }, [netgetMonadOrigin, connectionSeams.fetchImpl]);

  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => {
    setRecents(connectedMe ? readSearchRecent(connectedMe) : []);
  }, [connectedMe, sessionCtx?.authenticated, sessionCtx?.identityHash]);

  const navigate = useNavigate();
  const selection = useOptionalSelection();
  const treeSearch = useQrTreeSearch();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  // Instagram-style quick filters: Top (as before), Users (who has a claim in this namespace), Pages; `@…` is Users
  const [scope, setScope] = useState<SearchScope>('top');
  const scopeNow = effectiveScope(searchQuery, scope);
  // the page /url has open, if any: a walk typed here starts from it
  const openHref = location.pathname.replace(/\/+$/, '').endsWith(URL_ROUTE) ? new URLSearchParams(location.search).get('open') : null;
  const urlQuery = isPlaceQuery(searchQuery) || isWalkQuery(searchQuery);
  const graphMatches = useMemo<SearchFieldResult[]>(
    () => querySearchGraph(searchQuery, {
      scope,
      openHref,
      recents,
      handles: directoryUsers.map((user) => ({ username: user.username, profileImg: user.profileImg })),
      // signed in, the identity's own branches are places too (each lands on its branch pane, branchKept.ts)
      entries: sessionCtx?.authenticated ? PERSONAL_ENTRIES : undefined,
    }, scopeNow === 'users' ? SEARCH_USERS_MAX : SEARCH_GRAPH_MAX),
    [directoryUsers, searchQuery, recents, openHref, scope, scopeNow, sessionCtx?.authenticated],
  );
  // One list, in the dropdown, signed in or not. The search no longer opens the QR card to filter the old Keys tree
  // there: the tree lives in the rail and its branches now, so that card opened with nothing in it.
  const searchMatches = graphMatches;

  const setQuery = (value: string) => setSearchQuery(value);

  const visitResult = (result: SearchFieldResult) => {
    if (treeSearch) {
      const hit = treeSearch.matches.find((item) => item.id === result.id);
      if (hit) {
        if (hit.id === 'keys' || hit.kind !== 'entry') {
          treeSearch.reveal(hit.path);
          return;
        }
        if (hit.to) { navigate(hit.to); return; }
      }
    }
    if (result.tool === 'grid') {
      selection?.setGridEnabled(true);
      return;
    }
    if (result.tool === 'inspector') {
      selection?.setInspectorEnabled(true);
      return;
    }
    if (result.route) {
      navigate(result.route);
      return;
    }
    const handle = result.handle || result.id;
    try {
      const href = buildCleakerNamespaceUrl(resolvedEndpoint, handle);
      window.open(href, '_blank', 'noopener,noreferrer');
      if (connectedMe) setRecents(rememberSearchRecent(connectedMe, handle));
    } catch {
      // Malformed handle — nothing to navigate to, just leave the field as-is.
    }
  };

  const removeRecent = (result: SearchFieldResult) => {
    if (connectedMe) setRecents(forgetSearchRecent(connectedMe, result.id));
  };

  // No longer its own `position: fixed` box -- lives inside the shared
  // flex row `GUI` renders (alongside the position QRme badge) so the two
  // align by flex centering, not by independently matching `top` offsets
  // on two differently-sized, independently-positioned elements (exactly
  // the alignment bug this replaced: the badge's height changes with
  // whatever size its own QR content needs -- see QR.me.tsx's own
  // "sizes itself to the real achievable size" fix -- so a hardcoded
  // shared `top` only aligned them when their heights happened to match).
  return (
    <SearchField
      query={searchQuery}
      onQueryChange={setQuery}
      results={searchMatches}
      onSelectResult={visitResult}
      onRemoveResult={connectedMe ? removeRecent : undefined}
      scopes={SEARCH_SCOPES}
      scope={scopeNow}
      onScopeChange={(id) => setScope(id as SearchScope)}
      placeholder={scopeNow === 'users' ? 'Search users…' : 'Search or https://…'}
      ariaLabel="Search"
      emptyLabel={isWalkQuery(searchQuery) && !openHref ? 'Open a page (https://…) first, then walk from it' : undefined}
      onExpandedChange={(expanded) => {
        onExpandedChange?.(expanded);
        if (!expanded) {
          setSearchQuery('');
          setScope('top');
          treeSearch?.setQuery('');
        }
      }}
      collapsedSize={collapsedSize}
      defaultExpanded={defaultExpanded}
      fullWidth={fullWidth}
      maxResults={scopeNow === 'users' ? SEARCH_USERS_MAX : SEARCH_GRAPH_MAX}
      resultsMode="dropdown"
      data-gui-node-id={nodeId ?? 'GUI.window.layout.bars.top.search'}
    />
  );
};

// The other half of the /users route — same minimal chrome as the home
// view (centered column, no Layout sidebars), reusing UsersTable (already
// the real public-claims-directory component, see its own doc comment)
// rather than building a second directory view. namespaceRootUrl is
// deliberately separate from endpoint (the API to fetch FROM, netget's own
// monad) — reusing endpoint as the display root was exactly the bug this
// session already found and fixed in UsersTable's own Storybook story.
const UsersView: React.FC<DocumentPageProps> = ({ sx, cleakerEndpoint, netgetMonadOrigin, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.users', 'data-gui-component': nodeComponent = 'Users' }) => {
  // Declared by the GUI document (GUI.window.layout.content.users), not registered by a hook.
  const resolvedEndpoint = requireCleakerEndpoint(cleakerEndpoint);
  const namespaceRootLabel = useMemo(
    () => deriveNamespaceRootLabel(resolvedEndpoint),
    [resolvedEndpoint],
  );

  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      // The search lives in the top bar now (bars.top.search), not over the content: nothing to clear. The table brings
      // its own 16px and the content starts 2px under the bar, so 3px here puts the title 21px under the bar.
      sx={{ p: 3, pt: '3px', width: '100%', boxSizing: 'border-box', ...sx }}
    >
      <UsersTable
        endpoint={getNetgetMonadOrigin(netgetMonadOrigin)}
        namespaceRootUrl={resolvedEndpoint}
        namespaceLabel={namespaceRootLabel}
        data-gui-node-id={`${nodeId}.table`}
      />
    </Box>
  );
};

// The other half of the /blockchain route — same shell as UsersView
// above (this route is its sibling, not its child: the claims directory
// lists WHO claimed this namespace, the blockchain shows EVERYTHING ever
// written to it — claim events, content, host self-report, all still shown
// as one stream today, see Namespace-Is-Context.md §4 for the split this
// should eventually render as). Reuses BlocksTable rather than building a
// second ledger view.
const CleakerBlockchainView: React.FC<DocumentPageProps> = ({ sx, cleakerEndpoint, netgetMonadOrigin, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.blockchain', 'data-gui-component': nodeComponent = 'Blockchain' }) => {
  // Declared by the GUI document (GUI.window.layout.content.blockchain), not registered by a hook.
  const resolvedEndpoint = requireCleakerEndpoint(cleakerEndpoint);
  const namespaceRootLabel = useMemo(
    () => deriveNamespaceRootLabel(resolvedEndpoint),
    [resolvedEndpoint],
  );

  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      // pt: clear the search, fixed at the top-right of every route.
      sx={{ p: 3, pt: 9, width: '100%', boxSizing: 'border-box', ...sx }}
    >
      <BlocksTable
        endpoint={getNetgetMonadOrigin(netgetMonadOrigin)}
        namespaceRootUrl={resolvedEndpoint}
        namespaceLabel={namespaceRootLabel}
        data-gui-node-id={`${nodeId}.table`}
      />
    </Box>
  );
};

// The /chains leaf (GRO-46): the trees, keys, audiences and chains of writes of the roots this reader has -- the
// visited root (through the same transport choice as the shell's own root reading) and, signed in, the link's own
// root if it is another one. Public GET reads only (chainsRead.ts); what a sealed value shows is the model's rule.
const CleakerChainsView: React.FC<DocumentPageProps> = ({ cleakerEndpoint, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.chains', 'data-gui-component': nodeComponent = 'Chains' }) => {
  const resolvedEndpoint = requireCleakerEndpoint(cleakerEndpoint);
  const ctx = useOptionalSeedSessionContext();
  const session = ctx?.session ?? null;
  const authenticated = ctx?.authenticated ?? false;
  const connectionSeams = React.useContext(ConnectionSeamsContext);
  const transports = useMemo(() => {
    const visited = pickRootTransport({
      label: deriveNamespaceRootLabel(resolvedEndpoint),
      resolvedEndpoint,
      page: typeof window !== 'undefined' ? { origin: window.location.origin, hostname: window.location.hostname } : null,
    }).cleakerEndpoint;
    const own = authenticated && session?.transportOrigin ? [String(session.transportOrigin)] : [];
    return [visited, ...own];
  }, [resolvedEndpoint, authenticated, session]);
  const viewer = useMemo(() => (authenticated && session?.identityHash ? [String(session.identityHash)] : []), [authenticated, session]);
  return (
    <Box data-gui-node-id={nodeId} data-gui-component={nodeComponent} sx={{ width: '100%', boxSizing: 'border-box', py: 1 }}>
      <ChainsView transports={transports} viewerIdentityHashes={viewer} fetchImpl={connectionSeams.fetchImpl} data-gui-node-id={nodeId + '.view'} />
    </Box>
  );
};

const URL_VIEW_STATE_COLOR: Record<string, string> = {
  idle: '#555e66', parsing: '#ffb74d', connecting: '#ffb74d', resolving: '#ffcc02',
  connected: '#66bb6a', streaming: '#4fc3f7', error: '#666', invalid: '#e57373', disconnected: '#555e66',
};

// The /url route — same minimal shell as UsersView/CleakerBlockchainView
// above (sibling route, not a child), but NOT a static page: entering a URL
// here is a real NRP invocation, not client-side navigation. It composes the
// `@` overlay expression (`<namespace> @ "<url>"`) and opens it through the
// exact same useBeatle()/channel machinery Beatle itself uses — see
// SetChemistry.findings.md's "every URL has a me:// alter ego" note. Per the
// per-operator status table there, `@` is parsed client-side but never
// resolved server-side (handleNrpOpen ignores ast) — so this will sit at
// 'resolving' forever today. That's shown, not hidden: the point is
// expressing real NRP intent through the real protocol, not faking a result.
const CleakerUrlView: React.FC<DocumentPageProps> = ({ sx, cleakerEndpoint, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.url', 'data-gui-component': nodeComponent = 'Url' }) => {
  const resolvedEndpoint = requireCleakerEndpoint(cleakerEndpoint);
  const namespaceRootLabel = useMemo(
    () => deriveNamespaceRootLabel(resolvedEndpoint),
    [resolvedEndpoint],
  );
  const resolverWs = useMemo(() => makeDefaultResolvers()[0].ws, []);
  const { channel, open } = useBeatle(resolverWs);
  const [urlInput, setUrlInput] = useState('');
  const color = URL_VIEW_STATE_COLOR[channel.state] ?? URL_VIEW_STATE_COLOR.idle;
  // /url?open=<exact href>[&walk=<expression>]: the page shown, as this.url reads it (kind 'url' in the top search)
  const [urlParams] = useSearchParams();
  const navigate = useNavigate();
  const openParam = urlParams.get('open');
  const walkParam = urlParams.get('walk');

  const handleSubmit = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    open(`${namespaceRootLabel} @ "${trimmed}"`);
  };

  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      sx={{ p: 3, width: '100%', maxWidth: openParam ? 1100 : 480, boxSizing: 'border-box', ...sx }}
    >
      <Typography variant="h5" data-gui-node-id={`${nodeId}.heading`} sx={{ fontWeight: 700, mb: 2 }}>
        URL
      </Typography>
      <Box data-gui-node-id={`${nodeId}.graph`} sx={{ mb: 3 }}>
        <URLExplorer open={openParam} walk={walkParam}
          onNavigate={(href) => navigate(`${URL_ROUTE}?open=${encodeURIComponent(href)}`)} />
      </Box>
      {/* The NRP `@` overlay (<namespace> @ "<url>") over the monad's /nrp socket. Folded away: the server does not
          resolve `@` yet (handleNrpOpen ignores the ast), so it can only sit at 'resolving' or fail to connect; and the
          other page has no cleaker of its own to stand on. The graph above is what reads a page today. */}
      <Box component="details" data-gui-node-id={`${nodeId}.nrp`} sx={{ color: 'text.secondary', '& > summary': { cursor: 'pointer', fontSize: '0.8125rem', mb: 1 } }}>
        <summary>NRP @ (experimental: the server does not resolve @ yet)</summary>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          {namespaceRootLabel} @ this URL — opens a real NRP channel, not a page fetch.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
          <TextField
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
            placeholder="https://example.com/page"
            fullWidth
            size="small"
            data-gui-node-id={`${nodeId}.input`}
          />
          <Box
            component="button"
            type="button"
            onClick={handleSubmit}
            data-gui-node-id={`${nodeId}.submit`}
            sx={{
              px: 2,
              border: '1px solid',
              borderColor: 'primary.main',
              borderRadius: 1,
              background: 'transparent',
              color: 'primary.main',
              cursor: 'pointer',
              fontWeight: 600,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            @
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
          <Typography variant="caption" sx={{ color, fontWeight: 600 }}>
            {channel.state}
          </Typography>
          {channel.error && (
            <Typography variant="caption" sx={{ color: 'error.main' }}>
              — {channel.error}
            </Typography>
          )}
        </Box>
      </Box>
    </Box>
  );
};


// The other half of "Keychain" above — real signing keys for the real
// authenticated identity, not a mock. Reuses keychainClient.ts exactly as
// demo/main.tsx (packages/GUI/Typescript/demo/) does, except the signer
// comes from the ambient SeedSessionProvider already wrapping this whole
// tree instead of a hardcoded demo phrase, and the endpoint is whatever
// transportOrigin the session itself claimed/opened against — never a
// second, separately-configured origin to keep in sync.
const CleakerKeysView: React.FC<DocumentPageProps> = ({ cleakerEndpoint, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.keychain', 'data-gui-component': nodeComponent = 'Keys' }) => {
  const ctx = useOptionalSeedSessionContext();
  const [client, setClient] = useState<KeychainClient | null>(null);
  const [keys, setKeys] = useState<KeychainKey[]>([]);
  const [pendingLocalRegistrations, setPendingLocalRegistrations] = useState<PendingLocalRegistration[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // The rail is the root of a tree: this page draws its rail branches (Keys, Wallet) as panes side by side, and the open
  // tree is the fragment as .me paths ('#keys.facebook,wallet.accounts.main'), remembered on this device (useBranchFragment).
  const tree = useBranchFragment(KEYCHAIN_TREE);
  const { branches } = tree;
  const ownUsername = String(ctx?.semanticNamespace || ctx?.session?.semanticNamespace || '').split('.')[0];
  const railCollapsed = React.useContext(RailCollapsedContext);

  const identityHash = ctx?.identityHash ?? null;
  const semanticNamespace = ctx?.semanticNamespace ?? null;
  const session = ctx?.session ?? null;
  const transportOrigin = ctx?.transportOrigin ?? '';

  useEffect(() => {
    // signPayload is optional on SeedSession (not every session backend
    // supports signing) -- the keychain simply isn't available without it,
    // same as the unauthenticated case below.
    if (!identityHash || !semanticNamespace || !session?.signPayload) {
      setClient(null);
      return;
    }
    const signPayload = session.signPayload.bind(session);
    setClient(createKeychainClient({
      endpoint: transportOrigin,
      namespace: semanticNamespace,
      rootSigner: { identityHash, signPayload },
    }));
  }, [identityHash, semanticNamespace, session, transportOrigin]);

  const refresh = React.useCallback(async () => {
    if (!client) return;
    setKeys(await client.listKeys());
    setPendingLocalRegistrations(client.listPendingLocalRegistrations());
  }, [client]);

  useEffect(() => { refresh(); }, [refresh]);

  function pickUnlockedAdminKeyId(excludeKeyId?: string): string | null {
    const candidate = keys.find(
      (k) => k.keyId !== excludeKeyId && k.authorization === 'active' && k.localAvailability === 'available-unlocked' && k.admin,
    );
    return candidate?.keyId ?? null;
  }

  if (!ctx?.authenticated || !client) {
    return (
      <Box data-gui-node-id={nodeId} data-gui-component={nodeComponent} sx={{ p: 3, width: '100%', maxWidth: 480, boxSizing: 'border-box' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>Sign in first to see your keychain.</Typography>
      </Box>
    );
  }

  const keysPane = (
      <KeysBranch
          keys={keys}
          pendingLocalRegistrations={pendingLocalRegistrations}
          serviceKeysNamespace={semanticNamespace}
          path={pathOf(branches, 'keys')}
          onPath={(p) => tree.setPath('keys', p)}
          walks={walksOf(branches.find((b) => b.id === 'keys'))}
          onToggle={(node) => tree.toggleNode('keys', node)}
          onRequestUnlock={async (keyId, passphrase) => {
            const ok = await client.unlockKey(keyId, passphrase);
            setNotice(ok ? null : 'Wrong passphrase for that key.');
            await refresh();
          }}
          onSubmitAddKey={async (keyLabel, admin, passphrase) => {
            // eslint-disable-next-line no-console
            console.debug('[keychain] onSubmitAddKey:validating', { label: keyLabel, admin, existingKeyCount: keys.length });
            const actingKeyId = keys.length === 0 ? undefined : pickUnlockedAdminKeyId() ?? undefined;
            if (keys.length > 0 && !actingKeyId) {
              // eslint-disable-next-line no-console
              console.debug('[keychain] onSubmitAddKey:no-unlocked-admin-key');
              setNotice('Unlock an admin key on this device before adding a key.');
              return;
            }
            const outcome = await client.generateAndRegisterKey({ label: keyLabel, admin, passphrase, actingKeyId });
            // eslint-disable-next-line no-console
            console.debug('[keychain] onSubmitAddKey:outcome', { ok: outcome.ok, status: outcome.status, error: outcome.error });
            setNotice(outcome.ok ? null : `Registration failed (${outcome.error}) — kept locally, retry from the list.`);
            await refresh();
          }}
          onRetryRegistration={async (publicKeyRaw) => {
            const outcome = await client.retryRegistration(publicKeyRaw);
            setNotice(outcome.ok ? null : `Retry failed (${outcome.error}).`);
            await refresh();
          }}
          onConfirmRevoke={async (targetKeyId) => {
            const actingKeyId = pickUnlockedAdminKeyId(targetKeyId) ?? pickUnlockedAdminKeyId();
            if (!actingKeyId) {
              setNotice('No unlocked admin key available to sign this revocation.');
              return;
            }
            const outcome = await client.revokeKey(actingKeyId, targetKeyId);
            setNotice(outcome.ok ? null : `Revoke failed (${outcome.error}).`);
            await refresh();
          }}
          leafOnly={railCollapsed}
          onRecoverKeychain={async (recoverLabel, passphrase) => {
            const outcome = await client.recoverKeychain({ label: recoverLabel, passphrase });
            setNotice(outcome.ok ? null : `Recovery failed (${outcome.error}).`);
            await refresh();
          }}
        />
  );

  // every identity entry of the rail is a branch of this one tree (PERSONAL_ENTRIES): it opens beside the others, and
  // one with nothing drawn yet opens empty — never a page that closes the rest
  const contentOf = (id: string): React.ReactNode => {
    if (id === 'keys') return keysPane;
    if (id === 'wallet') return <WalletBranch path={pathOf(branches, 'wallet')} onPath={(p) => tree.setPath('wallet', p)} walks={walksOf(branches.find((b) => b.id === 'wallet'))} onToggle={(node) => tree.toggleNode('wallet', node)} leafOnly={railCollapsed} />;
    // Profile and Contacts are .me paths (Declarative-Branches.md §8): the tree is what the namespace holds there, a
    // save is a signed me.<path>(value). A session without a confirmed read keeps the read-only profile line.
    if ((id === 'profile' || id === 'contacts') && ctx?.session && typeof ctx.session.readConfirmed === 'function') {
      return <MeBranch kind={id} session={ctx.session} namespace={String(ctx.session.semanticNamespace || '')} path={pathOf(branches, id)} onPath={(p) => tree.setPath(id, p)}
        walks={walksOf(branches.find((b) => b.id === id))} onToggle={(node) => tree.toggleNode(id, node)} leafOnly={railCollapsed} />;
    }
    if (id === 'profile' && ctx?.session && ownUsername) return <LiveOwnProfile session={ctx.session} username={ownUsername} />;
    if (id === 'chains' && cleakerEndpoint) return <CleakerChainsView cleakerEndpoint={cleakerEndpoint} data-gui-node-id={nodeId + '.chains'} />;
    return <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>Nothing under {id} yet.</Typography>;
  };
  const panes: BranchPane[] = branches.map((b): BranchPane => {
    const entry = PERSONAL_ENTRIES.find((e) => e.id === b.id);
    return {
      id: b.id, title: entry?.label ?? b.id, icon: entry?.icon, anchor: '[data-qr-capsule-item="' + b.id + '"]',
      tone: KEYCHAIN_TREE.tones[b.id as keyof typeof KEYCHAIN_TREE.tones], expression: branchExpression(b), content: contentOf(b.id),
    };
  });

  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      sx={{ width: '100%', boxSizing: 'border-box' }}
    >
      {notice && (
        <Typography variant="body2" sx={{ color: 'warning.main', mb: 1 }}>{notice}</Typography>
      )}
      <BranchPanes
        nodeId={nodeId + '.branches'}
        panes={panes}
        leafOnly={railCollapsed}
        collapsed={tree.collapsed}
        onToggleCollapse={tree.toggleCollapsed}
        onClose={tree.close}
        focus={tree.focus}
        empty={<Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>Open a branch from the rail.</Typography>}
      />
    </Box>
  );
};

/** The keychain page's tree: its rail branches in the rail's order, its old links, and what the Keys path may hold. */
const KEYCHAIN_TREE = { known: PERSONAL_ENTRIES.map((e) => e.id), legacy: legacyKeysFragment, normalize: { keys: normalizeKeysPath },
  tones: { keys: 'primary', wallet: 'secondary', profile: 'info', contacts: 'success', chains: 'warning' } } as const;

// The other side of the cross-origin claim redirect: a caller (e.g.
// netget's own claim page, on a DIFFERENT origin) sends the browser here
// with ?gatewayId&challenge&returnTo because it structurally cannot reach
// the keychain vault itself -- localStorage and the in-memory unlock cache
// are both strictly origin-scoped, so "sign this" can only ever happen on
// the origin that actually holds the keys. This view signs LOCALLY (via
// keychainClient's signWithKeychainKey -- no network call, no privateKey
// or passphrase ever leaves this origin) and redirects back to `returnTo`
// with only the resulting proof as query params.
//
// `returnTo` IS restricted, to exactly one origin: netget's own
// configured address, resolved the same way netgetSetupClient.ts's
// resolveCleakerOrigin() resolves the CLEAKER origin from the OTHER
// side, just mirrored -- a same-origin fetch to THIS page's own
// "/main-server-namespace" (local.netget and local.cleaker are
// different origins to the browser, but nginx's admin block routes
// every configured hostname to the SAME backend Express app, so this
// reaches netget's real config, not a guess). Never transportOrigin --
// that's wherever THIS Cleaker page itself loaded from, never netget's.
// Exact origin match only (protocol + host + port) -- never
// startsWith/prefix matching, and never trusting the query param on its
// own. A `returnTo` pointing anywhere else is
// refused outright, before any key is even listed, rather than merely
// warned about -- unlike the gatewayId/origin display below (which stays,
// as a second, human-readable check on top of this one, not instead of
// it).
//
// This view is NOT what binds the redirect to a specific outgoing setup
// attempt -- it just carries `state` through unchanged, exactly like
// `namespace`/`identityHash`/etc, never touching or inspecting it. The
// actual binding (does this `state` match the session that issued the
// challenge?) happens server-side in gatewaySetupSession.ts's
// commitSignedClaim, which is the only place with the stored value to
// compare against. `state` is also never part of the SIGNED payload
// (normalizeProofMessage(payload) below) -- it proves WHICH attempt this
// return belongs to, not WHAT is being claimed, so signing it would
// conflate two different guarantees for no benefit.
const CleakerNetgetClaimView: React.FC<DocumentPageProps> = ({ 'data-gui-node-id': nodeId = 'GUI.window.layout.content.netget.claim', 'data-gui-component': nodeComponent = 'Claim' }) => {
  const ctx = useOptionalSeedSessionContext();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const gatewayId = searchParams.get('gatewayId') || '';
  const challenge = searchParams.get('challenge') || '';
  const state = searchParams.get('state') || '';
  const returnTo = searchParams.get('returnTo') || '';

  const returnToUrl = React.useMemo(() => {
    try { return returnTo ? new URL(returnTo) : null; } catch { return null; }
  }, [returnTo]);

  const [client, setClient] = useState<KeychainClient | null>(null);
  const [keys, setKeys] = useState<KeychainKey[]>([]);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);

  const identityHash = ctx?.identityHash ?? null;
  const semanticNamespace = ctx?.semanticNamespace ?? null;
  const session = ctx?.session ?? null;
  const transportOrigin = ctx?.transportOrigin ?? '';

  // Authorized against the ONE record that actually knows the answer --
  // the live setup session itself (verifyClaimCallback, gatewaySetupSession.ts)
  // -- not a client-side guess at "what netget's origin should be."
  //
  // Flagged live, correctly, that an earlier version of this check (just
  // `returnToUrl.origin === window.location.origin`) proved too little:
  // matching the CURRENT page's own origin only shows the browser hasn't
  // been redirected somewhere else since loading THIS page -- it says
  // nothing about whether THIS SPECIFIC returnTo (this exact path, for
  // this exact setup attempt) is the one the session actually recorded at
  // /setup/challenge time, as opposed to some other allowed-looking value
  // substituted in afterward. Querying the session directly closes that
  // gap for both deployment shapes at once (embedded same-origin AND a
  // genuinely separate netget origin) with one mechanism instead of two
  // guesses -- see verifyClaimCallback's own doc comment for the full
  // reasoning, including why it also catches a returnTo tampered with
  // after the session was created.
  //
  // Queried relative to `window.location.origin`: in this repo's actual
  // deployment shape, local.cleaker and local.netget are routed by
  // nginx's admin block to the SAME backend Express app (see
  // setNginxConfigRoutes.ts), so a same-origin fetch from wherever this
  // page loaded reaches the one backend that holds this session's own
  // record either way. A genuinely separate, non-shared-backend
  // deployment has no path to that record from here at all -- the fetch
  // fails, and this stays `false`. Fails closed, never open: there is no
  // fallback default to fall back to.
  const [returnToAuthorized, setReturnToAuthorized] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!returnToUrl || !state) { setReturnToAuthorized(false); return; }
    (async () => {
      try {
        const res = await fetch(`${window.location.origin}/setup/verify-callback`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ state, returnOrigin: returnToUrl.origin, returnPath: returnToUrl.pathname }),
        });
        const body = await res.json().catch(() => null);
        if (!cancelled) setReturnToAuthorized(res.ok && body?.ok === true);
      } catch {
        if (!cancelled) setReturnToAuthorized(false);
      }
    })();
    return () => { cancelled = true; };
  }, [returnToUrl, state]);

  useEffect(() => {
    if (!identityHash || !semanticNamespace || !session?.signPayload) {
      setClient(null);
      return;
    }
    const signPayload = session.signPayload.bind(session);
    setClient(createKeychainClient({
      endpoint: transportOrigin,
      namespace: semanticNamespace,
      rootSigner: { identityHash, signPayload },
    }));
  }, [identityHash, semanticNamespace, session, transportOrigin]);

  const refresh = React.useCallback(async () => {
    if (!client) return;
    setKeys(await client.listKeys());
  }, [client]);

  useEffect(() => { refresh(); }, [refresh]);

  const activeKeys = keys.filter((k) => k.authorization === 'active');
  const selectedKey = activeKeys.find((k) => k.keyId === selectedKeyId) ?? null;

  async function handleSignAndReturn() {
    // Defense in depth, not the primary gate -- the render logic below
    // already refuses to reach this button at all when returnToAuthorized
    // is false. Re-checked here too since this is the one function that
    // actually performs the redirect.
    if (!client || !selectedKey || !identityHash || !semanticNamespace || !state || !returnToUrl || !returnToAuthorized) return;
    setSigning(true);
    setNotice(null);
    try {
      if (selectedKey.localAvailability !== 'available-unlocked') {
        const unlocked = await client.unlockKey(selectedKey.keyId, unlockPassphrase);
        if (!unlocked) {
          setNotice('Wrong passphrase for that key.');
          setSigning(false);
          return;
        }
      }
      const timestamp = Date.now();
      const payload = {
        op: 'netget-claim-gateway',
        gatewayId,
        namespace: semanticNamespace,
        identityHash,
        keyId: selectedKey.keyId,
        challenge,
        timestamp,
      };
      const signature = await client.signWithKeychainKey(selectedKey.keyId, normalizeProofMessage(payload));

      const target = new URL(returnToUrl.toString());
      target.searchParams.set('namespace', semanticNamespace);
      target.searchParams.set('identityHash', identityHash);
      target.searchParams.set('keyId', selectedKey.keyId);
      target.searchParams.set('signature', signature);
      target.searchParams.set('timestamp', String(timestamp));
      target.searchParams.set('state', state);
      if (target.origin === window.location.origin) {
        // The claim was started, and is signed, at THIS origin: go back inside the app. A full
        // page load here drops the in-memory session, and the person lands signed out.
        navigate(`${target.pathname}${target.search}${target.hash}`);
      } else {
        window.location.href = target.toString();
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Signing failed.');
      setSigning(false);
    }
  }

  const shellSx = { minHeight: 'var(--gui-layout-min-height, 100vh)', display: 'flex', flexDirection: 'column' as const, alignItems: 'center', px: 3, py: 6, boxSizing: 'border-box' as const };

  if (!gatewayId || !challenge || !state || !returnTo || !returnToUrl) {
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'error.main' }}>
            This link is missing required claim details. Go back to your gateway's setup page and try again.
          </Typography>
        </Box>
      </Box>
    );
  }

  // `returnToAuthorized` is null while the server round-trip above is
  // still in flight -- shown as a neutral, brief wait rather than
  // flashing the "blocked" message first and then replacing it once the
  // real answer comes back.
  if (returnToAuthorized === null) {
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Verifying this claim link…
          </Typography>
        </Box>
      </Box>
    );
  }

  // Checked before authentication, and before anything about the key
  // picker renders at all -- an untrusted returnTo is refused outright,
  // never merely flagged alongside a working sign flow.
  if (!returnToAuthorized) {
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'error.main' }}>
            This link would return your signed claim to an untrusted destination ({returnToUrl.origin}) and has been
            blocked. Go back to your gateway's setup page and try again.
          </Typography>
        </Box>
      </Box>
    );
  }

  if (!ctx?.authenticated || !client) {
    // role=cleaker/monad=... only matter to this repo's own
    // demo/claimFlow.main.tsx harness (two roles served from the same
    // bundle on two ports, disambiguated by query params since there's
    // no separate real hostname or SeedSessionProvider config in that
    // setup) -- harmless and unread by any real deployment, where
    // local.cleaker is its own actual host with its own fixed
    // transportOrigin. Carried through here so signing in doesn't
    // silently fall back to that demo's default monad origin, which
    // is what the earlier version of this link did.
    const carryParams = new URLSearchParams();
    carryParams.set('next', window.location.href);
    carryParams.set('role', 'cleaker');
    const currentMonadParam = new URLSearchParams(window.location.search).get('monad');
    if (currentMonadParam) carryParams.set('monad', currentMonadParam);
    const signInHref = `/?${carryParams.toString()}`;
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>Sign in first to claim this gateway.</Typography>
          <Typography component="a" data-gui-node-id={`${nodeId}.signin`} href={signInHref} variant="body2" sx={{ color: 'primary.main', textDecoration: 'none', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}>
            Sign in →
          </Typography>
        </Box>
      </Box>
    );
  }

  let returnToOrigin = returnTo;
  try { returnToOrigin = new URL(returnTo).origin; } catch { /* keep raw string as a fallback */ }

  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      sx={shellSx}
    >
      <Box sx={{ width: '100%', maxWidth: 480 }}>
        <Typography variant="h6" data-gui-node-id={`${nodeId}.heading`} sx={{ mb: 1 }}>Claim gateway</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          Signing as <strong>{semanticNamespace}</strong> for gateway <strong>{gatewayId}</strong>, returning to{' '}
          <strong>{returnToOrigin}</strong>.
        </Typography>

        {notice && (
          <Typography variant="body2" sx={{ color: 'warning.main', mb: 1 }}>{notice}</Typography>
        )}

        {activeKeys.length === 0 ? (
          <Box>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
              No active keychain key available on this device. Add one from your keychain, then come back here (your browser's back button returns to this exact page).
            </Typography>
            <Typography component={Link} to="/keychain" variant="body2" sx={{ color: 'primary.main', textDecoration: 'none', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}>
              Open keychain →
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
            {activeKeys.map((k) => (
              <Box
                key={k.keyId}
                onClick={() => setSelectedKeyId(k.keyId)}
                sx={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  border: '1px solid', borderColor: k.keyId === selectedKeyId ? 'primary.main' : 'divider',
                  borderRadius: 1, px: 1.5, py: 1, cursor: 'pointer',
                }}
              >
                <Typography variant="body2">{k.label || k.keyId}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {k.localAvailability === 'available-unlocked' ? 'unlocked' : 'locked'}
                </Typography>
              </Box>
            ))}
          </Box>
        )}

        {selectedKey && selectedKey.localAvailability !== 'available-unlocked' && (
          <TextField
            data-gui-node-id={`${nodeId}.passphrase`}
            type="password"
            label="Passphrase"
            size="small"
            fullWidth
            value={unlockPassphrase}
            onChange={(e) => setUnlockPassphrase(e.target.value)}
            sx={{ mb: 2 }}
          />
        )}

        <Button
          disabled={!selectedKey || signing}
          onClick={handleSignAndReturn}
          data-gui-node-id={`${nodeId}.confirm`}
        >
          {signing ? 'Signing…' : 'Sign and continue'}
        </Button>
      </Box>
    </Box>
  );
};

// me.netget.mainserver.logs' own sign-in — same cross-origin shape as
// CleakerNetgetClaimView right above (a real Ed25519 signature can only
// ever happen where the keychain actually lives), but for a much lower-
// stakes action: proving "I am this already-registered admin, right
// now" to unlock a real session token, not becoming an owner. Genuinely
// simpler than the claim flow because of that: no server-issued
// challenge arrives via the URL (there's no claim-challenge concept for
// this action at all) -- this view fetches its OWN challenge from
// netget directly, cross-origin, once it knows which identity is
// signing, and can also exchange the signature for a session token
// itself in the same cross-origin round trip, so only one opaque,
// short-lived, non-secret value (the session token) ever has to travel
// back through the URL -- never a raw signature or challenge.
const CleakerNetgetAdminSignView: React.FC<DocumentPageProps> = ({ 'data-gui-node-id': nodeId = 'GUI.window.layout.content.netget.sign', 'data-gui-component': nodeComponent = 'Sign' }) => {
  const ctx = useOptionalSeedSessionContext();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') || '';
  // Anti mix-up token — same role, same non-secret handling as
  // gatewaySetupSession.ts's own `state` for the claim flow (see that
  // file's own comment on SetupSessionRecord.state for the full
  // reasoning): minted by whoever started this attempt (LogsView, client-
  // side — there is no server-side "waiting session" here the way the
  // claim flow has one), carried through this view UNCHANGED, never
  // inspected or signed. Its OWN check happens back where it was minted
  // (LogsView, against what it stored before redirecting here) — this
  // view's only job is to not lose it in transit.
  const state = searchParams.get('state') || '';

  const returnToUrl = React.useMemo(() => {
    try { return returnTo ? new URL(returnTo) : null; } catch { return null; }
  }, [returnTo]);

  const [client, setClient] = useState<KeychainClient | null>(null);
  const [keys, setKeys] = useState<KeychainKey[]>([]);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);

  const identityHash = ctx?.identityHash ?? null;
  const semanticNamespace = ctx?.semanticNamespace ?? null;
  const session = ctx?.session ?? null;
  const transportOrigin = ctx?.transportOrigin ?? '';

  // Two DIFFERENT jobs, easy to conflate: (1) this resolves WHERE to send
  // the cross-origin admin-session calls below (netget's own origin) --
  // still needed as a fetch target regardless of trust; (2) whether that
  // destination is trustworthy at all. This flow has no server-side
  // "waiting session" until a challenge is actually requested (unlike
  // CleakerNetgetClaimView's gatewaySetupSession.ts-backed one), so there
  // is nothing for an upfront, verified check to consult yet -- the real
  // trust decision instead happens where a genuine session record DOES
  // exist: adminSession.ts commits each challenge to the exact
  // returnOrigin/returnPath supplied when it's requested (see the
  // challenge/verify calls below), and refuses to mint a session if verify
  // time doesn't match. This client-side guess stays only as an early,
  // best-effort heads-up (same fetch/parse as CleakerNetgetClaimView's own
  // allowedReturnOrigin, kept separate rather than shared: this is the
  // only other call site, and duplicating ~20 lines once is clearer than a
  // premature shared abstraction) -- it is not, and no longer needs to be,
  // the actual security boundary.
  const [allowedReturnOrigin, setAllowedReturnOrigin] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${window.location.origin}/main-server-namespace`, { cache: 'no-store' });
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        const mainServerName = typeof body?.mainServerName === 'string' ? body.mainServerName.trim() : '';
        const isLocalMesh = !mainServerName || /^(localhost|127\.0\.0\.1|local|local\..+)$/i.test(mainServerName);
        // Same fix, same reasoning as netgetSetupClient.ts's own
        // localCleakerOrigin(): scheme comes from THIS page's own
        // window.location.protocol, never a hardcoded 'http://' literal --
        // that literal here mismatches the moment this page loads over
        // https, making the /admin-session/challenge and /admin-session/verify
        // fetches below target the wrong origin (or a scheme mismatch that
        // fails outright) in exactly the deployment shape this fix exists for.
        const netgetOrigin = isLocalMesh
          ? `${window.location.protocol}//local.netget`
          : /^https?:\/\//i.test(mainServerName) ? mainServerName.replace(/\/+$/, '') : `https://${mainServerName}`;
        if (!cancelled) setAllowedReturnOrigin(new URL(netgetOrigin).origin);
      } catch {
        // Leave allowedReturnOrigin null -- returnTo, and the cross-origin
        // challenge/verify calls below, stay refused.
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const returnToAuthorized = !!returnToUrl && !!allowedReturnOrigin && returnToUrl.origin === allowedReturnOrigin;

  useEffect(() => {
    if (!identityHash || !semanticNamespace || !session?.signPayload) {
      setClient(null);
      return;
    }
    const signPayload = session.signPayload.bind(session);
    setClient(createKeychainClient({
      endpoint: transportOrigin,
      namespace: semanticNamespace,
      rootSigner: { identityHash, signPayload },
    }));
  }, [identityHash, semanticNamespace, session, transportOrigin]);

  const refresh = React.useCallback(async () => {
    if (!client) return;
    setKeys(await client.listKeys());
  }, [client]);

  useEffect(() => { refresh(); }, [refresh]);

  const activeKeys = keys.filter((k) => k.authorization === 'active');
  const selectedKey = activeKeys.find((k) => k.keyId === selectedKeyId) ?? null;

  async function handleSignAndReturn() {
    if (!client || !selectedKey || !identityHash || !returnToUrl || !returnToAuthorized || !allowedReturnOrigin) return;
    setSigning(true);
    setNotice(null);
    try {
      if (selectedKey.localAvailability !== 'available-unlocked') {
        const unlocked = await client.unlockKey(selectedKey.keyId, unlockPassphrase);
        if (!unlocked) {
          setNotice('Wrong passphrase for that key.');
          setSigning(false);
          return;
        }
      }

      // returnOrigin/returnPath commit THIS challenge to this exact
      // destination server-side (adminSession.ts's own
      // issueAdminSessionChallenge) -- verify below must present the same
      // values, or the server refuses to mint a session, regardless of
      // what allowedReturnOrigin's own client-side guess concluded above.
      // Real defense against the destination being swapped mid-flow, not
      // just a repeat of the same client guess.
      const challengeRes = await fetch(`${allowedReturnOrigin}/admin-session/challenge`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identityHash, returnOrigin: returnToUrl.origin, returnPath: returnToUrl.pathname }),
      });
      const challengeBody = await challengeRes.json().catch(() => null);
      if (!challengeRes.ok || !challengeBody?.challenge) {
        setNotice(challengeBody?.message || 'This identity is not a registered admin of that gateway.');
        setSigning(false);
        return;
      }

      // Signs the raw challenge string directly -- adminSession.ts
      // verifies against exactly this, deliberately not a canonicalized
      // payload object the way the claim flow's normalizeProofMessage is:
      // there is no separate "what is being claimed" to bind alongside
      // "who is proving it," so there is nothing to canonicalize.
      const signature = await client.signWithKeychainKey(selectedKey.keyId, challengeBody.challenge);

      const verifyRes = await fetch(`${allowedReturnOrigin}/admin-session/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          identityHash, namespace: semanticNamespace, keyId: selectedKey.keyId, signature,
          returnOrigin: returnToUrl.origin, returnPath: returnToUrl.pathname,
        }),
      });
      const verifyBody = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || !verifyBody?.sessionToken) {
        setNotice(verifyBody?.message || 'Could not verify that signature.');
        setSigning(false);
        return;
      }

      const target = new URL(returnToUrl.toString());
      if (state) target.searchParams.set('state', state);
      target.searchParams.set('adminSessionToken', verifyBody.sessionToken);
      window.location.href = target.toString();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Signing failed.');
      setSigning(false);
    }
  }

  const shellSx = { minHeight: 'var(--gui-layout-min-height, 100vh)', display: 'flex', flexDirection: 'column' as const, alignItems: 'center', px: 3, py: 6, boxSizing: 'border-box' as const };

  if (!returnTo || !returnToUrl) {
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'error.main' }}>
            This link is missing where to return to. Go back to the page that sent you here and try again.
          </Typography>
        </Box>
      </Box>
    );
  }

  if (!returnToAuthorized) {
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'error.main' }}>
            This link would return your session to an untrusted destination
            {returnToUrl ? ` (${returnToUrl.origin})` : ''} and has been blocked.
          </Typography>
        </Box>
      </Box>
    );
  }

  if (!ctx?.authenticated || !client) {
    const carryParams = new URLSearchParams();
    carryParams.set('next', window.location.href);
    carryParams.set('role', 'cleaker');
    const currentMonadParam = new URLSearchParams(window.location.search).get('monad');
    if (currentMonadParam) carryParams.set('monad', currentMonadParam);
    const signInHref = `/?${carryParams.toString()}`;
    return (
      <Box data-gui-node-id={nodeId} sx={shellSx}>
        <Box sx={{ width: '100%', maxWidth: 480 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>Sign in first to continue as an admin.</Typography>
          <Typography component="a" data-gui-node-id={`${nodeId}.signin`} href={signInHref} variant="body2" sx={{ color: 'primary.main', textDecoration: 'none', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}>
            Sign in →
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component={nodeComponent}
      sx={shellSx}
    >
      <Box sx={{ width: '100%', maxWidth: 480 }}>
        <Typography variant="h6" data-gui-node-id={`${nodeId}.heading`} sx={{ mb: 1 }}>Confirm admin session</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          Signing as <strong>{semanticNamespace}</strong>.
        </Typography>

        {notice && (
          <Typography variant="body2" sx={{ color: 'warning.main', mb: 1 }}>{notice}</Typography>
        )}

        {activeKeys.length === 0 ? (
          <Box>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
              No active keychain key available on this device. Add one from your keychain, then come back here (your browser's back button returns to this exact page).
            </Typography>
            <Typography component={Link} to="/keychain" variant="body2" sx={{ color: 'primary.main', textDecoration: 'none', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}>
              Open keychain →
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
            {activeKeys.map((k) => (
              <Box
                key={k.keyId}
                onClick={() => setSelectedKeyId(k.keyId)}
                sx={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  border: '1px solid', borderColor: k.keyId === selectedKeyId ? 'primary.main' : 'divider',
                  borderRadius: 1, px: 1.5, py: 1, cursor: 'pointer',
                }}
              >
                <Typography variant="body2">{k.label || k.keyId}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {k.localAvailability === 'available-unlocked' ? 'unlocked' : 'locked'}
                </Typography>
              </Box>
            ))}
          </Box>
        )}

        {selectedKey && selectedKey.localAvailability !== 'available-unlocked' && (
          <TextField
            data-gui-node-id={`${nodeId}.passphrase`}
            type="password"
            label="Passphrase"
            size="small"
            fullWidth
            value={unlockPassphrase}
            onChange={(e) => setUnlockPassphrase(e.target.value)}
            sx={{ mb: 2 }}
          />
        )}

        <Button
          disabled={!selectedKey || signing}
          onClick={handleSignAndReturn}
          data-gui-node-id={`${nodeId}.confirm`}
        >
          {signing ? 'Signing…' : 'Sign and continue'}
        </Button>
      </Box>
    </Box>
  );
};

// CleakerNetgetView — Netget's own real views (MainServerView, GatewaySetup)
// mounted inside this SAME Layout, at /netget, reading the ONE shared
// confirmed context GUI already resolves (see
// verifiedCleakerRoot.ts) -- never a second, independently-guessed
// gateway address. No new frontend, no new login, no new claim mechanism:
// GatewaySetup's own existing checking→unclaimed→claim flow already
// redirects to CleakerNetgetClaimView above for keychain signing, and
// `/netget` is already in gatewaySetupSession.ts's own
// ALLOWED_CLAIM_RETURN_PATHS -- this integration was anticipated, not
// newly invented.
//
// `netget.available` is Netget's OWN, independently-checked signal
// (probeNetgetGateway -- /gateway-identity, a route that only exists on a
// real netget backend) -- NOT inferred from the Monad surface being
// compatible. A Monad can run its own local context with no gateway in
// front of it at all; this view's "no gateway available" state reflects
// that fact directly rather than assuming one implies the other.
//
// A grant-admin panel (gatewayAuthorityClient.ts's grantAdmin/revokeAdmin/
// transferOwner -- documented in its own header as "not yet wired into
// any admin-panel UI") is deliberately NOT built here yet: that changes
// authority, not just visibility, and belongs in its own pass, verified
// against disposable infrastructure rather than this installation's real
// gateway. This pass only reads and displays.
const CleakerNetgetView: React.FC<DocumentPageProps & { netget: { endpoint: string; available: boolean; gatewayId: string | null } }> = ({ netget, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.netget', 'data-gui-component': nodeComponent = 'Netget' }) => {
  // The setup code and the claim go to the gateway at THIS page's own origin, and to nowhere else. An
  // endpoint that came from a name (a namespace Beatle resolved, a verified root) is good enough to
  // READ a status from, but the setup code is what makes a claim as trustworthy as one made at the
  // machine's terminal: it is not sent to a destination just because its name looks right.
  const ownOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const canClaimHere = isOwnGatewayOrigin(netget.endpoint, ownOrigin);
  const setupClient = useMemo(
    () => (netget.available && canClaimHere
      ? createNetgetSetupClient(netget.endpoint, {
          returnPath: '/netget',
          // the gateway answers at this very origin: the claim is signed here, in this session
          signHere: true,
        })
      : null),
    [netget.endpoint, netget.available, canClaimHere],
  );
  // GatewaySetup is mounted embedded, in THIS SAME react-router tree --
  // passed down so its own redirect to the Cleaker-origin sign view can
  // use client-side navigation instead of a real browser reload. See
  // GatewaySetup's own onNavigateSameOrigin doc comment for why a plain
  // window.location.href there silently signed people back out mid-claim
  // (this app's session lives in memory only, and a full reload remounts
  // the whole tree, SeedSessionProvider included) -- confirmed live.
  const navigate = useNavigate();

  if (!netget.available) {
    return (
      <Box data-gui-node-id={nodeId} data-gui-component={nodeComponent} sx={{ p: 3, width: '100%' }}>
        <Typography variant="h5" data-gui-node-id={`${nodeId}.heading`} sx={{ fontWeight: 700, mb: 1 }}>Netget</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          No Netget gateway is available in this context yet.
        </Typography>
      </Box>
    );
  }

  return (
    <Box data-gui-node-id={nodeId} data-gui-component={nodeComponent} sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <MainServerView data-gui-node-id={`${nodeId}.status`} endpoint={netget.endpoint} namespaceRootUrl={netget.endpoint} />

      {!canClaimHere && (
        <Typography variant="body2" data-gui-node-id={`${nodeId}.setup`} sx={{ color: 'text.secondary', maxWidth: 560 }}>
          Claiming is not available through this address: it does not serve this gateway itself, so no setup
          code is sent from here. Open the gateway at its own address to claim it.
        </Typography>
      )}

      {setupClient && (
        <GatewaySetup
          data-gui-node-id={`${nodeId}.setup`}
          endpoint={netget.endpoint}
          onSubmitSetupCode={setupClient.onSubmitSetupCode}
          onVerifySetupCode={setupClient.onVerifySetupCode}
          resolveCleakerClaimUrl={setupClient.resolveCleakerClaimUrl}
          onCommitClaim={setupClient.onCommitClaim}
          onNavigateSameOrigin={(pathWithQuery) => navigate(pathWithQuery)}
        />
      )}
    </Box>
  );
};

// Mounts the REAL Layout/LeftBar once for Cleaker's own navigation (/,
// /users, /blockchain, /url, /keychain) -- nested <Routes> inside one
// Layout instance, so it never remounts across these pages.
// Users/Blockchain/URL come from useCleakerRootSidebar (the .me-backed
// composition: the VISITED namespace's own public root scope first --
// readable with or without a session -- then the authenticated identity's
// own preferences layered on top if signed in, with these JS labels as
// the last-resort fallback). Keychain and Netget are added via Layout's
// own native `elements` merge (LeftBar.tsx's mergeLeftSidebarCollections)
// since Keychain is a client auth-state fact, not shared .me structure --
// its real gate is still `authenticated` here, never whether it happens
// to be visible in some namespace's own declared sidebar.
// /keychain/claim and /keychain/admin-sign are deliberately NOT nested
// here -- they stay separate sibling routes (CleakerRoutes below),
// unchanged.
const GUI: React.FC<NamespaceProps> = (props) => {
  const ctx = useOptionalSeedSessionContext();
  // A wide view (BranchPanes: the keychain's rail branches) asks the focus box for the whole width; it brings its own index.
  const [focusWide, setFocusWide] = useState(false);
  // …and a page that draws rail branches side by side (BranchPanes) takes over those rail items while it is shown.
  const [railBranches, setRailBranches] = useState<RailBranchHost | null>(null);
  // …and writes its open branches into the address as .me paths (the address is then the one trail: no pane headers)
  const [addressBranches, setAddressBranches] = useState<AddressBranchesHost | null>(null);
  // …and the same two for a site's own tree, out of its BRAND (netget: Gateway · Monad mesh · Namespaces): its icons are
  // the brand capsule's, its open walks are written in the brand's address
  const [brandBranches, setBrandBranches] = useState<BrandBranchHost | null>(null);
  const [brandAddressBranches, setBrandAddressBranches] = useState<AddressBranchesHost | null>(null);
  const hoveredBranch = useBranchHover();
  const addressBranchProps = addressBranches && addressBranches.branches.length ? {
    branches: addressBranches.branches, branchTones: addressBranches.tones, branchFocus: addressBranches.focus, onGoBranch: addressBranches.go,
    hoveredBranch, onHoverBranch: setBranchHover,
  } : {};
  const brandAddressBranchProps = brandAddressBranches && brandAddressBranches.branches.length ? {
    branches: brandAddressBranches.branches, branchTones: brandAddressBranches.tones, branchFocus: brandAddressBranches.focus, onGoBranch: brandAddressBranches.go,
    hoveredBranch, onHoverBranch: setBranchHover,
  } : {};
  const session = ctx?.session ?? null;
  const authenticated = ctx?.authenticated ?? false;
  // Same derivation QRConnect/UsersView already use for
  // "which namespace is this page" -- the explicit `cleakerEndpoint` prop,
  // never the session's own namespace, so signing in or out can't move it,
  // and never window.location either (see requireCleakerEndpoint's own
  // doc comment for why that guess was removed).
  const resolvedEndpoint = requireCleakerEndpoint(props.cleakerEndpoint);
  const namespaceRootLabel = deriveNamespaceRootLabel(resolvedEndpoint);

  // The position badge now lives in the left bar (see `positionBadge` below), so the search field no longer shares its
  // row with it and nothing has to fade out when it expands.

  // A real, verified transport for the sidebar's public read -- seeded
  // ONCE from window.location, not re-derived on every render (this isn't
  // a user-facing switcher; Beatle above the credentials form already
  // owns "let the user explore/switch what's on screen." See
  // verifiedCleakerRoot.ts for what "verified" actually checks).
  // A story or a test may give the reading its own fetch (ConnectionSeams); production passes nothing.
  const connectionSeams = React.useContext(ConnectionSeamsContext);
  const rootSeed = useMemo<CleakerRootSeed>(() => {
    // The namespace (`namespaceRootLabel`) is a name; where its reads go is chosen separately. netget's
    // App.jsx passes cleakerEndpoint="http://local.cleaker" literally, regardless of the scheme the
    // browser loaded this page over -- probing a mismatched origin from an https-loaded page is mixed
    // content, silently blocked, and indistinguishable from the destination being down. So when this
    // page is loaded from a door of the namespace (its own host, www.<ns>, <handle>.<ns>), the reads use
    // this page's own origin -- never a https://<ns> built from the name, which from another door is a
    // different origin the gateway refuses -- and at a door other than the namespace's own host the choice
    // is checked against what the transport answers (see pickRootTransport / expectNamespace).
    const picked = pickRootTransport({
      label: namespaceRootLabel,
      resolvedEndpoint,
      page: typeof window !== 'undefined' ? { origin: window.location.origin, hostname: window.location.hostname } : null,
    });
    return connectionSeams.fetchImpl ? { ...picked, fetchImpl: connectionSeams.fetchImpl } : picked;
    // Intentionally NOT re-created when resolvedEndpoint/namespaceRootLabel
    // change across renders -- a one-time seed, not a live binding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const verifiedRoot = useVerifiedCleakerRoot(rootSeed);

  // What is behind this door, layer by layer. Distinct from verifiedRoot: that one answers "is the root confirmed",
  // this one answers WHICH layer (nginx / backend / monad) is missing when it is not, and tells "nothing there"
  // (off, grey) from "something answered and refused" (error, red) by who produced the response.
  const doorLayers = useDoorLayers({
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    monadTransport: verifiedRoot.transportOrigin,
    fetchImpl: connectionSeams.fetchImpl,
  });
  const monadOff = doorLayers.monad === 'off';
  const monadChecking = doorLayers.monad === 'checking';
  // The root is verified once, at mount, and a first failure used to stay a failure for the life of the page: a monad
  // that came up AFTER the page loaded left the QR red until a reload. When the layers say the monad is up and the
  // root is not confirmed, verify it again.
  const monadUp = doorLayers.monad === 'up';
  React.useEffect(() => {
    if (monadUp && verifiedRoot.status !== 'confirmed') verifiedRoot.promote(rootSeed);
    // Only the monad coming up triggers it; the verification itself moves `verifiedRoot.status`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monadUp]);

  // The persistent "where am I" position — namespace/identity + the CURRENT route's path — shown at the
  // shell level (below) so it survives navigation instead of only existing on the Landing page's own QR.
  // Three things kept separate, per the review that asked for this: WHICH namespace is queried
  // (namespaceRootLabel / session.semanticNamespace), WHICH node within it (location.pathname), and WHO
  // is authenticated (session — never re-derived from the path itself, e.g. visiting /@someone must not
  // read as "signed in as someone"). One expression, one QR value, both built from the SAME three parts
  // here — not two independent derivations that could drift (the earlier gap this closes).
  const routerLocation = useLocation();
  const routerNavigate = useNavigate();
  // Case 2 (a site over the namespace, props.site): the browser's URL is the SITE's place and stays it. A place of the
  // namespace (its keys, wallet, .me…) is held here instead and drawn over the site page, so the position reads
  // `namespace/place @ site/page` -- two channels, two values. null: nothing of the namespace is open over the page.
  const siteOwnRoutes = useMemo(
    () => (props.site && props.document ? flattenGuiDocument(props.document as any).map((e) => e.route).filter(Boolean).map(String) : null),
    [props.site, props.document],
  );
  // A site whose document declares its own page at "/" (netget on the machine's door, 127.0.0.1/): that page is the
  // site's home, in place of the namespace's landing. The QR stays the person's, at its corner; nothing else changes.
  const siteHomeId = useMemo(
    () => (props.site && props.document ? flattenGuiDocument(props.document as any).find((e) => e.route === '/' && e.component && e.component !== 'Landing')?.id ?? null : null),
    [props.site, props.document],
  );
  const [namespacePlace, setNamespacePlace] = useState<string | null>(null);
  // The identity's own pages: on a site they open in the namespace's own tab (its origin), never over the site's page.
  const privateRoutes = useMemo(() => ['/.me', ...PERSONAL_ENTRIES.map((e) => e.to)], []);
  const openNamespaceTab = useCallback((to: string) => {
    const href = namespaceTabHref({ root: namespaceRootLabel, origin: props.namespaceOrigin, to });
    // its own browsing context: no opener back to the site, no referrer naming where it came from
    if (href && typeof window !== 'undefined') window.open(href, '_blank', 'noopener,noreferrer');
  }, [namespaceRootLabel, props.namespaceOrigin]);
  const navigate = useCallback(((to: any, options?: any) => {
    if (siteOwnRoutes && typeof to === 'string' && isPrivatePlace(privateRoutes, to)) { openNamespaceTab(to); return; }
    if (siteOwnRoutes && typeof to === 'string') {
      const over = namespacePlaceOver(siteOwnRoutes, to);
      // With a session the namespace's root (its landing) IS the QR and its tree: nothing to draw over the page, so going
      // to it closes what was open (it used to open an empty layer the QR could not close).
      if (over !== null && authenticated && (over.split(/[?#]/)[0] || '/') === '/') { setNamespacePlace(null); return; }
      setNamespacePlace(over);
      if (over !== null) return;
    }
    routerNavigate(to, options);
  }) as ReturnType<typeof useNavigate>, [siteOwnRoutes, routerNavigate, privateRoutes, openNamespaceTab, authenticated]);
  // what the namespace's parts read as "where": the place open over the page, else the page itself
  const location = useMemo(() => {
    if (!namespacePlace) return routerLocation;
    const url = new URL(namespacePlace, 'http://place.invalid');
    return { ...routerLocation, pathname: url.pathname, search: url.search, hash: url.hash };
  }, [namespacePlace, routerLocation]);
  // The theme launcher's gear opens the theme settings as a page of this shell, not a dialog.
  const openThemeSettings = useCallback(() => navigate(GUI_THEMES_ROUTE), [navigate]);
  const openGuiPage = useCallback((route: string) => navigate(route), [navigate]);
  // Where the address starts in the top bar: the axis the page under it starts on too (addressAxis.ts).
  const axis = useAddressAxis();
  // On the namespace, Sign in goes to its root (`/`), where the document already serves the Landing (QR + form).
  // `/.me` is the same identity page at its own address (the top-bar / "Open your .me" links still use it).
  // Both are content, not a modal: the rail QR must not open a panel there, because Sign in would only close it.
  // Other namespace routes still open the identity panel (status, corners). Sidebar options that go to the
  // namespace render in the content area. On an app, those same options open as a modal (AppShell).
  const IDENTITY_ROUTE = '/.me';
  // The surface is the browser's path. useLocation alone misses a history.pushState (the router
  // does not hear it); popstate and the router's own navigations both land here.
  const [surfacePath, setSurfacePath] = useState(location.pathname);
  useEffect(() => { setSurfacePath(namespacePlace ? location.pathname : window.location.pathname); }, [location.pathname, namespacePlace]);
  useEffect(() => {
    // the browser went back or forward: that moves the page, and what was open over it closes
    const sync = () => { setNamespacePlace(null); setSurfacePath(window.location.pathname); };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  // "/" is the landing unless the site has its own home there; /.me is the landing by its own address either way
  const isNamespaceLanding = surfacePath === IDENTITY_ROUTE || (!siteHomeId && surfacePath === '/');

  // The QR shell's state (stage, open .GUI node, card, search) lives in useQrShell (qrShell.ts, Address-Design.md §13),
  // called below once the shell's context (entriesInRail, bareLanding) is known.
  // The landing card's address editor, handed up while the card is docked into the shell (signed in on the namespace's
  // own page): the docked QR's menu draws the pencil with it.
  const [shellAddressEditor, setShellAddressEditor] = useState<{ value: string; onChange: (typed: string) => string | undefined } | null>(null);
  const treeSearch = useQrTreeSearch();
  const facebook = useFacebookConnect(authenticated && session?.semanticNamespace ? String(session.semanticNamespace) : null);
  const qrCellRef = useRef<HTMLElement>(null);
  const [qrHome, setQrHome] = useState<'center' | 'corner'>('center');
  // centred: the QR.me alone until pressed; pressed, its first level under it (signing in opens it)
  const [homeOpen, setHomeOpen] = useState(false);
  const [identityCorner, setIdentityCorner] = useState<MarkCorner>(() => (
    readQrMePosition(undefined, props.identityCorner ?? 'top-left')
  ));
  const [brandAt, setBrandAt] = useState<MarkCorner | undefined>(() => readBrandPosition() ?? undefined);
  const brandShownRef = useRef<MarkCorner | null>(null);
  const moveIdentityCorner = useCallback((corner: MarkCorner) => {
    writeQrMePosition(corner);
    setIdentityCorner(corner);
    // Pin the current brand so placeMarks stays uncoupled. Collision/swap is
    // resolved by PositionGrid.arrangeMove, which may also call moveBrandCorner.
    setBrandAt((prevBrand) => {
      const at = prevBrand ?? brandShownRef.current;
      if (at && at !== corner) {
        writeBrandPosition(at);
        return at;
      }
      return prevBrand;
    });
  }, []);
  const moveBrandCorner = useCallback((corner: MarkCorner) => {
    writeBrandPosition(corner);
    setBrandAt(corner);
  }, []);
  const [barModes, setBarModes] = useState(() => readBarModes(undefined, documentBarModes()));
  // A site (props.site) starts without side bars; what the person stored still wins. Re-applied when it changes (the
  // document, and with it `site`, can be offered after the shell mounted).
  useEffect(() => {
    const stored = readStoredBarModes();
    const authored = documentBarModes();
    setBarModes((prev) => ({
      ...prev,
      left: stored.left ?? (props.site ? 'off' : authored.left),
      right: stored.right ?? (props.site ? 'off' : authored.right),
    }));
  }, [props.site]);
  const chooseBarMode = useCallback((id: LayoutBarId, mode: BarMode) => {
    writeBarMode(id, mode);
    setBarModes((prev) => ({ ...prev, [id]: mode }));
  }, []);
  // The .GUI state read from the session (ThemeKernelMirror / useGuiStateSync): applied as the person's own choice.
  const applyIdentityCorner = useCallback((corner: MarkCorner) => {
    writeQrMePosition(corner);
    setIdentityCorner(corner);
  }, []);
  const applyBarModes = useCallback((bars: Record<string, string>) => {
    setBarModes((prev) => {
      const next = { ...prev } as Record<string, BarMode>;
      for (const [id, mode] of Object.entries(bars)) {
        if (id in next && (mode === 'off' || mode === 'on' || mode === 'expanded')) { writeBarMode(id as LayoutBarId, mode); next[id] = mode; }
      }
      return next as typeof prev;
    });
  }, []);
  // The namespace the person selected (the card's typed root, a story control, or one a door already answered for).
  // Naming it is not a confirmation: until this page answers for it, the position stays `namespace @ surface`.
  const [selectedNamespace, setSelectedNamespace] = useState<string | null>(() => {
    const start = String(props.initialNamespace || '').trim();
    return start || null;
  });
  useEffect(() => {
    const next = String(props.initialNamespace || '').trim();
    if (!next) return;
    setSelectedNamespace(next);
  }, [props.initialNamespace]);
  // A path typed into the card's address (`me://ns/path`) moves the position (QR ring, top bar) there, not the browser URL
  // (the path is a node of the namespace, not a route). The app's own `semanticPath` takes over again when it changes.
  const [semanticPathOverride, setSemanticPathOverride] = useState<string | null>(null);
  useEffect(() => { setSemanticPathOverride(null); }, [props.semanticPath]);
  const shownSemanticPath = semanticPathOverride ?? props.semanticPath ?? '/';
  const handleSemanticPathSelected = useCallback((path: string) => {
    const next = String(path || '').trim();
    setSemanticPathOverride(next ? (next.startsWith('/') ? next : '/' + next) : '/');
  }, []);
  // The card also records the choice as the selected link. Prefer that name when it is not merely
  // this page's address, so the shell follows the card even if the typed-root callback was reset.
  const linkNamespace = String(ctx?.selectedLink?.namespace || '').trim();
  const selectedFromLink = linkNamespace && linkNamespace.toLowerCase() !== String(namespaceRootLabel || '').toLowerCase()
    ? linkNamespace
    : '';
  const positionNaming = {
    authenticated: authenticated ? session?.semanticNamespace : null,
    selected: selectedFromLink || selectedNamespace,
    root: {
      status: monadOff ? 'off' : verifiedRoot.status,
      cleakerEndpoint: verifiedRoot.cleakerEndpoint,
      answeredNamespace: verifiedRoot.answeredNamespace,
      confirmedLabel: verifiedRoot.confirmedLabel,
      lastAttemptFailed: verifiedRoot.lastAttemptFailed,
    },
    guess: namespaceRootLabel,
  };
  const positionIdentity = shownNamespace({ ...positionNaming, guessIsProvisional: props.namespaceSource === 'address' });
  // the same, without the guess: '' while nothing (identity, link, the root's answer) has named the namespace
  const positionAnswered = shownNamespace({ ...positionNaming, guessIsProvisional: true });
  // Nothing has said which namespace this is yet (it was only the address): say so, do not name the hostname.
  const resolvingNamespace = !positionIdentity;
  // The position, written as the NRP writes it (`namespace/path @ surface`), abbreviated to `namespace/path` only when the
  // page's own origin is CHECKED to answer for that namespace (verifiedRoot). positionExpression.ts.
  const positionComposed = composePosition({
    namespace: positionIdentity,
    // the SEMANTIC path only: not where the GUI navigated, which is no node of the namespace
    path: shownSemanticPath,
    // the page's exact place: path, query and fragment are part of the surface
    page: typeof window !== 'undefined' ? window.location : null,
    // a site over the namespace: its path is the site's place, written after ` @ `
    site: Boolean(props.site),
    root: {
      status: monadOff ? 'off' : verifiedRoot.status,
      cleakerEndpoint: verifiedRoot.cleakerEndpoint,
      answeredNamespace: verifiedRoot.answeredNamespace,
      confirmedLabel: verifiedRoot.confirmedLabel,
      lastAttemptFailed: verifiedRoot.lastAttemptFailed,
    },
  });
  // nothing answered: only `where` (the surface is known; no `.me` is shown until one answers)
  const positionUnresolved = unresolvedPosition(typeof window !== 'undefined' ? window.location : null);
  // what is drawn (short) and what is copied/executed (unambiguous: full origin, scheme included). While the door has not
  // answered a declared namespace, only the surface is drawn (no `cleaker.me @ cleaker.me` before `cleaker.me`).
  const positionExpression = drawnPosition({
    compact: positionComposed.compact,
    unresolved: positionUnresolved,
    answered: positionAnswered,
    rootStatus: monadOff ? 'off' : verifiedRoot.status,
  });
  const positionExpressionFull = positionComposed.full;
  // The corner QR names the SELECTED link, the same one the card's QR names (endpointForRoot is shared): the page's own
  // address for its own roots, the chosen host for another root. The GUI route is not part of it (that is the surface;
  // a QR for a link does not carry where the page happens to be).
  const selectedRoot = cardNamespace({
    selected: ctx?.selectedLink?.namespace,
    root: { status: verifiedRoot.status, cleakerEndpoint: verifiedRoot.cleakerEndpoint, answeredNamespace: verifiedRoot.answeredNamespace, confirmedLabel: verifiedRoot.confirmedLabel, lastAttemptFailed: verifiedRoot.lastAttemptFailed },
    address: namespaceRootLabel,
    source: props.namespaceSource ?? 'declared',
  }).namespace;
  const linkEndpoint = endpointForRoot(selectedRoot, {
    resolvedEndpoint,
    localRoot: namespaceRootLabel,
    confirmedRoot: verifiedRoot.confirmedLabel,
  });
  const positionQrValue = useMemo(() => {
    try {
      const authedUsername = authenticated && session?.semanticNamespace
        ? String(session.semanticNamespace).split('.')[0]
        : undefined;
      return linkQrValue({ endpoint: linkEndpoint, namespace: selectedRoot, handle: authedUsername });
    } catch {
      return linkEndpoint;
    }
  }, [linkEndpoint, selectedRoot, authenticated, session?.semanticNamespace]);
  // The exact size the position QRme badge will render at for
  // `positionQrValue` -- read via `resolveTopbarQrSize()` (QR.me.tsx's own
  // exported single source of truth, see its doc comment) so the search
  // icon sitting next to it in the same flex row (below) can be sized to
  // match exactly, instead of a hardcoded 40 that drifts from whatever
  // the badge actually renders at (flagged live 2026-10-02: "no están a
  // la par, no están cuadrados").
  const positionBadgeSize = useMemo(
    () => resolveTopbarQrSize(positionQrValue),
    [positionQrValue],
  );
  // One effective connection state for the position badge, from verifiedRoot ALONE — never from Beatle's
  // own separate channel state. This is deliberate, not an oversight: mixing two independently-updating
  // signals into one ring+label pair is exactly the bug found on the Landing page's own QR (the ring
  // factored a second check the label's text never did, so they could show contradictory things after a
  // real disconnect). verifiedRoot.status is already the one signal both the sidebar and /netget treat as
  // authoritative — reusing it here, rather than adding a second source, is what keeps the ring and the
  // label unable to disagree by construction.
  // A check that answers within CHECKING_SHOWN_AFTER_MS is not drawn as "checking": on load the badge went yellow and
  // the text "resolviendo…" for ~50ms before settling, which read as a flicker. Only a check that takes longer is shown.
  const positionStatus: 'idle' | 'checking' | 'confirmed' | 'error' | 'off' = useSettledChecking(monadOff ? 'off' : verifiedRoot.status);
  const positionStatusLabel = monadOff ? 'No .me here'
    : positionStatus === 'checking' ? 'Checking…'
    : verifiedRoot.status === 'error' ? 'Could not connect'
    : verifiedRoot.status === 'confirmed' ? 'Service answered'
    : '';
  // Three different facts, never one: the service at this link answered; a session is open through it; and its authority
  // was checked. The client can establish the first two. The third has no source here yet, so it is always stated as not
  // verified, and nothing drawn on the badge stands for it.
  // A fourth fact, only when the facts line up: the monad answering at this link is the one this session runs on. It is
  // read from what the transport answered and what the session is (readMonad0), and a probe that failed after an earlier
  // confirmation is not an answer.
  const monadReading = useMemo(() => readMonad0({
    transport: verifiedRoot.transportOrigin,
    answered: verifiedRoot.status === 'confirmed' && verifiedRoot.monad && !monadOff && !verifiedRoot.lastAttemptFailed
      ? { monadId: verifiedRoot.monad.id, monadName: verifiedRoot.monad.name, namespace: verifiedRoot.answeredNamespace, signature: verifiedRoot.signature }
      : null,
    session: authenticated && session ? { transportOrigin: session.transportOrigin, namespace: session.semanticNamespace } : null,
  }), [verifiedRoot.transportOrigin, verifiedRoot.status, verifiedRoot.monad, verifiedRoot.answeredNamespace, verifiedRoot.signature, verifiedRoot.lastAttemptFailed, monadOff, authenticated, session]);
  const linkFacts = [
    positionStatusLabel || 'Not checked',
    authenticated && session?.semanticNamespace ? `Signed in as ${session.semanticNamespace}` : 'No session',
    ...(monadReading.kind === 'monad0' ? ['Your monad0'] : []),
    'Authority not verified',
  ].join(' · ');

  // The gateway is reached at the address this page was loaded from when that address answers it
  // (every host of a namespace -- its root, www, a handle -- is served by the same monad). Browser
  // state is per origin: a session, a local vault, and a same-origin request all belong to the
  // address the person is on, so the claim starts, is signed and returns THERE. Only when this
  // origin does not answer the gateway contract does the verified root's origin stand in.
  const pageOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const [ownGateway, setOwnGateway] = React.useState<{ available: boolean; gatewayId: string | null } | null>(null);
  React.useEffect(() => {
    if (!pageOrigin) return undefined;
    let alive = true;
    probeNetgetGateway(pageOrigin, connectionSeams.fetchImpl).then((check) => { if (alive) setOwnGateway(check); });
    return () => { alive = false; };
  }, [pageOrigin]);
  const netgetForView = ownGateway?.available
    ? { endpoint: pageOrigin, available: true, gatewayId: ownGateway.gatewayId }
    : { endpoint: verifiedRoot.cleakerEndpoint, available: verifiedRoot.netget.available, gatewayId: verifiedRoot.netget.gatewayId };
  // Real provenance for the tree's root: which monad actually answered for
  // this namespace, straight from its own /__surface payload. `selfSignature`
  // is only "the claim is internally consistent" (see checkMonadSurfaceClaim)
  // -- never authority over the namespace. Fields only appear once a probe
  // confirmed something; before that the root honestly declares only its
  // own GUI branch.
  const guiRootProvenance = useMemo(() => {
    const confirmed = verifiedRoot.status === 'confirmed' && verifiedRoot.monad;
    // Short on purpose: what the GUI is, the .me it reads, the monad by NAME.
    // (A monad's raw id is 64 hex characters -- nobody can read it; the name
    // and a short form of the id are enough to tell monads apart.)
    return {
      semanticPath: 'GUI',
      note: 'Generative User Interface',
      ...(confirmed
        ? {
            namespace: namespaceRootLabel,
            monad: { name: verifiedRoot.monad!.name, id: shortMonadId(verifiedRoot.monad!.id) },
            source: verifiedRoot.transportOrigin,
            selfSignature: verifiedRoot.signature,
          }
        : { verification: verifiedRoot.status }),
    };
  }, [verifiedRoot.status, verifiedRoot.monad, verifiedRoot.transportOrigin, verifiedRoot.signature, namespaceRootLabel]);
  useRegisterGuiNode(GUI_ROOT_ID, 'GUI', undefined, guiRootProvenance);
  // At a door the reads NAME their namespace (?namespace=) instead of leaving it to the door: the connection
  // carries them, the request says which tree they are about. They wait for a transport CONFIRMED to serve
  // that namespace (asked the same way) -- a monad that does not honor the parameter answers for the door's
  // namespace, and is not confirmed, so nothing is read from it and no other tree's content is shown. The
  // built-in defaults render meanwhile.
  const namedReads = Boolean(rootSeed.expectNamespace);
  const sidebarTransport = namedReads && verifiedRoot.status !== 'confirmed' ? '' : verifiedRoot.transportOrigin;
  // The root GUI's document plus whatever the app adds on top (netget's pages): one GUI, not two.
  const doc = useMemo<GuiDocument>(() => mergeGuiDocument(GUI_DOCUMENT, props.document), [props.document]);
  const pageRegistry = useMemo(() => ({ ...DOCUMENT_PAGES, ...(props.pages ?? {}) }), [props.pages]);
  // What the document's capability requirements say for the SELECTED link: resolved by the app's resolvers with the session
  // through THAT link, per (link, identity, scope). Nothing one link grants is read for another.
  const capabilityNames = useMemo(() => declaredCapabilities(flattenGuiDocument(doc)), [doc]);
  const capabilityLink = useMemo<CapabilityLink | null>(() => {
    const transport = String(ctx?.transportOrigin || '').trim();
    const namespace = String(ctx?.semanticNamespace || rootSeed.label || '').trim();
    if (!transport || !namespace) return null;
    return { id: ctx?.selectedLinkId || targetKey({ namespace, transport }), namespace, transport };
  }, [ctx?.selectedLinkId, ctx?.transportOrigin, ctx?.semanticNamespace, rootSeed.label]);
  const capabilityResolution = useCapabilityStates({
    resolvers: props.capabilities,
    names: capabilityNames,
    link: capabilityLink,
    session: { authenticated, identityHash: ctx?.identityHash ?? null, me: ctx?.me ?? null },
    scope: props.capabilityScope,
  });
  const { resolved } = useCleakerRootSidebar(rootSeed.label, sidebarTransport, session, { namedNamespace: namedReads, document: doc });

  // A genuine Beatle "connected" resolution re-verifies that SAME
  // namespace here and only promotes it into the shared context on
  // success -- this is what keeps the sidebar (and /netget) from silently
  // drifting from whatever Beatle's own resolution shows in the QR.
  const handleBeatleNamespaceResolved = useCallback((namespace: string) => {
    setSelectedNamespace(namespace);
    // A LOCAL resolution: if the transport this page already confirmed answered for this namespace (or one it is
    // under), that transport is where it is read -- never an https://<name> built from the name, which from this page
    // is another origin (and the reason `namespace @ surface` would stop collapsing at the very door that answered).
    const answered = verifiedRoot.status === 'confirmed' && !verifiedRoot.lastAttemptFailed ? verifiedRoot.answeredNamespace : null;
    const servedHere = !!answered && (namespace === answered || namespace.endsWith(`.${answered}`));
    verifiedRoot.promote({
      label: namespace,
      cleakerEndpoint: servedHere ? verifiedRoot.cleakerEndpoint : cleakerEndpointForNamespace(namespace, rootSeed),
    });
  }, [verifiedRoot.promote, verifiedRoot.status, verifiedRoot.lastAttemptFailed, verifiedRoot.answeredNamespace, verifiedRoot.cleakerEndpoint, rootSeed]);
  // Another host answered for the namespace the card selected: the badge and the corner QR name it too, so the shell
  // shows ONE selected namespace. The page's own shared root is not promoted to it (only this page's gateway answers for
  // that), unlike a local resolution above.
  const handleSelectedNamespaceAnswered = useCallback((namespace: string) => {
    setSelectedNamespace(namespace);
  }, []);
  // The person typed or chose a namespace on the card: the shell names it immediately. That is not a confirmation
  // (verifiedRoot is not promoted). If this page does not answer for it, the layout becomes a site with the brand.
  const handleNamespaceSelected = useCallback((namespace: string) => {
    const next = String(namespace || '').trim();
    setSelectedNamespace(next || null);
  }, []);

  // The left bar's own elements come from the document (`GUI.window.layout.bars.left`): what leads the bar ("back to the
  // start of everything"), then what the namespace declares, then what closes it (a session-gated Keychain,
  // Netget). The document decides which of them exist; the session only decides whether a `requires: session`
  // element is shown.
  const barSlots = leftBarSlots(doc, { authenticated, capabilities: capabilityResolution.states });
  const siteBranches = useMemo(() => (props.branches ? new Set(props.branches.map(String)) : null), [props.branches]);
  const hiddenBarItems = useMemo(() => new Set((props.hideBarItems ?? []).map(String)), [props.hideBarItems]);
  const layoutLeftIcons = useMemo(() => (
    [...barSlots.start, ...resolved.map((r) => r.element), ...barSlots.end]
      .filter((el) => !hiddenBarItems.has(String((el as any)?.props?.id ?? '')))
      .filter((el) => !(el.type === 'link' && el.props.to === '/'))
      .filter((el) => el.type === 'link' && el.props.icon)
      .map((el) => ({ icon: String(el.props.icon), label: String(el.props.label ?? '') }))
  ), [barSlots, resolved, hiddenBarItems]);

  // Routes whose page needs a layer that is off right now: their sidebar link is dimmed (still a link; the page it
  // opens says which layer is missing).
  const offRoutes = new Set(
    flattenGuiDocument(doc)
      .filter((entry) => entry.parentId === 'GUI.window.layout.content' && entry.route && entry.needs && doorBlocks(doorLayers, entry.needs))
      .map((entry) => entry.route as string),
  );

  // What the landing is given. The same object feeds the landing route and the identity card dialog.
  // Case 1 vs 2 is not fixed by which story is open. When this page's own origin answers for the shown
  // namespace, the shell is the namespace's door (no site brand). When the shown namespace is another name
  // (for example cleaker.me typed at localhost:6006), the same shell is a site with .GUI: the brand appears
  // and the namespace sits beside the QR.
  const pageIsTheNamespace = !props.site && Boolean(positionIdentity) && isBoundToPage({
    namespace: positionIdentity,
    pageOrigin,
    root: {
      status: monadOff ? 'off' : verifiedRoot.status,
      cleakerEndpoint: verifiedRoot.cleakerEndpoint,
      answeredNamespace: verifiedRoot.answeredNamespace,
      confirmedLabel: verifiedRoot.confirmedLabel,
      lastAttemptFailed: verifiedRoot.lastAttemptFailed,
    },
  });
  const siteBrand = pageIsTheNamespace ? undefined : props.brand;

  // The namespace's own door, signed out, is the QR.me alone: no top bar, rail, search or corner mark, only the centred QR.me
  // and the way into Settings (as neurons.me's welcome has one centred card). With a session open, on another route, or on
  // an app with its own brand, the shell keeps its bars: they are how the person moves around.
  // A session open at ANY link keeps the bars (selecting another link on the card must not take them away mid-visit).
  const holdsSession = authenticated || (ctx?.openLinks?.length ?? 0) > 0;
  const bareLanding = isNamespaceLanding && !holdsSession && !siteBrand;
  // A site's page, signed out: the QR is still the namespace's root, as on the bare landing -- its 🔍 ⚙ beside it, its
  // Settings unfolding out of it, and its press opening the namespace OVER the page (no floating card). A site with its
  // own page at "/" (netget's dashboard) used to get this only because "/" was the landing.
  const siteSignedOut = Boolean(siteBrand) && !holdsSession;
  // Signed in on the namespace's own page (Case 1, no app brand): the shell unfolds around the session. The QR is the
  // bar's brand (its menu: QR, Settings, Sign out), the identity's own entries (Keys, Wallet, Profile, Contacts) are the
  // left bar's, and the page shows the node, never a second QR card. With an app's brand (Case 2) the card stays
  // compact and the app's bars stay the app's. With a site's brand (Case 2) the QR.me is the same: its paths unfold on
  // its side, the site's pages on the brand's (its capsule, out of the brand); a site starts with its side bars off, so its own bar
  // mode does not hold the QR's paths back.
  const entriesInRail = authenticated && (barModes.left !== 'off' || Boolean(siteBrand));
  // The closed tree model's shell (qrShell.ts): ONE state + ONE reducer for the QR (root), ← / siblings (railview), the
  // open .GUI node and the card; its hook owns Escape, ⌘K, the route change and the session reset.
  const { state: qrShell, dispatch: shellDispatch, view: shellView } = useQrShell({
    entriesInRail,
    // the shell's "QR alone, no rail" case: the bare landing, and a site's page signed out (its press climbs Settings,
    // never a card)
    bareLanding: bareLanding || siteSignedOut,
    pathname: location.pathname,
    landing: isNamespaceLanding,
    openCardTick: treeSearch?.openTick,
    savedStage: readGuiCache(ctx?.identityHash ?? null)?.shell.stage ?? null,
  });
  const applySavedStage = useCallback((stage: GuiStoredStage) => shellDispatch({ type: 'sessionStart', stage }), [shellDispatch]);
  const qrMenuOpen = qrShell.card;
  const qrCapsuleOpen = shellView.railOpen;
  // Case 2: the QR folded back (its own press is the only thing that folds the tree, qrShell 'pressQr') takes what was
  // open over the site page with it -- the QR opens the namespace over the page and closes it again.
  const foldedStage = shellView.shellStage === 'collapsed';
  useEffect(() => { if (foldedStage) setNamespacePlace(null); }, [foldedStage]);
  // the way in (the namespace's landing, open over the page to sign in) closes once the session is open: the page is back,
  // the QR in its corner
  useEffect(() => { if (authenticated) setNamespacePlace((p) => (p === '/' ? null : p)); }, [authenticated]);
  const shellExpanded = shellView.expanded;
  const searchOpen = qrShell.search;
  const guiNode = qrShell.node as GuiSettingsNode | null;
  // The Settings level selects like the rail's branches (Keys, Wallet): each node opens or closes on its own, several can
  // be open together, and every open one is drawn. `guiNode` is the last one opened (the address follows it).
  const [guiOpen, setGuiOpen] = useState<GuiSettingsNode[]>([]);
  // Settings open at its own level with nothing selected (every node closed): its nodes stay beside the QR and the address
  // reads `ns / .gui`, as Keys' level does. Only ← / ⚙ / the QR / Escape climb out of Settings.
  const [guiNoneOpen, setGuiNoneOpen] = useState(false);
  useEffect(() => {
    setGuiNoneOpen(false);
    if (!guiNode) { setGuiOpen([]); return; }
    setGuiOpen((open) => (open.includes(guiNode) ? open : [...open, guiNode]));
  }, [guiNode]);
  const positionUnfolded = guiNode !== null;
  // Collapsed and railview draw no bars: the docked QR (floating at its corner) is the whole chrome.
  const barsHidden = entriesInRail && !shellExpanded;
  // Optical centre without bars (neurons.me's welcome rule): a 16px safe margin plus the device's safe areas, a little more
  // room below than above (collapsing to 0 on a short viewport so nothing clips).
  // Where the signed-in QR lives (dev-env trial): on arrival with nothing open the landing's own QR.me is drawn in the
  // middle; opening a branch docks it to its corner; closing everything leaves it there, small and folded; pressing it
  // there brings the QR.me back to the middle. 🔍 · ⚙ never move (their landing corner, in every state).
  const qrCentered = barsHidden && isNamespaceLanding && !guiNode && qrHome === 'center';
  // the same root with the QR docked in its corner: nothing in the middle; the root's children ride the rail instead
  const homeDocked = barsHidden && isNamespaceLanding && !guiNode && qrHome === 'corner';
  // the docked QR appears out of the centred QR.me and back (one object, qrMorph.ts)
  useQrMorph(qrCellRef, entriesInRail && !qrCentered);
  const bareLandingSx = {
    ...(props.sx && typeof props.sx === 'object' && !Array.isArray(props.sx) ? props.sx : {}),
    pt: 'max(16px, env(safe-area-inset-top))',
    // The form is docked under the QR out of flow: this room below puts the QR + .me unit back at the optical centre (~47%).
    pb: 'calc(max(16px, calc(env(safe-area-inset-bottom) + clamp(0px, 6dvh - 12px, 48px))) + 84px)',
    pl: 'max(16px, env(safe-area-inset-left))',
    pr: 'max(16px, env(safe-area-inset-right))',
  };
  // the landing's QR settings place the site's brand in the same grid as the QR (both marks, both movable)
  const landingProps = { ...props, ...(bareLanding ? { sx: bareLandingSx, startCollapsed: true } : null), shellDocked: entriesInRail, centeredQr: qrCentered, homeOpen, homeHidden: homeDocked, onCenteredQrPress: () => setHomeOpen((o) => !o), onShellAddressEditor: setShellAddressEditor, onBeatleNamespaceResolved: handleBeatleNamespaceResolved, onSelectedNamespaceAnswered: handleSelectedNamespaceAnswered, onNamespaceSelected: handleNamespaceSelected, onSemanticPathSelected: handleSemanticPathSelected, semanticPath: shownSemanticPath, sharedRootStatus: verifiedRoot.status, sharedRootBinding: { cleakerEndpoint: verifiedRoot.cleakerEndpoint, answeredNamespace: verifiedRoot.answeredNamespace, confirmedLabel: verifiedRoot.confirmedLabel, lastAttemptFailed: verifiedRoot.lastAttemptFailed }, doorLayers, doorOff: monadOff, doorChecking: monadChecking, probeDoor: () => probeDoorLayers({ origin: pageOrigin, monadTransport: verifiedRoot.transportOrigin, fetchImpl: connectionSeams.fetchImpl }), qrMenu: { corner: identityCorner, onMoveTo: moveIdentityCorner, onMoveBrand: siteBrand ? moveBrandCorner : undefined, ...(siteBrand ? { otherCorner: brandAt ?? null, layout: { search: true, address: positionExpression || undefined, brand: { label: siteBrand.label, icon: typeof siteBrand.icon === 'string' ? siteBrand.icon : undefined } } } : null), barModes, onChooseBarMode: chooseBarMode } };

  // Every page the document declares under GUI.window.layout.content: what renders and
  // where it is served both come from the document. The GUI's own pages nest (`/GUI`, `/GUI/themes`, ...): every routed
  // part under `content.gui` is a page of the shell too.
  const FOCUS_COLUMN = '34rem';
  // The User Focus Screen Area's column: one stable focus position, the page's children unfolding downward.
  const focusColumnSx = {
              width: '100%', maxWidth: focusWide ? 'none' : FOCUS_COLUMN, minWidth: 0,
              '& > *': { marginLeft: 'auto !important', marginRight: 'auto !important', paddingTop: '0 !important', marginTop: '0 !important', maxWidth: '100%', boxSizing: 'border-box' },
              // a page's own first block (the keychain's card) starts at the focus top too, not 24px under it
              '& > * > :first-of-type': { paddingTop: '0 !important', marginTop: '0 !important' },
              // the .me root as a leaf: its node starts at the focus position and unfolds its tree centred below it
              '& [data-landing-node]': { paddingTop: '0 !important', alignItems: 'center', textAlign: 'center' },
              '& [data-landing-node] > *': { alignSelf: 'center !important', justifyContent: 'center !important' },
            };
  const documentPageRoutes = flattenGuiDocument(doc)
    // a site's own home at "/" takes the landing's place (siteHomeId)
    .filter((entry) => isShellPage(entry) && !(siteHomeId && entry.id !== siteHomeId && entry.route === '/'))
    .map((entry) => {
      const route = documentRoute(entry.route);
      // A page whose layer is off is replaced, here, by the one panel that says which layer is missing -- the
      // same on every route -- instead of each page printing its own error for the same missing thing. The
      // landing is exempt: it is the way in, and shows the panel itself next to the QR.
      const isLanding = entry.id === LANDING_ID || entry.component === 'Landing';
      const blocked = !isLanding && entry.needs && doorBlocks(doorLayers, entry.needs);
      // Until the layer the page needs has been read, the page is not rendered at all (it would show its own
      // "HTTP 404" for the moment it takes to find out).
      const waiting = !isLanding && entry.needs && !blocked && doorPending(doorLayers, entry.needs);
      // The same declaration that offers or hides the link gates the page behind it, so a typed or followed route cannot
      // reach what the bar does not offer. Until the capability is resolved nothing is rendered; once denied the part is
      // either not there (`hide`: the route is one the document does not have) or says it is not available (`disable`).
      const verdict = evaluateRequirement(entry.requires, { authenticated, capabilities: capabilityResolution.states });
      const gated = !isLanding && entry.requires !== undefined && !verdict.met;
      const element = gated ? (
        verdict.pending ? (
          <Box sx={{ p: 3, pt: 9, width: '100%', boxSizing: 'border-box' }} />
        ) : verdict.whenMissing === 'disable' ? (
          <Box sx={{ p: 3, pt: 9, width: '100%', boxSizing: 'border-box' }} data-gui-node-id={`${entry.id}.unavailable`}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Not available through the selected link.</Typography>
          </Box>
        ) : (
          <UnknownPath layers={doorLayers} location={pageOrigin} />
        )
      ) : waiting ? (
        <Box sx={{ p: 3, pt: 9, width: '100%', boxSizing: 'border-box' }} />
      ) : blocked ? (
        <Box sx={{ p: 3, pt: 9, width: '100%', boxSizing: 'border-box' }}>
          <DoorLayersPanel layers={doorLayers} location={pageOrigin} data-gui-node-id={`${entry.id}.off`} />
        </Box>
      ) : renderGuiDocumentPage(entry.id, {
        React,
        registry: pageRegistry,
        doc,
        props:
          entry.component === 'Welcome'
            ? { ...props, welcome: { where: typeof window !== 'undefined' ? window.location.host : '' } }
            : isLanding
            ? landingProps
            : isGuiPage(entry)
            ? { ...props, guiDocument: doc }
            : entry.id === 'GUI.window.layout.content.netget'
              ? {
                  ...props,
                  netget: netgetForView,
                }
              : props,
      });
      return route.index
        ? <Route key={entry.id} index element={element} />
        : <Route key={entry.id} path={route.path} element={element} />;
    });

  // The position badge + search field, as real TopBar right-side actions
  // (`Layout`'s own `TopBar.elementsRight`) -- NOT hand-rolled
  // `position: fixed` elements living outside the Layout/TopBar system
  // entirely, which is what they were before (confirmed live 2026-10-02,
  // after chasing several rounds of alignment/sizing bugs that kept
  // recurring precisely because they weren't going through the same,
  // already-correct flex-row chrome TopBar already provides for exactly
  // this -- `Right Elements`, `display:flex, alignItems:center, gap:1.25`
  // -- the same lane Beatle and other real TopBar actions already use).
  // `Namespace.tsx`'s `<Layout>` never configured a `TopBar` prop at all
  // before this -- only `LeftBar` -- so TopBar's own chrome (AppBar,
  // brand/logo) is now enabled for the first time, left at its own
  // defaults (no `logo`/`title` override) rather than customized, per
  // explicit instruction to adopt it "en modo default" first and tune
  // from there once it's visibly working.
  // The position badge leads the LEFT bar, in the place Home used to take: the landing IS the QR, so the badge is
  // the way back to it as well as the connection state. Only the search field stays in the top bar.
  // The badge draws at the one whole-pixel size its QR allows (`positionBadgeSize`); the rail wants it a little larger
  // than that, so it is scaled as a whole and given the same breathing room above and below.
  // The QR is this app's brand in the left bar (LeftBar's `brand` slot, the same one any other app fills with its logo).
  // On the landing (`/` or `/.me`) the content already is that QR, so the rail mark does not open a panel.
  // On other namespace routes, clicking it opens the identity card (login status + corners). Expanding and contracting the bar is the bar's own arrow, so the QR is
  // never that control. On a narrow screen the closed-drawer handle is the site's brand (it reopens the bar) or, with
  // no brand, the QR itself (it opens the identity card). There is no second floating mark over that handle.
  // The two marks (Roles-and-Territories.md §3). With an app's brand, the QR is the person's mark at their corner and
  // the brand takes the other end; without one, placeMarks() puts the QR where it always was (the left bar's head).
  const narrowBars = useNarrowBars();
  // Signed in on a site with a branding, the QR at a bottom corner: the namespace's bars give way to the QR's rail, but
  // the SITE's top bar stays (its brand, its address, the window's tools) -- two trees, one window: the site on top,
  // the person below. (With the QR at a top corner the two would share the top edge: the brand floats, as before.)
  const siteKeepsTop = Boolean(siteBrand) && barsHidden && identityCorner.startsWith('bottom') && barModes.top !== 'off';
  const marksPlacementRaw = placeMarks({
    identity: identityCorner,
    bars: { top: (barModes.top !== 'off' && !barsHidden) || siteKeepsTop, left: barModes.left !== 'off' && !barsHidden },
    narrow: narrowBars,
    brand: Boolean(siteBrand),
    brandCorner: brandAt,
  });
  // No bars (the QR.me folded in its corner): the QR floats at its corner and a site's brand at the other end (it is
  // never dropped: it is the way to the site's pages, the brand's capsule).
  const marksPlacement = siteKeepsTop
    // the QR keeps its corner (its rail); the brand takes the top bar placeMarks gave it
    ? { identity: `float:${identityCorner}` as const, brand: marksPlacementRaw.brand }
    : marksPlacementRaw.identity === 'corner'
    ? {
        identity: `float:${identityCorner}` as const,
        brand: siteBrand
          ? (`float:${brandAt && brandAt !== identityCorner ? brandAt : opposingCorner(identityCorner, { top: false, left: false })}` as const)
          : ('none' as const),
      }
    : marksPlacementRaw;
  // The brand's own capsule (Case 2): open or folded, and the cell it unfolds from.
  const [brandOpen, setBrandOpen] = useState(false);
  // a page that unfolds its tree out of the brand arrives with the brand open (its icons are where the tree starts)
  const brandHosted = Boolean(brandBranches);
  useEffect(() => { if (brandHosted) setBrandOpen(true); }, [brandHosted]);
  const brandCellRef = useRef<HTMLElement | null>(null);
  // The way to the identity page from a bar: on the namespace's own page a route; on a site, its own tab (§9).
  const identityTabHref = siteOwnRoutes ? namespaceTabHref({ root: namespaceRootLabel, origin: props.namespaceOrigin, to: IDENTITY_ROUTE }) : null;
  const identityLinkProps: Record<string, unknown> = identityTabHref
    ? { component: 'a', href: identityTabHref, target: '_blank', rel: 'noopener noreferrer' }
    : { component: Link, to: IDENTITY_ROUTE };
  const siteBrandCorner: MarkCorner | null = siteBrand && marksPlacement.brand !== 'none' && marksPlacement.brand !== 'corner'
    ? cornerOfSlot(marksPlacement.brand, identityCorner)
    : null;
  brandShownRef.current = siteBrand
    ? (brandAt ?? (marksPlacement.brand !== 'none' && marksPlacement.brand !== 'corner' ? cornerOfSlot(marksPlacement.brand, identityCorner) : null))
    : null;
  // On a narrow screen with no site brand, the QR is the only corner handle, including on the landing.
  // Signed in on the namespace's own page the QR is the way to the identity menu (Settings, Sign out) there too.
  // On a site (Case 2) the QR is always the handle: the namespace's landing open over the page is not its own page, and
  // the QR is what closes it.
  const identityOpensMenu = Boolean(siteOwnRoutes) || !isNamespaceLanding || (narrowBars && !siteBrand) || (authenticated && !siteBrand) || (bareLanding && positionUnfolded);
  // ← in the QR's capsule (or the QR itself, or Escape): one level up the tree. Signed in, the root level is the QR's
  // railview (its capsule open again); on the bare landing, the root is the centred QR.me alone.
  const climbGuiTree = () => shellDispatch({ type: 'climb' });
  const positionBrand = (
    <BarBrandCell
      ref={qrCellRef}
      component={identityOpensMenu ? 'button' : 'div'}
      type={identityOpensMenu ? 'button' : undefined}
      // the QR is the tree's root: it folds what is open over it, nearest first (qrShellNext 'pressQr')
      onClick={identityOpensMenu ? () => {
        // docked with nothing open: the press floats it back to the centre, open (the circle starts again)
        if (homeDocked && !qrCapsuleOpen) { setQrHome('center'); setHomeOpen(false); return; }
        // On a site with a place open over the page: the press closes it and folds the tree, whatever stage it was in
        // (the QR opens the namespace over the page and closes it again).
        if (siteOwnRoutes && namespacePlace) { setNamespacePlace(null); shellDispatch({ type: 'collapse' }); return; }
        // signed out on a site: the namespace opens over the page (its landing: sign in, the QR.me), never a card
        if (siteOwnRoutes && siteSignedOut && !positionUnfolded) { setNamespacePlace(IDENTITY_ROUTE); return; }
        shellDispatch({ type: 'pressQr' });
      } : undefined}
      aria-label={identityOpensMenu ? 'Open .me' : undefined}
      aria-expanded={identityOpensMenu ? (entriesInRail ? (qrCapsuleOpen || shellExpanded) : qrMenuOpen) : undefined}
      data-shell-stage={shellView.shellStage}
      data-qr-tree-level={shellView.treeLevel}
      aria-haspopup={identityOpensMenu ? (entriesInRail ? 'menu' : 'dialog') : undefined}
      data-qr-capsule-trigger={entriesInRail ? (qrCapsuleOpen ? 'open' : 'closed') : undefined}
      aria-description={`${positionExpressionFull} — ${linkFacts}`}
      title={`${positionExpressionFull} — ${linkFacts}`}
      data-position-expression={positionExpressionFull}
      data-monad-kind={monadReading.kind}
      data-gui-node-id="GUI.window.layout.bars.left.identity"
      sx={{
        ...(marksPlacement.identity === 'left.brand' ? null : { width: 48, height: 48, minWidth: 48, flex: 'none' }),
        // The trigger of an open capsule carries the launcher's selected ring (ThemeMark): the capsule is its own growth.
        ...(entriesInRail || (bareLanding && positionUnfolded) ? {
          borderRadius: '12px',
          outline: '1.5px solid',
          outlineOffset: '1px',
          outlineColor: qrCapsuleOpen || positionUnfolded ? 'primary.main' : 'transparent',
          transition: 'outline-color 160ms ease-out',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        } : null),
      }}
    >
      <QrBadge
        value={positionQrValue}
        username={authenticated && session?.semanticNamespace ? String(session.semanticNamespace).split('.')[0] : undefined}
        status={positionStatus}
        statusLabel={positionStatusLabel}
        perimeterLabel={positionExpression}
        perimeterRootLabel={namespaceRootLabel}
        clickFlip={false}
        hoverFlip={false}
        cursor={identityOpensMenu ? 'pointer' : 'default'}
        data-gui-node-id="GUI.window.layout.bars.top.position"
      />
      {/* A session is open through this link: its own mark, apart from the ring (which says only that the service answered). */}
      {authenticated && session?.semanticNamespace ? (
        <Box
          aria-hidden
          data-gui-node-id="GUI.window.layout.bars.left.session"
          sx={{
            position: 'absolute',
            right: 6,
            bottom: 5,
            width: 14,
            height: 14,
            borderRadius: '50%',
            backgroundColor: 'primary.main',
            color: 'primary.contrastText',
            fontSize: '0.8125rem',
            fontWeight: 700,
            lineHeight: '14px',
            textAlign: 'center',
            textTransform: 'uppercase',
            fontFamily: 'monospace',
            boxShadow: '0 0 0 2px var(--mui-palette-background-nav, rgba(0,0,0,0.4))',
          }}
        >
          {String(session.semanticNamespace).charAt(0)}
        </Box>
      ) : null}
    </BarBrandCell>
  );

  // Where you are, written once at the top-left of EVERY page (the bar belongs to the Layout, not to a route): the
  // position as the NRP writes it, short. The surface appears only when the namespace is not bound to this origin; the
  // full, unambiguous form is its title.
  // With a brand the position is split between the marks (below), so the top bar does not write it whole.
  // Drawn by GUI.Address (Address-Design.md): the root (the namespace, `ns @ host` when the page is not bound to it) and
  // the page's route under it, every level with its ▾ when declared -- the root's lists the person's open links, a
  // route's lists the document's routes beside it. What the place adds after the host is the route, split into parts.
  const pagePlace = typeof window !== 'undefined' ? window.location : null;
  const placeRest = pagePlace ? placeAfterHost(pagePlace) : '';
  // Case 2: the namespace's address (its root and parts), then where it is seen: ` @ ` the site's page. The root is the
  // namespace alone then, not `namespace @ host` (the place comes after the parts, not before them).
  const sitePlace = siteOwnRoutes && pagePlace ? surfaceToken(pagePlace) : '';
  // the site's place is written ONCE: beside its brand when the site has one (its own address), else after the namespace
  const siteAfter = sitePlace && !resolvingNamespace && positionIdentity && !siteBrand ? `@ ${sitePlace}` : undefined;
  // Two addresses on screen (namespace beside the QR, the site's beside its brand): the side being acted on is in
  // colour, the other in gray. The QR's side: Settings, the namespace open over the page, the search.
  const qrInFocus = positionUnfolded || namespacePlace !== null || qrShell.search;
  const qrAddressMuted = Boolean(siteBrand) && !qrInFocus;
  const brandAddressMuted = qrInFocus;
  // The site's address beside its brand repeats the browser's own address bar: at rest it is not drawn. It comes back
  // while you walk the site (its tree open, where its ▾ per level is how you move) and whenever the page has no browser
  // bar to say it (an installed app, full screen, inside a frame).
  const noBrowserBar = useNoBrowserBar();
  const walkingSite = brandOpen || Boolean(brandAddressBranches && brandAddressBranches.branches.length);
  const showSiteAddress = noBrowserBar || walkingSite;
  const addressRootText = siteAfter || (siteBrand && positionIdentity && !resolvingNamespace)
    ? positionIdentity
    : positionExpression && placeRest && positionExpression.endsWith(placeRest)
    ? positionExpression.slice(0, -placeRest.length)
    : positionExpression;
  // the parts are the ROUTER's place (the shell's routes), which is the page's own path under a browser router and not
  // under a hash or memory one (Storybook's iframe.html)
  const declaredRoutes = useMemo(
    () => flattenGuiDocument(doc).filter((e) => isShellPage(e) && e.route && e.route !== '/').map((e) => ({ route: String(e.route), label: e.label, ...(e.icon ? { icon: e.icon } : {}) })),
    [doc],
  );
  // GRO-39 (Address-Design.md, section 11): the namespace view's ONE route table -- the document's pages, the identity's
  // own pages and the .GUI branch (/.gui -> /.gui/position, /.gui/themes). GUI.Address (up + ▾), the docked QR's capsule
  // and the LeftBar (lateral) all read it through levelSiblings. Case 2 (an app's brand) keeps the document's own table.
  const shellRoutes = useMemo(() => namespaceDeclaredRoutes(declaredRoutes, PERSONAL_ENTRIES, GUI_SETTINGS_NODES), [declaredRoutes]);
  // A site's own address (props.site) lists the site's pages only: the routes its document declares, not the
  // namespace's (Users, Keys, …), which stay the QR's.
  const siteRoutes = useMemo(() => {
    if (!props.site || !props.document) return declaredRoutes;
    const own = new Set(flattenGuiDocument(props.document as any).map((e) => e.route).filter(Boolean).map(String));
    const mine = declaredRoutes.filter((r) => own.has(r.route));
    return mine.length ? mine : declaredRoutes;
  }, [props.site, props.document, declaredRoutes]);
  const siteTopLevel = useMemo(
    () => siteRoutes.filter((r) => r.route.split('/').filter(Boolean).length === 1).map((r) => ({ text: r.label || r.route.slice(1), href: r.route, current: false })),
    [siteRoutes],
  );
  // The site's own pages (props.site: the routes its document declares), the brand's side: the page under one of them is
  // the site's, so the QR's side does not walk it (its capsule stays at the identity's root, its address at the namespace).
  const sitePages = useMemo(() => {
    if (!props.site || !props.document) return [] as typeof siteRoutes;
    const own = new Set(flattenGuiDocument(props.document as any).map((e) => e.route).filter(Boolean).map(String));
    return siteRoutes.filter((r) => own.has(r.route));
  }, [props.site, props.document, siteRoutes]);
  // the brand's capsule entries: the site's pages to two levels, the one under the page lit
  const siteCapsuleEntries: QrCapsuleItem[] = brandBranches ? brandBranches.items.map((b) => ({
    // a site's tree: its branches are the brand's icons, each toggles its pane (as the QR's entries their branches)
    id: b.id, label: b.label, icon: b.icon || 'chevron_right', active: brandBranches.open.includes(b.id), onSelect: () => brandBranches.toggle(b.id),
  })) : sitePages
    .filter((r) => r.route.split('/').filter(Boolean).length <= 2)
    .map((r) => ({
      id: 'site.' + r.route.split('/').filter(Boolean).join('.'),
      label: r.label || r.route.split('/').filter(Boolean).pop() || r.route,
      icon: r.icon || 'chevron_right',
      href: r.route,
      active: routerLocation.pathname === r.route,
      onSelect: () => navigate(r.route),
    }));
  const onSitePage = sitePages.some((r) => location.pathname === r.route || location.pathname.startsWith(r.route + '/'));
  // Inside Settings the open .GUI node IS where the address stands (`…/.gui/themes`): a node of the namespace's tree,
  // walked from the QR, not a browser route (the page under it stays where it was).
  const guiPath = guiNode ? guiNodeRoute(guiNode) : null;
  const addressPathname = guiPath ?? location.pathname;
  const addressParts = routeParts(addressPathname, guiPath ? '' : location.hash, shellRoutes);
  // One way to follow a place of the table, from any surface (an address part, a ▾ entry, a capsule or bar entry): a
  // .GUI node walks the Settings level, anything else leaves it and routes there.
  const shellNavigate = (href: string) => {
    const node = guiNodeOf(href, GUI_SETTINGS_NODES) as GuiSettingsNode | null;
    shellDispatch({ type: 'navigate', node });
    if (!node) navigate(href);
  };
  // Lateral axis (Address-Design.md, section 11): below the top level the rail is the pages beside this one (the same set as
  // this part's ▾); at the top level the document's own bar slots stay the rail.
  const siblingRail: LeftBarElement[] | null = activeLevelIndex(shellRoutes, addressPathname) > 0
    ? routeLeftBarElements(shellRoutes, addressPathname, { nodeIdPrefix: 'GUI.window.layout.bars.left' }) as LeftBarElement[]
    : null;
  // The level the docked QR carries (railview) and the expanded LeftBar lists: the active part's siblings, the same set
  // as its ▾; on the namespace's own landing, the identity's own pages. A personal page keeps its entry id (keys, wallet…).
  // the root's children are drawn where they are seen: under the centred QR.me (not in the rail), or, docked, in the rail
  const qrLevel = homeDocked || onSitePage
    ? { siblings: identityChildren(shellRoutes), at: -1, up: null as string | null }
    : qrCapsuleLevel(shellRoutes, location.pathname, { landing: isNamespaceLanding });
  const siblingId = (s: LevelSibling) => PERSONAL_ENTRIES.find((e) => e.to === s.route)?.id ?? s.route.split('/').filter(Boolean).pop()!.replace(/^\./, '');
  const siblingIcon = (s: LevelSibling) => (typeof s.icon === 'string' ? s.icon : 'chevron_right');
  // The identity's own entries, while signed in here, are the docked QR's (GRO-35): they deploy out of it in its capsule
  // (QrCapsule, below), so the left bar does not list them a second time.
  const shellActionHandlers: ShellActionHandlers = {
    expand: () => shellDispatch({ type: 'expand' }),
    settings: () => shellDispatch({ type: 'openSettings', node: 'position' }),
    card: () => shellDispatch({ type: 'openCard' }),
    signout: () => { shellDispatch({ type: 'collapse' }); ctx?.logout(); },
    collapse: () => shellDispatch({ type: 'collapse' }),
  };
  // On a site with a branding, signed in: the QR unfolds the INTERSECTION of you and the site (Site-Intersection.md),
  // never the home (Keys, Wallet, Profile, Contacts live in the namespace's own place).
  // one stable reader per session (the ask card reads once, not on every render)
  const readOwnNamespace = useMemo(
    () => {
      const s = session as any;
      // with its disclosure when the session can say it (closed is not absent), else readConfirmed (null = closed)
      if (s && typeof s.readDisclosed === 'function') {
        return async (path: string): Promise<unknown> => {
          const r = await s.readDisclosed(path);
          return r.found ? { disclosure: r.disclosure, value: r.value } : undefined;
        };
      }
      return s && typeof s.readConfirmed === 'function' ? (path: string) => s.readConfirmed(path) as Promise<unknown> : null;
    },
    [session],
  );
  const siteIntersection = useSiteIntersection({
    enabled: Boolean(siteBrand) && entriesInRail,
    ownNamespace: String(session?.semanticNamespace || ''),
    siteLabel: siteBrand?.label || 'this site',
    sitePlace: pagePlace?.host || '',
    homeHref: identityTabHref,
    readOwn: readOwnNamespace,
  });
  // two trees side by side need the room; narrower, the site's tree folds while your intersection is open
  const [roomForTwoTrees, setRoomForTwoTrees] = useState(() => typeof window === 'undefined' || window.innerWidth >= TWO_TREES_MIN_WIDTH);
  useEffect(() => {
    const on = () => setRoomForTwoTrees(window.innerWidth >= TWO_TREES_MIN_WIDTH);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const intersectionOpen = siteIntersection.panes.length > 0;
  const capsuleEntries: QrCapsuleItem[] = siteIntersection.entries.length ? siteIntersection.entries : (entriesInRail
    ? rootLevelItems({ siblings: qrLevel.siblings, up: qrLevel.up, idOf: siblingId, iconOf: siblingIcon, go: shellNavigate }, null)
    : []
  // a page that draws rail branches (the keychain: Keys, Wallet) answers for those rail items: each one opens or
  // closes its branch beside the others, lit while open, instead of leaving the page
  )
  // on a site, only the branches it declares it uses (the namespace ∩ the site)
  .filter((item) => !siteBranches || !PERSONAL_ENTRIES.some((e) => e.id === item.id) || siteBranches.has(item.id))
  .map((item) => (railBranches && railBranches.ids.includes(item.id)
    ? { ...item, active: railBranches.open.includes(item.id), onSelect: () => railBranches.toggle(item.id) }
    : item));
  const capsuleActions: QrCapsuleItem[] = entriesInRail ? capsuleActionItems(shellActionHandlers) : [];
  const addressLevelOf = (index: number) => index < 0
    ? (ctx ? linksLevel(ctx.openLinks, ctx.selectedLinkId, ctx.selectLink, pagePlace?.origin ?? '') : null)
    // the namespace's own landing (/.me): its ▾ is the very level the QR's capsule carries (Keys, Wallet, Profile, Contacts)
    : (entriesInRail && isNamespaceLanding && !guiPath && index === 0)
      // the root's ▾ lists its children (Keys, Wallet, Profile, Contacts), drawn as child nodes in the focus centre
      ? identityChildren(shellRoutes).map(({ text, href, current }) => ({ text, href, current }))
      : routeLevel(shellRoutes, addressPathname, index);
  const addressNavigate = (href: string) => { shellNavigate(href); };

  const topBarLeftElements = siteBrand ? [] : (positionExpression || resolvingNamespace)
    ? [
        topBarPosition(
          // No home icon: being at the namespace is being home. The root of the address is the way back to `/`.
          <TopBarPosition
            component="span"
            data-gui-component="namespace"
            data-position-expression={positionExpressionFull}
            title={positionExpressionFull}
            sx={{ display: 'flex', alignItems: 'center' }}
          >
            {resolvingNamespace && positionStatus === 'checking' ? 'resolviendo…' : (
              // no .me has answered: the place alone, from the page's host (nothing stands in for the namespace)
              <Address
                root={resolvingNamespace
                  ? { kind: 'host', text: placeRest && positionUnresolved.endsWith(placeRest) ? positionUnresolved.slice(0, -placeRest.length) : positionUnresolved, href: addressParts.length ? '/' : null }
                  : { kind: 'namespace', text: addressRootText, href: addressParts.length ? '/' : null }}
                parts={addressParts}
                after={siteAfter}
        muted={qrAddressMuted}
                levelOf={(i) => (resolvingNamespace && i < 0 ? null : addressLevelOf(i))}
                onNavigate={addressNavigate}
                title={positionExpressionFull}
                {...addressBranchProps}
              />
            )}
          </TopBarPosition>,
        ),
      ]
    : [];

  // The position split between the marks, when the app has a brand: who beside the QR (the username on top while signed
  // in, the namespace below), @where beside the brand. Text only where the bar shows text; icons only, the marks alone.
  const splitParts = splitPosition(positionExpression || '');
  // Where the site is: the position's `@where`, or, for a page that is a site over the namespace it answers for
  // (props.site, whose position collapses to the namespace), the page's own host.
  const siteWhere = splitParts.where || (props.site ? (pagePlace?.host || (typeof window !== 'undefined' ? window.location.host : '')) : '');
  // Three roles, one window (this.gui rule, any branding): the BRANDING is the site and unfolds its tree from its mark;
  // the QR.me is the identity and unfolds its own; 🔍 ⚙ are the WINDOW's tools. With a branding in the top bar and the
  // QR at a bottom corner, the bottom row is the identity's (QR + its GUI Address) and the tools go to the top bar,
  // between the site's address and its brand: a fixed place (the address text folds before they move). Without a
  // branding, or with the QR at a top corner, they stay beside the QR.
  const qrCornerNow: MarkCorner = entriesInRail ? cornerOfSlot(marksPlacement.identity, identityCorner) : identityCorner;
  const brandSlot = typeof marksPlacement.brand === 'string' ? marksPlacement.brand : '';
  const toolsInTopBar = Boolean(siteBrand && siteWhere) && qrCornerNow.startsWith('bottom')
    && (brandSlot.startsWith('top.') || brandSlot === 'right.brand') && (!barsHidden || siteKeepsTop) && barModes.top !== 'off';
  const qrToolsOn: Record<QrToolId, () => void> = {
    search: () => shellDispatch({ type: 'openSearch' }),
    // ⚙ toggles Settings: open (at any of its levels, a node or none selected) it climbs out; closed it opens Position
    settings: () => (positionUnfolded ? climbGuiTree() : shellDispatch({ type: 'openSettings', node: 'position' })),
  };
  const splitWho = whoLines(splitParts.who, authenticated && session?.semanticNamespace ? String(session.semanticNamespace).split('.')[0] : null);
  // The corner QR is its own control (the menu, off the landing). The text beside it, shown while the bar is
  // open, is a separate link to the identity page. They are never one element: a joined cell would nest or
  // overlap those targets, and with the bar open a click on the brand would land on the text.
  const splitIdentityText = resolvingNamespace
    ? <IdentityText title={positionExpressionFull} primary={positionStatus === 'checking' ? 'resolviendo…' : positionUnresolved} />
    : <IdentityText title={positionExpressionFull} primary={splitWho.primary} secondary={splitWho.secondary} />;
  const marks = marksInBars(
    marksPlacement,
    {
      identity: positionBrand,
      // signed out the QR's row is the QR and its 🔍 ⚙ (as on the bare landing): the namespace is in the QR itself
      identityText: siteBrand && !siteSignedOut ? (
        <Box {...identityLinkProps} title={positionExpressionFull} data-position-expression={positionExpressionFull} sx={{ display: 'block', minWidth: 0, color: 'inherit', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
          {splitIdentityText}
        </Box>
      ) : undefined,
      // The brand mirrors the QR: a press unfolds the site's pages out of it (its capsule), a second press folds them.
      // A site with no pages of its own keeps the brand a link to its home.
      brand: siteBrand ? <SiteBrand ref={brandCellRef} label={siteBrand.label} icon={siteBrand.icon} glyph={siteBrand.glyph} logo={siteBrand.logo} {...(sitePages.length || brandBranches ? { onClick: () => setBrandOpen((o) => !o), 'aria-expanded': brandOpen, 'aria-label': siteBrand.label + ' pages', 'data-brand-capsule-trigger': brandOpen ? 'open' : 'closed' } : { to: '/' })} compact={marksPlacement.brand !== 'left.brand'} floating={typeof marksPlacement.brand === 'string' && marksPlacement.brand.startsWith('float:')} /> : undefined,
      brandText: siteBrand && siteWhere ? (
        // Case 2 (a site with .GUI): the site's own address beside its brand, from its host (Address-Design.md). With
        // the QR at a bottom corner the window's tools sit between it and the brand (toolsInTopBar).
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: BAR_TOOLS_GAP + 'px', minWidth: 0 }}>
        {showSiteAddress ? <Box component="span" sx={{ display: 'flex', minWidth: 0, overflow: 'hidden' }}>
        <Address
          data-gui-node-id="GUI.window.layout.marks.brand.where"
          root={{ kind: 'host', text: pagePlace?.host || siteWhere, href: location.pathname !== '/' ? '/' : null }}
          parts={routeParts(location.pathname, location.hash)}
          levelOf={(i) => {
            const own = i < 0 ? null : routeLevel(siteRoutes, location.pathname, i);
            if (own || !props.site) return own;
            // A site's place its document does not declare (its root, or the semantic /netget a door maps to): the ▾
            // on the last part lists the site's own top-level pages, so the address is how you move (no rail).
            const lastIndex = routeParts(location.pathname, location.hash).length - 1;
            return i === lastIndex && siteTopLevel.length > 1 ? siteTopLevel : null;
          }}
          onNavigate={(href) => { navigate(href); }}
          title={positionExpressionFull}
          muted={brandAddressMuted}
          {...brandAddressBranchProps}
        />
        </Box> : null}
        {toolsInTopBar ? <QrToolButtons on={qrToolsOn} nodeId="GUI.window.layout.bars.top.tools" /> : null}
        </Box>
      ) : undefined,
    },
    { topText: !narrowBars },
  );

  // GUI.Address unfolded beside the docked QR in railview (GRO-37): the same address the top bar writes when expanded.
  const stagedAddress = (nodeId: string) => (entriesInRail && (positionExpression || resolvingNamespace)
    ? (resolvingNamespace && positionStatus === 'checking' ? 'resolviendo…' : (
      <Address
        data-gui-node-id={nodeId}
        root={resolvingNamespace
          ? { kind: 'host', text: placeRest && positionUnresolved.endsWith(placeRest) ? positionUnresolved.slice(0, -placeRest.length) : positionUnresolved, href: addressParts.length ? '/' : null }
          : { kind: 'namespace', text: addressRootText, href: addressParts.length ? '/' : null }}
        // on a site with a branding the page's place is the brand's address; the QR's is the namespace's own
        parts={onSitePage || (siteBrand && namespacePlace === null) ? [] : addressParts}
        after={siteAfter}
        muted={qrAddressMuted}
        levelOf={(i) => (resolvingNamespace && i < 0 ? null : addressLevelOf(i))}
        onNavigate={addressNavigate}
        title={positionExpressionFull}
        {...addressBranchProps}
      />
    ))
    : null);
  const railAddress = stagedAddress('GUI.window.layout.marks.identity.capsule.address.path');

  const topBarRightElements = [
    ...marks.topEnd,
    // Signed in here the search is the docked QR's (its capsule, the expanded bar, ⌘K): no lone 🔍 in the top bar.
    // …and on a site signed out the 🔍 is the QR's too (beside it): never a lone one pushing the brand's side
    ...(entriesInRail || siteSignedOut ? [] : [{
      type: 'action' as const,
      props: {
        element: (
          <CleakerTopSearch
            cleakerEndpoint={props.cleakerEndpoint}
            netgetMonadOrigin={props.netgetMonadOrigin}
            collapsedSize={positionBadgeSize}
          />
        ),
      },
    }]),
  ];

  // QR.Position (with .themes) is ONE view drawn on two surfaces (the same tree, two ways of walking it):
  //   Case 2, the namespace inside a site (a session, another route, an app's brand): the compact card over the page,
  //     navigating inside itself (home <-> QR.Position) without taking the site's top bar.
  //   Case 1, the page IS the namespace (the bare landing): entering a node unfolds into the viewport -- a top bar with
  //     the arrow up the tree and the docked QR, and the node's view straight on the page surface below it.
  const qrMenuCommon = {
    fullPosition: positionExpressionFull,
    statusText: positionStatusLabel,
    showNamespaceForm: false,
    corner: identityCorner,
    onMoveTo: moveIdentityCorner,
    onMoveBrand: siteBrand ? moveBrandCorner : undefined,
    otherCorner: siteBrand ? (brandAt ?? (marksPlacement.brand !== 'none' ? cornerOfSlot(marksPlacement.brand, identityCorner) : null)) : null,
    barModes,
    onChooseBarMode: chooseBarMode,
    layout: {
      left: layoutLeftIcons,
      search: true,
      address: positionExpression || undefined,
      brand: siteBrand ? { label: siteBrand.label, icon: typeof siteBrand.icon === 'string' ? siteBrand.icon : undefined } : undefined,
    },
  };
  const unfolded = (bareLanding || entriesInRail || siteSignedOut) && positionUnfolded;
  // where a site's top bar ends (Settings opens under it, never over the site's brand and address)
  const [siteBarBottom, setSiteBarBottom] = useState(0);
  React.useLayoutEffect(() => {
    if (!(siteSignedOut && unfolded) || typeof document === 'undefined') return;
    const bar = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]');
    const bottom = bar ? Math.round(bar.getBoundingClientRect().bottom) : 0;
    setSiteBarBottom((b) => (b === bottom ? b : bottom));
  }, [siteSignedOut, unfolded]);
  // The open Settings level of the tree (GRO-38): the capsule beside the QR lists its nodes, ← first (nearest the QR).
  // GRO-39: its siblings are the table's (levelSiblings at /.gui/<node>), the same set GUI.Address's ▾ lists for that part.
  const guiLevel = guiPath ? (levelSiblings(shellRoutes, guiPath) ?? []) : [];
  const toggleGuiNode = (id: GuiSettingsNode) => {
    if (guiOpen.includes(id)) {
      const rest = guiOpen.filter((n) => n !== id);
      // the last one closed: Settings stays open at its level, nothing selected (climbing out is ← / ⚙ / the QR)
      if (rest.length === 0) { setGuiOpen([]); setGuiNoneOpen(true); return; }
      setGuiOpen(rest);
      if (guiNode === id) shellDispatch({ type: 'navigate', node: rest[rest.length - 1] });
      return;
    }
    setGuiOpen([...guiOpen, id]);
    setGuiNoneOpen(false);
    shellDispatch({ type: 'navigate', node: id });
  };
  const isGuiNode = (id: string): id is GuiSettingsNode => GUI_SETTINGS_NODES.some((n) => n.id === id);
  const guiCapsule: QrCapsuleItem[] = guiLevelItems({ siblings: guiLevel, idOf: siblingId, iconOf: siblingIcon, go: shellNavigate, close: climbGuiTree })
    .map((item) => (isGuiNode(item.id) ? { ...item, active: guiOpen.includes(item.id), onSelect: () => toggleGuiNode(item.id as GuiSettingsNode) } : item));
  // the open nodes in the tree's own order
  const guiOpenNodes = GUI_SETTINGS_NODES.map((n) => n.id).filter((id) => guiOpen.includes(id) || (!guiNoneOpen && id === guiNode));
  // GUI.Address on the tree path (`ns / .gui / themes ▾`): every part but the last climbs up (the root leaves Settings for
  // the namespace's own page, .gui leads to its first node), the last part's ▾ is the level beside it.
  // the namespace open over a site page (signed out): its address beside the corner QR, as in Settings
  const namespaceOverAddress = siteSignedOut && (namespacePlace !== null || toolsInTopBar) && !positionUnfolded ? (
    <Address
      data-gui-node-id="GUI.window.layout.marks.identity.capsule.address.path"
      root={{ kind: 'namespace', text: addressRootText || namespaceRootLabel || '.me', href: addressParts.length ? '/' : null }}
      parts={namespacePlace !== null ? addressParts : []}
      muted={qrAddressMuted}
      levelOf={(i) => (i < 0 ? null : routeLevel(shellRoutes, addressPathname, i))}
      onNavigate={(href) => { shellNavigate(href); }}
      title={positionExpressionFull}
    />
  ) : null;
  const guiAddress = positionUnfolded ? (
    <Box component="span" data-gui-tree-path={guiNoneOpen ? '.gui' : '.gui/' + guiNode} sx={{ display: 'inline-flex', alignItems: 'center', minWidth: 0 }}>
      <Address
        data-gui-node-id="GUI.window.layout.marks.identity.capsule.address.path"
        root={{ kind: 'namespace', text: addressRootText || namespaceRootLabel || '.me', href: '/' }}
        // nothing selected at the Settings level: the path ends at `.gui`
        parts={guiNoneOpen ? addressParts.slice(0, -1) : addressParts}
        after={siteAfter}
        muted={qrAddressMuted}
        levelOf={(i) => (i < 0 ? (entriesInRail ? addressLevelOf(i) : null) : routeLevel(shellRoutes, addressPathname, i))}
        onNavigate={(href) => { if (href === '/') { climbGuiTree(); if (!isNamespaceLanding) navigate('/'); return; } shellNavigate(href); }}
        title={positionExpressionFull}
      />
    </Box>
  ) : null;
  // Room the open node's view keeps from the anchored tree: the QR's column (its cell and the capsule along it) on the
  // QR's side, and the QR's row (the address strip) on its edge.
  const treeCorner: MarkCorner = entriesInRail ? cornerOfSlot(marksPlacement.identity, identityCorner) : identityCorner;
  // The User Focus Screen Area (qrShell.ts computeFocusArea, Address-Design.md §13): the free area the selected leaf is
  // centred in, clear of the QR + railview + GUI.Address at whichever corner; on a roomy screen mirrored, so the leaf sits
  // at the SAME centre x / top y on every route and in every corner (the tree moves around it).
  // Where the signed-in QR lives (dev-env trial): centred on arrival with nothing open; opening a branch docks it to its
  // corner; closing everything leaves it there, small and folded; pressing it there floats it back to the centre.
  const focusPadBase = focusAreaSx(treeCorner);
  React.useEffect(() => {
    if (!isNamespaceLanding) {
      // from the centred first level into a branch: it arrives with the tree open (the rail, GUI.Address, the panes'
      // headers), the same place it unfolds from, never a bare page under a folded QR
      if (qrHome === 'center' && barsHidden && !qrCapsuleOpen) shellDispatch({ type: 'pressQr' });
      setQrHome('corner');
      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNamespaceLanding]);
  // the group (QR.me, its one status line, the children strip, +) sits around the middle of the window
  const focusPad = qrCentered ? { pt: homeOpen ? 'max(56px, calc(50vh - 170px))' : 'max(56px, calc(50vh - 120px))', pl: '72px', pr: '72px', pb: '24px' } : focusPadBase;
  // signing in opens the first level under the centred QR.me (the person just came in: show the way on)
  React.useEffect(() => { if (authenticated) setHomeOpen(true); }, [authenticated]);
  const focusLeaf = guiPath ?? location.pathname;
  const focusTree = qrTreePosition(focusLeaf);

  return (
    <GuiCapabilitiesContext.Provider value={capabilityResolution}>
    <ThemeSettingsContext.Provider value={openThemeSettings}><GuiPageContext.Provider value={openGuiPage}>
    <Box data-gui-node-id={GUI_ROOT_ID} data-gui-component="GUI">
      {/* GRO-38: on the bare landing in Settings the centred QR.me has docked into its corner: the page under the open node
          is hidden (not only covered), so exactly one QR is on screen. display: contents keeps the layout untouched. */}
      {/* GRO-39/GRO-42: ONE hover link for the capsules (their ▾ and icons), the Layout's bars and the page inside the
          Layout (the identity root's children); the Layout's own provider shares this one (LeftSidebarContext). */}
      <LeftBarProvider>
      <Box data-namespace-page="" aria-hidden={bareLanding && positionUnfolded ? true : undefined} sx={{ display: 'contents', ...(bareLanding && positionUnfolded ? { '& > *': { visibility: 'hidden' } } : null) }}>
      <Layout
        // `elementsLeftSx.pl`: the left bar's expand tab hangs ~5px outside the bar (EDGE_OVERHANG in LeftSidebarToggleButton), over
        // the top bar's first pixels; the location label starts past it, with a gap, instead of under it.
        TopBar={bareLanding || barModes.top === 'off' || (barsHidden && !siteKeepsTop) ? false : { elementsLeft: [...marks.topStart, ...topBarLeftElements], elementsRight: topBarRightElements, noBorder: true, hideBrand: true, toolbarSx: { pl: `${TOP_BAR_TOOLBAR_PL_PX}px` }, elementsLeftSx: { pl: `${axis.addressPl}px` } }}
        LeftBar={bareLanding || (barModes.left === 'off' && !(entriesInRail && shellExpanded)) || barsHidden ? false : {
          // the signed-in shell's expanded stage is the bar open, with its labels
          initialView: entriesInRail || barModes.left === 'expanded' ? 'expanded' : 'rail',
          brand: marks.leftBrand,
          // Signed in (GRO-42): the expanded bar's < chevron goes back to railview, the tree still open; the footer's
          // Collapse and the QR press are what fold it. Same control, same place as the bar's own arrow.
          // The bar's own chevron (its edge tab and the room it keeps), with the shell's action.
          ...(entriesInRail ? { onToggle: () => shellDispatch({ type: 'toRailview' }) } : {}),
          togglePlacement: marksPlacement.brand === 'left.footer' ? 'footer' : 'header',
          ...collapsedBarHandleProps({
            narrow: narrowBars,
            brand: siteBrand ? <SiteBrand label={siteBrand.label} icon={siteBrand.icon} glyph={siteBrand.glyph} logo={siteBrand.logo} /> : undefined,
            identitySlot: marksPlacement.identity,
          }),
          // Shown while the bar is open: with a brand, the text of the mark in the bar's head (who, or @where); without
          // one, where you are written out. That text is the way to the identity page; the QR beside it is not.
          header: siteBrand ? marks.leftHeader : entriesInRail ? (
            // Expanded (GRO-37): GUI.Address on one line beside the QR, as railview unfolds it (its parts are the links).
            <LeftBarPosition
              besideMark={!!marks.leftBrand}
              component="div"
              title={positionExpressionFull}
              data-position-expression={positionExpressionFull}
              data-gui-component="namespace"
              // a long address keeps its end (the leaf, where you are) in view; what scrolled out on the left fades
              ref={(el: HTMLElement | null) => keepAddressEnd(el)}
              sx={{ whiteSpace: 'nowrap', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', minWidth: 0, display: 'flex', alignItems: 'center',
                '&[data-scrolled]': { maskImage: 'linear-gradient(to right, transparent 0, #000 18px)', WebkitMaskImage: 'linear-gradient(to right, transparent 0, #000 18px)' } }}
            >
              {stagedAddress('GUI.window.layout.bars.left.position.address')}
            </LeftBarPosition>
          ) : (
            <LeftBarPosition
              besideMark={!!marks.leftBrand}
              {...identityLinkProps}
              title={positionExpressionFull}
              data-position-expression={positionExpressionFull}
              data-gui-component="namespace"
              sx={{ '&:hover': { textDecoration: 'underline' } }}
            >
              {resolvingNamespace ? (positionStatus === 'checking' ? 'resolviendo…' : positionUnresolved) : positionExpression}
            </LeftBarPosition>
          ),
          // `active` applied ONCE, HERE, uniformly across every element
          // regardless of which of the two sources below it came from --
          // not inside `leftBarSlots()` itself (see that function's own
          // comment for why: its output feeds both `barSlots.start`/`.end`
          // -- recomputed fresh every render -- AND, via
          // `cleakerNavigationComposition.ts`'s `builtinScopeOf()`, a
          // MODULE-LEVEL CONSTANT frozen at import time, which would never
          // reflect a later navigation for anything resolved through that
          // second path). Flagged live (2026-10-02): Home/Netget (reached
          // via `barSlots.start`/`.end`) highlighted correctly on their
          // own first attempt; Users/Blockchain/URL (reached via
          // `resolved`, `useCleakerRootSidebar`'s cached composition)
          // never did, for exactly that reason.
          elements: [
            // Expanded (GRO-37): what the docked QR's capsule carries, written out with labels at the head of the bar.
            ...(entriesInRail ? [
              // Expanded shows every menu open: the search is its field, ready to type (not a button that opens it elsewhere)
              { type: 'action', props: { label: 'Search', tooltip: false, dense: true, 'data-gui-component': 'search', element: (
                <Box sx={{ width: '100%', minWidth: 0 }}>
                  <CleakerTopSearch cleakerEndpoint={props.cleakerEndpoint} netgetMonadOrigin={props.netgetMonadOrigin} defaultExpanded fullWidth nodeId="GUI.window.layout.bars.left.search" />
                </Box>
              ) } },
              // GRO-39: the same level the docked QR carries (levelSiblings, the active part's ▾), never a second list
              // on the namespace's own landing its children (Keys, Wallet…) are drawn in the centre in the other stages;
              // expanded shows every menu, so the bar lists them too
              ...(isNamespaceLanding && !guiNode && qrLevel.siblings.length === 0 ? identityChildren(shellRoutes) : qrLevel.siblings).map((s): LeftBarElement => ({ type: 'link', props: { id: siblingId(s), label: s.text, icon: siblingIcon(s), to: s.href, dense: true, 'data-gui-node-id': 'GUI.window.layout.bars.left.' + siblingId(s) } })),
            ] as LeftBarElement[] : (siblingRail ?? [...barSlots.start, ...resolved.map((r) => r.element), ...barSlots.end])),
          ]
            .filter((el) => !hiddenBarItems.has(String((el as any)?.props?.id ?? '')))
            // Home is the top bar's; the bar leads with the QR (its toggle, below), not with another way back to `/`.
            .filter((el) => !(el.type === 'link' && el.props.to === '/'))
            .map((el): LeftBarElement =>
            el.type === 'link'
                ? { ...el, props: { ...el.props, active: el.props.to === location.pathname, off: Boolean(el.props.off) || offRoutes.has(String(el.props.to ?? '')) } }
                : el
          ),
          // Theme carries the dev tools too: Inspector and Layout Grid are options of its own hover card
          // (shown only when the inspector infrastructure is mounted), so there is no separate Dev Tools bubble.
          footerElements: [
            // Signed in here Themes live in ⚙ Settings (QR.Position / .themes): no orphan Theme launcher in the bar
            // (GRO-37); the bar closes with the QR's own actions and the way back to collapsed.
            ...(entriesInRail ? [
              // Settings opens from collapsed: the docked QR floats at its corner, the one anchor over the view (t158u).
              // The same action table as the capsule's (qrCapsuleItems.ts SHELL_ACTIONS).
              // Settings open, its whole level (Position, Themes…), then the way out and the way back to collapsed
              { type: 'menu', props: expandedSettingsMenu({ siblings: levelSiblings(shellRoutes, guiNodeRoute('position')) ?? [], idOf: siblingId, iconOf: siblingIcon, go: shellNavigate }, location.pathname) },
              ...footerActionProps(shellActionHandlers).map((props) => ({ type: 'action', props })),
            ] as LeftBarElement[] : [
              { type: 'action', props: { label: 'Theme', element: <ThemeLauncher />, tooltip: false } } as LeftBarElement,
            ]),
            // An app's own footer action (netget's Frontend Mode toggle) -- not part of the document's
            // bars.left system (that's navigation, this is a control), so it stays a plain prop rather
            // than a document part. Kept last so Theme/Dev Tools stay in the same place everywhere.
            ...(props.footerExtras ?? []),
            ...marks.leftFooter,
          ],
        }}
        RightBar={bareLanding || barModes.right === 'off' || barsHidden ? false : { initialView: barModes.right === 'expanded' ? 'expanded' : 'rail' }}
      >
        {/* GRO-43: the leaf's children, in the margin opposite the QR's rail (outside the focus box; hidden when narrow) */}
        {barsHidden && entriesInRail && !focusWide && !onSitePage ? (
          <ChildrenTree
            routes={leafChildren(shellRoutes, focusLeaf, { landing: isNamespaceLanding && !guiPath })}
            side={treeCorner.endsWith('left') ? 'right' : 'left'}
            leaf={focusLeaf}
            onNavigate={(href) => { if (href.includes('#')) navigate(href); else shellNavigate(href); }}
          />
        ) : null}
        <ThemeKernelMirror
          session={session}
          authenticated={authenticated}
          identityHash={ctx?.identityHash ?? null}
          corner={identityCorner}
          brand={brandAt}
          bars={barModes as Record<string, string>}
          stage={qrShell.stage}
          onCorner={applyIdentityCorner}
          onBrand={moveBrandCorner}
          onBars={applyBarModes}
          onStage={applySavedStage}
        />
        {/* The page is the namespace: the tab's icon is its QR. With an app's brand (app view) the brand is the icon
            (SiteBrand sets it). props.favicon === false leaves the page's own. */}
        <NamespaceFavicon value={positionQrValue} enabled={props.favicon !== false && !siteBrand} />
        {/* Collapsed / railview: the page is the selected leaf, drawn in the User Focus Screen Area (one stable focus
            position, its children unfolding downward), never under the QR, its railview or GUI.Address. The two boxes are
            always there (display: contents with the bars shown) so signing in or expanding never remounts the page. */}
        <Box
          data-gui-node-id={barsHidden ? 'GUI.window.layout.focus' : undefined}
          data-gui-component={barsHidden ? 'focus' : undefined}
          data-gui-focus-stage={barsHidden ? '' : undefined}
          data-gui-tree-corner={barsHidden ? treeCorner : undefined}
          sx={barsHidden ? { position: 'fixed', inset: 0, overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', ...focusPad } : { display: 'contents' }}
        >
          <Box
            data-gui-node-id={barsHidden ? focusNodeId(location.pathname) : undefined}
            data-gui-component={barsHidden ? 'focus' : undefined}
            data-gui-focus-node={barsHidden ? (focusTree.leaf ?? '.me') : undefined}
            data-gui-focus-depth={barsHidden ? focusTree.depth : undefined}
            sx={barsHidden
              // your intersection open on a site: the site's tree keeps to the other half (the trees never overlap)
              ? { ...focusColumnSx, ...(intersectionOpen && roomForTwoTrees ? { boxSizing: 'border-box', maxWidth: 'none', [treeCorner.endsWith('right') ? 'paddingRight' : 'paddingLeft']: INTERSECTION_RESERVE } : null) }
              : { display: 'contents' }}
          >
        <FocusWideContext.Provider value={setFocusWide}>
        <RailBranchContext.Provider value={setRailBranches}>
        <BrandBranchContext.Provider value={setBrandBranches}>
        <BrandAddressBranchesContext.Provider value={setBrandAddressBranches}>
        <BrandCollapsedContext.Provider value={!brandOpen}>
        <BrandFoldedContext.Provider value={namespacePlace !== null || (intersectionOpen && !roomForTwoTrees)}>
        <SiteAskContext.Provider value={siteIntersection.ask}>
        <SiteGivenContext.Provider value={siteIntersection.given}>
        <AddressBranchesContext.Provider value={setAddressBranches}>
        {/* the QR railview folded away (stage 'collapsed'): branch pages show only their walked leaves */}
        <RailCollapsedContext.Provider value={entriesInRail && !qrCapsuleOpen && !shellExpanded}>
        <Routes>
          {/* Every page is declared by the GUI document and rendered through the
              same renderer mount(spec) uses. */}
          {documentPageRoutes}
          {/* A path the document does not declare: where a browser lands when nginx's own failure page (a 502 at
              /gateway-identity, a monad that is not registered) has been turned into this entry point. While the
              layers are being read, or while one is off, it says which and what was asked for; when everything is
              up there is nothing at this path, so it goes to the way in. */}
          <Route
            path="*"
            element={<UnknownPath layers={doorLayers} location={pageOrigin} />}
          />
        </Routes>
        </RailCollapsedContext.Provider>
        </AddressBranchesContext.Provider>
        </SiteGivenContext.Provider>
        </SiteAskContext.Provider>
        </BrandFoldedContext.Provider>
        </BrandCollapsedContext.Provider>
        </BrandAddressBranchesContext.Provider>
        </BrandBranchContext.Provider>
        </RailBranchContext.Provider>
        </FocusWideContext.Provider>
          </Box>
        </Box>
      </Layout>
      </Box>
      {/* Case 2: a place of the namespace, open OVER the site page (the page stays where it is, its URL too). The same
          focus column the namespace's own page uses; the site shows through, lightly, under it. The QR folding back
          closes it (namespacePlace). */}
      {namespacePlace ? (
        <Box
          data-gui-node-id="GUI.window.layout.focus.over"
          data-gui-component="focus"
          data-gui-focus-over={namespacePlace}
          sx={{ position: 'fixed', inset: 0, overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', ...focusPad, bgcolor: (t) => alpha(t.palette.background.default, 0.72), backdropFilter: 'blur(3px)' }}
        >
          <Box data-gui-node-id={focusNodeId(location.pathname)} sx={focusColumnSx}>
            <FocusWideContext.Provider value={setFocusWide}>
            <RailBranchContext.Provider value={setRailBranches}>
            <BrandBranchContext.Provider value={setBrandBranches}>
            <BrandAddressBranchesContext.Provider value={setBrandAddressBranches}>
            <BrandCollapsedContext.Provider value={!brandOpen}>
            <AddressBranchesContext.Provider value={setAddressBranches}>
            <RailCollapsedContext.Provider value={entriesInRail && !qrCapsuleOpen && !shellExpanded}>
            <PlaceNavigation siteRoutes={siteOwnRoutes ?? []} privateRoutes={privateRoutes} onPlace={setNamespacePlace} onPrivate={openNamespaceTab} rootCloses={authenticated}>
              <Routes location={location}>
                {documentPageRoutes}
                <Route path="*" element={<UnknownPath layers={doorLayers} location={pageOrigin} />} />
              </Routes>
            </PlaceNavigation>
            </RailCollapsedContext.Provider>
            </AddressBranchesContext.Provider>
            </BrandCollapsedContext.Provider>
            </BrandAddressBranchesContext.Provider>
            </BrandBranchContext.Provider>
            </RailBranchContext.Provider>
            </FocusWideContext.Provider>
          </Box>
        </Box>
      ) : null}
      {!bareLanding && !qrCentered && marks.floats.map((f) => <FloatingMark key={f.corner} corner={f.corner}>{f.element}</FloatingMark>)}
      {siteBrand && (sitePages.length > 0 || brandBranches) && siteBrandCorner && (
        // The site's pages, out of its brand (Roles-and-Territories.md §3: the QR's paths are the person's, these the
        // site's). The same capsule the QR unfolds, mirrored on the brand's side: its icons and, along the other side, the
        // site's own place. Sticky like the QR's tree: the brand's press (or Escape) folds it.
        <QrCapsule
          nodeId="GUI.window.layout.marks.brand.capsule"
          // independent of the QR: opening one never closes the other
          open={brandOpen}
          dismissOnOutside={false}
          onClose={() => setBrandOpen(false)}
          anchorRef={brandCellRef}
          corner={siteBrandCorner}
          entries={siteCapsuleEntries}
          actions={[]}
          label={siteBrand.label + ' pages'}
          // floating, the brand carries the site's place along its other side (as the QR its namespace); in a bar the
          // bar already writes it beside the brand
          address={sitePlace && typeof marksPlacement.brand === 'string' && marksPlacement.brand.startsWith('float:') ? <Box component="span" data-gui-node-id="GUI.window.layout.marks.brand.capsule.address">{sitePlace}</Box> : undefined}
          // no frame on a site either: the same capsule as the namespace's own page (no pill, no background)
        />
      )}
      {(bareLanding || entriesInRail || siteSignedOut) && !unfolded && !shellExpanded && !toolsInTopBar && (
        // The QR's tools (🔍 · ⚙, QR_TOOLS): the root's own, so they sit WITH the QR, in its row, on the screen's inner side,
        // wherever the QR is and whatever else is on the page (decided 2026-12-19: they never change side nor go to another
        // corner). Their trees start there: ⚙ opens Settings in the QR's capsule, 🔍 the search.
        <QrToolColumn
          beside={qrCellRef}
          // when the corner's QR is not on screen (the landing draws its own, centred: QRConnect), the tools follow THAT one
          // (only on the bare landing: on a site the corner QR stays on screen, also with the namespace open over the page,
          // and the tools stay with it -- never beside the page's big QR, over its namespace ring)
          besideSelector={bareLanding ? '[data-gui-node-id^="GUI.window.layout.content."][data-gui-node-id$=".qr.code"]' : undefined}
          corner={treeCorner}
          on={qrToolsOn}
        />
      )}
      {unfolded && (
        // Case 1 (GRO-38): the open .GUI node, drawn straight on the page. No top bar and no second QR: the docked QR is the
        // one anchor (over this view, at its corner) and the way back up the tree is ← in its capsule. The view keeps clear
        // of the QR's column and row whichever corner it is docked in, and follows it when it hops.
        <Box
          data-gui-node-id="GUI.window.layout.unfolded"
          data-gui-component="settings"
          data-namespace-unfolded=""
          data-gui-tree-node={guiNode ?? undefined}
          data-gui-tree-corner={treeCorner}
          data-gui-focus-stage=""
          sx={{
            position: 'fixed',
            inset: 0,
            // on a site the bar stays (its brand, its address, the QR when it sits there): Settings opens under it
            ...(siteSignedOut && siteBarBottom ? { top: siteBarBottom + 'px' } : null),
            // under the docked QR (FloatingMark: drawer + 3) and its capsule (modal + 1), over the page and the landing
            zIndex: (theme: any) => (theme.zIndex?.drawer ?? 1200) + 2,
            overflow: 'hidden',
            bgcolor: 'background.default',
            color: 'text.primary',
            boxSizing: 'border-box',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            // the same User Focus Screen Area as the pages' (computeFocusArea): the open node sits where any leaf sits
            ...focusPad,
          }}
        >
          <Box
            data-gui-node-id={'GUI.window.layout.unfolded.' + (guiNode ?? 'position')}
            data-gui-component="settings"
            data-namespace-node={guiNode ?? undefined}
            data-gui-focus-node={guiNode ?? 'position'}
            data-gui-focus-depth={focusTree.depth}
            // the node's own scroll: its box is the room the anchored tree leaves, so nothing scrolls under the QR's row
            sx={{ width: '100%', maxWidth: FOCUS_COLUMN, minWidth: 0, maxHeight: '100%', alignSelf: 'stretch', overflowY: 'auto', overscrollBehavior: 'contain', scrollbarWidth: 'thin' }}
          >
            {/* every open node, one under the other (selected together, seen together) */}
            {(guiOpenNodes.length ? guiOpenNodes : guiNoneOpen ? [] : [guiNode ?? 'position']).map((node, i) => (
              <Box key={node} data-gui-node-id={'GUI.window.layout.unfolded.' + node + '.view'} data-gui-open-node={node} sx={i > 0 ? { mt: 3 } : undefined}>
                <CleakerQrMenu placement="unfolded" initialView="position" section={node} floatingMark {...qrMenuCommon} />
              </Box>
            ))}
          </Box>
        </Box>
      )}
      {bareLanding && unfolded && (
        // The bare landing's QR docks to its corner while Settings is open: the same anchor (qrCellRef), the one QR on screen.
        <FloatingMark corner={identityCorner}>{positionBrand}</FloatingMark>
      )}
      {(bareLanding || entriesInRail || siteSignedOut) && positionUnfolded && (
        <QrCapsule
          key="gui"
          open
          level="gui"
          dismissOnOutside={false}
          onClose={climbGuiTree}
          anchorRef={qrCellRef}
          corner={treeCorner}
          entries={guiCapsule}
          actions={[]}
          address={guiAddress}
          // no frame on a site either: the same capsule as the namespace's own page (no pill, no background)
        />
      )}
      {siteIntersection.entries.length > 0 && (
        <SiteIntersectionPanes panes={siteIntersection.panes} corner={treeCorner} onClose={siteIntersection.close} />
      )}
      <AskLine from={brandCellRef} active={siteIntersection.pending > 0} />
      {namespaceOverAddress && (
        <QrCapsule
          key="over"
          open
          dismissOnOutside={false}
          onClose={() => setNamespacePlace(null)}
          anchorRef={qrCellRef}
          corner={treeCorner}
          entries={[]}
          actions={[]}
          address={namespaceOverAddress}
          // the root's tools sit between the QR and its address (unless they went to the top bar)
          addressInset={toolsInTopBar ? 0 : QR_TOOLS_BESIDE}
        />
      )}
      {entriesInRail && !unfolded && (
        <QrCapsule
          open={qrCapsuleOpen && !qrMenuOpen && !qrCentered}
          // sticky tree: a press outside never folds it (only the QR, or Escape, does)
          dismissOnOutside={false}
          onClose={() => shellDispatch({ type: 'escape' })}
          anchorRef={qrCellRef}
          corner={cornerOfSlot(marksPlacement.identity, identityCorner)}
          entries={capsuleEntries}
          actions={capsuleActions}
          address={railAddress}
          // the root's tools sit between the QR and its address
          addressInset={shellExpanded || toolsInTopBar ? 0 : QR_TOOLS_BESIDE}
          // the column's far end is the site's (its brand and its tree): the QR's actions stay past its own entries
          footAt={siteKeepsTop ? 'near' : 'far'}
          // no frame on a site either: the same capsule as the namespace's own page (no pill, no background)
        />
      )}
      </LeftBarProvider>
      {searchOpen && (
        <ClickAwayListener onClickAway={() => shellDispatch({ type: 'closeSearch' })}>
          <Box
            data-gui-node-id="GUI.window.layout.search"
            data-gui-component="search"
            data-search-palette=""
            sx={{
              position: 'fixed',
              zIndex: (theme: any) => (theme.zIndex?.modal ?? 1300) + 2,
              top: 'max(16px, calc(env(safe-area-inset-top) + 8px))',
              left: '50%',
              transform: 'translateX(-50%)',
              maxWidth: 'calc(100vw - 16px)',
              p: '6px',
              boxSizing: 'border-box',
              borderRadius: '999px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              boxShadow: 8,
            }}
          >
            <CleakerTopSearch
              cleakerEndpoint={props.cleakerEndpoint}
              netgetMonadOrigin={props.netgetMonadOrigin}
              defaultExpanded
              nodeId="GUI.window.layout.search.field"
              onExpandedChange={(expanded) => { if (!expanded) shellDispatch({ type: 'closeSearch' }); }}
            />
          </Box>
        </ClickAwayListener>
      )}
      {qrMenuOpen && !bareLanding && (
        <ClickAwayListener
          onClickAway={(event) => {
            const target = event.target;
            if (qrCellRef.current && target instanceof Node && qrCellRef.current.contains(target)) return;
            if (target instanceof Element && target.closest('[data-gui-node-id="GUI.window.layout.landing.settings"]')) return;
            if (isMenuBoundsChrome(target)) return;
            shellDispatch({ type: 'closeCard' });
          }}
        >
          <Box sx={{ position: 'fixed', zIndex: (theme: any) => (theme.zIndex?.modal ?? 1300) + 1, ...panelPositionFor(marksPlacement.identity, identityCorner) }}>
            <CleakerQrMenu
              placement="menu"
              {...qrMenuCommon}
              onClose={() => shellDispatch({ type: 'closeCard' })}
              onSignOut={authenticated ? () => { ctx?.logout(); shellDispatch({ type: 'closeCard' }); } : undefined}
              onSearch={() => { shellDispatch({ type: 'closeCard' }); shellDispatch({ type: 'openSearch' }); }}
            >
              <MeLoginStatus
                nodeId="GUI.window.layout.marks.identity.menu"
                authenticated={authenticated}
                qr={{
                  value: positionQrValue,
                  username: authenticated && session?.semanticNamespace ? String(session.semanticNamespace).split('.')[0] : undefined,
                  status: positionStatus,
                  statusLabel: positionStatusLabel,
                  perimeterLabel: positionExpression,
                  perimeterRootLabel: namespaceRootLabel,
                  // Docked (signed in on the namespace's own page): the pencil the page's card had is here now.
                  ...(entriesInRail && shellAddressEditor ? {
                    editableRoot: true,
                    editableRootValue: shellAddressEditor.value,
                    onEditableRootChange: (typed: string) => {
                      const error = shellAddressEditor.onChange(typed);
                      if (!error) shellDispatch({ type: 'closeCard' });
                      return error;
                    },
                  } : null),
                }}
                identityHash={ctx?.identityHash}
                tree={authenticated && session?.semanticNamespace ? (
                  <IdentityTree
                    nodeId="GUI.window.layout.marks.identity.menu"
                    username={String(session.semanticNamespace).split('.')[0] || String(session.semanticNamespace)}
                    namespace={String(session.semanticNamespace)}
                    onNavigate={(to) => { shellDispatch({ type: 'closeCard' }); navigate(to); }}
                    access="edit"
                    hide={(rel) => hideKeysInTree(rel, isRootOwnerView(String(session.semanticNamespace), namespaceRootLabel, hasIdentityVault(namespaceRootLabel)))}
                    showNamespaceKeys={isRootOwnerView(String(session.semanticNamespace), namespaceRootLabel, hasIdentityVault(namespaceRootLabel))}
                    rootNamespace={namespaceRootLabel}
                    initialOpen={Boolean(treeSearch?.query.trim())}
                    filterQuery={treeSearch?.query}
                    facebookConnect={facebook.facebookConnect}
                    showEntries={!entriesInRail}
                  />
                ) : undefined}
                onNavigate={(to) => { shellDispatch({ type: 'closeCard' }); navigate(to); }}
                onLogout={() => { ctx?.logout(); shellDispatch({ type: 'closeCard' }); }}
                // the landing is where a person signs in: over the site's page when the site has its own home at "/"
                // (its address, /.me, never routed: on a site that is the namespace's own tab)
                onSignIn={() => { shellDispatch({ type: 'closeCard' }); if (siteHomeId) { setNamespacePlace(IDENTITY_ROUTE); return; } if (location.pathname !== '/') navigate('/'); }}
                signInNamespace={namespaceRootLabel || undefined}
              />
            </CleakerQrMenu>
              {facebook.pagesNotice ? (
                <Typography data-facebook-pages-notice="" variant="body2" sx={{ mt: 1.5, px: 0.5, color: 'text.secondary' }}>
                  {facebook.pagesNotice}
                </Typography>
              ) : null}
          </Box>
        </ClickAwayListener>
      )}
    </Box>
    </GuiPageContext.Provider></ThemeSettingsContext.Provider>
    </GuiCapabilitiesContext.Provider>
  );
};

// What a path that is none of the document's pages shows. See the catch-all route in the shell.
const UnknownPath: React.FC<{ layers: DoorLayers; location: string }> = ({ layers, location }) => {
  const reading = layers.backend === 'checking' || layers.monad === 'checking';
  if (!reading && !doorBlocks(layers, 'both')) return <Navigate to="/" replace />;
  return (
    <Box sx={{ p: 3, pt: 9, width: '100%', boxSizing: 'border-box' }}>
      <DoorLayersPanel layers={layers} location={location} data-gui-node-id="GUI.window.layout.content.unknown" />
    </Box>
  );
};

// The namespace's home ("/"): the welcome. "Welcome to" goes with a PLACE, so it names the where (the address you came
// in by, `host[:port]`), never the `.me`: the `.me` is a subject, and who answered here is said once, in the top bar
// (`me @ where`). It does not change while the `.me` is still being resolved. The identity is a page of its own
// (`/.me`), one link away.
const WelcomePage: React.FC<DocumentPageProps & { welcome?: { where: string } }> = ({
  welcome,
  'data-gui-node-id': nodeId = 'GUI.window.layout.content.home',
  'data-gui-component': nodeComponent = 'Welcome',
}) => (
  <Box
    data-gui-node-id={nodeId}
    data-gui-component={nodeComponent}
    sx={{ px: { xs: 3, sm: 6 }, py: { xs: 5, sm: 8 }, maxWidth: 706 /* READING_COLUMN (610) + the 48px padding on each side */, mx: 'auto', boxSizing: 'border-box' }}
  >
    <Typography variant="overline" sx={{ opacity: 0.55, letterSpacing: '0.12em', display: 'block' }}>
      Home
    </Typography>
    <Typography variant="h4" component="h1" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
      Welcome to{' '}
      <Box component="span" data-gui-node-id={`${nodeId}.where`} sx={{ fontFamily: 'monospace', color: 'primary.main' }}>
        {welcome?.where || ''}
      </Box>
    </Typography>
    <Typography variant="body2" sx={{ mt: 4 }}>
      <Link to="/.me" data-gui-node-id={`${nodeId}.me`}>Open your .me</Link>
    </Typography>
  </Box>
);

// An entry of the signed-in identity (/wallet, /profile, /contacts, /chains) is a branch of the one identity tree: its
// address opens the branch view (the keychain page) with that branch beside what was open — no page of its own.
const OpenIdentityBranch: React.FC<DocumentPageProps> = () => {
  const location = useLocation();
  const entry = PERSONAL_ENTRIES.find((e) => e.to === location.pathname);
  return <Navigate replace to={branchPageHref('/keychain', entry?.id ?? 'keys', KEYCHAIN_TREE)} />;
};

/**
 * The QR's tools on the bare landing: one column beside the centred QR (its right side, from its top), in QR_TOOLS order.
 * Anchored by measuring the QR (it moves and resizes: scanning, the sign-in field below it); with no QR found it keeps
 * the old corner. Each tool keeps its landing node id and the same accessible name as in the docked track.
 */
/** The corner the QR's tools take: the QR's own corner mirrored across the window (same edge, other side), so the two
 *  never overlap wherever QR.Position puts the QR. */
/** A one-line address that overflows scrolls to its end (the leaf stays readable); `data-scrolled` marks a hidden start. */
function keepAddressEnd(el: HTMLElement | null) {
  if (!el) return;
  el.scrollLeft = el.scrollWidth;
  if (el.scrollLeft > 0) el.setAttribute('data-scrolled', ''); else el.removeAttribute('data-scrolled');
}

/**
 * Case 2: what the pages open over the site navigate with. A page of the namespace (its `<Link>`, `<Navigate>`,
 * `useNavigate`) moves the place open over the page, never the browser's URL; a route of the site still goes to the
 * router (the layer closes). The router's own navigator, with push / replace sent through namespacePlaceOver.
 */
function PlaceNavigation({ siteRoutes, privateRoutes, onPlace, onPrivate, rootCloses = false, children }: { siteRoutes: readonly string[]; privateRoutes: readonly string[]; onPlace: (place: string | null) => void; onPrivate: (to: string) => void; rootCloses?: boolean; children: React.ReactNode }) {
  const parent = React.useContext(UNSAFE_NavigationContext);
  const value = useMemo(() => {
    const nav = parent.navigator;
    const go = (to: any, state: any, opts: any, replace: boolean) => {
      const href = typeof to === 'string' ? to : `${to?.pathname ?? '/'}${to?.search ?? ''}${to?.hash ?? ''}`;
      // the identity's own pages: their own tab, and what was open over the page closes
      if (isPrivatePlace(privateRoutes, href)) { onPlace(null); onPrivate(href); return; }
      const place = namespacePlaceOver(siteRoutes, href);
      // with a session the namespace's root is the QR itself: going there closes the layer
      if (place !== null && rootCloses && (place.split(/[?#]/)[0] || '/') === '/') { onPlace(null); return; }
      onPlace(place);
      if (place === null) (replace ? nav.replace : nav.push).call(nav, to, state, opts);
    };
    return {
      ...parent,
      navigator: {
        createHref: (to: any) => nav.createHref(to),
        ...(nav.encodeLocation ? { encodeLocation: (to: any) => nav.encodeLocation!(to) } : null),
        go: (delta: number) => nav.go(delta),
        push: (to: any, state?: any, opts?: any) => go(to, state, opts, false),
        replace: (to: any, state?: any, opts?: any) => go(to, state, opts, true),
      },
    };
  }, [parent, siteRoutes, privateRoutes, onPlace, onPrivate, rootCloses]);
  return <UNSAFE_NavigationContext.Provider value={value}>{children}</UNSAFE_NavigationContext.Provider>;
}

// 🔍 ⚙ in a row beside the QR: two 40px buttons, 8px apart, 8px from the QR and from the address after them.
const QR_TOOL_SIZE = 40;
const QR_TOOL_GAP = 8;
const QR_TOOLS_BESIDE = QR_TOOLS.length * QR_TOOL_SIZE + (QR_TOOLS.length - 1) * QR_TOOL_GAP + QR_TOOL_GAP;

function QrToolColumn({ beside, besideSelector, on, corner = 'top-left' }: { beside: React.RefObject<HTMLElement | null>; besideSelector?: string; on: Record<QrToolId, () => void>; corner?: MarkCorner }) {
  // the QR on screen: the corner's (docked), else the landing's own (centred) when the page draws it
  const qrOnScreen = React.useCallback((): { el: Element | null; centred: boolean } => {
    const own = beside.current;
    if (own && own.getBoundingClientRect().width > 0) return { el: own, centred: false };
    // the corner QR drawn by another cell than the one the ref last held (the ref is cleared when a copy unmounts):
    // the QR's own button on screen
    const corner = Array.from(document.querySelectorAll('[data-gui-node-id="GUI.window.layout.bars.left.identity"]')).find((e) => e.getBoundingClientRect().width > 0);
    if (corner) return { el: corner, centred: false };
    const landing = besideSelector ? document.querySelector(besideSelector) : null;
    return { el: landing, centred: Boolean(landing) };
  }, [beside, besideSelector]);
  // beside the QR, toward the inside of the screen: after it when the QR is on the left, before it when on the right;
  // after the centred one
  const [centred, setCentred] = useState(false);
  const toLeft = !centred && corner.endsWith('right');
  const [at, setAt] = useState<{ left?: number; right?: number; top: number } | null>(null);
  React.useEffect(() => {
    let raf = 0;
    const place = () => {
      raf = 0;
      const found = qrOnScreen();
      const el = found.el;
      setCentred((c) => (c === found.centred ? c : found.centred));
      const r = el?.getBoundingClientRect();
      const top = r ? Math.round(r.top + r.height / 2 - QR_TOOL_SIZE / 2) : 0;
      const next = r && r.width
        ? (!found.centred && corner.endsWith('right') ? { right: Math.round(window.innerWidth - r.left + QR_TOOL_GAP), top } : { left: Math.round(r.right + QR_TOOL_GAP), top })
        : null;
      setAt((prev) => (prev && next && prev.left === next.left && prev.right === next.right && prev.top === next.top ? prev : next));
    };
    const ask = () => { if (!raf) raf = window.requestAnimationFrame(place); };
    place();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ask) : null;
    const el = qrOnScreen().el;
    if (ro && el) ro.observe(el);
    const mo = new MutationObserver(ask);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    window.addEventListener('resize', ask);
    return () => { ro?.disconnect(); mo.disconnect(); window.removeEventListener('resize', ask); if (raf) window.cancelAnimationFrame(raf); };
  }, [qrOnScreen, corner]);
  return (
    <Box role="toolbar" aria-label=".me tools" aria-orientation="horizontal" data-gui-node-id="GUI.window.layout.landing.tools"
      data-qr-tools-side={toLeft ? 'left' : 'right'}
      sx={{ position: 'fixed', zIndex: (theme: any) => theme.zIndex?.appBar ?? 1100, display: 'flex', gap: QR_TOOL_GAP + 'px',
        // 🔍 nearest the QR on either side
        flexDirection: toLeft ? 'row-reverse' : 'row',
        visibility: at ? 'visible' : 'hidden',
        ...(at ? { top: at.top, ...(at.left !== undefined ? { left: at.left } : { right: at.right }) } : { top: 0, left: 0 }) }}>
      {qrToolIcons(on)}
    </Box>
  );
}

/** The window's tools (🔍 ⚙), the same nodes, actions and shortcuts wherever they sit. */
function qrToolIcons(on: Record<QrToolId, () => void>) {
  return QR_TOOLS.map((t) => (
    <IconButton key={t.id} type="button" aria-label={t.label} title={t.label + (t.shortcut ? ' (' + t.shortcut + ')' : '')}
      aria-keyshortcuts={t.shortcut ? t.shortcut.replace('⌘', 'Meta+') : undefined}
      data-gui-node-id={'GUI.window.layout.landing.' + t.id} data-gui-component={t.component} onClick={on[t.id]}
      sx={{ width: QR_TOOL_SIZE, height: QR_TOOL_SIZE, flexShrink: 0, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', color: 'text.secondary',
        '&:hover': { bgcolor: 'action.hover', color: 'text.primary' } }}>
      <Icon name={t.icon} fontSize="1.25rem" />
    </IconButton>
  ));
}

/** The tools in the top bar, between the site's address and its brand (search first, then settings). */
function QrToolButtons({ on, nodeId }: { on: Record<QrToolId, () => void>; nodeId: string }) {
  return (
    <Box role="toolbar" aria-label="window tools" aria-orientation="horizontal" data-gui-node-id={nodeId}
      sx={{ display: 'flex', alignItems: 'center', gap: QR_TOOL_GAP + 'px', flexShrink: 0 }}>
      {qrToolIcons(on)}
    </Box>
  );
}
const BAR_TOOLS_GAP = 12;

/** True when the page has no browser address bar of its own to say where it is (installed app, full screen, a frame). */
function useNoBrowserBar(): boolean {
  const query = '(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)';
  const read = () => {
    if (typeof window === 'undefined') return false;
    let framed = false;
    try { framed = window.self !== window.top; } catch { framed = true; }
    return framed || (typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  };
  const [none, setNone] = useState(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(query);
    const on = () => setNone(read());
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return none;
}
/** Under this window width the site's tree and your intersection take turns instead of sharing the screen. */
const TWO_TREES_MIN_WIDTH = 1100;
/** The room the intersection's panes keep on the QR's side (their width + the QR's column). */
const INTERSECTION_RESERVE = 'calc(min(420px, 40vw) + 104px)';

// Components the GUI document may name
const DOCUMENT_PAGES: Record<string, React.ComponentType<any>> = {
  Landing: QRConnect,
  Welcome: WelcomePage,
  PersonalEntry: OpenIdentityBranch,
  Users: UsersView,
  Blockchain: CleakerBlockchainView,
  Url: CleakerUrlView,
  Keys: CleakerKeysView,
  Keychain: CleakerKeysView, // legacy name
  Chains: OpenIdentityBranch,
  Netget: CleakerNetgetView,
  Claim: CleakerNetgetClaimView,
  Sign: CleakerNetgetAdminSignView,
  GuiPage,
};

// A document `route` ("/" or "/users") as react-router wants it: the index
// route, or a path relative to the shell.
const GUI_PAGES_ID = 'GUI.window.layout.content.gui';
function isGuiPage(entry: { id: string }): boolean {
  return entry.id === GUI_PAGES_ID || entry.id.startsWith(`${GUI_PAGES_ID}.`);
}
// A page the shell routes: a direct child of `content`, or any routed part of the GUI's own pages.
function isShellPage(entry: { id: string; parentId?: string; component?: string; route?: string }): boolean {
  if (!entry.component || !entry.route) return false;
  return entry.parentId === 'GUI.window.layout.content' || isGuiPage(entry);
}

const CHECKING_SHOWN_AFTER_MS = 400;
/**
 * `checking` only once it has lasted CHECKING_SHOWN_AFTER_MS; until then the last other status is kept. Before any
 * answer the badge is `off` (grey): nothing has answered yet, which is what grey says. `idle` would draw the QR's normal
 * color for the instant before the first reading (a blue flash on load).
 */
function useSettledChecking<T extends string>(status: T): T | 'off' {
  const [shown, setShown] = useState<T | 'off'>(status === 'checking' || status === 'idle' ? 'off' : status);
  useEffect(() => {
    // `idle` (not checked yet) says nothing new: the last status stays (grey before any answer).
    if (status === 'idle') return undefined;
    if (status !== 'checking') { setShown(status); return undefined; }
    const timer = setTimeout(() => setShown(status), CHECKING_SHOWN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status]);
  return shown;
}

function documentRoute(route?: string): { index?: true; path?: string } {
  if (!route) return {};
  return route === '/' ? { index: true } : { path: route.replace(/^\//, '') };
}

// A signing screen is not a page inside the GUI's navigation, so it renders
// without the shell's Layout -- but it is still the same GUI: the same root
// and the same declared parts, so the tree above it reaches `GUI`.
// One object, not one per render: a fresh provenance each render is a new
// record each time, and the registry re-renders whatever registered it.
const STANDALONE_ROOT_PROVENANCE = { semanticPath: 'GUI', note: 'Generative User Interface' };

const StandalonePage: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useRegisterGuiNode(GUI_ROOT_ID, 'GUI', undefined, STANDALONE_ROOT_PROVENANCE);
  useRegisterGuiNodes(
    flattenGuiDocument()
      .filter((entry) => entry.parentId)
      .map((entry) => ({
        id: entry.id,
        type: entry.component ?? entry.type,
        parentId: entry.parentId,
        // No bars here: declared, off.
        enabled: entry.parentId !== 'GUI.window.layout.bars',
        provenance: { source: 'document', documentPath: entry.id, note: entry.note },
      }))
  );
  return <Box data-gui-node-id={GUI_ROOT_ID} data-gui-component="GUI">{children}</Box>;
};

// The steps of the netget claim (claim, sign) are declared under
// GUI.window.layout.content.netget and served on their own routes, outside the shell.
const CleakerRoutes: React.FC<NamespaceProps> = (props) => (
  <Routes>
    <Route path="/*" element={<GUI {...props} />} />
    {flattenGuiDocument()
      .filter((entry) => entry.parentId === 'GUI.window.layout.content.netget' && entry.component && entry.route)
      .map((entry) => (
        <Route
          key={entry.id}
          path={entry.route}
          element={<StandalonePage>{renderGuiDocumentPage(entry.id, { React, registry: DOCUMENT_PAGES, props })}</StandalonePage>}
        />
      ))}
  </Routes>
);

// Namespace is meant to be dropped in as an entire page (see the file
// header), so it owns its own routing rather than depending on a host app
// to already have one — but it can't just always wrap itself in a fresh
// router: react-router v6 throws if a <Router> renders inside another
// Router's context, and this component IS rendered inside one already in
// at least one real place — Storybook's own global decorator wraps every
// story in <MemoryRouter> (.storybook/preview.tsx), and Namespace is
// no exception. RouterProvider (Router/Router.tsx) is this exact guard,
// already written once there — reused here instead of a second, hand-rolled
// copy of the same useInRouterContext()+<BrowserRouter> check. It reuses
// the ambient router (MemoryRouter in Storybook, or whatever a future host
// provides) when already inside one; only a truly standalone render
// (netget's real App.jsx today — Namespace renders as a SIBLING of
// netget's own <Router>, not nested inside it) gets its own <BrowserRouter>.
// The shell reads and writes the page's one `.me` (the door's diagnosis asks it, under GUI.door). Under `<Cleaker>` there
// is always one; a caller that mounts the shell directly gets a local one made for it, so nothing below has to ask
// whether a `.me` exists.
// Story 1 is the Namespace shell, not AppShell, so Inspector and Grid are
// otherwise missing. Reuse AppShell's providers; if they are already around
// us (a site with .GUI), do not mount a second pair.
const OptionalNamespaceDevtools: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const existing = useOptionalSelection();
  if (existing) return <>{children}</>;
  return (
    <SelectionProvider>
      {children}
      <RuntimeInspector />
    </SelectionProvider>
  );
};

const WithMe: React.FC<NamespaceProps> = (props) => {
  const found = useOptionalMe();
  const routes = (
    <RouterProvider>
      <OptionalNamespaceDevtools>
        <QrTreeSearchProvider>
          <CleakerRoutes {...props} />
        </QrTreeSearchProvider>
      </OptionalNamespaceDevtools>
    </RouterProvider>
  );
  if (found) return routes;
  return <Me>{routes}</Me>;
};

const Namespace: React.FC<NamespaceProps> = (props) => <WithMe {...props} />;

export default Namespace;

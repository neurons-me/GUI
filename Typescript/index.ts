// =========================================
// this.gui public entry (root)
// Goal:
// - Provide *tree-shakeable* named exports for React/Vite app bundlers.
// - Keep the root entry side-effect free.
// - Expose legacy/browser globals only from `this.gui/legacy`.
//
// Rule 0 (API stability):
// - ❌ Do NOT use `export *` in the root entrypoint.
//   Root exports must be explicit so we control the public surface, avoid accidental leaks,
//   and prevent name collisions.
//
// Pattern:
//  1) constants
//  2) explicit named exports (tree-shakeable)
//  3) runtime aggregates (UMD/global convenience)
//
// Usage examples:
//   // ✅ Recommended (React-first / tree-shakeable)
//   import { Theme, ThemeModeToggle, Icon } from 'this.gui';
//
//   // ✅ Legacy browser/global usage
//   // import GUI from 'this.gui/legacy'
//   // or load the compatibility bundle explicitly
//
//   // ✅ Subpath imports (more explicit boundaries)
//   // import { Button } from 'this.gui/atoms';
//   // import { useThemeContext } from 'this.gui/contexts';
//   // import { Hero } from 'this.gui/molecules';
//
// Notes:
// - Keep the *root exports* SMALL (core primitives + a few top-level compounds) to protect tree-shaking.
// - Large aggregates (GUI.atoms / GUI.molecules / GUI.Compounds) should live in a separate
//   entrypoint (e.g. `this.gui/full`) if you decide to offer that convenience.
// =========================================
// 1) constants
declare const __GUI_VERSION__: string;
const injectedVersion = typeof __GUI_VERSION__ !== 'undefined' ? __GUI_VERSION__ : undefined;
export const version = injectedVersion || '0.0.0-dev';
export type { Theme as MuiTheme } from '@mui/material/styles';

// RubiksCube is the only export in this root barrel that pulls in
// @react-three/fiber -> react-reconciler, which crashes at load time under
// React 19 (see RubiksCubeLazy.tsx for the full explanation). Import the
// shared lazy+Suspense wrapper — not RubiksCube.tsx directly, and not a
// second inline lazy() here — so the fix lives in one place. widgets.ts
// imports the same wrapper for the same reason.
import RubiksCube from '@/gui/widgets/RubiksCube/RubiksCubeLazy';
// 2) named exports (tree-shakeable)
// Core primitives (ergonomic root exports)
// NOTE: Export from concrete modules (not barrels) to preserve tree-shaking and avoid pulling in the whole atoms surface.
export { default as Box } from '@/gui/Atoms/Box/Box';
export { default as Button } from '@/gui/Atoms/Button/Button';
export { default as Checkbox } from '@/gui/Atoms/Checkbox/Checkbox';
export { default as Link } from '@/gui/Atoms/Link/Link';
export { default as Paper } from '@/gui/Atoms/Paper/Paper';
export { default as TextField } from '@/gui/Atoms/TextField/TextField';
export { default as Typography } from '@/gui/Atoms/Typography/Typography';
// Friendly aliases (optional ergonomics)
export { default as Text } from '@/gui/Atoms/Typography/Typography';
export { default as Input } from '@/gui/Atoms/TextField/TextField';
export { default as Theme } from '@/gui/Theme/Theme';
export { default as Layout } from '@/gui/Layout/Layout';
// Where you are, in the shell's bars (one composition for AppShell, netget's shell and Cleaker): the position in the top
// bar or the left bar's header, the identity QR as a bar's badge, and where the site's brand and the person's QR go
// (placeMarks: two owners, never one cell).
export {
  BarBrandCell,
  CompactAt,
  FloatingMark,
  isMarkCorner,
  LeftBarPosition,
  MARK_CORNERS,
  markDisclosure,
  marksInBars,
  placeMarks,
  QrBadge,
  RAIL_BADGE_SIZE,
  SiteBrand,
  TopBarPosition,
  topBarPosition,
  UnlessLeftBarExpanded,
  useNarrowBars,
} from '@/gui/Layout/Position/Position';
export type { MarkCorner, MarkSlot, MarksPlacement, MarkBarState, MarkDisclosureMode, MarkDisclosure } from '@/gui/Layout/Position/Position';
// The person's QR as one mark for a .GUI page's own bar: the badge and, on click, Cleaker's own panel (CleakerQrMenu).
// The page places it (placeMarks, from the person's corner: readQrMePosition / writeQrMePosition).
export { default as CleakerMark } from '@/gui/All.This/Cleaker/Corner/CleakerMark';
export type { CleakerMarkProps, CleakerMarkTrigger } from '@/gui/All.This/Cleaker/Corner/CleakerMark';
// Is the cleaker browser extension here? Framework-free detector (chrome.runtime + the extension's id), a hook, and the one
// small "Instalar cleaker" action the QR.me panel shows when it is not. Presence only: installed, version, protocol.
export {
  detectCleakerExtension,
  CLEAKER_EXTENSION_DEV_ID,
  CLEAKER_EXTENSION_INSTALL_URL,
  CLEAKER_EXTENSION_PROTOCOL,
} from '@/core/extension/detectCleakerExtension';
export type { CleakerExtensionDetection, CleakerExtensionOptions } from '@/core/extension/detectCleakerExtension';
export { useCleakerExtension } from '@/react/useCleakerExtension';
export type { CleakerExtensionState } from '@/react/useCleakerExtension';
export { default as CleakerExtensionAction } from '@/gui/All.This/Cleaker/Corner/CleakerExtensionAction';
export type { CleakerExtensionActionProps } from '@/gui/All.This/Cleaker/Corner/CleakerExtensionAction';
export { readQrMePosition, writeQrMePosition, readBrandPosition, writeBrandPosition } from '@/gui/Layout/Position/qrMePosition';
export { NamespaceRoutePanel } from '@/gui/Layout/Position/NamespaceRoute';
// Where you are, drawn once: root (namespace or site host) + path, a ▾ per declared level (Address-Design.md).
export { default as Address, ADDRESS } from '@/gui/Layout/Position/Address';
export type { AddressProps, AddressPart, AddressLevel, AddressLevelItem } from '@/gui/Layout/Position/Address';
export { routeParts, routeLevel, linksLevel, levelSiblings, activeLevelIndex, routeLeftBarElements, resolveRoutePath } from '@/gui/Layout/Position/addressLevels';
export type { DeclaredRoute, LevelSibling, RouteLeftBarElement } from '@/gui/Layout/Position/addressLevels';
export type { NamespaceRouteItem, NamespaceRouteProps } from '@/gui/Layout/Position/NamespaceRoute';
export { default as TabViews } from '@/gui/Layout/Stage/TabViews/TabViews';
export type { TabViewsProps, TabViewsItem } from '@/gui/Layout/Stage/TabViews/TabViews';
export { default as StickyOptionsTop } from '@/gui/Layout/StickyOptions/StickyOptionsTop';
export { default as StickyOptions } from '@/gui/Layout/StickyOptions/StickyOptionsTop';
// this.url's views + the seam a host fills with its own page reader (GUI never fetches other sites itself)
export { default as URLGraph } from '@/gui/All.This/URL/URLGraph';
export type { URLGraphProps, URLGraphNode, URLGraphEdge, URLGraphPath } from '@/gui/All.This/URL/URLGraph';
export { UrlReaderProvider, useUrlReader } from '@/gui/All.This/URL/urlReader';
export type { UrlReader, UrlPageGraph, UrlWalkGraph } from '@/gui/All.This/URL/urlReader';
export { default as Icon } from '@/gui/Atoms/Icon/Icon';
export { default as DomIcon } from '@/gui/Atoms/Icon/DomIcon';
export {
  default as OpenStreetMap,
  OpenStreetMapMarker,
  OpenStreetMapCanvas,
  OpenStreetMapOverlay,
  OpenStreetMapLegend,
  OpenStreetMapChip,
  OpenStreetMapControls,
  OpenStreetMapMarkerList,
  useOpenStreetMapLink,
  useOpenStreetMap,
  useOpenStreetMapContext,
  useOpenStreetMapPalette,
  buildOsmPalette,
  createOsmProjection,
  fitOsmView,
  createOsmTransform,
  osmCanvasMatrix,
  OSM_ATTRIBUTION,
} from '@/gui/Compounds/OpenStreetMap';
export type {
  OpenStreetMapProps,
  OsmBasemap,
  OsmBasemapLayer,
  OsmSourceMeta,
  OsmMarkerProps,
  OsmMarkerShape,
  OsmCanvasProps,
  OsmFrameInfo,
  OsmBBox,
  OsmProjection,
  OsmView,
  OsmTransform,
  OsmPalette,
  OsmMarkerTone,
  OsmMarkerState,
  OsmLayerKind,
  OsmOverlayProps,
  OsmOverlayPosition,
  OsmLegendProps,
  OsmLegendItem,
  OsmChipProps,
  OsmControlsProps,
  OsmUserView,
  OsmViewport,
  OsmViewChangeInfo,
  OsmMarkerDefaults,
  OsmMarkerScaleMode,
  OsmGestureOptions,
  OsmMarkerListProps,
  OsmSelectionProps,
  OsmSelectionChangeInfo,
  OsmLink,
} from '@/gui/Compounds/OpenStreetMap';
export { default as ThemeModeToggle } from '@/gui/Theme/ToggleMode/ToggleMode';
export { default as AdminViewToggle } from '@/gui/Molecules/AdminViewToggle/AdminViewToggle';
export { default as InspectorToggle } from '@/gui/Molecules/InspectorToggle/InspectorToggle';
export { default as AllThis } from '@/gui/All.This/All.This';
export { default as ModuleCard } from '@/gui/All.This/src/ModuleCard/ModuleCard';
export { default as ModuleRow } from '@/gui/All.This/src/ModuleRow/ModuleRow';
export { default as ModulesGrid } from '@/gui/All.This/src/ModulesGrid/ModulesGrid';
export { default as ModulesList } from '@/gui/All.This/src/ModulesList/ModulesList';
export { default as Cleaker } from '@/gui/All.This/Cleaker/Cleaker';
export { default as CleakerQR } from '@/gui/All.This/Cleaker/QR/CleakerQR';
export { default as Namespace } from '@/gui/All.This/Cleaker/Namespace/namespace';
export {
  createProfileCardSpec,
  createTopbarSpec,
} from '@/gui/All.This/Cleaker/specs';
export type {
  ProfileCardSpecOptions,
  TopbarSpecOptions,
} from '@/gui/All.This/Cleaker/specs';
export {
  AccessConfirmationModal,
  AccessRequestHandler,
  claimCleakerNamespace,
  logoutCleakerSession,
  openCleakerSession,
  PinVerificationModal,
  requestAccess,
  resolveSession as resolveCleakerSession,
} from '@/gui/All.This/Cleaker/access';
export type {
  AccessConfirmationInput,
  AccessErrorCode,
  AccessKernelContext,
  AccessRequest,
  AccessResponse,
  AccessScope,
  CanonicalProfileSnapshot,
  ClaimHandlerInput,
  ClaimHandlerResult,
  IssuedAccessToken,
  LogoutSessionInput,
  LogoutSessionResult,
  NormalizedAccessRequest,
  OpenSessionInput,
  OpenSessionResult,
  PinVerificationInput,
  RequestAccessInput,
  ResolveSessionInput,
  ResolvedCleakerSession,
  ScopeValidationInput,
  ScopeValidationResult,
  TokenIssueInput,
} from '@/gui/All.This/Cleaker/access';
export { default as FaceRecognition } from '@/gui/widgets/FaceRecognition/FaceRecognition';
export { RubiksCube }; // lazy — see definition above
export type { RubiksCubeProps } from '@/gui/widgets/RubiksCube/RubiksCube.types';
export { default as Monad } from '@/gui/All.This/monad.ai/monad.ai';
export type { MonadProps } from '@/gui/All.This/monad.ai/monad.ai';
export { default as QRme } from '@/gui/All.This/me/QR/QR.me';
export { resolveTopbarQrSize } from '@/gui/All.This/me/QR/QR.me';
export { linkQrValue, namespaceOfQrValue } from '@/react/linkQr';
export type { QRmeProps } from '@/gui/All.This/me/QR/QR.me';
export { default as MonadMesh } from '@/gui/All.This/monad.ai/Surface/MonadMesh';
export type {
  MonadMeshProps,
  MonadMeshAppEntry,
  MonadMeshSleepingEntry,
  MonadMeshRestartStatus,
} from '@/gui/All.This/monad.ai/Surface/MonadMesh';
export { default as MonadNamespaceCard } from '@/gui/All.This/monad.ai/Surface/MonadNamespaceCard';
export type {
  MonadNamespaceCardProps,
  MonadNamespaceAppEntry,
  MonadNamespaceSleepingEntry,
  MonadNamespaceRestartStatus,
} from '@/gui/All.This/monad.ai/Surface/MonadNamespaceCard';
export { default as HighLighter } from '@/gui/widgets/HighLighter/HighLighter';
export { default as CodeBlock } from '@/gui/Molecules/CodeBlock/CodeBlock';
export { default as MarkdownDocument } from '@/gui/Molecules/Documents/MarkdownDocument/MarkdownDocument';
export {
  defaultMarkdownPolicy,
  defaultMarkdownStyles,
  markdownToGuiNodes,
  mergeMarkdownPolicy,
  parseMarkdown,
  resolveMarkdownUrl,
} from '@/gui/Molecules/Documents/MarkdownDocument';
export type {
  MarkdownDocumentProps,
  MarkdownPolicy,
  MarkdownStyleMap,
  MarkdownToGuiNodesOptions,
} from '@/gui/Molecules/Documents/MarkdownDocument';
export { default as Modal } from '@/gui/Molecules/Modal/Modal';
export { GUISettings } from '@/gui/Layout/Sidebars/Collections';
export type {
  GUISettingsCollectionOptions,
  SideBarsCollection,
  SideBarsCollectionInput,
  SideBarsCollectionSlot,
} from '@/gui/Layout/Sidebars/Collections';
export { ThemesCatalog, Catalog } from '@/gui/Theme';
export { useThemeContext } from '@/gui-internals/Contexts/ThemeContext';
export { GuiThemes } from '@/gui/Theme/utils/catalog';
export { default as ThemeLauncher } from '@/gui/Theme/Launcher/ThemeLauncher';
export { default as OverlaySwatch } from '@/gui/Theme/OverlaySwatch/OverlaySwatch';
export type { OverlaySwatchProps, OverlaySwatchChange, OverlaySwatchPosition } from '@/gui/Theme/OverlaySwatch/OverlaySwatch.types';
// A surface over media that follows the active Theme: hero scrim (overlayBg), glass, brand accent, ink.
export { glassSurface, ensureContrast, GLASS_BACKDROP, GLASS_RADIUS, GLASS_INK_MIN_CONTRAST, GLASS_MUTED_MIN_CONTRAST, GLASS_ACCENT_MIN_CONTRAST } from '@/gui/Theme/glassSurface';
export type { GlassSurface, GlassStyle } from '@/gui/Theme/glassSurface';
export { useGlassSurface } from '@/gui/Theme/useGlassSurface';
export { Channel, StreamStage } from '@/gui/Twitch';
export { LLMS } from '@/gui/LLMS';
export type { LLMSProps, LLMSOp, LLMSNode, LLMSEdge, LLMSGraphModel, LLMSExplain, LLMSExplainInput, LLMSPart, LLMSLabels } from '@/gui/LLMS';
export type {
  ChannelProps, ChannelChatMessage, ChannelProfile, ChannelStream, ChannelSettings, ChannelFollowers,
  ChannelSection, ChannelPanel, ChannelWindowMode, ChannelSectionState, StreamStageProps,
} from '@/gui/Twitch';
export {
  default as GUITools,
  guiToolsElements,
  guiToolsLeftSidebarConfig,
} from '@/gui/Molecules/menus/GUI-Tools/GUI-Tools';
export { default as CleakerGroup } from '@/gui/All.This/Cleaker/Group/CleakerGroup';
export { default as CleakerUser } from '@/gui/All.This/Cleaker/User/CleakerUser';
export { default as NetGetMark } from '@/gui/All.This/netget/NetGetMark';
export { default as GatewaySetup } from '@/gui/All.This/netget/Setup/GatewaySetup';
export type { GatewaySetupProps, ActionResult, SetupCodeResult } from '@/gui/All.This/netget/Setup/GatewaySetup';
export type { SetupPhase, DependencyStatus, DependencyState, ClaimReturnProof } from '@/gui/All.This/netget/Setup/setupState';
export { createNetgetSetupClient } from '@/gui/All.This/netget/Setup/netgetSetupClient';
export type { NetgetSetupClient } from '@/gui/All.This/netget/Setup/netgetSetupClient';
export { default as MainServerView } from '@/gui/All.This/netget/MainServer/MainServerView';
export type { MainServerViewProps } from '@/gui/All.This/netget/MainServer/MainServerView';
export { default as LogsView } from '@/gui/All.This/netget/MainServer/LogsView';
export type { LogsViewProps, LogEntry, LogType } from '@/gui/All.This/netget/MainServer/LogsView';
export {
  createMonadClient,
  claimNamespace,
  openNamespace,
  writeNamespace,
  readNamespacePath,
  MonadClientError,
  DEFAULT_MONAD_TRANSPORT_ORIGIN,
  normalizeMonadReadPath,
  normalizeMonadSemanticNamespace,
  normalizeMonadTransportOrigin,
} from '@/core/session/monadClient';
export type {
  MonadClaimErrorCode,
  MonadClaimInput,
  MonadClaimResult,
  MonadClient,
  MonadClientOptions,
  MonadErrorCode,
  MonadOpenErrorCode,
  MonadOpenInput,
  MonadOpenResult,
  MonadOperation,
  MonadReadErrorCode,
  MonadReadInput,
  MonadReadResult,
  MonadReplayMemory,
  MonadRequestOptions,
  MonadTarget,
  MonadTargetNamespace,
  MonadTransportErrorCode,
  MonadValidationErrorCode,
  MonadWriteErrorCode,
  MonadWriteInput,
  MonadWriteResult,
} from '@/core/session/monadClient';
export {
  createSeedSession,
  SeedSessionError,
} from '@/core/session/createSeedSession';
export type {
  SeedSession,
  SeedSessionErrorCode,
  SeedSessionOptions,
  SeedSessionWriteOptions,
} from '@/core/session/createSeedSession';
// A link writes a value FOR an audience (this.me's audience algebra) and reads it back as one of its members.
export { writeForAudience, readForAudience, openEnvelope } from '@/core/session/audienceWrite';
// Reading by address (`me://ana.a-test.local:read/battery`) through the open links of a context; see addressRead.ts.
export { readAddress, selectLink, subscribeAddress } from '@/core/session/addressRead';
export type { AddressRead, AddressReadOptions, AddressSubscription } from '@/core/session/addressRead';
export type {
  AudienceEnvelope,
  AudienceFormula,
  AudienceIdentity,
  AudienceKey,
} from '@/core/session/audienceWrite';
// 3) runtime aggregates (compatibility / inspection convenience)
// These stay as named exports for modern consumers and explicit compat layers.
// NOTE: We still import concrete modules (not barrels) to preserve tree-shaking.
import ThemeComponent from '@/gui/Theme/Theme';
import { GuiRegistry as RegistryEntries } from '@/Registry';
import { atoms as AtomsBundle, type Atoms as AtomsRegistry } from '@/gui/Atoms';
import Layout from '@/gui/Layout/Layout';
import StickyOptionsTop from '@/gui/Layout/StickyOptions/StickyOptionsTop';
import Icon from '@/gui/Atoms/Icon/Icon';
import DomIcon from '@/gui/Atoms/Icon/DomIcon';
import ThemeModeToggle from '@/gui/Theme/ToggleMode/ToggleMode';
import AdminViewToggle from '@/gui/Molecules/AdminViewToggle/AdminViewToggle';
import InspectorToggle from '@/gui/Molecules/InspectorToggle/InspectorToggle';
import { GUISettings } from '@/gui/Layout/Sidebars/Collections';
import FaceRecognition from '@/gui/widgets/FaceRecognition/FaceRecognition';
// RubiksCube: reuse the lazy() component defined above — not a second eager import.
import Monad from '@/gui/All.This/monad.ai/monad.ai';
import HighLighter from '@/gui/widgets/HighLighter/HighLighter';
import HighLightsDrawer from '@/gui/widgets/HighLighter/HighLightsDrawer';
import MoleculesBundle from '@/gui/Molecules';
import GUITools, {
  guiToolsElements,
  guiToolsLeftSidebarConfig,
} from '@/gui/Molecules/menus/GUI-Tools/GUI-Tools';
import CompoundsBundle from '@/gui/Compounds';
export const Atoms: AtomsRegistry = AtomsBundle;
export const Molecules = MoleculesBundle;
export const Widgets = {
  FaceRecognition,
  RubiksCube,
  HighLighter,
  HighLightsDrawer,
  Monad,
} as const;
export const Compounds = {
  ...CompoundsBundle,
  Icon,
  DomIcon,
  ThemeModeToggle,
  AdminViewToggle,
  InspectorToggle,
} as const;
// Legacy alias kept so older UMD consumers keep working.
export const Components = Compounds;
export const ThemeRuntime = {
  Theme: ThemeComponent,
  Layout,
  StickyOptionsTop,
  StickyOptions: StickyOptionsTop,
  Icon,
  DomIcon,
  ThemeModeToggle,
  AdminViewToggle,
  InspectorToggle,
} as const;
// Lowercase aliases for explorer/runtime conventions
export const atoms: AtomsRegistry = Atoms;
export const molecules = Molecules;
export const widgets = Widgets;
export const compounds = Compounds;
// Legacy lowercase alias kept for compatibility.
export const components = compounds;
export const theme = ThemeRuntime;
export const Registry = RegistryEntries;
export const registry = RegistryEntries;
// Menus registry (kept explicit to avoid accidental surface growth)
export const menus = {
  'GUI-Tools': {
    GUITools,
    elements: guiToolsElements,
    leftSidebarConfig: guiToolsLeftSidebarConfig,
  },
} as const;
export const SideBarsCollections = {
  GUISettings,
} as const;
export const sideBarsCollections = SideBarsCollections;
// Mount API (React runtime)
// GUINode → renderer → ReactDOM, expects React/ReactDOM globals in UMD usage.
export { mount } from '@/runtime/mount';
export type {
  MountDevtoolsOptions,
  MountOptions,
  MountTarget,
} from '@/runtime/mount';
export {
  buildGuiPartRecords,
  createGuiPartAttrs,
  createGuiPartHelpers,
  createGuiPartId,
  createGuiPartPath,
  registerGuiParts,
  useGuiParts,
} from '@/runtime/parts';
export type {
  GuiNode,
  GuiNodeProvenance,
  GuiPartSpec,
  GuiPartsSpec,
  GuiSpecNode,
} from '@/types/gui.types';
export {
  createHttpNamespaceProvider,
  isNamespaceProvider,
  type NamespaceProvider,
  type NamespaceProviderBoot,
  type NamespaceProviderEndpoints,
} from '@/runtime/provider';
export {
  DEFAULT_MONAD_DISCOVERY_PORTS,
  DEFAULT_MONAD_DISCOVERY_SEEDS,
  DEFAULT_MONAD_DISCOVERY_STORAGE_KEY,
  buildMonadDiscoveryCandidates,
  createMonadDiscovery,
  createMonadDiscoveryFingerprint,
  createMonadDiscoveryStore,
  endpointIdentity,
  fingerprintMonadDiscoveryState,
  mergeDiscoveredMonads,
  mergeEndpointHealth,
  normalizeMonadEndpointInput,
  scanMonadTopology,
  useMonadDiscovery,
} from '@/runtime/monads';
export type {
  CreateMonadDiscoveryOptions,
  DiscoveredMonad,
  EndpointCandidate,
  EndpointHealth,
  MonadControlEndpoint,
  MonadControlRecord,
  MonadDiscovery,
  MonadDiscoveryError,
  MonadDiscoveryFetch,
  MonadDiscoveryListener,
  MonadDiscoveryRescanInput,
  MonadDiscoveryScanMode,
  MonadDiscoveryState,
  MonadDiscoveryStatus,
  MonadDiscoveryStorage,
  MonadDiscoveryWaitOptions,
  MonadEndpointStatus,
  MonadSurfaceInfo,
  UseMonadDiscoveryInput,
  UseMonadDiscoveryResult,
} from '@/runtime/monads';
export {
  ensureRuntimeControlSurface,
  getAdminViewEnabled,
  getInspectorEnabled,
  setAdminViewEnabled,
  setInspectorEnabled,
  toggleAdminView,
  toggleInspector,
} from '@/runtime/controlSurface';
export { Router, RouterProvider, router } from '@/Router/Router';
export {
  createMeRuntime,
  readMeValue,
  render,
  RunMe,
  writeMeValue,
} from '@/runtime/run-me';
export { deriveRouteState, normalizeRoutePath, startApp } from '@/runtime/start-app';
export type { GuiRouteState, StartAppOptions } from '@/runtime/start-app';
export {
  useRegisterGuiNode,
  useOptionalSelection,
  useSelection,
  SelectionProvider,
} from '@/runtime/selection';
export { useLauncherPopover, LauncherPopoverProvider } from '@/runtime/launcherPopover';
export { Me, useMeRuntime, useOptionalMeRuntimeContext } from '@/react/Me';
export type { MeProps } from '@/react/Me';
export {
  SeedSessionProvider,
  SeedSessionContextError,
  useOptionalSeedSessionContext,
} from '@/react/session/SeedSessionProvider';
export { useMe, useOptionalMe } from '@/react/useMe';
export { readMeUsername } from '@/react/meIdentity';
export { useMeValue } from '@/react/useMeValue';
export { useMeAction } from '@/react/useMeAction';
export { useSeedSession, useOptionalSeedSession } from '@/react/session/useSeedSession';
export { useAddress } from '@/react/session/useAddress';
export type { MeLike, MeSubscribeBridge, MeTargetLike } from '@/react/types';
export type {
  ResolveSeedFromCredentials,
  SeedCredentialResolution,
  SeedCredentialsLoginInput,
  SeedSessionContextErrorCode,
  SeedSessionContextValue,
  SeedSessionLoginInput,
  SeedSessionProviderProps,
  SeedSessionStatus,
} from '@/react/session/SeedSessionProvider';

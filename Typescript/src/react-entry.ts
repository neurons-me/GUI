export { Me, useMeRuntime, useOptionalMeRuntimeContext } from '@/react/Me';
export type { MeProps } from '@/react/Me';
export {
  SeedSessionProvider,
  SeedSessionContextError,
  useOptionalSeedSessionContext,
} from '@/react/session/SeedSessionProvider';
export { useSeedSession, useOptionalSeedSession } from '@/react/session/useSeedSession';
export { useAddress } from '@/react/session/useAddress';
// Declarative requirements: the document says what a part needs, the app's resolvers say what the selected link grants.
export { useGuiCapability, useGuiCapabilities } from '@/react/session/useCapabilities';
export type {
  CapabilityState,
  CapabilityContext,
  CapabilityResolver,
  CapabilityResolvers,
  GuiRequirement,
} from '@/runtime/capabilities';
export {
  SessionSurface,
  useSessionSurface,
  useOptionalSessionSurface,
} from '@/react/session/SessionSurface';
export type {
  SessionSurfaceContextValue,
  SessionSurfaceProps,
} from '@/react/session/SessionSurface';
export { default as MeLauncher, useMeLauncherView } from '@/react/session/MeLauncher';
export type { MeLauncherProps, MeLauncherView } from '@/react/session/MeLauncher';
export { default as Namespace } from '@/react/session/Namespace';
export type { NamespaceProps } from '@/react/session/Namespace';
// The one public identity entry point -- composes SeedSessionProvider +
// Namespace internally (both already exported above individually, for a
// caller that still wants to assemble them by hand) so a real app doesn't
// have to. See its own header comment for the full `me` contract.
export { default as Cleaker } from '@/gui/All.This/Cleaker/Cleaker';
export type { CleakerProps } from '@/gui/All.This/Cleaker/Cleaker';
// Namespace mode for the landing's QR.me (the identity agent connects; the page never signs in): Cleaker/Namespace identityConnect.
export { identityConnectContext } from '@/react/session/identityConnect';
export type { NamespaceIdentityConnect, NamespaceIdentityContext, NamespaceStanding, PageSession } from '@/react/session/identityConnect';
// "Connect your .me" from a site's own page (host side of the identity agent, src/agent): the page asks, the agent's
// window signs, the page only carries the proof. netget's door uses these for <username>.localhost (claim + standing).
export { connectMe, connectOperation, ConnectRefused, AGENT_OPEN_PATH } from '@/agent/connectMe';
export type { MeConnection, ConnectStep } from '@/agent/connectMe';
export { requestOperation, fetchWithGrant, fetchCallWithGrant, AgentRequestError } from '@/agent/requestOperation';
export type { AgentGrant } from '@/agent/requestOperation';
export { createPageSigner, derivePageKey, PageSignerError } from '@/agent/pageSigner';
export type { LocalKeys } from '@/agent/pageSigner';
export { browserLocalKeys } from '@/agent/pageSignerLocalKeys';
// The host's own hardware/activity dashboard — deliberately not Cleaker
// (no claim, no identity, no namespace jargon), for a host that isn't
// itself an app (e.g. local.host's own root). See Namespace above for
// the identity/claim landing (local.cleaker) — two separate surfaces.
export { default as HostSurface } from '@/gui/All.This/Host/HostSurface';
export { default as MonadNamespaceCard } from '@/gui/All.This/monad.ai/Surface/MonadNamespaceCard';
export type { MonadNamespaceCardProps } from '@/gui/All.This/monad.ai/Surface/MonadNamespaceCard';
export type { HostSurfaceProps } from '@/gui/All.This/Host/HostSurface';
// netget's machine view (its main server, the namespaces it resolves, each one's apps and domains): read-only, fed by
// what netget answers (/main-server-namespace, /apps-tree, /domains). netget draws it as a page of its site.
export { default as NetgetMachineView } from '@/gui/All.This/netget/Tree/NetgetMachineView';
export type { NetgetMachineViewProps } from '@/gui/All.This/netget/Tree/NetgetMachineView';
// The machine as one tree (the dashboard of 127.0.0.1/): Gateway · Monads · Namespaces → WebApps → a web app's parts.
export { default as NetgetBranch } from '@/gui/All.This/netget/Tree/NetgetBranch';
export type { NetgetBranchProps } from '@/gui/All.This/netget/Tree/NetgetBranch';
export type { NetgetMachineInput, NetgetGatewayRead, NetgetNamespaceInput, NetgetMonadsInput, NetgetYou } from '@/gui/All.This/netget/Tree/netgetMachineTree';
export { default as NetgetTreePanes } from '@/gui/All.This/netget/Tree/NetgetTreePanes';
export type { NetgetAppRow, NetgetDomainRow, NetgetNamespaceRow, NetgetNotServed, NetgetEvidenceState, NetgetSourceRead } from '@/gui/All.This/netget/Tree/netgetTreePresentation';
export { useMe, useOptionalMe } from '@/react/useMe';
export { readMeUsername } from '@/react/meIdentity';
export { useMeValue } from '@/react/useMeValue';
export { useMeAction } from '@/react/useMeAction';
export { useMonadDiscovery } from '@/runtime/monads';
export type {
  MeLike,
  MeRuntimeContextValue,
  MeSubscribeBridge,
  MeTargetLike,
} from '@/react/types';
export type { SeedSession } from '@/core/session/createSeedSession';
export type {
  CreateSeedSessionRuntime,
  ResolveSeedFromCredentials,
  SeedCredentialResolution,
  SeedCredentialsLoginInput,
  SeedSessionContextErrorCode,
  SeedSessionContextValue,
  SeedSessionLoginInput,
  SeedSessionProviderProps,
  SeedSessionStatus,
} from '@/react/session/SeedSessionProvider';
// Site ∩ Namespace (Site-Intersection.md): a site asks the visitor's namespace for one path; the visitor answers.
export { useAskMe, useGiven } from './react/session/SiteIntersectionPanes';
export type { AskMe, AskAnswer } from './react/session/SiteIntersectionPanes';

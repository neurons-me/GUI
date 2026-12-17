// Cleaker — the one public entry point for a complete, namespace-scoped identity surface:
//
//   <Me username="sui">
//     <Cleaker namespace="cleaker.me" />
//   </Me>
//
// `<Me>` (react/Me.tsx) is the local runtime: the `.me` of this part of the page. `<Cleaker>` is a LINK from that `.me` to
// one namespace: it finds the `.me` with `useOptionalMe`, and builds the whole way into the namespace it is given:
// `SeedSessionProvider` (the real session / claim / open / logout machinery) around `react/session/Namespace.tsx` (the
// identity shell: QR, connect, sign in, register, recover, users, blockchain, url, keychain). The destination is a prop of
// the link, not of the `.me`: the same `.me` can be linked to several namespaces.
//
//   * Four different things, never folded into each other:
//       namespace      cleaker.me       where the link goes (the root)
//       named          ana.cleaker.me   the handle the `.me` declares, inside that root
//       transport      where it is resolved
//       authentication whether whoever is here can act as ana: only a session says so
//     The handle is presented, not dropped: it pre-fills the sign-in form, and the namespace the page shows becomes the
//     named one. It authenticates nothing.
//   * No `.me` above it, or no `namespace`, renders a plain message saying so; it does not guess a destination. A
//     namespace that cannot be parsed throws, it is never swapped for a default.
//   * Where it is reached (scheme and port): see `namespaceAddress`. `transport` says it when it is not obvious; with none,
//     a page served by the namespace's own host is reached where it is served, and any other namespace at the address its
//     name gives (`cleaker.me` -> https://cleaker.me).
//   * The `.me` found here is configuration only. The session `SeedSessionProvider` opens builds its own kernel on
//     claim / open (username + password, vault unlock, phrase recovery); nothing here ever operates on, or logs in, the
//     `.me` it found. A shared runtime across links is NOT built here and is not claimed: every link keeps its own kernel and
//     its own credentials. The `.me` is only the KEY under which the links of one page list the identities they hold, so
//     that one of them can be asked, explicitly ("Use my identity from another link"), to claim a name with an identity
//     another open link already holds. Registering is a different action and always creates a new identity.
//   * `SeedSessionProvider.logout()` closes further operations through that session's wrapper; it does not revoke
//     capability a reference obtained before logout might still hold elsewhere.
//
// History worth keeping: this replaced an older `Cleaker.tsx` / `CleakerComposer.tsx`. Two things only that code did were
// dropped on purpose, after reading them: the mesh-pairing QR claim flow (no network calls, no camera, an unsigned
// client-made token: it never paired anything) and the PIN access-grant mount (already failing closed before it went).
// The modules behind both have since been deleted outright.
import * as React from 'react';
import { useOptionalMe } from '@/react/useMe';
import { readMeUsername } from '@/react/meIdentity';
import { namespaceAddress, loopbackDoor } from '@/react/namespaceAddress';
import { SeedSessionProvider, useOptionalSeedSessionContext, type ResolveSeedFromCredentials, type SeedSessionContextValue } from '@/react/session/SeedSessionProvider';
import Namespace, { type NamespaceProps } from '@/react/session/Namespace';
import type { GuiDocument } from '@/runtime/guiDocument';
import type { CapabilityResolvers } from '@/runtime/capabilities';
import type { LeftBarElement } from '@/gui/Layout/Sidebars/LeftBar/LeftBar.types';
import type { NamespaceIdentityConnect, NamespaceIdentityContext, NamespaceStanding } from '@/react/session/identityConnect';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import { parseCleakerNamespaceExpression } from './namespaceExpression';
import ArrivedAt from './ArrivedAt';
import { takeArrival } from './arrivalPlace';

export type CleakerProps = {
  sx?: any;
  /**
   * The namespace this link goes to: a name, never an address (`cleaker.me`, `localhost`; no scheme, no port).
   */
  namespace?: string;
  /**
   * Where that namespace is reached, when that is not simply where its name or this page's own host says. Netget's
   * gateway page: the namespace is the host it was served from, its monad answers behind `/apps/netget`.
   */
  transport?: string;
  /** Passed straight through to `SeedSessionProvider` — see its own doc comment. */
  resolveSeedFromCredentials?: ResolveSeedFromCredentials;
  /**
   * Passed straight through to `Namespace` — its own existing content-extension contract (an app such as netget adding
   * its own pages/left-bar elements on top of the shared shell), unrelated to identity composition.
   */
  document?: GuiDocument;
  pages?: Record<string, React.ComponentType<any>>;
  /** Left-bar item ids to leave out of the rail (icons only; the pages and routes stay). See NamespaceProps.hideBarItems. */
  hideBarItems?: string[];
  /** The app's brand, apart from the person's QR. See NamespaceProps.brand. */
  brand?: NamespaceProps['brand'];
  /** This page is a site over the namespace (Case 2), not its door. See NamespaceProps.site. Applied with the document. */
  site?: boolean;
  /** The person's corner for their QR. See NamespaceProps.identityCorner. */
  identityCorner?: NamespaceProps['identityCorner'];
  /** The semantic path the position label shows ('/' = the namespace's root). See NamespaceProps.semanticPath. */
  semanticPath?: string;
  /**
   * Where `namespace` came from. `declared` (default): the app or the gateway said which namespace this is. `address`: it
   * is only the page's own hostname, a first draft of the transport, NOT a namespace: the shell says "resolving" until the
   * service answers which namespace it serves, and signs nothing, proves nothing and claims nothing in the meantime.
   */
  namespaceSource?: 'declared' | 'address';
  footerExtras?: LeftBarElement[];
  /**
   * Resolvers for the document's `requires: { capability }` parts, by capability name. Each is called with the SELECTED link and the
   * session through it (never another link's), and answers whether the part should be offered. Passed straight through to
   * `Namespace`; the names mean whatever the app says, the GUI never interprets them, and the server still authorizes.
   */
  capabilities?: CapabilityResolvers;
  /** Opaque to the GUI: when it changes the capabilities are resolved again (an app with several targets says which is selected). */
  capabilityScope?: string;
  /**
   * When set, the document (and its pages, brand, rail policy, and resolvers) is only given to the shell if this
   * returns true. The check runs inside the session, so the app can offer its document by who is signed in and where
   * they are in the tree — not by which door they arrived through. Until it answers, the document is not offered.
   * Omit it and the document is always applied, as before.
   */
  offerDocument?: (ctx: { session: SeedSessionContextValue | null }) => boolean | Promise<boolean>;
  /** Called when whether the document is offered changes, so the app can follow (e.g. a door's URL mapping). */
  onOfferDocument?: (offered: boolean) => void;
  /** Namespace mode for the landing's QR.me: the identity agent connects, this page never signs in. See NamespaceProps.identityConnect. */
  identityConnect?: NamespaceIdentityConnect;
  /** The identity the landing shows changed. See NamespaceProps.onNamespaceChange. */
  onNamespaceChange?: (context: NamespaceIdentityContext) => void;
  /** The standing under the QR in namespace mode. See NamespaceProps.standing. */
  standing?: NamespaceStanding | null;
};

export default function Cleaker({ sx, namespace: namespaceProp, transport, resolveSeedFromCredentials, document, pages, footerExtras, hideBarItems, brand, site, identityCorner, semanticPath, namespaceSource, capabilities, capabilityScope, offerDocument, onOfferDocument, identityConnect, onNamespaceChange, standing }: CleakerProps) {
  const found = useOptionalMe();
  const namespace = String(namespaceProp || '').trim();
  const username = readMeUsername(found?.me);

  // Memoized on the namespace string. Parse errors are not caught: a namespace that was given and is broken deserves a
  // real error, not a silent redirect to somewhere else.
  const namespaceConfig = React.useMemo(() => (namespace ? parseCleakerNamespaceExpression(namespace) : null), [namespace]);
  // A shared QR's `?at=`: taken before the shell renders, so every "where you are" label is drawn without it.
  const [arrival] = React.useState(() => takeArrival());

  if (!found || !namespaceConfig) {
    return (
      <Box data-gui-node-id="Cleaker.no-me" sx={{ p: 3 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {!found ? (
            <>There is no .me above this Cleaker. Wrap it in <code>{'<Me>'}</code>.</>
          ) : (
            <>This Cleaker has no namespace. Give it one: <code>{'<Cleaker namespace="…" />'}</code>.</>
          )}
        </Typography>
      </Box>
    );
  }

  const pageOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  // A page on this machine reading a monad on this machine (loopbackDoor): that monad is the door, and the namespace is
  // what it answers -- a declared namespace (?ns=) is not the authority there, so it acts as the address (provisional
  // until the monad answers). Sign-in then completes the typed name under the answered root: <username>.<localroot>.
  // On cleaker.me or any other non-loopback page this is '' and nothing changes.
  const localDoor = loopbackDoor({ namespaceOrigin: namespaceConfig.transport.origin, transport, pageOrigin });
  const cleakerEndpoint = localDoor || namespaceAddress({
    namespaceOrigin: namespaceConfig.transport.origin,
    transport,
    pageOrigin,
  });
  const transportOrigin = localDoor || transport || cleakerEndpoint;
  const effectiveNamespaceSource = localDoor ? 'address' : namespaceSource;

  return (
    <SeedSessionProvider
      transportOrigin={transportOrigin}
      resolveSeedFromCredentials={resolveSeedFromCredentials}
      sessionBackend="cleaker"
      context={found.me as object | null}
    >
      <OfferedNamespace
        sx={sx}
        cleakerEndpoint={cleakerEndpoint}
        netgetMonadOrigin={transportOrigin}
        username={username || undefined}
        document={document}
        pages={pages}
        hideBarItems={hideBarItems}
        brand={brand}
        site={site}
        identityCorner={identityCorner}
        semanticPath={semanticPath}
        namespaceSource={effectiveNamespaceSource}
        footerExtras={footerExtras}
        capabilities={capabilities}
        capabilityScope={capabilityScope}
        offerDocument={offerDocument}
        onOfferDocument={onOfferDocument}
        identityConnect={identityConnect}
        onNamespaceChange={onNamespaceChange}
        standing={standing}
      />
      {/* opened from a shared QR (`?at=<exact place>`): offer to go there, never go on its own */}
      <ArrivedAt place={arrival} />
    </SeedSessionProvider>
  );
}

/** Applies the document only when `offerDocument` says so; otherwise the shell is the namespace itself. */
function OfferedNamespace({
  document,
  pages,
  hideBarItems,
  brand,
  site,
  capabilities,
  capabilityScope,
  offerDocument,
  onOfferDocument,
  ...namespaceProps
}: NamespaceProps & {
  offerDocument?: CleakerProps['offerDocument'];
  onOfferDocument?: CleakerProps['onOfferDocument'];
}) {
  const session = useOptionalSeedSessionContext();
  const sessionRef = React.useRef(session);
  sessionRef.current = session;
  const [offer, setOffer] = React.useState(() => !offerDocument);
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!offerDocument) {
        if (!cancelled) setOffer(true);
        return;
      }
      try {
        const ok = await offerDocument({ session: sessionRef.current });
        if (!cancelled) setOffer(Boolean(ok));
      } catch {
        if (!cancelled) setOffer(false);
      }
    })();
    return () => { cancelled = true; };
  }, [offerDocument, session?.authenticated, session?.semanticNamespace]);
  React.useEffect(() => { onOfferDocument?.(offer); }, [offer, onOfferDocument]);
  return (
    <Namespace
      {...namespaceProps}
      document={offer ? document : undefined}
      pages={offer ? pages : undefined}
      hideBarItems={offer ? hideBarItems : undefined}
      brand={offer ? brand : undefined}
      site={offer ? site : undefined}
      capabilities={offer ? capabilities : undefined}
      capabilityScope={offer ? capabilityScope : undefined}
    />
  );
}

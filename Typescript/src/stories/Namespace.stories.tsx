import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import Theme from "@/gui/Theme/Theme";
import { SeedSessionProvider } from "@/react/session/SeedSessionProvider";
import Namespace from "@/react/session/Namespace";
import { useNavigate } from "react-router-dom";
import { setActiveNamespaceRoot } from "@/gui/All.This/Cleaker/signedRequest";
import { ConnectionSeamsContext } from "@/gui/All.This/Cleaker/useQRConnect";
import { DEMO_NAMESPACE, demoNamespaceFetch, demoNamespaceSeams } from "./demoNamespaceDoor";
import { mountCleakerGui } from '@/gui/All.This/Cleaker/Corner/CleakerCornerGui';
import type { CleakerCorner } from '@/gui/All.This/Cleaker/Corner/cleakerCorner';
import { flattenGuiDocument, GUI_DOCUMENT } from '@/runtime/guiDocument';
import { Typography } from '@/gui/Atoms';
import { Hero, Stack } from '@/gui/Molecules';
import { MARK_CORNERS, type MarkCorner } from '@/gui/Layout/Position/Position';
import NetgetMachineView from '@/gui/All.This/netget/Tree/NetgetMachineView';
import type { NetgetAppRow, NetgetDomainRow, NetgetNamespaceRow, NetgetNotServed } from '@/gui/All.This/netget/Tree/netgetTreePresentation';


// This is the literal mount root: GUI.document.json's own root route
// (content.landing, route: "/") declares component: "Landing", which this
// IS (Namespace.tsx's default export). Surfaced here, under Getting
// Started, because that's what it actually is — not a Cleaker-specific
// example. The full regression-test group for it (recovery-phrase
// registration, the cleaker-backend smoke test, the compact card view)
// stays at All.This/Cleaker/.me — same component, same setup, this story
// duplicates none of that logic, it just gives the root document a front
// door in the nav that matches its real role.
//
// SIMULATION of case 1 (the page IS the namespace). Storybook is always localhost:6006 and serves no namespace, so a
// demo door (demoNamespaceDoor.ts) stands in for a real one: at this page's own origin it answers /__surface as the
// namespace `namespace`, /gateway-identity, claim/sign-in, and the /nrp channel. By the rule, a page IS a namespace when
// its own origin answers for it (not when the name matches the host), so the shell collapses to `namespace` -- the real
// rule, with a fake door. The real thing is a page served by the namespace's own door (cleaker.me/, or localhost/ with
// a local monad); what such a door must answer, and how to verify it, is in packages/GUI/docs/Namespace.md.
//
// The layout is not fixed to this story. Type another namespace (the pencil, or the `namespace` control) — for example
// `cleaker.me` at localhost:6006. This page does not answer for that name, so the shell becomes case 2: the site's
// brand, and the namespace beside the QR. The top bar then shows that namespace, not the word `namespace`. Naming it
// is not a confirmation.
//
// namespaceSource="address": the host (localhost) is NOT declared as the namespace; until the door answers, the shell
// says it is resolving instead of naming the host.
const PAGE_ORIGIN = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
setActiveNamespaceRoot(DEMO_NAMESPACE);

type DoorArgs = { namespace: string; brand: string };

// The door serves the namespace's landing at its own root route ("/"), and the bare landing (the QR alone, then push to
// open the Username) only exists there. The preview iframe is /iframe.html, so while this story is shown the page's path
// is the door's root (restored on leave); the perimeter then names the namespace, not the iframe's address.
function useDoorAtRoot() {
  React.useLayoutEffect(() => {
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, '', '/');
    return () => window.history.replaceState(window.history.state, '', pathname + search + hash);
  }, []);
}

const Root = ({ namespace = '', brand = '' }: DoorArgs) => {
  useDoorAtRoot();
  return (
    <Theme>
      <ConnectionSeamsContext.Provider value={demoNamespaceSeams}>
        <SeedSessionProvider transportOrigin={PAGE_ORIGIN} sessionBackend="cleaker" fetchImpl={demoNamespaceFetch}>
          <Namespace
            namespaceSource="address"
            cleakerEndpoint={PAGE_ORIGIN}
            netgetMonadOrigin={PAGE_ORIGIN}
            initialNamespace={namespace || undefined}
            brand={brand ? { label: brand } : undefined}
          />
        </SeedSessionProvider>
      </ConnectionSeamsContext.Provider>
    </Theme>
  );
};

const meta = {
  title: 'Getting Started/Namespace',
  component: Root,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Root>;

export default meta;

// The same namespace in three places (the rule: on the namespace's own page its routes render in the content area; on any
// other page they open in the content area's place, over the page):
//   1 · the page IS the namespace           -> Default (the shell: routes in the content area)
//   2 · a site that uses .GUI (Namespace site) -> SiteWithGui (the site's pages + the QR's declared branches)
//   3 · a site without .GUI (any page)       -> CleakerOnAnyPage (Cleaker's bars + the namespace's routes over the page)
export const Default: StoryObj<typeof meta> = {
  name: '1 · Namespace only (simulated door)',
  args: { namespace: '', brand: '' },
  argTypes: {
    namespace: { control: 'text', description: 'Another namespace than the one this page answers for (cleaker.me at localhost:6006) turns this into example 2: the site brand, and that namespace beside the QR.' },
    brand: { control: 'text', description: "the site's brand; shown only when the namespace is not this page. Empty on the namespace's own page: with a brand the bare landing (the QR alone) does not start." },
  },
  render: (args) => <Root {...(args as DoorArgs)} />,
  parameters: {
    docs: {
      description: {
        story: 'Simulated: a demo door at this page\'s own origin answers as the namespace `namespace`. Type another namespace (cleaker.me) and a brand and the shell becomes example 2: the site\'s brand plus that namespace. The QR is the new QR.me: three tiers (the perimeter recessed, the QR slab above it, the `.me` at the apex), no `.me` button under it, and the gray path tucked under the slab. Press it: it sinks and squeezes the perimeter outward, then expands and opens the Username (press again to go back); the pencil on the label edits the whole address. Settings (the gear) enters a node: here the page IS the namespace, so QR.Position and .themes unfold into the viewport, a top bar with the bare arrow up the tree and the QR docked beside it, and the node on the page below (Escape or the arrow climbs back to the QR alone). With a brand (example 2) the same view stays in the compact floating card. Dark and light: the Mode toolbar. The real case is a page served by the namespace\'s own door; see packages/GUI/docs/Namespace.md.',
      },
    },
  },
};

// ── 2 · Namespace + a site with .GUI ─────────────────────────────────────────────────────────────────────────────────
// A site built with .GUI on the namespace's own shell (Namespace, `site` + `brand`, as netget in 4): its pages (Home,
// Notes) unfold out of its brand; the person's QR.me, in their corner, unfolds only the branches the site declares.
function SiteHome() {
  return (
    <Hero height="100vh" mode="left" padding={{ xs: 3, md: 8 }} contentMaxWidth={680}>
      <Stack spacing={2} alignItems="flex-start">
        <Typography variant="h3">A site with .GUI</Typography>
        <Typography variant="body1">
          This app's views are its own: they render here, in the content area, and follow the theme. Its
          pages unfold out of its brand. Signed in, the QR.me in the corner unfolds only the branches of your namespace
          this site uses; each opens in your namespace's own tab, never over this page.
        </Typography>
      </Stack>
    </Hero>
  );
}
function SiteNotes() {
  return (
    <Hero height="100vh" mode="left" padding={{ xs: 3, md: 8 }} contentMaxWidth={680}>
      <Typography variant="h3">Notes</Typography>
    </Hero>
  );
}

const BAR_STATES = ['open', 'icons', 'closed'] as const;



// The site's document: its own pages (Home, Notes) as the brand's icons, on the namespace's own shell (Namespace,
// `site` + `brand`), as netget's in 4. The QR.me is the person's and unfolds ONLY the branches the site declares it uses
// (`branches`: the namespace ∩ the site). Sign in on the demo door (the QR, then Username and Secret) to see them.
// Pressing one opens the namespace's own tab (its door): a personal branch is never drawn over the site.
const SITE_DOCUMENT = {
  GUI: { children: { content: { children: {
    site: { label: 'Home', component: 'SiteHome', route: '/site', icon: 'home' },
    notes: { label: 'Notes', component: 'SiteNotes', route: '/site/notes', icon: 'sticky_note_2' },
  } } } },
} as any;
const SITE_PAGES = { SiteHome, SiteNotes };
const SITE_BRANCH_IDS = ['keys', 'wallet', 'profile', 'contacts', 'chains'] as const;
type SiteNsArgs = { corner: MarkCorner; brand: string; branches: string[] };

function SiteWithGuiNamespace({ corner, brand, branches }: SiteNsArgs) {
  useSitePath('/site');
  return (
    <Theme>
      <ConnectionSeamsContext.Provider value={demoNamespaceSeams}>
        <SeedSessionProvider transportOrigin={PAGE_ORIGIN} sessionBackend="cleaker" fetchImpl={demoNamespaceFetch}>
          <Namespace
            key={corner}
            site
            brand={{ label: brand || 'Neurons', icon: 'hub' }}
            document={SITE_DOCUMENT}
            pages={SITE_PAGES}
            branches={branches}
            identityCorner={corner}
            namespaceSource="address"
            cleakerEndpoint={PAGE_ORIGIN}
            netgetMonadOrigin={PAGE_ORIGIN}
          />
        </SeedSessionProvider>
      </ConnectionSeamsContext.Provider>
    </Theme>
  );
}

export const SiteWithGui: StoryObj<any> = {
  name: '2 · Namespace + site with .GUI',
  args: { corner: 'top-left', brand: 'Neurons', branches: ['keys', 'profile'] } satisfies SiteNsArgs,
  argTypes: {
    corner: { control: 'inline-radio', options: [...MARK_CORNERS], description: "the person's QR corner; the site's brand takes the other end" },
    brand: { control: 'text', description: "the site's brand (the author's)" },
    branches: { control: 'inline-check', options: [...SITE_BRANCH_IDS], description: 'the namespace branches this site uses: signed in, the QR unfolds only these (the namespace ∩ the site)' },
  },
  render: (args) => <SiteWithGuiNamespace {...(args as SiteNsArgs)} />,
};

// ── Cleaker on any page ──────────────────────────────────────────────────────────────────────────────────────────────
// The same view as the playground (demo/cleaker.html): a plain page with no .GUI of its own, and Cleaker mounted on it
// (mountCleakerGui, in its Shadow DOM). The QR sits in the person's corner (top left, top right, bottom left, bottom
// right -- from its panel, or the `corner` control); the page's brand (the author's `bars.brand`) takes the other end
// (Roles-and-Territories.md §3). With the bars closed, the QR alone is the corner QR. The controls are the author's
// defaults; the person's choices in the panel last until the story is reloaded (nothing is stored here). The namespace
// probe is a stand-in that answers, so the story asks nothing of a real service.

// The left items netget's shell draws (localhost): the document's own (GUI.document.json) -- no Home (being at the
// namespace is being home), no URL (netget hides it), nothing a session or capability gates (Keychain). Monad is not
// listed (like Netget, Users, Blockchain): /monad stays a route, reached by its address. As `route`s: they are the
// namespace's, so on this page (not the namespace's) they open over it.
const SHELL_LEFT_ITEMS = Object.fromEntries(
  flattenGuiDocument(GUI_DOCUMENT)
    .filter((e) => e.parentId === 'GUI.window.layout.bars.left' && e.to && !e.requires && !/\.(home|url|monad)$/.test(e.id))
    .map((e) => [e.id.split('.').pop()!, { label: e.label, route: e.to, icon: e.icon }]),
);

type OnAPageArgs = {
  corner: CleakerCorner;
  namespace: string;
  brand: string;
  username: string;
  top: 'open' | 'icons' | 'closed';
  left: 'open' | 'icons' | 'closed';
};

function CleakerOnAPage({ corner, namespace, brand, username, top, left }: OnAPageArgs) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!ref.current) return undefined;
    const handle = mountCleakerGui({
      corner,
      namespace: namespace || null,
      username: username || undefined,
      qrStatus: 'confirmed',
      container: ref.current,
      storage: null,
      probe: async () => true,
      devtools: true,
      document: {
        bars: {
          ...(brand ? { brand: { label: brand, to: '#' } } : {}),
          // the shell's top bar carries no links of its own (only the position and the marks)
          top: { label: 'Top bar', state: top },
          // netget's left items (the document's listed ones; Monad, Netget, Users, Blockchain are routes, not listed)
          left: { label: 'Left bar', state: left, children: SHELL_LEFT_ITEMS },
        },
      },
    });
    return () => handle.unmount();
  }, [corner, namespace, brand, username, top, left]);
  return (
    <div ref={ref} style={{ minHeight: '100vh', background: '#fbfaf7', color: '#222', font: '17px/1.6 Georgia, serif' }}>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '96px 20px' }}>
        <h1>A page, any page</h1>
        <p>A plain page, as any author's, with no .GUI of its own. Cleaker sits in the person's corner; the bars this page
          declares unfold from its QR, and the page's brand takes the other end.</p>
        <p>Click the QR: the panel moves it (top left, top right, bottom left, bottom right) and opens or closes each bar.</p>
        <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer posuere erat a ante venenatis dapibus posuere
          velit aliquet. Donec ullamcorper nulla non metus auctor fringilla. Maecenas faucibus mollis interdum.</p>
      </main>
    </div>
  );
}


export const CleakerOnAnyPage: StoryObj<any> = {
  name: '3 · Namespace + site without .GUI',
  args: { corner: 'top-left', namespace: 'cleaker.me', brand: 'Neurons', username: 'jabellae', top: 'open', left: 'icons' } satisfies OnAPageArgs,
  argTypes: {
    corner: { control: 'inline-radio', options: ['top-left', 'top-right', 'bottom-left', 'bottom-right'] },
    namespace: { control: 'text' },
    brand: { control: 'text', description: "the page's brand (the author's); empty: none" },
    username: { control: 'text' },
    top: { control: 'inline-radio', options: BAR_STATES },
    left: { control: 'inline-radio', options: BAR_STATES },
  },
  render: (args) => <CleakerOnAPage {...(args as OnAPageArgs)} />,
};

// ── 4 · A gateway's door (netget as the site) ────────────────────────────────────────────────────────────────────────
// A door that is not a namespace -- this machine's address (127.0.0.1), a VM's IP, netget.site -- is netget's site over
// the namespace it serves: Case 2 (Address-Design.md §2) with netget as the site. netget's brand is a patch cable (netget
// e307b38: a router, a patch bay -- mount, point, change, disconnect), at the opposite end of the person's QR; the
// content is netget's own home; the namespace (localhost here) is only in the QR, minimized in its corner, with Claim /
// Recover in its card until there is a session. A door grants nothing: what netget's parts show is still decided by the
// identity and what it is granted (`requires`), never by having reached this address.
// Earlier design (netget, before 2abc5af, 2026-12-15): root mode mounted NETGET_DOCUMENT with `site` and this brand on the
// machine's own address; 2abc5af replaced it by the bare QR.me landing on every door. This story is the proposal to bring
// the site back as Case 2, story first.
const NETGET_BRAND = { label: 'Netget', icon: 'cable' };

function NetgetHome() {
  return (
    <Hero height="100vh" mode="left" padding={{ xs: 3, md: 8 }} contentMaxWidth={680}>
      <Stack spacing={2} alignItems="flex-start">
        <Typography variant="overline" sx={{ letterSpacing: '0.2em', color: 'text.secondary' }}>netget</Typography>
        <Typography variant="h3">This machine's gateway</Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          netget routes this machine's names to the monads that answer for them: it mounts, points, changes and
          disconnects. Your identity is not here: it is the QR in the corner, in the namespace this gateway serves.
        </Typography>
      </Stack>
    </Hero>
  );
}

// netget's site, on the namespace's own shell (Namespace, `site` + `brand`): the QR.me is the person's, with its paths
// (Keys, Wallet…) unfolding on its side; netget's pages are the site's, as icons on the brand's side. netget is the
// /netget site of the namespace it serves (its document adds parts; "/" stays the namespace's landing).
// SAMPLE data, shaped as netget's own routes answer (GET /apps-tree, GET /domains, GET /main-server-namespace): not any
// real machine's state. A machine = its main server name and the namespaces it resolves (the installation's root and the
// ones the operator added); each namespace has its own netget branch (apps, domains).
// local: this computer while its apps are built (apps reached at <root>/apps/<name>, no public domains yet).
// vm: a production machine with its public domains.
type NetgetBranch = { apps: NetgetAppRow[]; notServed: NetgetNotServed[]; domains: NetgetDomainRow[] };
type NetgetMachineSample = { mainServer?: string; address: string; namespaces: NetgetNamespaceRow[]; branches: Record<string, NetgetBranch> };
const NETGET_SAMPLES: Record<'local' | 'vm', NetgetMachineSample> = {
  local: {
    address: '127.0.0.1',
    namespaces: [
      { name: 'localhost', source: 'installation', monad: 'netget', live: true },
      { name: 'suis-macbook-air.local', source: 'route', monad: 'macbook', live: true },
    ],
    branches: {
      localhost: {
        apps: [
          { name: 'polls', entry: 'vite', title: 'Polls Studio (dev server)', owner: 'localhost', source: 'root', releaseOnThisMachine: null, domains: [] },
          { name: 'fulltrailer', entry: 'server', title: 'FullTrailer', owner: 'localhost', source: 'root', releaseOnThisMachine: null, domains: [] },
          { name: 'neurons.me', entry: 'static', title: 'neurons.me site', release: 'r20261213-1', owner: 'localhost', source: 'root', releaseOnThisMachine: false, domains: [] },
        ],
        notServed: [{ name: 'delpais', owner: 'sui.localhost', reason: 'NEEDS_ROOT_APPROVAL' }],
        domains: [],
      },
      'suis-macbook-air.local': { apps: [], notServed: [], domains: [] },
    },
  },
  vm: {
    mainServer: 'netget.site',
    address: 'the VM',
    namespaces: [{ name: 'cleaker.me', source: 'installation', monad: 'netget', live: true }],
    branches: {
      'cleaker.me': {
        apps: [
          { name: 'neurons.me', entry: 'static', title: 'neurons.me site', release: 'r20261213-1', owner: 'cleaker.me', source: 'root', releaseOnThisMachine: true, domains: ['neurons.me', 'www.neurons.me'] },
          { name: 'polls', entry: 'dist', title: 'Polls Studio', release: 'v7', owner: 'sui.cleaker.me', source: 'node', releaseOnThisMachine: true, domains: ['polls.studio'] },
        ],
        notServed: [],
        domains: [
          { domain: 'neurons.me', type: 'server', tlsConfigured: true },
          { domain: 'www.neurons.me', type: 'server', tlsConfigured: true },
          { domain: 'polls.studio', type: 'server', tlsConfigured: true },
        ],
      },
    },
  },
};

type GatewayDoorArgs = { corner: MarkCorner; environment: 'local' | 'vm' };

// The site's document: its pages, with their icons (the brand's column) and routes under /netget. `/netget` is already
// the namespace's own node (GUI.document.json content.netget, component `Netget`: the gateway that serves it), and the base
// document wins a merge: the site does not declare a second /netget, it supplies its own `Netget` page by name (`pages`).
const NETGET_SITE_DOCUMENT = {
  GUI: { children: { content: { children: {
    netget: { label: 'Netget', component: 'Netget', route: '/netget', icon: 'cable' },
    namespaces: { label: 'Namespaces', component: 'NetgetNamespaces', route: '/netget/namespaces', icon: 'account_tree' },
  } } } },
} as any;

// The story's page is the site's home (/netget), restored on leave (the preview iframe's own path). Set before the first
// render: the shell's router reads the address when it mounts, and a child's effects run before this component's.
function useSitePath(path: string) {
  const [before] = React.useState(() => {
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, '', path);
    return pathname + search + hash;
  });
  React.useEffect(() => () => window.history.replaceState(window.history.state, '', before), [before]);
  // Storybook's MemoryRouter (.storybook/preview.tsx) starts at "/": the shell's routes follow it, the address bar is the
  // shell's surface path (window.location); both are set.
  const navigate = useNavigate();
  // once: useNavigate's function changes with every location, and the story must not send each move back here
  const arrived = React.useRef(false);
  React.useEffect(() => { if (arrived.current) return; arrived.current = true; navigate(path, { replace: true }); }, [navigate, path]);
}

function GatewayDoorPreview({ corner, environment }: GatewayDoorArgs) {
  useSitePath('/netget');
  const sample = NETGET_SAMPLES[environment] ?? NETGET_SAMPLES.local;
  const pages = React.useMemo(() => ({
    Netget: NetgetHome,
    NetgetNamespaces: () => <NetgetMachineView mainServer={sample.mainServer} address={sample.address} namespaces={sample.namespaces} branchOf={(ns) => sample.branches[ns]} />,
  }), [sample]);
  return (
    <Theme>
      <ConnectionSeamsContext.Provider value={demoNamespaceSeams}>
        <SeedSessionProvider transportOrigin={PAGE_ORIGIN} sessionBackend="cleaker" fetchImpl={demoNamespaceFetch}>
          <Namespace
            key={corner + environment}
            site
            brand={NETGET_BRAND}
            document={NETGET_SITE_DOCUMENT}
            pages={pages}
            identityCorner={corner}
            namespaceSource="address"
            cleakerEndpoint={PAGE_ORIGIN}
            netgetMonadOrigin={PAGE_ORIGIN}
          />
        </SeedSessionProvider>
      </ConnectionSeamsContext.Provider>
    </Theme>
  );
}

export const GatewayDoor: StoryObj<any> = {
  name: '4 · A gateway door (netget as the site)',
  args: { corner: 'top-left', environment: 'local' } satisfies GatewayDoorArgs,
  argTypes: {
    environment: { control: 'inline-radio', options: ['local', 'vm'], description: "sample data: a machine's own root (local) or a production root (vm)" },
    corner: { control: 'inline-radio', options: [...MARK_CORNERS], description: "the person's QR corner; netget's brand takes the other end" },
  },
  render: (args) => <GatewayDoorPreview {...(args as GatewayDoorArgs)} />,
};

# Changelog

## 4.7.0 (2026-12-16)

Requires this.me ^5.2.0: the agent and signed requests use the this.me proof codec.

- Closed tree model of the QR shell (Address-Design.md §13): QR = root, GUI.Address = path, railview = ← + siblings, User Focus Screen Area = the leaf. New pure `qrShell.ts` (state + `qrShellNext` reducer + `computeFocusArea`), `useQrShell.ts` (global listeners) and `qrCapsuleItems.ts` (level items + one shared action table); `Namespace.tsx` reads the shell state and dispatches events instead of loose booleans.
- Pages in collapsed/railview and open .GUI nodes sit in one centred focus area, stable across routes and QR corners.
- Sticky QR tree: once opened (railview or expanded) it stays open through navigation, climbing, search and the card; only the QR press, Escape at the root level, Collapse or the session ending fold it (a press outside no longer does).
- No ".ME" heading on /.me and no "ns.wallet / Wallet" titles on the identity pages (GUI.Address already says it; visually hidden h1 kept); leaf content centred, keychain starts at the focus top.
- New `tests/qrShell.test.ts` in `test:runtime`.
- Expanded → railview: the expanded bar's `<` chevron returns to railview with the tree open (new `toRailview` event) instead of narrowing the bar to an icon rail while staying expanded. Collapse and the QR press still fold to collapsed; navigating from expanded keeps expanded.
- Identity root: at `/.me` signed in, the railview capsule and the expanded LeftBar keep only the starting icons; Keys, Wallet, Profile, Contacts move to the focus centre as the root's children (same `data-gui-node-id`s, hover-synced with GUI.Address's ▾ on `.me`). On an identity page the rail / expanded bar show ← (back to `/.me`) + the siblings.
- One hover link: the shell's `LeftBarProvider` now wraps the Layout, and the Layout's own provider shares its parent's hover route, so the page inside the Layout and the capsule's GUI.Address light each other.
- **.GUI state in the .me session (GRO-43, Address-Design.md §14):** theme, QR corner, brand corner, bar modes and the shell's stage are one versioned blob at `gui` under the signed-in username (`guiState.ts`, `useGuiStateSync` replacing ThemeKernelMirror's sync). Sealed to the identity (AES-GCM from its own seed, new optional session `sealForSelf`/`openForSelf`) because the monad refuses secret-scope writes; written with `signAndWrite` (debounced 800 ms, one write, loop guard, pagehide flush); one reconciliation per sign-in (session wins; empty → seeded from the device); identity-scoped localStorage cache. Fixes: the old `profile.theme.*` write never reached the monad (still read as fallback).
- Sign-in on the namespace view opens the tree as railview (new `sessionStart` event); a saved `collapsed` is respected, `expanded` restores as railview; bare landing and host sites unchanged.
- Leaf content as cards: /keychain keys, the Add key + recovery tile and the service keys (Twitch, OBS WebSocket, …) in a responsive grid in the focus box.
- Children tree (`ChildrenTree`, `leafChildren`): the leaf's children in the margin opposite the QR's rail; hover focuses the matching card/section (scroll + outline), click navigates; hidden below 960 px.
- Tests: `tests/guiState.test.ts` (in `test:runtime`), `qrShell` sessionStart cases, live `tests/guiState.live.test.ts` (disposable monad), links updates.
- **signAndWrite namespace option (GRO-43):** `session.signAndWrite(expression, value, { namespace })` signs and writes into another namespace (the root an identity owns, say) with the same key and identityHash: the head is read from that namespace, which goes in the signed fields and the body, and the request is addressed to it. The client does not check ownership (the monad refuses a non-owner with `NAMESPACE_WRITE_FORBIDDEN`, 403); the value is mirrored into the local kernel only when the target is the active namespace. No option: unchanged. Tests: `tests/signAndWriteNamespace.test.ts` (in `test:runtime`) and `tests/signAndWriteNamespace.live.test.ts` (disposable monad: owner accepted, non-owner 403).

## 4.6.0 (2026-12-13)

- **The signed-in namespace is one QR-anchored tree** (`Namespace`, new `QrCapsule` + `qrCapsulePlan`; design in
  `Address-Design.md` section 12): `collapsed` (the QR alone) → `railview` (press the QR: an icon track on its vertical
  side and `GUI.Address` on its horizontal side, along the free sides of its corner) → `expanded` (`⤢`: top bar + labelled
  LeftBar, `Collapse` back). Settings is a level of the same tree (`←`, `Position`, `Themes`) with the one QR kept as
  the anchor; when the QR hops corner the tree re-plans with it.
- **One route table** (`namespaceRoutes.ts` over `addressLevels.ts`): the ▾ of `GUI.Address`, the capsule and the
  expanded LeftBar list the same siblings (`levelSiblings`), with two-way hover sync between ▾ rows and icons.
- **Search in the QR** (capsule, expanded bar, `QR.me` card, bare landing, `⌘K` / `Ctrl+K`); the lone top-bar 🔍 and this
  view's `ThemeLauncher` removed (Themes lives in `⚙`). Icons use the Theme launcher's Dock zoom-focus (1.3×).
- **Surface rule:** inside .GUI the address and icon track are unboxed (`QrCapsule` `framed={false}`); over a host site
  (`framed`) they keep a glass pill / box to stand apart from the page.
- **New exports:** `markDisclosure` (+ `MarkBarState`, `MarkDisclosureMode`, `MarkDisclosure`), `levelSiblings`,
  `activeLevelIndex`, `routeLeftBarElements`, `resolveRoutePath` (+ `DeclaredRoute`, `LevelSibling`,
  `RouteLeftBarElement`), `glassSurface` / `useGlassSurface` / `ensureContrast` and the `GLASS_*` constants.
- Tests: `qrCapsulePlan`, `addressSiblings`, `themeGlassContrast`, `nrpEdit` (unit, in `test:runtime`) and
  `links.browser.test.mjs` sections 15–16.

## 4.5.6

- **`GUI.Address`: where you are, drawn once** (`src/gui/Layout/Position/Address.tsx`, design in `Address-Design.md`). The root (the namespace, or a site's host) and the path under it, a ▾ on every level that is declared. It replaces the top bar's plain position (`TopBarPosition` + `CompactAt`, case 1: the namespace's own page, and the page's host while no .me has answered) and `WhereText` beside a site's brand (case 2: `AppShell`, the host + the app's views). Exported as `Address` (ESM, CJS, UMD), with `ADDRESS` (its measures) and `routeParts` / `routeLevel` / `linksLevel`.
  - Measured on the ink: one `/` glyph in the address's monospace, ≈ 4px of ink air around every separator and ▾, a `.name` pulled back 1.5px, the ▾ cropped to its ink with a hit area that reaches back only.
  - The namespace's ▾ lists the person's open links (choosing one selects that link, it navigates nowhere); a route's ▾ lists the document's routes beside it. A level that is not declared has no ▾.
  - A fragment is its own part after a `#` (`keychain ▾ # twitch`): a place inside the page, not another page. The query is not drawn; it stays in the full position (the title).
  - When it does not fit, the middle parts collapse to `…`; with nothing in the middle, the root gives way.
  - Tests: `tests/addressLevels.test.ts`; `tests/integration/addressAxis.browser.test.mjs` now also measures the address's gaps, its separator font, the ▾ per level, its fit and the `#`. Story: `Layout/Address`.

## 4.5.5

- **QR.me panel (CleakerMark) no longer opens new tabs.** Signed in, the panel shows the same tree as the namespace's own landing card: Keys unfolds `<handle>.keys` in place. Wallet, Profile and Contacts open over the page (NamespaceRoutePanel), as in the corner, instead of `window.open` at `<namespace>/keychain` etc. `LandingSignedInTree` is exported from `QRConnect`.

## 4.5.4

- **One scale for the interface** (`src/gui/Theme/harmony.ts`, measured before/after in `Harmony-Inventory.md`). Macro measures on Fibonacci steps, fine ones on a 4px grid, type on 16 · √φⁿ:
  - Type: theme variants on 42 · 33 · 26 · 20 · 16 · 13 (h1 40 → 42, h2 32 → 33, h4 21 → 20, body2 / caption / overline 13). About 236 hand-written sizes in components (9–14px, .6–.9rem) now use the 13px step.
  - Controls: one 40px height (MuiButton medium; the cleaker.me sign-in button was 44). Radii: 8 for controls, 12 for cards (Paper was 14), pill; the theme's base radius is 8 (was 10).
  - Cards in the QR panel: the QR is 144px everywhere (was 125 or 140), ~34px margins on all four sides, a 233px form column. The signed-in card's bottom margin matches its top (was 13px).
  - Shell: the expanded left bar is 233px (was 220).
- **Signing in from the corner.** With no session, the corner panel shows the cleaker.me sign-in card (QR, user, secret, Register, Recover), no separate sign-in button. The namespace is chosen in the panel's settings. Register shows the same QR with the namespace and a "Claim new username" title. Fields have floating labels, Enter submits from any field, and the submit button shows when it is disabled.
- The address-axis optical constants follow the new sizes (ink 14px under the bar, trail shift 0.25px).

## 4.5.3

- **this.me and cleaker are no longer inlined in the ESM and CJS builds.** Each chunk that touched the kernel carried its own copy of this.me (4.5.1 and 4.5.2 shipped it inside `monadDiscovery.fetch`, `Cleaker`, `index` and `start-app`), so an app that also imported this.me ran two kernels. `this.me`, `cleaker` and their subpaths now resolve from the consumer's install, one copy. The standalone UMD builds stay self-contained.
- **`this.me` range is `^5.0.0`** (was `^4.2.0`, which npm resolved to 4.5.0). `cleaker` stays `^4.0.2`; 4.0.2 declares no `this.me` dependency.

## Unreleased

- **No built-in namespace: the library no longer invents `cleaker.me`.** Where nothing declared a namespace, the corner (`mountCleaker`, `cleaker.js`, `mountCleakerGui`), `CleakerQR` and `MeLauncher` used `cleaker.me` as a default. Now the namespace is resolved with its source: declared (the person's stored choice, or the author's) → the page's own host as an **address** (shown as `<host> (address)`; the port is dropped from the name but kept in the transport, so `localhost:6006` asks `http://localhost:6006`) → none (a file, or no browser). Resolved when called, never at import. The source is provenance, not verification: nothing here labels a namespace "verified".
  - **Precedence (unchanged, now documented):** the author's `namespace` / `data-namespace` is an *initial value*. The person's stored choice (including "none") replaces it on later loads. There is no author-fixed namespace.
  - **Breaking against published 4.4.6:** the public export `DEFAULT_CLEAKER_NAMESPACE` (`this.gui/cleaker`) is removed, and with no namespace declared `mountCleaker`, `cleaker.js`, `CleakerQR` (`this.gui`) and `MeLauncher` (`this.gui/react`) no longer use `cleaker.me`. The other removals below were not reachable through the package's `exports` map.
  - **Known bug (registered, not fixed):** a refused entry does not cancel the probe in flight, so its late answer replaces the refusal text. Reproduced as an expected failure (XFAIL 2.8) in `tests/integration/cleakerCorner.browser.test.mjs`.
  - **Migration:** a page that wants cleaker.me declares it: `mountCleaker({ namespace: 'cleaker.me' })`, `<script src="cleaker.js" data-namespace="cleaker.me">`, `<CleakerQR endpoint="https://cleaker.me">`.
  - **Removed exports:** `DEFAULT_CLEAKER_NAMESPACE` (from `this.gui/cleaker`). Internal: `DEFAULT_CLEAKER_NAMESPACE_ORIGIN`, `DEFAULT_CLEAKER_NAMESPACE_EXPRESSION`; `parseCleakerNamespaceExpression('')` now throws instead of returning cleaker.me.
  - **New in `this.gui/cleaker`:** `resolveCornerNamespace`, `addressNamespace`, `cornerEndpoint`, types `NamespaceSource` / `ResolvedNamespace`; the handle's `namespaceSource()`; the `cleaker:namespace` event carries `source`.
  - Unused code removed: `getThemeScope`, `applyThemeScope`, `readScopedThemeSelection`, `readCleakerNamespacePreview` and the `useCleakerNamespace` hook (no callers). The live `window.__thisGuiThemeScope` contract is unchanged.

## 4.4.6

- **A refused first sign-in says why.** When the server refused a sign-in (for example a key saved in this browser that is not the registered one, `403 CLAIM_VERIFICATION_FAILED`, or an identity it does not know, `404`) before any link was selected, the form stayed silent: the error was kept under the link the attempt opened and the view read only the selected one. The view now shows the latest attempt's pending state and error while the selected link has no session of its own ("We couldn't open this identity... use Recover Account"). Selection is unchanged.
- The `npx this.gui` template depends on `^4.4.6`.

## 4.4.5

- **LeftBar expanded view stretches like the rail.** The Theme footer docks to the bottom in both views, and shrinks if the list overflows so the footer stays on screen.
- **Inspector and Layout Grid live in the Theme card.** They are no longer a separate footer bubble; they appear in the Theme hover card when a SelectionProvider is present. The card only opens once the avatar is anchored, so it no longer floats at the top-left after the catalog closes.
- **The site brand is the tab's favicon** in app view (logo, icon, or letter/glyph in theme colours). Pass `favicon={false}` on `SiteBrand` to keep the page's own icon.
- **A namespace left bar starts with Home, the Monad orb, and Theme.** Users, Blockchain, URL and Keychain stay as document routes and are not default bar items.

## 4.4.4

- **QR.me avatars stay transparent.** The avatar face no longer paints a gradient plate, border, or shadow behind the image. Image avatars have no paper border and use contain sizing so transparent marks stay fully visible; the colored initials fallback remains.

- **Seafoam dark primary is a little clearer.** The deep sea green stays the same colour, just lifted from `#244C4E` to `#396C70` (secondary from `#457E85` to `#529096`) so logo, borders and labels read against the night background without going neon.
- **Theme mode follows the browser** until the user toggles. With no saved light/dark, every .GUI page uses `prefers-color-scheme` instead of a page's `defaultMode`. A ModeToggle choice is still saved and then wins.
- **Identity .me orb follows the theme.** The ring and center dot use `palette.primary` (or `palette.error` when unhealthy) instead of a fixed teal, so the mark changes with the theme picker.
- **SearchBar stays above the mobile keyboard.** The open quick-access grid and results follow `window.visualViewport` (resize/scroll, falling back to `innerHeight`): they are capped to the visible space below the field and scroll inside it, and the field is scrolled into view if the keyboard covers it. No change on desktop.

## 4.4.3

- **Flat monad pixels stay sharp.** The identicon is drawn as integer squares (no rounded corners, no breath-scale) and `size` on a `bubble` sets the orb's own diameter so a page does not have to CSS-scale it (which blurs the code). The disc recedes a little from `palette.primary.main` so the existing outline reads apart from the fill. The pixel pattern and its angle are unchanged. The outline is the theme primary (not the glass neon rim) with no halo, bloom or drop shadow around the orb. The pixel code uses `palette.background.default`, the page background.


Additive, except the items marked **Changed** below (`requires: 'session'` works as before).

- **Changed: the GUI's own ids moved under `GUI.window.layout`.** `GUI.bars.*` is now `GUI.window.layout.bars.*` and `GUI.content.*` is
  `GUI.window.layout.content.*`; the bottom bar is `bars.bottom` (a side, like `left`/`right`/`top`; `footer` stays the name of a
  bar's own footer section, `bars.left.footer`). `window` is the surface the GUI is presented on, `layout` its structure. This is
  what `data-gui-node-id`, the Inspector and `me.GUI...` paths show, so anything that selects by those ids must follow. A document
  an app declares in the previous shape (`GUI: { children: { bars, content } }`, with `bars.footer`) is read as the current one
  (`migrateLegacyGuiDocument`), so apps that extend the GUI document keep working unchanged. Component names (`LeftBar`, `RightBar`,
  `TopBar`, `Footer`) and the `.me` path of persisted sidebar state (`layout.sidebar.scopes...`) do not change. The shape and the
  migration live in `runtime/guiIds.ts`; a test fails if the previous ids are written anywhere else in the source.
- **LeftBar `brand` is rendered, and the arrow is its own control.** `brand` was typed on `LeftBar` but never drawn; it now leads
  the header in the rail, the expanded bar and the mobile drawer, in a cell as wide as the rail. With a `brand` and no `toggle`,
  the standard arrow is drawn as a tall, thin tab on the bar's right border (14.5px wide, 35px tall in a 48px header, with a third
  of its width, about 5px, hanging outside the bar; inline in the drawer), a raised surface (light-to-shade gradient, lit top
  edge, soft shadow, deeper on hover, sunk when pressed, in light and dark) with a target 15.5px wide and as tall as the header,
  `aria-expanded` and a state-aware label. The tab and its arrow are centred on the header like the brand. It keeps clear of the
  brand on the inside, the header's text stops before it, and the app moves whatever sits just outside the bar to make room
  (Cleaker moves the top bar's location label: `elementsLeftSx.pl`). On a narrow window the temporary drawer starts at the top of the window and covers the top bar's left end, so it is the one header (its row is the top bar's) and the top bar's location label is not repeated under it. A `header` object's `icon` is not drawn when there is a `brand` (the brand is the mark; only the
  title shows). Without `brand` nothing changes, and `toggle` still replaces the arrow. **Changed:** an app that already passed
  `brand` to `LeftBar` will now see it.
- **Changed in `<Cleaker>`:** the position QR in the left bar is now the `brand`, a link to `/.me`, and no longer the control that
  expands the bar; on a narrow screen the corner control is the standard "Open navigation" button and the QR leads the drawer.
- **Declarative requirements on document parts.** `requires` now also takes `{ capability, whenMissing?: 'hide' | 'disable' }`. The
  app supplies one resolver per capability name (`capabilities` on `<Cleaker>`/`<Namespace>`); each is called with the **selected
  link**, the **session through it**, an opaque app `capabilityScope` and an `AbortSignal`. The same declaration gates the link in
  the bar and the page behind its route; pages read the result with `useGuiCapability(name)`. Fail closed; results belong to
  (link, identity, scope) and a late answer for another key is dropped. The GUI never interprets a capability name. See
  `typedocs/Declarative-Requirements.md`.
- A left-bar link that is `off` (a disabled part, or a page whose layer is off) now carries `aria-disabled` and `data-gui-off`.

## 4.4.2

- **Monad `core="flat"` keeps the glass badge's outer contour** (the 2.5px border and the 3px ring + halo) and leaves the interior a plain theme disc with the pixel code: no inner highlight, shading, lava texture or glass blob.

## 4.4.1

- **Monad `core="flat"`:** the orb's inner disc can be a plain circle in theme colours instead of the glass sphere. The disc is `palette.primary.main` (`palette.error.main` when unhealthy) and the pixel code is `palette.secondary.main` when that colour reaches at least 3:1 against the disc; otherwise the code walks the theme's own secondary tints (then `palette.getContrastText`) until it reads. No highlight, no shading, no texture, no halo. Default remains `core="glass"`. `MonadOrbIcon` and `MonadNamespaceCard` already pass `core="flat"`.
- **Namespace routes in three places.** On the namespace's own page its routes render in the content area; on any other page they open in the content area's place, between the bars, over the page (unchanged underneath when they close). Shared panel: `NamespaceRoutePanel`. See commit `94e1344`.

## 4.2.1

Package metadata (`description`, `keywords`, `homepage`, `repository`, `bugs`, `author`). No API change.

## 4.2.0

Additive; nothing existing changes.

- **SearchBar: `icon.monad` renders the live .GUI orb as an entry's icon.** An index entry's object icon
  (`{ light, dark }`) may add `monad: { variant, kind, seed, texture }`; the SearchBar then draws the real
  `GUI.Widgets.Monad` instead of the image (in the quick-access grid and in the results list):
  - `variant: "identity"` (default) — the .me ring + dot orb (`kind: "me"`, e.g. `seed: "jabellae"`), tuned:
    full opacity, a faint halo instead of the glow pulse, a gentle float that stays inside the slot, the ring
    at 80% of the orb (near its edge, dot at 22% of the ring) and morphing with the outer circle.
  - `variant: "bubble"` — the monad.ai pixel bubble (`kind: "monad"`, no seed → the monad.ai pattern), scaled
    into the slot with the same full opacity / faint halo / gentle float; `texture: "matte"` (default) replaces
    its inner light with a flat matte and a faint grain (no inner disc), `texture: "widget"` keeps the widget's
    own blob, glass and inkblot layers.
  - The `light` / `dark` images stay in the entry, so this.gui ≤ 4.1.0 (which ignores `monad`) still shows them.
  - New: `src/gui/All.This/SearchBar/SearchBarMonadIcon.tsx`; type `JsonSearchMonadIcon` in `SearchBar.types.ts`.
- `package-lock.json` root version brought up to date (it still said 3.0.0).

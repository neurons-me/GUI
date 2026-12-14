# GUI.Address: where you are, drawn once (design, 2026-12-10)

Status (2026-12-12): steps 1–3 of section 9 done: committed (`ad2301ce`) and released in this.gui 4.5.6 (`631799ed`,
on npm; current 4.5.8), exported as `GUI.Address` (ESM, CJS, UMD): `src/gui/Layout/Position/Address.tsx`
(component + measures), `addressLevels.ts` (parts, route levels, the namespace's links level), used by `Namespace.tsx`
(case 1, also while no .me has answered: the host is the root) and `AppShell.tsx` (case 2: host + the app's views).
Decided: the namespace's ▾ lists the person's open links (`openLinks`; choosing one calls `selectLink`, it navigates
nowhere). Tests: `tests/addressLevels.test.ts`, and the rhythm checks in `tests/integration/addressAxis.browser.test.mjs`.
Story: `Layout/Address`. Not done: the static sites' bars (step 4) and the namespace's marks (section 7, design only).
## 1. The problem

The "where" of a page is drawn by about 14 separate copies today:

- .GUI itself: `TopBarPosition` + `CompactAt` (case 1, `cleaker.me/users#keys` as one string) and `WhereText`
  (case 2, `@where` beside the brand), in `src/gui/Layout/Position/Position.tsx`, used by `Namespace.tsx`.
- The .me site: `landing-gui.js` (docs, Demos index), each demo's own bar (Space, Swarm, Warehouse, AntCity,
  CityDelivery, SelfCleaningCity, FuelDistribution, Fuel-AI-Decides, AI-Decides, Veracruz port).
- neurons-me.github.io: `landing-gui.js`, `docs-gui.js`, `robots/context-lab/context-lab-gui.js`.

Each copy draws its own separator, spacing and menus. What was measured on `/.me/docs/Syntax.html` (1440px) before the
hand fix:

| | Measured |
|---|---|
| Separators | two glyphs: mono 13 (`/` before `.me`), Roboto 16 between segments (taller than the letters) |
| Ink air between parts of the address | 1.7 to 21.5px |
| Edge to ink: logo / QR | 15.3 / 27 |
| Levels with a sibling menu (▾) | one of three (Docs), because a hand-written map lists only some levels |

## 2. The three cases (Storybook, Getting Started/Namespace)

| Case | Who draws the bar | What the address is | Where it sits |
|---|---|---|---|
| 1 · Namespace only | .GUI (`Namespace`) | the namespace and its route: `cleaker.me / users ▾` | top bar, start, on the address axis (`addressAxis.ts`) |
| 2 · Namespace + site with .GUI | .GUI | the site's place: `neurons-me.github.io / .me ▾ / Docs ▾ / Syntax ▾` | beside the site's brand (replaces `WhereText`) |
| 3 · Namespace + site without .GUI | the page | not .GUI's: the page owns its bar | — (.GUI only places the QR.me) |

Two channels stay two channels (see `positionExpression.ts`): the namespace (who, beside the QR) and the place (where).
`GUI.Address` draws the place. In case 1 the two collapse (the page IS the namespace, `bound`), so the address starts at
the namespace; in case 2 it starts at the site's host. The full, unambiguous position (`ns/path @ scheme://surface`)
stays the address's `title` / `aria-description`, as today; the address draws the compact form.

## 3. The component

```ts
type AddressPart = {
  text: string;            // as drawn: "Docs", ".me", "Syntax"
  href?: string | null;    // null / absent = this page (the current part)
  title?: string;
};
type AddressLevel = { text: string; href: string }[];

type AddressProps = {
  root: AddressPart & { kind: 'namespace' | 'host' };   // case 1: the namespace; case 2: the site's host
  parts: AddressPart[];                                  // the path under the root, in order
  // The pages beside a part: what its ▾ lists. Given the part's parent href (the root's parent is the host's own
  // level), the list or null. Declared, never guessed (section 5).
  levelOf?: (parentHref: string | null, part: AddressPart) => AddressLevel | null;
  // Narrow screens: the host is left out and the address starts at "/" (case 2), as today.
  hideRootBelow?: 'sm' | 'md';
};
```

Exported as `GUI.Address` (ESM, CJS and UMD), so static pages (the .me site, the demos) use it the same way .GUI's own
shell does. `Namespace.tsx` uses it in place of `TopBarPosition` (case 1) and `WhereText` (case 2).

## 4. Rules (the measures, one place)

Kept as named constants next to `harmony.ts` (fine measures on the 4px grid, type on the scale). Measured after the hand
fix, same page:

| Rule | Value | Measured after |
|---|---|---|
| One separator | `/`, mono 13 (12 on phones), `text.disabled`, `aria-hidden` | one font in the bar |
| Ink air around every separator and ▾ | ≈ 4px (mx 2px on the glyph) | 3.4 – 4.3px, every gap |
| A part starting with "." (`.me`) | pulled back 1.5px (the mono dot sits mid-cell) | `/ .me` 3.9 (was 5.4) |
| Root and path | one address, same rhythm (`host / .me`), no group gap | 3.5px (was 21.5) |
| Brand ink → address ink | 12px on every width | 12.0 desktop, 12.4 phone |
| Bar edge → mark ink, both ends | 20px (6 on phones) | 20.3 / 20; 6.3 / 6 |
| ▾ glyph | cropped to its own ink, 6 × 3.75 (under the x-height); 3px before, 1.5px after | — |
| ▾ hit area | larger than the glyph, reaching back over its own part only | never counts as overflow |
| Current part | `text.primary`, 600; links `primary.main` | — |
| Doesn't fit | middle parts collapse to "…" (link to the parent), the last one stays whole | — |

Two things the hand fix found that the component must keep:

- A hit area that reaches past the address's end makes the address "overflow" by a few pixels and collapses the middle
  parts at any width. Hit areas reach backwards only.
- A negative margin on the last ▾ does the same. The glyph's box is its ink, so no negative margins are needed.

## 5. Where the ▾ lists come from

The rule: **every part has a ▾ when its level is declared; no declared level, no ▾.** The same rule for every part,
root included. Lists are declared by whoever owns that level, never hand-kept in a renderer:

| Level | Source |
|---|---|
| Case 1, a route of the namespace | the namespace's routes in `GUI.document.json` (the same `ROUTE_LABELS` `NamespaceRoutePanel` reads) |
| Case 1, the root (the namespace) | open question: the person's other links / namespaces (`SeedSessionProvider` links)? (section 7) |
| Case 2, an app with .GUI | the app's own pages (`AppDeclaration` views / its GUI document) |
| Case 2, a static site (.me, neurons-me.github.io) | a level map the site publishes as data (what `me-siblings.js`'s `MAP` is today), or what the page already carries (`#doc-card-index` for docs) |

`me-siblings.js` stops being a renderer: it becomes the site's declaration of its levels, passed as `levelOf`.

## 6. Verification

A browser test, like `tests/integration/addressAxis.browser.test.mjs`: it measures the ink of every part, separator and
▾ (canvas text metrics, as the hand fix did) and fails if:

- any gap in the address is outside 4 ± 0.75px, or more than one separator font appears;
- brand → address is not 12 ± 0.75, or the two edge marks differ by more than 1px;
- a declared level has no ▾, or an undeclared one has one;
- the address collapses at 1440 or 1024 with a three-part path;
- the same at dpr 1 and 2, and at 375 (host hidden, address starts at "/").

Storybook: the three Getting Started/Namespace stories show it in cases 1 and 2; a `Layout/Address` story shows the
parts, levels and collapse on its own.

## 7. The marks that come from the namespace (design only, 2026-12-10)

Not implemented. The address has one drawing grammar but two sources, and they stay two channels (the namespace is not
carried by the route): the router knows pages and places in a page; only the namespace, while it resolves the semantic
path, knows pointers and what is hidden.

| Mark | Means | Source |
|---|---|---|
| `/` | a child page: another place, under this one | router (the URL) |
| `#` | a place inside this page | router (the URL) |
| `→` | a pointer: what you see lives somewhere else | the namespace, when it resolves |
| public / blurred / secret | what may be seen of a part | the namespace, per reader |

### 7.1 Pointer (`→`)

.me's `->` / `__` (docs: Operators, Pointer-Composition): `me.dashboard.card["->"]("inventory")`; a direct read of
`card` is the marker `{ __ptr: "inventory" }`, a read through it follows it. The address draws the walk with the hop
visible, not only where it landed:

```
cleaker.me / dashboard / card → inventory / stock
```

- `card` is the pointer: following it as a link shows the marker (the direct read). `inventory / stock` is where you
  are: what is copied and where the data comes from.
- A pointer to another namespace changes the root after the arrow, visibly: `… / card → ana.cleaker.me / inventory`.
- A chain is drawn hop by hop (`a → b → c`), though .me resolves it as one; a cycle fails closed in .me, so the pointer
  part is drawn closed and nothing is drawn after it.
- Not a link to another site: a link leaves; a pointer keeps you in your address, reading what lives elsewhere.

### 7.2 public / blurred / secret

The three ways a part may be there (the "blurred tab" of the Web OS design; `TabViews` already has the visual contract,
`blurred: true` draws a locked placeholder and never renders, not wired to decryption):

| Level | What a reader knows | In the address | In a ▾ |
|---|---|---|---|
| **public** | everything | written as is | listed |
| **blurred** | that something is there, not what | drawn blurred / locked; choosing it asks for its secret and decrypts | listed, locked |
| **secret** | nothing, not even that it exists | not drawn | never listed |

- **secret** is .me's A0/A2 (`me("wallet")` is `undefined`, a secret never leaks that it exists). It is declarative:
  there is nothing to show or click, you SAY it and you are in. So the address is also where it is said, like typing in
  a URL bar; once inside, the address shows where you are, to you only.
- **blurred** is a separate, deliberate choice of the owner: that it is known something exists, encrypted. It does not
  follow from A0 and today's wire has only `public`, `closed` and 404, so it needs its own declared mark on the node
  ("exists, encrypted") before the address can draw it.
- **A blurred part carries a public hint**, so the person who holds the key can tell one blurred part from another
  without opening it: a recognizer the owner chooses and declares as public (a short text in the tooltip, an icon, a
  colour), like a password hint. The address draws it on the locked part and in its ▾ entry. It is public by
  definition, so it must not give away the content or the key; the owner writes it knowing anyone can read it. No hint
  declared: only the lock, and the parts are told apart by position. A secret has no hint (a hint would say it exists).
- **Never in the URL.** A secret's or blurred part's name and decrypted content never reach `window.location`, the
  copied full position (`title`), history, or the ▾ of a reader without the key: the URL goes to history, server logs,
  the `Referer` and screenshots, which would break A0 outside .me. The URL says the public part of the place at most.
- Nested secrets (A3) are drawn the same way at every depth: each level is public, blurred or secret for this reader.

### 7.3 What it needs first

The namespace has to tell the GUI how it resolved the semantic path: each hop (pointer), and each part's level for
this reader. Today the GUI gets the semantic path as a string (`semanticPath`) and no such trace. .me's pointer
semantics are no longer the blocker: #4 (pointers) was fixed in .me 4.2.0; only aggregates over pointers stay deferred.
Still open before drawing "→" across namespaces: a namespace pointer and a local-path pointer both use `__ptr`, and .me
follows it as a local path (monad's `users.<handle>` entry stopped using it on 2026-12-12 for that reason, monad
`4159f09c`, a plain `{ namespace }` value). A cycle and an absent path also read the same today (`undefined`).

## 8. Open decisions

1. **Case 1 root ▾:** DECIDED 2026-12-10: the person's open links. Fewer than two: no ▾.
2. **Fragments:** DECIDED 2026-12-10: a place inside the page (`/keychain#twitch`) is its own part after a "#"
   (`keychain ▾ # twitch`), the page before it a link to its top; "/" is only between pages. The query (`?…`) is
   parameters, not a place: not drawn, kept in the full position (title).
3. **Undeclared level:** no ▾ (proposed) or a disabled ▾ that says nothing is declared there.
4. **Blurred name:** whether a blurred part shows its name (blurred text) or only a lock plus its public hint (7.2).
5. **Where a secret is said:** the address itself as an input, or the QR.me panel, with the address only showing the
   result.

## 9. Order of work

1. `GUI.Address` + constants + the browser test, in .GUI (Storybook first).
2. `Namespace.tsx`: case 1 (`TopBarPosition`) and case 2 (`WhereText`) use it; the three stories checked.
3. A this.gui release (needs a go: npm publish).
4. The .me site and neurons-me.github.io bars use `GUI.Address` from the UMD; `me-siblings.js` becomes level data;
   the 14 copies are deleted (pages' SRI re-pinned, as for 4.5.5).
5. The namespace's marks (section 7): first the resolution trace from the namespace, then `→`, then the three levels
   (secret before blurred: blurred needs its own declared mark on the wire).

## 10. How each mark discloses its content (symmetric rule, 2026-12-11)

`placeMarks` decides WHERE each of the two marks goes: the brand with its Address (the place, whose ▾ lists the
siblings of a level, section 5) and the person's QR.me / `CleakerMark` (who: its card with position, themes and the
namespace). `markDisclosure` (`placeMarks.ts`) decides, by the same rule for both, HOW a mark opens its content.

| The mark's edge | `sidebar` | `popover` |
|---|---|---|
| Sidebar `expanded` (wide screen), mark in a sidebar cell (`left.brand`, `left.footer`, `right.brand`, `right.footer`) | its content is already there with full labels: the mark opens nothing of its own | — |
| Sidebar `rail` (icons only) | — | full labels are not shown: the mark's own ▾ (Address) or card (QR.me) stays active |
| Sidebar `off`, or no sidebar on that edge (mark in `top.start` / `top.end`, or `float:<corner>`) | — | the mark, anchored in its corner, opens its ▾ or card |
| `narrow` (under 600px), any bar | — | the left bar is a drawer: the mark opens its ▾ or card |
| `corner` (no bars: the scannable corner QR) | — | its card, with no corner anchor (`anchor: null`) |
| `none` (not drawn) | — | — (`mode: 'none'`) |

```ts
markDisclosure(slot: MarkSlot, bars: { left?: MarkBarState; right?: MarkBarState }, narrow?: boolean): MarkDisclosure
// MarkBarState = 'expanded' | 'rail' | 'off'
// MarkDisclosure = { mode: 'sidebar' | 'popover' | 'none'; edge: 'left' | 'right' | 'none'; anchor: MarkCorner | null }
```

- `rail` keeps the ▾ / card: an icon without its label works only for someone who already knows the site.
- `slotAt` puts a corner in a sidebar cell whenever that sidebar exists, and in `top.start` / `top.end` only when it
  does not: a top-bar slot already means its edge has no sidebar.
- Nothing is drawn twice: when the sidebar lists the level, the mark does not repeat it; when the sidebar closes or
  becomes a rail, the mark's ▾ / card takes over.
- Status: the rule, its tests (`tests/placeMarks.test.ts`) and the story `Layout/Marks (brand + QR.me)` →
  `SymmetricDisclosure`. The shells (`AppShell`, `Namespace`, the static sites' bars) do not call it yet.

## 11. The three axes of navigation (the form of every .GUI layout, 2026-12-11)

Every site with .GUI and the namespace (`Namespace`) navigate on three axes, each with ONE meaning and ONE surface:

| Axis | Surface | What it lists |
|---|---|---|
| Up (ancestors) | `GUI.Address` (`host / segment / segment`) | the path; every part but the last is a link up |
| Lateral (siblings) | `LeftBar` (rail / expanded) **===** the active part's ▾ | the pages beside the active part, itself marked |
| Down (children) | the page's `Content` | the pages under this one (`/business`'s six cards) |

- **One source.** A site declares ONE route table (`DeclaredRoute[]`: `route`, `label`, `icon`, `href`, `also`); the
  ▾ (`routeLevel`) and the LeftBar (`routeLeftBarElements`) both read `levelSiblings` over it. No second list.
- **The active level** is the deepest declared part of the path (`activeLevelIndex`, normally this page).
- **Never mixed.** The rail holds only routes with the active part's depth and parent: the parent is the Address's,
  the children are the Content's. A level of one draws no ▾ (nothing to choose); the rail shows that page alone.
- **A branch without a page** (`/open-source`, whose first page is `/open-source/roadmap`) is declared at its own level
  with `href` to its landing: it sits beside `/business` in both the ▾ and the rail, and its Address part links there.
- **An alias** (`also: ['/business-solutions']`) IS its page: `resolveRoutePath` resolves it before any level is read.
- **The root** (`/`) has no level: no rail (its pages are its children, the welcome's Content).
- `Namespace`: at the top level the rail is the document's `bars.left` slots (the namespace's top-level pages); on
  any deeper page it is that page's siblings (`routeLeftBarElements` over the document's routes), as the ▾.
- Tests: `tests/addressSiblings.test.ts` (`/business`, `/business/data`, `/open-source/roadmap`, the alias).

## 12. The QR-anchored shell (the namespace signed in, GRO-35…41, 2026-12-13)

Signed in on the namespace's own page (Case 1, no site brand), the docked QR is the whole chrome and the anchor of the
tree. It never disappears and is never drawn twice (not in Settings either).

| Stage | How you get there | What is on screen |
|---|---|---|
| `collapsed` (a sign-in starts here only when the identity saved it, see 14) | — / `Collapse` in the expanded bar | the QR alone, floating at its corner; no top bar, no rail |
| `railview` | press the QR (again, `Esc`, a press outside or a route change folds it) | the QR's two free sides unfold (`QrCapsule`, planned by `qrCapsulePlan.ts`): the vertical side is one icon track (`Search`, `Keys`, `Wallet`, `Profile`, `Contacts` · `⤢`, `⚙`, `.me`, `Sign out`), the horizontal side is `GUI.Address` (the `me://` URI) |
| `expanded` | `⤢` in the capsule | the full shell: top bar + LeftBar expanded with labels (`Search`, the identity's pages; `Settings`, `.me`, `Sign out`, `Collapse` at the foot) |

- **Corners.** The capsule unfolds along the sides that point into the page from the QR's corner (top-left: down/right,
  top-right: down/left, bottom-left: up/right, bottom-right: up/left), never over `GUI.Address` and never past the
  viewport (at 390px the actions fold to the end of the vertical track). When the QR hops corner (`QR.Position`), the
  whole tree re-plans on the new corner's sides on the next frames.
- **Settings is a level of the tree, not a page over it.** `⚙` advances the capsule one level into `.gui`
  (`←` beside the QR, `Position`, `Themes`); `GUI.Address` reads `ns / .gui / <node> ▾`; the node's view is drawn on the
  page in the room the tree leaves. `←` or `Esc` climbs one level (to railview signed in, to the bare landing signed out).
  The bare landing's `QR.me` docks to its corner while Settings is open: the same one QR.
- **One route table** (`src/react/session/namespaceRoutes.ts`, section 11): the identity's pages (`group: 'identity'`),
  the `.gui` branch and its nodes (`group: 'gui'`) and the document's pages (`group: 'site'`) are one `DeclaredRoute[]`.
  `GUI.Address` (its ▾ and ancestors), the capsule's vertical track and the expanded LeftBar all read it through
  `levelSiblings`, so on `/.me` or `/wallet` the ▾ and the capsule list `[Keys, Wallet, Profile, Contacts]`, and on
  `/.gui/themes` they list `[Position, Themes]`, the active one marked in both. (`/.gui/<node>` is the tree's address;
  the browser URL is not changed, so the bare landing and Case 2 are untouched.)
- **Two-way hover.** The capsule lives inside a `LeftBarProvider`, so pointing at (or focusing) a ▾ row lights the icon
  it leads to (`data-hover-synced`, the accent ring and the Dock peak), and pointing at an icon with the ▾ open lights its
  row. The icons use the Theme launcher's Dock zoom-focus (`DOCK_PEAK` 1.3×, neighbours ≈1.16×, reduced motion: none).
- **Search** lives in the QR: first in the capsule, in the expanded bar, above `⚙` on the `QR.me` card and on the bare
  landing, and `⌘K` / `Ctrl+K`. The lone 🔍 of the top bar and the `ThemeLauncher` of this view are gone (Themes is
  in `⚙`).
- **The surface rule (`QrCapsule` `framed`, GRO-41).** Inside .GUI (the page IS the namespace, `framed={false}`, the
  default) nothing is boxed: `GUI.Address` is bare typography + its ▾ beside the QR (no pill, border, shadow or blur)
  and the icons deploy free, each its own small disc. Over a host site that is not the namespace's page
  (`framed={true}`, `Namespace` passes `Boolean(siteBrand)`), the address keeps its glass pill + contour and the track
  a glass box, so the namespace reads apart from the page underneath. Both carry `data-qr-capsule-surface`
  (`bare` / `framed`).
- **Every piece is a .GUI node** (`GUI.window.layout.marks.identity.capsule.*`: each track and icon, `address`,
  `address.uri`, `address.path` and every ▾ with its `.menu` and entries; `capsule.gui.*` for the Settings level).
- Code: `src/gui/All.This/Cleaker/Corner/QrCapsule.tsx`, `qrCapsulePlan.ts`, `src/react/session/Namespace.tsx`,
  `namespaceRoutes.ts`, `src/gui/Layout/Position/addressLevels.ts`, `Address.tsx`. Tests: `tests/qrCapsulePlan.test.ts`,
  `tests/addressSiblings.test.ts`, `tests/integration/links.browser.test.mjs` (sections 15–16).


## 13. The closed tree model and the User Focus Screen Area (2026-12-13)

The shell is ONE tree, drawn in four parts that never disagree:

| Part | Is | Code |
|---|---|---|
| **QR** | the **root**. Every level climbs (sums up) into it, and it carries the final `.me` expression (its value, its perimeter). | `qrShellNext` `pressQr` / `climb` |
| **GUI.Address (`me://`)** | the **path**, root → selected leaf. Every part climbs to that level; the last part's ▾ is the level beside the leaf, live hover-synced with the railview. | `addressLevels.ts`, `namespaceRoutes.ts` |
| **Railview** | **← (the parent)** + **the siblings of the current level**, at any depth (the root level, the .GUI level…), climbing one level per ← until it folds into the QR. | `qrCapsuleItems.ts` `rootLevelItems` / `guiLevelItems` |
| **User Focus Screen Area** | the **leaf** (the last part of `me://`), always at **one stable focus position**, unfolding its children downward. Navigating moves the tree around that position, never the leaf. | `computeFocusArea`, `data-gui-focus-stage` / `data-gui-focus-node` |

**State and transitions (`src/react/session/qrShell.ts`, pure).** One state `{ stage: 'collapsed' | 'railview' | 'expanded', node, card, search }` and one reducer
`qrShellNext(state, event, { entriesInRail, bareLanding })` for every surface: `pressQr`, `expand`, `collapse`, `openSettings(node)`, `climb`, `navigate(node|null)`, `escape`, `routeChange`, `openCard` / `closeCard`, `openSearch` / `closeSearch`, `sessionReset`.
- **The tree stays open (sticky stage).** Once the person opens it (railview or expanded), a place followed, a route change, ←, a .GUI node, the search and the card all leave the stage as it is, so the eye keeps one tree while navigating (and over another app: Cleaker unmounts or overlays, and the tree is the quick way around). Only the QR's own press, Escape at the root level, the footer's Collapse or the session ending fold it; a press outside the railview no longer does. The railview's Settings level opened from the expanded bars shows as railview (the bars are under the unfolded view).
- **Expanded → railview (GRO-42, t179u).** Sticky means the tree stays OPEN, not stuck in expanded. The expanded bar's `<` chevron goes back to **railview** with the tree open (`toRailview`); it no longer narrows the bar to its 72px icon rail while the shell stays expanded. Following a place from the expanded bars keeps expanded (as in 4.6.0). The footer's Collapse and the QR press still fold to collapsed.
- **The identity root and its children (GRO-42, t180u).** Signed in, `/.me` is the identity root. Its lateral axis (railview capsule, expanded LeftBar) carries only the starting icons: Search · Expand · Settings · .me · Sign out. Keys, Wallet, Profile, Contacts are the root's **children**, drawn as child nodes in the focus centre above the keys' `+`, keeping the ids `GUI.window.layout.bars.left.<keys|wallet|profile|contacts>`. GUI.Address's ▾ on `.me` lists those children and shares the hover link with them. Selecting a child advances: on `/wallet` (or `/keychain`, `/profile`, `/contacts`) the leaf is centred, and the rail / expanded bar show ← (back to `/.me`) · Search · the siblings Keys, Wallet, Profile, Contacts.
- The QR press folds what is open over it, nearest first: the card → a .GUI node (climb to the root level, tree open) → the expanded bars (→ collapsed) → toggles railview.
- ← / the QR / Escape out of a .GUI node land on the QR's root level (its railview signed in; the centred QR.me on the bare landing). ← at the root level keeps the tree open.
- Escape inside GUI.Address's ▾ (a portalled menu) never reaches the tree. Otherwise it closes the nearest: search → card → .GUI node (climb) → at the root level the railview folds into the QR (the second Escape of a climb from Settings).
- Arriving at the landing closes the card; leaving the signed-in shell resets the stage.
- `useQrShell.ts` owns the global listeners (Escape, ⌘K, route change, session reset). QrCapsule's own capture-phase Escape dispatches the same climb through its `onClose`, so both handlers say one thing.
- `qrCapsuleItems.ts` builds each level's items and holds the ONE action table (`SHELL_ACTIONS`): the capsule carries Expand · Settings · .me · Sign out, the expanded footer Settings · .me · Sign out · Collapse.

**The focus area (`computeFocusArea(corner, viewport)`).** The free screen area left by the docked QR, its capsule column and GUI.Address row (`FOCUS_CLEAR = 76px` from the QR's side and edge, plus safe areas).
- On a roomy viewport (≥ 720 × 480) the clearance is **mirrored** on the opposite sides, so the focus position (centre x, top y) is identical in all 4 corners: hopping the QR moves the tree, not the leaf.
- On a phone only the QR's own side/edge is cleared (the far sides keep 12px), still never under the QR.
- The shell applies it as a responsive style (focusAreaSx(corner): media queries at 720px wide / 480px high), so a resize never re-renders the shell.
- **No page titles.** GUI.Address already says where the leaf is (and the URL bar mirrors it), so /.me has no ".ME" heading and no second namespace title, and the identity's pages (wallet, profile, contacts) no "ns.wallet / Wallet" heading: the node keeps a visually hidden h1 (and its data-gui-node-id) for assistive tech. Leaf content is centred like /.me; a page's first block (the keychain's card) starts at the focus top.
- The same area holds the pages in collapsed/railview (`GUI.window.layout.focus` → `GUI.window.layout.focus.<leaf>`) and an open .GUI node (`GUI.window.layout.unfolded` → `.unfolded.<node>`): one 34rem column, centred, top-aligned at the focus top. The expanded stage keeps the Layout's own content area (the bars take the room).
- Measured on `:8790` at 1280×800: the focus node sits at x 368–912 (centre 640), top 76 on `/.me`, `/wallet`, `/keychain`, `/profile`, `/contacts`, `/.gui/position`, `/.gui/themes` and with the QR at top-left, bottom-right and bottom-left, never overlapping the QR, the railview or GUI.Address.
- Tests: `tests/qrShell.test.ts` (transitions, climb to the root, Escape, signed in vs bare landing, the focus geometry in all 4 corners, the shared action table).


## 14. The .GUI state in the .me session, the leaf as content, the children tree (GRO-43, 2026-12-13)

**Sign-in opens the tree.** Signed in on the namespace's own page the shell starts in `railview` (the QR with its entries
displayed), unless the identity's own saved state says `collapsed`. `expanded` is never restored (an excursion: it opens
as railview). The bare landing and host sites (`siteBrand`) never auto-open. Event: `sessionStart {stage}` (qrShell.ts);
`sessionReset` is the sign-out only.

**The state lives under the username.** One versioned blob at the path `gui` of the signed-in namespace (guiState.ts):

    gui = { v: 1, theme: { id, mode }, layout: { corner, brand, bars }, shell: { stage } }

- Private by sealing: the monad refuses every secret-scope (`_`) write (`SECRET_SCOPE_LOCAL_ONLY`), so the blob is sealed
  to the identity itself (AES-GCM under a key derived from its own seed, label `<username>#gui-state`; session
  `sealForSelf` / `openForSelf`). The ledger holds ciphertext; only the owner opens it, on any device.
- Written with `signAndWrite` (the old `profile.theme.*` write only reached the tab's kernel and was lost on logout;
  verified on a disposable monad, tests/guiState.live.test.ts). `profile.theme.*` is still read as a fallback for the theme.
- An unknown higher `v` is ignored and never overwritten.

**Precedence.** First paint from localStorage (no flicker). On sign-in ONE reconciliation: the session's blob wins
(applied, cache updated); empty → seeded from what the device shows. Then every change is cached at once and written
`800 ms later as one signed write, only when it differs (loop guard); `pagehide` flushes. Signed out: localStorage alone.
The device cache is scoped by identity (`this.gui:state:<identityHash>`), so another account never inherits it.

**The leaf is content.** A leaf's list/section content is drawn as cards in a responsive grid inside the focus box
(`CONTENT_GRID_COLUMNS`): /keychain = one card per key, "+ Add key" + recovery as its own tile, one card per service key
(status in its header, fields and passphrase inside). The root's children (Keys, Wallet, Profile, Contacts) stay the
quick icons.

**The children tree.** The leaf's children, names only, one level deep (grandchildren folded ▸), in the margin OPPOSITE
the QR's rail (rail left → tree right, and mirrored), outside the focus box (it never moves), hidden below 960 px (the
children stay in GUI.Address's ▾). Ids `GUI.window.layout.children.<name>`. An internal navigator: hovering an entry
focuses the content (the matching card/section scrolls into view inside the focus box and is outlined, smooth unless
prefers-reduced-motion); clicking navigates (a child route becomes the leaf; a section goes to `<leaf>#<id>`). Child
routes share the hover route with GUI.Address's ▾ and the content's child nodes; sections are the content's
`data-content-section` elements, and hovering a card lights its entry back.

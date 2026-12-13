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
| `collapsed` (every sign-in starts here) | — / `Collapse` in the expanded bar | the QR alone, floating at its corner; no top bar, no rail |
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

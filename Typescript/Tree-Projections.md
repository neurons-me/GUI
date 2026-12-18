# One tree, several projections — what the LLMS graph and the QR shell each get right (study, 2026-12-17)

Status: study + proposal. Nothing here is implemented. Read with `Address-Design.md` §11–14.

Sources read:
- `src/gui/LLMS/model.ts`, `src/gui/LLMS/LLMS.tsx` (the `/.me/LLMS/Meta` graph, the code and the phrase).
- `me/LLMS/assets/llms-hero.js` (the `/.me/LLMS/` cover graph, six languages).
- `Address-Design.md` §11–14, `src/gui/Layout/BranchPanes/*` (branch panes, trunk, address branches, hover).

## 1. What the LLMS graph does

**One model, every view reads it.** `buildModel()` builds ONE `Model` — nodes by canonical path, `deps` (derived
path → its inputs), `changed`, `words` (word → paths). The phrase, the `.me` code, the graph and `explain()` are four
views of it.
- Every linked element carries the same key: the path (`data-llms-k`).
- One relation function decides what lights: `relK(m, a, b)`.
  - 2 = the same path;
  - 1 = ancestor/descendant, or a direct dependency;
  - 0 = unrelated.
- Hovering a word, a code token or a node lights the other two through that one function. No per-view hover store.

**The layout comes from the tree itself** (`layout()`):
- x = depth (one column per level, as wide as its longest label);
- y = one row per leaf, each parent at the mean of its children's rows (a tidy tree);
- the root `.me` sits at the left, dimmed.

**Edges say what the relation is, not who it belongs to.**
- *Child of*: one curve for every parent → child (a cubic Bézier from the end of the parent's label to the child's
  ring, control point at 60 %). Same colour and width for all.
- *Depends on*: a dashed curve in the derived colour, routed outside both nodes (`cx = max(ax, bx) + 22`), ending at a ⊕
  node. It never mixes with the tree.
- *Proposed vs applied*: the whole drawing is dashed while pending (paths, hollow rings, faded labels, dashed frame)
  and turns solid when confirmed. Changed nodes get a second ring.
- Colour carries role or state: accent = active, derived colour = computed, value colour = data. It never carries
  identity.

**The cover adds one more rule: the structure is the meaning.** The same graph is drawn in six languages
(coffee / café / Kaffee …).
- Positions are fixed **by role** (the other item on top, the derived one in the middle, the item whose price was set
  at the bottom), never by name.
- The shape stays identical while the words change: "same structure · = 70".
- On the cover, the leaf key is the edge label (`precio`) and the value is the node (`45`).

## 2. What the QR shell does (ours)

**One tree, four parts that never disagree** (§13):
- the QR = the root;
- `me://` Address = the path;
- the rail = ← + the siblings of the level;
- the focus area = the leaf.

§11 fixes three axes: Up = Address (ancestors), Lateral = rail (siblings), Down = content (children).

**Progressive disclosure by stage.** The tree is never shown whole:
- all closed (QR in its corner);
- the QR.me centred, reduced, then with its first level open;
- railview;
- navigation collapsed with the content kept;
- expanded.

The leaf keeps one stable focus position. The tree moves around it.

**Several walks open at once** (branch panes, 2026-12-16/17).
- The fragment is the NRP union of the open walks, focus first: `#keys.facebook+keys.twitch+wallet.ethereum`.
- The Address writes the same thing compactly, as display only: `keys.{facebook, twitch} + wallet.ethereum`.
- The words never move on click; only the bold (the focus) does.
- Panes sit beside each other, and a trunk joins each rail icon to its pane.

**Stable text and geometry.**
- The address keeps rail order.
- The QR hops corners while the leaf stays put.
- The tools take the mirrored corner.
- The lines mirror with the rail's side.

## 3. They are the same tree, laid out the same way

| LLMS graph | QR shell |
|---|---|
| root `.me` at the left, dimmed | the QR (the root), docked in its corner or centred |
| x = depth | the Address runs along x: `orwell.localhost / keys / facebook` |
| y = siblings, one row each | the rail: the siblings of the level, one icon each |
| a parent's children fanning out (`cafe` → `coffee`, `bread`) | a rail icon's walks fanning into its pane's levels |
| the path text under the graph (`menu.total ← menu.cafe.precio + …`) | the compact address `keys.{facebook, twitch} + wallet.ethereum` |
| hover key = the path, lit in phrase + code + graph | hover lit in rail icon + address step + pane |
| pending (dashed) / applied (solid) | (missing) |
| depends-on edges (dashed, ⊕) | (missing) |

The shell is the LLMS tree drawn at a different **zoom per depth**:
- depth 0 is a QR;
- depth 1 is an icon (the rail);
- depth 2 is a pane header;
- depth 3+ are the pane's levels.

The same x/y grammar holds: depth runs along the Address, siblings run along the rail.

In the terms of `CollectionLauncher`: `Projection(Space, Selection, Interaction, Surface)`.
- **Space** = the namespace tree (the declared routes plus what `.me` holds under them).
- **Selection** = the open walks (the fragment).
- **Interaction** = the hovered or pinned path, plus the stage.
- **Surface** = Address | rail | panes | graph | QR.

## 4. What each one is missing that the other has

**From LLMS, the shell lacks:**
1. **One key and one relation.** Today three stores answer "what is lit":
   - `branchHover.ts` (a branch id);
   - `useHoverRoute` (a route);
   - `data-address-step="<id>:<path>"`.

   LLMS has one: the path, plus `relK`. Lineage (ancestor/descendant) is not lit at all in the shell today.
2. **Edges typed by relation.**
   - Our lines are coloured per branch (five tones, already noted as too many) and are orthogonal (a shared spine,
     H/V).
   - LLMS colours by role or state and shapes by relation.
   - With LLMS's rule the five-tone problem goes away: one edge colour, accent for the focused walk, dashed for proposed.
3. **Pending vs applied.** We have proposed states without a drawing for them:
   - a sibling stage previewed;
   - a walk opened from the address ▾ before it is kept;
   - a key being added.
4. **Dependencies.** A key used by a wallet, a contact's key: real "depends on" links between walks that nothing draws.
5. **Layout from the tree.** The trunk routes each rail icon → pane pairwise. LLMS fans a parent's children out from one
   point, which is what a rail icon with several open walks is.

**From the shell, LLMS lacks:**
1. **A stable focus.** LLMS shows the whole tree and fits it into the box (zoom/pan). Nothing stays put while the
   selection changes.
2. **Stages.** No progressive disclosure: everything is visible, always.
3. **The root as an object.** `.me` is a dimmed label. In the shell the root is the QR: it carries the expression, it
   is the way in, it moves.
4. **Text that never reflows on click.** The rail-order address is a rule the LLMS path text does not have.
5. **Actions kept apart from the tree.** Expand / Sign out live at the far end of the rail, never as nodes.

## 5. Proposal (the order to do it in; nothing started)

1. **One path model for the shell.**
   - Build ONE pure model, like `buildModel`, from what we already have:
     - the declared routes (Space);
     - the open walks + focus (`parseView`);
     - pending walks;
     - later, dependencies read from `.me`.
   - Add one `rel(a, b)` with the LLMS levels (same / lineage / depends).
   - Every surface marks its elements with the same key: a `data-me-path` holding the canonical path (`keys.facebook`).
   - Replace `branchHover` + `useHoverRoute` + `data-address-step` by one store of the hovered/pinned path.
   - Pure and testable (`tests/branchPanes.test.ts` grows; no DOM).
2. **Edges by relation.**
   - *Child of*: one neutral line, as a Bézier fan from the parent's anchor (the rail icon, the pane header) to each child,
     replacing the orthogonal spine. `trunkRoutes` keeps its anchors and changes the curve.
   - The focused walk in the accent colour; the others neutral. This replaces the five tones.
   - *Proposed*: dashed, solid once kept.
   - *Depends on*: the derived colour, dashed, outside, ending at ⊕.
3. **The index the shell was missing is the LLMS graph of the open walks.**
   - The "right-bar index / glossary" asked for on 2026-12-17 is `LLMS.Graph` in static mode, fed with the same model.
   - Clicking a node = `focusBranchNode`.
   - No second tree component.
4. **Positions by role.**
   - Keep the cover's rule as an invariant to test: changing the language of the labels (or a handle) never moves a node.
   - The shell already does this for the address. State it for the rail and the panes too.

## 6. Limits and open questions

- **LLMS fits a small tree into a box; the shell's panes are large.** A Bézier fan into a pane must end on the pane's
  edge (as the trunk does now), not on a ring. To be measured on the dev-env before replacing the spine.
- **Several open walks under one rail icon** draw one fan per icon. With panes stacked (narrow screens) the fan
  collapses to a straight drop. Which reads better is unverified.
- **Dependencies need data the shell does not read yet.** Which key feeds which wallet would come from `.me` (`explain()`
  / `meta.dependsOn`), as LLMS reads it. Out of scope until step 1 exists.
- **The single hover store changes three working surfaces.** Each needs its existing behaviour kept (tests: branchPanes,
  addressSiblings, qrShell).

## 7. Checked against the design principles (2026-12-17)

What survives, what changes, and what was overclaimed above.

**Ergonomics (Fitts, reach)**
- Holds: rail targets are 44 px (HIG minimum). The docked QR and the far-end actions sit on screen edges, which are
  large targets for a mouse. Sign out is far from the frequent targets, so a slip is less likely.
- Limit: on a phone the top corners are the hardest to reach with a thumb. QR.Position already lets the person choose;
  no default is claimed here.
- Lines are not targets: the curve-vs-orthogonal choice has no Fitts cost.

**Perception and optics**
- Overclaimed in §5.2: "curves read better" is not established. Studies of node-link edges are mixed; for following a
  path, straight or orthogonal lines do as well or better. Bundled or parallel lines hurt tracing.
  The real reason to change: today's trunk runs lines side by side 3 px apart (`offset: 3`), which the eye cannot
  separate. A fan from one parent removes the parallels whatever its curve.
- Holds: colour for identity across five branches is fragile. Thin strokes, and teal / green / blue confusions for
  colour-blind people. WCAG 1.4.1: colour must not be the only cue. The icon and the label already carry identity, so
  colour is free to carry state (LLMS rule).
- To check: a 1.5 px dashed line at 55 % opacity on the dark theme may fall under WCAG 1.4.11 (3:1 for non-text
  graphics). Measure before adopting "dashed = proposed".
- Holds strongly: object constancy. The same thing must move, not disappear and reappear. The cover keeps the shape
  across languages; the shell keeps the leaf and the address text. Breaks today: the centred QR.me → docked QR is a cut,
  two elements. It needs a shared-element transition.

**Focus + context (Furnas, Card; Shneiderman's overview → zoom/filter → details)**
- Holds: "the tree drawn at a different zoom per depth" is a degree-of-interest view.
  - Overview = the index graph.
  - Zoom and filter = the stages and the open walks.
  - Details on demand = the pane.
- This is the best-supported part of the study.

**Interaction (Norman: mapping, feedback, modes)**
- Holds: one key and one relation give consistent feedback: anything lit lights the same things everywhere.
- Weak point, not fixed by this study: the QR press now has five meanings, depending on the state:
  - fold the card or a .GUI node;
  - fold the rail;
  - open the rail;
  - float to the centre;
  - open or fold the first level.

  Modes cause errors unless the state is visible. One verb that covers them all: "the QR press folds the nearest open
  thing; when nothing is open, it opens one step". Make that the test of every transition (qrShell).
- Missing: proposed states need an undo path as well as a dashed look.

**Accessibility**
- Gap: LLMS links on hover, focus AND tap (pin). The shell's branch hover is mouseenter only. The single store must
  take focus and pin too, or keyboard and touch users lose the link.
- Gap: an SVG graph with `role="img"` is not a navigable tree. The index needs real tree semantics in the DOM
  (`role="tree"`, `treeitem`, `aria-level`, `aria-current`), with the drawing as decoration.
- Holds: reduced motion is already respected; the new transition must respect it too.

**.GUI architecture**
- Holds: one model, many projections, is §11's "one source" extended from routes to walks.
- Constraint (Interface-Binding-Principle.md): render never acts. Hover and pin only light. Only an explicit click
  navigates, and a navigation never writes.

**.me**
- Holds: the path as the key is `.me`'s own addressing (`me.keys.facebook`) and the NRP grammar of the fragment.
- Constraint: draw only what the kernel discloses. A secret scope's root reads `undefined` (axioms A0/A2). The index
  must never reveal the shape of a secret branch: not-secret is not the same as publishable. LLMS masks values (●●●);
  the shell must also mask structure.

**LLMS**
- Limit: the engine explains one short batch of ops. Its fit-to-box layout is not meant for a whole namespace. Use it
  for the open walks only.

**Engagement**
- Holds: what keeps a person in a tool is mastery, not prompts. Spatial constancy speeds expert navigation (positions
  that never move are learned, as in CommandMaps). Reversible exploration (the kept view, closing back to the rail)
  invites trying. Feedback that something recomputed (the LLMS pulse) shows that the system answered.
- Excluded: streaks, badges, nudges, counters meant to bring people back. They are not part of this design.

**What changes in §5 because of this check**
1. Step 1 stays. Its store takes hover, focus and pin.
2. Step 2 is argued from "no parallel lines" and "colour = state", not from curves being better. Before replacing the
   trunk:
   - measure dashed contrast;
   - check colour-blind safety;
   - try a path-tracing task on the dev-env.
3. Step 3: the index is a DOM tree with ARIA tree semantics, and it masks secret structure.
4. New, first in priority: animate the QR between centre and corner as one element.
5. New: the single verb for the QR press, written as tests.

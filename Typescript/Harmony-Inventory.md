# Harmony inventory: measures of the interface (2026-12-09)

Measured in the running interface: Storybook at 1280×800 for the shells and cards, and the published docs
(`neurons-me.github.io/.me/docs/Audiences.html`) for page text. Values are CSS px as rendered, not as written in code.
Nothing here has been changed yet; this is the starting point for one scale.

## 1. What each surface measures today

### Shell (AppShell, "site with .GUI")

| Element | Measure |
|---|---|
| Left bar, expanded | 220 wide |
| Left bar, collapsed (rail) | 72 wide |
| Top bar / left-bar header | 48 tall |
| Left-bar rows (Home, Notes) | 44 tall |
| Identity mark (QR in the bar) | 48 cell, 34 QR badge |
| Theme avatars (rail footer) | 44 |
| Page heading | 26 / 600 |
| Page text column | 552 wide, 16 / 1.6 |

### cleaker.me page (Namespace, not in a panel)

| Element | Measure |
|---|---|
| QR | 160 (expanded 214) |
| Form column | 238 (66% of 360) |
| Fields | 40 tall, label 16 |
| `.me` button | **44** tall (fields are 40) |
| Register / Recover links | 24 tall, 12.8 |

### Cards in the QR panel

| | Sign-in card (fixed today) | Signed-in card |
|---|---|---|
| Panel width | 290 | 278 |
| QR | **140** | **125** |
| Margin top / bottom | 33 / 34 | **30 / 13** |
| Margin left / right | 33 / 33 | 44-ish (gutter) |
| Control height | 40 | icon buttons 34 |
| Radius | 12 | 12 |

### Page text (docs layout, `gui-doc`)

| Element | Measure |
|---|---|
| Content column | **860** wide |
| H1 | 48 / 800, lh 1.10 |
| H2 | 28 / 800, lh 1.20, 40 above / 12 below |
| Body | 16 / 400, lh **1.6 and 1.7** mixed |
| Badge line (kernel) | 15.2 |
| Inline code | **11.8, 12.4, 13.8** (three sizes) |
| Code blocks | **12, 12.5, 13** (three sizes) |
| Related cards | 16/700 title, 13.8 or 12.8 body, 11.2 eyebrow |

### In the code (all of `src`, stories excluded)

- About **30 distinct font sizes** written by hand (11, 12, 13, 0.8rem, 10, 0.7rem, 0.75rem, 14, 0.9rem, 0.85rem,
  0.68rem, 10.5, 0.78rem, 0.62rem, …). The theme itself defines 10 (h1–h6, subtitle1/2, body1/2).
- About **15 distinct radii** (1, 2, 1.5, 3, 4, 6, 8, 10, 12, 14px, 50%, 999…). The theme's shape is 10; Paper is 14;
  the QR panel is 12.

## 2. What breaks the balance

1. **Line length in the docs.** 860px of 16px text is about 105 characters a line. The readable measure is 60–75
   (Bringhurst, Butterick): about 560–680px at 16px. The app shell's 552 is inside it; the docs are not. This is the
   single largest effect on reading.
2. **Three QR sizes for the same object:** 125 (signed-in card), 140 (sign-in card), 160 (cleaker.me page).
3. **Bottom margins smaller than top** in the signed-in card (30 / 13): the block looks sunk. Fixed already in the
   sign-in card (33 / 34).
4. **Two control heights side by side:** fields 40, buttons 44 on the cleaker.me page; nav rows 44.
5. **Too many text sizes:** 30 hand-written sizes, three sizes of code in one page. The eye reads every difference as
   meaning; most of these differences mean nothing.
6. **Too many radii:** 12 for the panel, 14 for Paper, 10 for the theme shape, 8, 6, 4…

## 3. Proposal: one scale, two kinds of measure

**Macro (proportions): Fibonacci, whose steps tend to φ.**
8 · 13 · 21 · **34** · **55** · **89** · **144** · **233** · 377 · **610**

| Use | Today | On the scale |
|---|---|---|
| Card / panel margin (all four sides) | 33 | **34** |
| QR in every card | 125 / 140 / 160 | **144** (page may keep a larger state, 233, when expanded) |
| Card column (fields, buttons) | 224 | **233**, ≈ 1.62 × 144 |
| Gap between page sections | 40 | **55** |
| Reading column (docs and app text) | 860 / 552 | **610** (≈ 68 characters at 16px) |
| Left bar, expanded | 220 | **233** |

**Micro (detail): a 4px grid.** Paddings, gaps between icons, borders. Fibonacci values such as 13 or 21 fall
between grid lines at that size and blur edges; Material and Apple's HIG both keep fine spacing on a grid.

| Use | Today | Proposed |
|---|---|---|
| Control height (fields, buttons, rows) | 40, 44, 34 | **40** everywhere (rows in bars may stay 44 as touch targets: one or the other, decided once) |
| Bars | 48 | 48 |
| Radius | 1–14, 15 values | **3 values**: 8 controls, 12 cards and panels, pill |

**Type: the theme is already almost a √φ scale.** 16 × √φⁿ gives 12.6 · 16 · 20.4 · 25.9 · 32.9 · 41.9. The theme has
40 · 32 · 26 · 21 · 18 · 16 · 14. Formalised:

| Step | √φ scale | Theme today | Docs today |
|---|---|---|---|
| Display / H1 | 42 | 40 | 48 |
| H2 | 33 | 32 | 28 |
| H3 | 26 | 26 | — |
| H4 | 20 | 21 | — |
| Body | 16 | 16 | 16 |
| Small (captions, code, links) | 13 | 14, 12, 12.8 … | 11.2–13.8 |

So: **six sizes** (42, 33, 26, 20, 16, 13), one body line height (1.6), one code size (13). Every hand-written size in
`src` is replaced by one of the six through the theme (`variant`), never a literal.

## 4. Order of work (each step verified in Storybook and the browser tests before the next)

1. Cards in the QR panel: QR 144, margin 34, column 233, signed-in card bottom margin.
2. Controls: one height (40), one radius set.
3. Docs layout (`gui-doc`): 610 reading column, H1/H2 on the scale, one code size, one line height.
4. Type in `src`: the ~30 literal sizes to the six variants.
5. Shell: left bar 233, section gaps 55.

Steps 1–2 touch only GUI components. Step 3 is the docs layout in the `.me` repo (and the others that share it).
Step 4 touches many files and is the one most likely to move things nobody looked at; it goes last but one, in batches.

## 5. Applied (2026-12-09, uncommitted)

The scale lives in `src/gui/Theme/harmony.ts` (`CARD_MARGIN`, `CARD_QR`, `CARD_COLUMN`, `CONTROL_HEIGHT`,
`READING_COLUMN`, `BAR_WIDE`, `RADIUS`, `TYPE`).

| Step | Measured after |
|---|---|
| 1. Cards in the QR panel | sign-in card: QR 144, margins 35 / 34 / 35 / 34, column 233, controls 40. Signed-in card: QR 144 (was 125), bottom 34 (was 13), top 31 |
| 2. Controls and radii | fields and button on the cleaker.me page 40 / 40 (button was 44); theme shape 8 (was 10), Paper 12 (was 14); ~15 radii → 8 · 12 · pill (+ 50% circles, the QR topbar's own 5px) |
| 3. Docs (`me/assets/landing-gui`, `audience-ops`, `audience-venn`) | text column 610 (was 860), figures/tables/card grids keep 860 on the same axis; H1 42, H2 26, H3 20, body 16/1.6, code and small text 13. Audiences page: 16 distinct sizes → 6 (13 · 16 · 20 · 26 · 42, SVG labels untouched) |
| 4. Type in `src` | 236 small literals (9–14px, .6–.9rem) → 13px; former .95rem titles → 16; theme variants on 42 · 33 · 26 · 20 · 16 · 13 (body2, caption, overline 13) |
| 5. Shell | left bar 233 (was 220); Welcome and AudienceLab text at 610 |

Decided while applying: nav rows in the bars stay 44 (touch target), not 40. Not touched: `src/runtime/inspector.tsx`
(dense dev overlay, 54 literals), QR.me's own geometry (`src/gui/All.This/me/QR/`), icon sizes, SVG text.

The address-axis browser test measured the type change (h4 21 → 20, overline 12 → 13): ink air 15 → 14 over the same
13px box, and the trail's optical shift 1 → 0.25px; both constants updated, 10/10 at dpr 1 and 2.

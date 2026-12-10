// One scale for the interface's proportions (see Harmony-Inventory.md).
//
// Macro measures (widths, margins around a card, the QR, the reading column, gaps between sections) are steps of the
// Fibonacci series, whose ratio tends to φ: 8 · 13 · 21 · 34 · 55 · 89 · 144 · 233 · 377 · 610.
// Fine measures (paddings, gaps between icons, borders) stay on a 4px grid: a 13 or a 21 at that size falls between
// pixels and blurs an edge.
// Type follows 16 × √φⁿ: 42 · 33 · 26 · 20 · 16 · 13 (the theme's variants h1 · h2 · h3 · h4 · body1 · caption).

/** Margin on every side of a card or panel's content (all four the same: concentric). */
export const CARD_MARGIN = 34;
/** The QR inside a card (sign in, register, signed in): one size for the same object everywhere. */
export const CARD_QR = 144;
/** The QR when expanded to be scanned. */
export const CARD_QR_EXPANDED = 233;
/** The column of a card's form (fields, buttons): ≈ φ × the QR. */
export const CARD_COLUMN = 233;
/** One height for every control (field, button). */
export const CONTROL_HEIGHT = 40;
/** The reading column for page text: ≈ 68 characters at 16px. */
export const READING_COLUMN = 610;
/** Gap between sections of a page. */
export const SECTION_GAP = 55;
/** An expanded side bar. */
export const BAR_WIDE = 233;
/** Radii: controls, cards and panels, pills. Nothing else. */
export const RADIUS = { control: 8, card: 12, pill: 999 } as const;

/** The type scale, 16 × √φⁿ (px). h5 shares h4's size at a lighter weight; h6 and subtitle1 share the body size. */
export const TYPE = { h1: 42, h2: 33, h3: 26, h4: 20, body: 16, small: 13 } as const;

export const px = (n: number) => `${n / 16}rem`;
